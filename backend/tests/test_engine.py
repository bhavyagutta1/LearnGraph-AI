from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from backend.app.catalog_store import CatalogStore
from backend.app.config import ALLOWED_GEMINI_MODEL, get_settings, resolve_gemini_model
from backend.app.graph_validator import (
    GraphValidationError,
    assert_valid_graph,
    validate_graph,
)
from backend.app.learning_rules import (
    apply_diagnosis,
    choose_next_concept,
    compute_learning_progress,
    find_root_gap,
    grade_check_answers,
    init_concept_states,
    make_concept_state,
)
from backend.app.schemas import (
    CheckAnswerItem,
    CheckQuestionInternalSchema,
    ConceptSchema,
    DiagnosisSchema,
    GraphSchema,
    LinkSchema,
    MistakeSchema,
    OptionSchema,
)

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
DATA_DIR = REPO_ROOT / "backend" / "data"
GRAPHS_DIR = DATA_DIR / "graphs"
APP_DIR = REPO_ROOT / "backend" / "app"


def _load_graph_file(filename: str) -> GraphSchema:
    raw = json.loads((GRAPHS_DIR / filename).read_text(encoding="utf-8"))
    return GraphSchema.model_validate(raw)


def _make_valid_graph(
    *,
    num_concepts: int = 5,
    links: list[dict[str, str]] | None = None,
    mistakes: list[dict[str, str]] | None = None,
    target: str | None = None,
    concept_ids: list[str] | None = None,
) -> GraphSchema:
    ids = concept_ids if concept_ids is not None else [f"c{i}" for i in range(1, num_concepts + 1)]
    concepts = [
        ConceptSchema(
            id=cid,
            name=f"Concept {idx}",
            description=f"Single-line description for concept {idx}.",
        )
        for idx, cid in enumerate(ids, start=1)
    ]
    raw_links = (
        links
        if links is not None
        else [
            {"from": ids[0], "to": ids[1], "type": "requires"},
            {"from": ids[1], "to": ids[-1], "type": "requires"},
        ]
    )
    raw_mistakes = (
        mistakes
        if mistakes is not None
        else [
            {"id": "m1", "concept_id": ids[0], "description": "Common mistake 1."},
            {"id": "m2", "concept_id": ids[1], "description": "Common mistake 2."},
            {"id": "m3", "concept_id": ids[-1], "description": "Common mistake 3."},
        ]
    )
    return GraphSchema(
        subject_id="sample-subject",
        topic="Sample Topic",
        source="ai-generated",
        target=target if target is not None else ids[-1],
        concepts=concepts,
        links=[LinkSchema.model_validate(item) for item in raw_links],
        mistakes=[MistakeSchema.model_validate(item) for item in raw_mistakes],
    )


# ---------------------------------------------------------------------------
# 1. Curated graphs & CatalogStore discovery
# ---------------------------------------------------------------------------


def test_curated_graphs_pass_validator() -> None:
    graph_files = sorted(GRAPHS_DIR.glob("*.json"))
    assert len(graph_files) >= 2, "Expected at least two curated graphs in backend/data/graphs/"

    for graph_file in graph_files:
        raw = json.loads(graph_file.read_text(encoding="utf-8"))
        graph = GraphSchema.model_validate(raw)
        errors = validate_graph(graph)
        assert errors == [], f"{graph_file.name} failed validation: {errors}"
        assert 5 <= len(graph.concepts) <= 10
        assert len(graph.mistakes) >= 3
        assert any(link.type == "requires" for link in graph.links)


def test_catalog_store_discovers_both_curated_graphs() -> None:
    store = CatalogStore(DATA_DIR)
    dp_graph = store.find_saved_graph("algorithms", "Dynamic Programming")
    dbms_graph = store.find_saved_graph("database-management-systems", "Normalization")

    assert dp_graph is not None
    assert dp_graph.target == "dynamic-programming"
    assert dbms_graph is not None
    assert dbms_graph.target == "normalization"


# ---------------------------------------------------------------------------
# 2. Graph Validator rejection rules (BRD Section 6)
# ---------------------------------------------------------------------------


def test_validator_rejects_fewer_than_5_concepts() -> None:
    graph = _make_valid_graph(num_concepts=4)
    errors = validate_graph(graph)
    assert any("between 5 and 10" in err for err in errors)
    with pytest.raises(GraphValidationError):
        assert_valid_graph(graph)


def test_validator_rejects_more_than_10_concepts() -> None:
    graph = _make_valid_graph(num_concepts=11)
    errors = validate_graph(graph)
    assert any("between 5 and 10" in err for err in errors)


def test_validator_rejects_duplicate_concept_ids() -> None:
    graph = _make_valid_graph(concept_ids=["c1", "c1", "c3", "c4", "c5"])
    errors = validate_graph(graph)
    assert any("Duplicate concept id" in err for err in errors)


def test_validator_rejects_missing_target() -> None:
    graph = _make_valid_graph(target="non-existent-target")
    errors = validate_graph(graph)
    assert any("does not exist in concepts" in err for err in errors)


def test_validator_rejects_zero_requires_links() -> None:
    graph = _make_valid_graph(
        links=[{"from": "c1", "to": "c5", "type": "part_of"}]
    )
    errors = validate_graph(graph)
    assert any("at least one 'requires' link" in err for err in errors)


def test_validator_rejects_cycle_in_requires() -> None:
    graph = _make_valid_graph(
        links=[
            {"from": "c1", "to": "c2", "type": "requires"},
            {"from": "c2", "to": "c3", "type": "requires"},
            {"from": "c3", "to": "c1", "type": "requires"},
        ]
    )
    errors = validate_graph(graph)
    assert any("cycle" in err.lower() for err in errors)


def test_validator_rejects_dangling_link_ids() -> None:
    graph = _make_valid_graph(
        links=[
            {"from": "c1", "to": "c2", "type": "requires"},
            {"from": "ghost-node", "to": "c3", "type": "requires"},
            {"from": "c3", "to": "missing-target", "type": "part_of"},
        ]
    )
    errors = validate_graph(graph)
    assert any("ghost-node" in err for err in errors)
    assert any("missing-target" in err for err in errors)


def test_validator_rejects_fewer_than_3_mistakes() -> None:
    graph = _make_valid_graph(
        mistakes=[
            {"id": "m1", "concept_id": "c1", "description": "Mistake 1."},
            {"id": "m2", "concept_id": "c2", "description": "Mistake 2."},
        ]
    )
    errors = validate_graph(graph)
    assert any("at least 3 mistakes" in err for err in errors)


def test_validator_rejects_dangling_mistake_concept_id() -> None:
    graph = _make_valid_graph(
        mistakes=[
            {"id": "m1", "concept_id": "c1", "description": "Mistake 1."},
            {"id": "m2", "concept_id": "c2", "description": "Mistake 2."},
            {"id": "m3", "concept_id": "does-not-exist", "description": "Mistake 3."},
        ]
    )
    errors = validate_graph(graph)
    assert any("does-not-exist" in err for err in errors)


# ---------------------------------------------------------------------------
# 3. Learning Rules (T1, T2, slip fallback, next-concept progression)
# ---------------------------------------------------------------------------


def test_learning_rules_t1_dynamic_programming_root_gap() -> None:
    """T1: Student misses recursion AND overlapping-subproblems -> root gap MUST be recursion."""
    graph = _load_graph_file("dynamic-programming.json")
    states = init_concept_states(graph)

    diag = DiagnosisSchema(
        error_type="missing_prerequisite",
        summary="Student did not define a base case and recomputed subproblems.",
        evidence="No stopping condition in recursive call.",
        suspected_concept_id="overlapping-subproblems",
        confidence="high",
    )
    states = apply_diagnosis(states, diag)
    assert states["overlapping-subproblems"].status == "suspected"
    assert states["overlapping-subproblems"].colour == "amber"

    checks = [
        CheckQuestionInternalSchema(
            id="chk-1",
            concept_id="recursion",
            prompt="What stops a recursive function?",
            options=[
                OptionSchema(id="a", text="Base case"),
                OptionSchema(id="b", text="Global variable"),
            ],
            correct_option_id="a",
            explanation="A base case terminates recursive calls.",
        ),
        CheckQuestionInternalSchema(
            id="chk-2",
            concept_id="overlapping-subproblems",
            prompt="What defines overlapping subproblems?",
            options=[
                OptionSchema(id="a", text="Same subproblem solved repeatedly"),
                OptionSchema(id="b", text="Each subproblem is unique"),
            ],
            correct_option_id="a",
            explanation="Overlapping subproblems repeat across recursive branches.",
        ),
    ]
    answers = [
        CheckAnswerItem(question_id="chk-1", selected_option_id="b"),  # wrong
        CheckAnswerItem(question_id="chk-2", selected_option_id="b"),  # wrong
    ]

    results, states = grade_check_answers(checks, answers, states)
    assert len(results) == 2
    assert all(not r.is_correct for r in results)
    assert states["recursion"].colour == "red"
    assert states["overlapping-subproblems"].colour == "red"

    root_gap_id, reason, treated_as_slip = find_root_gap(
        graph, states, diag.suspected_concept_id
    )
    assert root_gap_id == "recursion"
    assert treated_as_slip is False
    assert "Recursion" in reason


def test_learning_rules_t2_dbms_normalization_root_gap() -> None:
    """T2: Student misses functional-dependencies AND partial-dependency -> root gap MUST be functional-dependencies."""
    graph = _load_graph_file("dbms-normalization.json")
    states = init_concept_states(graph)

    states["functional-dependencies"] = make_concept_state("incorrect")
    states["partial-dependency"] = make_concept_state("incorrect")

    root_gap_id, reason, treated_as_slip = find_root_gap(
        graph, states, suspected_concept_id="partial-dependency"
    )
    assert root_gap_id == "functional-dependencies"
    assert treated_as_slip is False
    assert "Functional Dependencies" in reason


def test_learning_rules_all_checks_passed_fallback_to_slip() -> None:
    """When all checks pass, treated_as_slip=True and root gap falls back to suspected_concept_id."""
    graph = _load_graph_file("dynamic-programming.json")
    states = init_concept_states(graph)
    states["recursion"] = make_concept_state("correct")
    states["overlapping-subproblems"] = make_concept_state("correct")

    root_gap_id, reason, treated_as_slip = find_root_gap(
        graph, states, suspected_concept_id="overlapping-subproblems"
    )
    assert treated_as_slip is True
    assert root_gap_id == "overlapping-subproblems"
    assert "slip" in reason.lower()


def test_learning_rules_next_concept_progression_after_retest() -> None:
    graph = _load_graph_file("dynamic-programming.json")
    states = init_concept_states(graph)

    # Failing re-test keeps student on the same concept
    states["recursion"] = make_concept_state("incorrect")
    stay_id, stay_name, _ = choose_next_concept(graph, states, "recursion", passed=False)
    assert stay_id == "recursion"
    assert stay_name == "Recursion"

    # Passing re-test on recursion (with prerequisite functions-and-call-stack green)
    # should advance to a direct dependent of recursion whose prerequisites are met
    states["functions-and-call-stack"] = make_concept_state("correct")
    states["recursion"] = make_concept_state("correct")
    states["overlapping-subproblems"] = make_concept_state("incorrect")

    next_id, next_name, reason = choose_next_concept(graph, states, "recursion", passed=True)
    assert next_id == "overlapping-subproblems"
    assert next_name == "Overlapping Subproblems"
    assert reason


def test_compute_learning_progress_monotonic_evidence_progression() -> None:
    """Learning Intelligence starts at 0% (all not_started/pending, no Gemini insight) and rises with evidence."""
    graph = _load_graph_file("dynamic-programming.json")
    states = init_concept_states(graph)

    # Fresh session: 0%, all not_started, all 4 milestones pending, gemini_insight is None
    p0 = compute_learning_progress(
        graph,
        states,
        taught_concept_ids=set(),
        diagnosis=None,
        skip_lesson=False,
        check_results=[],
        retest_outcomes=[],
        root_gap_concept_id=None,
        history=[],
        gemini_insight=None,
        gemini_next_advice=None,
    )
    assert p0.overall_percent == 0
    assert p0.gemini_insight is None
    assert len(p0.milestones) == 4
    assert all(m.status == "pending" for m in p0.milestones)
    assert all(cp.mastery_status == "not_started" for cp in p0.concept_progress)

    # After check confirms gap on recursion -> needs_review
    diag = DiagnosisSchema(
        error_type="missing_prerequisite",
        summary="Missing base case.",
        evidence="No stopping condition.",
        suspected_concept_id="recursion",
        confidence="high",
    )
    states["recursion"] = make_concept_state("incorrect")
    p1 = compute_learning_progress(
        graph,
        states,
        taught_concept_ids=set(),
        diagnosis=diag,
        skip_lesson=False,
        check_results=[],
        retest_outcomes=[],
        root_gap_concept_id="recursion",
        history=[],
        gemini_insight=None,
        gemini_next_advice=None,
    )
    rec1 = next(cp for cp in p1.concept_progress if cp.concept_id == "recursion")
    assert rec1.mastery_status == "needs_review"
    assert p1.overall_percent > p0.overall_percent

    # After studying lesson on recursion -> learning (points 35 > 20)
    p2 = compute_learning_progress(
        graph,
        states,
        taught_concept_ids={"recursion"},
        diagnosis=diag,
        skip_lesson=False,
        check_results=[],
        retest_outcomes=[],
        root_gap_concept_id="recursion",
        history=[],
        gemini_insight="Good progress on recursion.",
        gemini_next_advice="Attempt the re-test.",
    )
    rec2 = next(cp for cp in p2.concept_progress if cp.concept_id == "recursion")
    assert rec2.mastery_status == "learning"
    assert p2.overall_percent > p1.overall_percent
    milestones2 = {m.id: m.status for m in p2.milestones}
    assert milestones2["initial_understanding"] == "completed"
    assert milestones2["concept_understanding"] == "improving"

    # After passing re-test on recursion -> mastered (points 100 > 35)
    states["recursion"] = make_concept_state("correct")
    p3 = compute_learning_progress(
        graph,
        states,
        taught_concept_ids={"recursion"},
        diagnosis=diag,
        skip_lesson=False,
        check_results=[],
        retest_outcomes=[("recursion", True)],
        root_gap_concept_id="recursion",
        history=[],
        gemini_insight="Cleared recursion prerequisite.",
        gemini_next_advice="Move to overlapping subproblems.",
    )
    rec3 = next(cp for cp in p3.concept_progress if cp.concept_id == "recursion")
    assert rec3.mastery_status == "mastered"
    assert p3.overall_percent > p2.overall_percent
    milestones3 = {m.id: m.status for m in p3.milestones}
    assert milestones3["concept_understanding"] == "completed"
    assert milestones3["retest_performance"] == "completed"


# ---------------------------------------------------------------------------
# 4. Config rules (gemini-4-hydrogen only, reject gemini-helium)
# ---------------------------------------------------------------------------


def test_config_defaults_to_gemini_4_hydrogen_and_rejects_helium(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    assert resolve_gemini_model() == ALLOWED_GEMINI_MODEL == "gemini-4-hydrogen"

    settings = get_settings()
    assert settings.gemini_model == "gemini-4-hydrogen"
    assert settings.max_input_chars == 4000
    assert settings.max_topic_chars == 120
    assert settings.max_calls_per_session == 20
    assert settings.max_calls_per_day == 200

    for forbidden in ("gemini-helium", "gemini-4-helium", "gemini-2.5-flash"):
        with pytest.raises(ValueError):
            resolve_gemini_model(forbidden)

    monkeypatch.setenv("GEMINI_MODEL", "gemini-helium")
    with pytest.raises(ValueError):
        get_settings()


# ---------------------------------------------------------------------------
# 5. T11 Acceptance Test: Zero topic/subject names in backend/app/ engine code
# ---------------------------------------------------------------------------


def test_t11_no_topic_or_subject_names_in_engine_code() -> None:
    """
    T11 (BRD Section 9): Search all .py files in backend/app/ for topic and subject
    names from backend/data/catalog.json. None may appear in engine code.
    """
    catalog = json.loads((DATA_DIR / "catalog.json").read_text(encoding="utf-8"))

    # Generic single English / Python stdlib words that can legitimately appear in
    # Python imports or generic validation messages (e.g. `from collections import deque`,
    # `exceptions`, `self-loops`, `references`).
    generic_single_words = {
        "operators",
        "loops",
        "functions",
        "arrays",
        "strings",
        "stacks",
        "queues",
        "trees",
        "graphs",
        "exceptions",
        "collections",
        "pointers",
        "references",
        "parsing",
        "searching",
        "sorting",
    }

    multi_word_terms: set[str] = set()
    specific_single_words: set[str] = set()

    for entry in catalog:
        subject = entry["subject"].strip()
        if " " in subject:
            multi_word_terms.add(subject)
        elif subject.lower() not in generic_single_words:
            specific_single_words.add(subject)

        for topic in entry["topics"]:
            topic_clean = topic.strip()
            if " " in topic_clean or "/" in topic_clean or "-" in topic_clean:
                multi_word_terms.add(topic_clean)
            elif topic_clean.lower() not in generic_single_words:
                specific_single_words.add(topic_clean)

    py_files = sorted(APP_DIR.rglob("*.py"))
    assert py_files, "Expected Python files under backend/app/"

    violations: list[str] = []
    for py_file in py_files:
        text = py_file.read_text(encoding="utf-8")
        text_lower = text.lower()
        rel_path = py_file.relative_to(REPO_ROOT).as_posix()

        for term in sorted(multi_word_terms):
            if term.lower() in text_lower:
                violations.append(f"{rel_path} contains multi-word catalog term '{term}'")

        for word in sorted(specific_single_words):
            pattern = re.compile(rf"\b{re.escape(word)}\b", re.IGNORECASE)
            if pattern.search(text):
                violations.append(f"{rel_path} contains catalog term '{word}'")

    assert violations == [], "T11 failed — topic/subject names found in engine code:\n" + "\n".join(
        violations
    )
