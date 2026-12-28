from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.app.config import Settings, get_settings
from backend.app.gemini_service import GeminiService, GeminiServiceError
from backend.app.main import create_app
from backend.app.schemas import (
    CheckQuestionInternalSchema,
    ConceptSchema,
    DiagnosisSchema,
    FinalEvaluationSchema,
    GraphSchema,
    LessonSchema,
    LinkSchema,
    MistakeSchema,
    OptionSchema,
    QuestionInternalSchema,
)


def _make_test_settings(*, api_key: str = "test-key-not-real") -> Settings:
    base = get_settings()
    return Settings(
        gemini_model=base.gemini_model,
        use_vertexai=False,
        gcp_project="",
        gcp_location="global",
        api_key=api_key,
        max_input_chars=4000,
        max_topic_chars=120,
        max_calls_per_session=20,
        max_calls_per_day=200,
        gemini_timeout_seconds=30.0,
        base_dir=base.base_dir,
        data_dir=base.data_dir,
        frontend_dist_dir=Path("__nonexistent_dist__"),
    )


def _build_client(*, api_key: str = "test-key-not-real") -> tuple[TestClient, GeminiService]:
    settings = _make_test_settings(api_key=api_key)
    gemini = GeminiService(settings)
    app = create_app(settings=settings, gemini_service=gemini)
    return TestClient(app), gemini


def _assert_no_secret_keys(payload: Any) -> None:
    """Recursively verify that answer keys never leak into public API responses."""
    forbidden_keys = {"correct_option_id", "marking_guide"}
    if isinstance(payload, dict):
        for key, value in payload.items():
            assert key not in forbidden_keys, f"Secret key '{key}' leaked in response!"
            _assert_no_secret_keys(value)
    elif isinstance(payload, list):
        for item in payload:
            _assert_no_secret_keys(item)


def _sample_generated_graph(subject_id: str, topic: str) -> GraphSchema:
    return GraphSchema(
        subject_id=subject_id,
        topic=topic,
        source="ai-generated",
        target="concept-e",
        concepts=[
            ConceptSchema(id="concept-a", name="Concept A", description="Foundational idea A."),
            ConceptSchema(id="concept-b", name="Concept B", description="Builds on idea A."),
            ConceptSchema(id="concept-c", name="Concept C", description="Builds on idea B."),
            ConceptSchema(id="concept-d", name="Concept D", description="Part of target topic."),
            ConceptSchema(id="concept-e", name="Concept E", description="Target concept."),
        ],
        links=[
            LinkSchema.model_validate({"from": "concept-a", "to": "concept-b", "type": "requires"}),
            LinkSchema.model_validate({"from": "concept-b", "to": "concept-c", "type": "requires"}),
            LinkSchema.model_validate({"from": "concept-c", "to": "concept-e", "type": "requires"}),
            LinkSchema.model_validate({"from": "concept-d", "to": "concept-e", "type": "part_of"}),
        ],
        mistakes=[
            MistakeSchema(id="m1", concept_id="concept-a", description="Mistake on A."),
            MistakeSchema(id="m2", concept_id="concept-b", description="Mistake on B."),
            MistakeSchema(id="m3", concept_id="concept-e", description="Mistake on E."),
        ],
    )


# ---------------------------------------------------------------------------
# Health & Catalog
# ---------------------------------------------------------------------------


def test_health_endpoint() -> None:
    client, _ = _build_client(api_key="")
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["model"] == "gemini-4-hydrogen"
    assert data["gemini_configured"] is False


def test_catalog_endpoint_returns_3_domains_and_21_subjects() -> None:
    client, _ = _build_client()
    resp = client.get("/api/catalog")
    assert resp.status_code == 200
    domains = resp.json()["domains"]
    assert len(domains) == 3
    domain_ids = [d["id"] for d in domains]
    assert domain_ids == ["coding-dsa", "engineering-core", "programming-languages"]
    total_subjects = sum(len(d["subjects"]) for d in domains)
    assert total_subjects == 21


# ---------------------------------------------------------------------------
# Session creation (curated vs AI-generated typed topic — F2, F3, T7)
# ---------------------------------------------------------------------------


def test_session_loads_curated_graph_without_gemini(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, gemini = _build_client()

    def _fail_if_called(**_kwargs: Any) -> Any:
        raise AssertionError("Gemini generate_graph should NOT be called for a curated topic!")

    monkeypatch.setattr(gemini, "generate_graph", _fail_if_called)

    resp = client.post(
        "/api/session",
        json={"subject_id": "algorithms", "topic": "Dynamic Programming"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["calls_used"] == 0
    assert data["graph"]["target"] == "dynamic-programming"
    assert data["accepts_code"] is True
    assert all(st["colour"] == "grey" for st in data["concept_states"].values())


def test_session_generates_graph_for_typed_topic(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """F2, F3, T7: Typed topic not in curated graphs invokes Gemini and labels graph ai-generated."""
    client, gemini = _build_client()
    called: list[str] = []

    def _fake_generate_graph(*, subject_id: str, subject: str, topic: str) -> tuple[GraphSchema, int]:
        called.append(topic)
        return _sample_generated_graph(subject_id, topic), 1

    monkeypatch.setattr(gemini, "generate_graph", _fake_generate_graph)

    resp = client.post(
        "/api/session",
        json={"subject_id": "operating-systems", "topic": "Custom Typed Topic"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert called == ["Custom Typed Topic"]
    assert data["calls_used"] == 1
    assert data["graph"]["source"] == "ai-generated"
    assert data["graph"]["topic"] == "Custom Typed Topic"


def test_session_reuses_valid_saved_graph_without_gemini(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Valid saved_graph reuses the graph with 0 Gemini calls and enforces source='ai-generated'."""
    client, gemini = _build_client()

    def _fail_if_called(**_kwargs: Any) -> Any:
        raise AssertionError("Gemini generate_graph should NOT be called when saved_graph is valid!")

    monkeypatch.setattr(gemini, "generate_graph", _fail_if_called)

    saved = _sample_generated_graph("operating-systems", "Deadlocks")
    # Even if client passes source="reviewed", server must enforce "ai-generated" for saved_graph
    saved_payload = saved.model_dump(by_alias=True)
    saved_payload["source"] = "reviewed"

    resp = client.post(
        "/api/session",
        json={
            "subject_id": "operating-systems",
            "topic": "Deadlocks",
            "saved_graph": saved_payload,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["calls_used"] == 0
    assert data["graph"]["source"] == "ai-generated"
    assert data["graph"]["topic"] == "Deadlocks"
    assert data["progress"]["overall_percent"] == 0


def test_session_rejects_invalid_saved_graph() -> None:
    """Mismatched subject_id or graph_validator failure returns 400 INVALID_SAVED_GRAPH (retryable=False)."""
    client, _ = _build_client()

    # Case 1: mismatched subject_id
    wrong_subject = _sample_generated_graph("algorithms", "Deadlocks").model_dump(by_alias=True)
    r_mismatch = client.post(
        "/api/session",
        json={
            "subject_id": "operating-systems",
            "topic": "Deadlocks",
            "saved_graph": wrong_subject,
        },
    )
    assert r_mismatch.status_code == 400
    err1 = r_mismatch.json()
    assert err1["code"] == "INVALID_SAVED_GRAPH"
    assert err1["retryable"] is False

    # Case 2: fails graph_validator (<5 concepts)
    too_few = _sample_generated_graph("operating-systems", "Deadlocks").model_dump(by_alias=True)
    too_few["concepts"] = too_few["concepts"][:3]
    r_invalid = client.post(
        "/api/session",
        json={
            "subject_id": "operating-systems",
            "topic": "Deadlocks",
            "saved_graph": too_few,
        },
    )
    assert r_invalid.status_code == 400
    err2 = r_invalid.json()
    assert err2["code"] == "INVALID_SAVED_GRAPH"
    assert err2["retryable"] is False


# ---------------------------------------------------------------------------
# T8: Correct answer (no_error) skips lesson & check questions
# ---------------------------------------------------------------------------


def test_t8_no_error_skips_lesson_and_offers_harder_question(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, gemini = _build_client()
    sess = client.post(
        "/api/session",
        json={"subject_id": "algorithms", "topic": "Dynamic Programming"},
    ).json()

    def _fake_diagnose(**_kwargs: Any) -> tuple[DiagnosisSchema, int]:
        return (
            DiagnosisSchema(
                error_type="no_error",
                summary="Your explanation accurately captures optimal substructure and memoization.",
                evidence="Correctly defines base case and caches subproblems.",
                suspected_concept_id="dynamic-programming",
                confidence="high",
            ),
            1,
        )

    def _fail_if_checks_called(**_kwargs: Any) -> Any:
        raise AssertionError("Check questions should not be generated when error_type == no_error")

    def _fake_question(*, graph: GraphSchema, concept_id: str, difficulty: str, **_kwargs: Any) -> tuple[QuestionInternalSchema, bool, int]:
        assert difficulty == "harder"
        assert concept_id == graph.target
        return (
            QuestionInternalSchema(
                id="q-hard-1",
                concept_id=concept_id,
                question_type="mcq",
                prompt="Harder extension question?",
                options=[
                    OptionSchema(id="a", text="Option A"),
                    OptionSchema(id="b", text="Option B"),
                ],
                difficulty="harder",
                correct_option_id="a",
                marking_guide="Option A is right.",
                explanation="Because of optimal substructure.",
            ),
            True,
            2,
        )

    monkeypatch.setattr(gemini, "diagnose_submission", _fake_diagnose)
    monkeypatch.setattr(gemini, "generate_check_questions", _fail_if_checks_called)
    monkeypatch.setattr(gemini, "generate_retest_question", _fake_question)

    diag_resp = client.post(
        "/api/diagnose",
        json={
            "session_id": sess["session_id"],
            "student_input": "DP solves overlapping subproblems with optimal substructure.",
            "input_mode": "text",
        },
    )
    assert diag_resp.status_code == 200
    diag_data = diag_resp.json()
    assert diag_data["skip_lesson"] is True
    assert diag_data["check_questions"] == []
    assert diag_data["calls_used"] == 1

    q_resp = client.post("/api/question", json={"session_id": sess["session_id"]})
    assert q_resp.status_code == 200
    q_data = q_resp.json()
    assert q_data["question"]["difficulty"] == "harder"
    _assert_no_secret_keys(q_data)


# ---------------------------------------------------------------------------
# T9: Empty, whitespace-only, or >4000-char input rejected cleanly
# ---------------------------------------------------------------------------


def test_t9_empty_and_too_long_inputs_rejected() -> None:
    client, _ = _build_client()
    sess = client.post(
        "/api/session",
        json={"subject_id": "algorithms", "topic": "Dynamic Programming"},
    ).json()
    sid = sess["session_id"]

    # Empty string -> 422 ErrorEnvelope
    r_empty = client.post(
        "/api/diagnose",
        json={"session_id": sid, "student_input": "", "input_mode": "text"},
    )
    assert r_empty.status_code == 422
    assert set(r_empty.json().keys()) == {"detail", "code", "retryable"}

    # Whitespace only -> 400 ErrorEnvelope
    r_ws = client.post(
        "/api/diagnose",
        json={"session_id": sid, "student_input": "   \n\t  ", "input_mode": "text"},
    )
    assert r_ws.status_code == 400
    assert r_ws.json()["code"] == "EMPTY_INPUT"

    # >4000 chars -> 400 ErrorEnvelope
    r_long = client.post(
        "/api/diagnose",
        json={"session_id": sid, "student_input": "a" * 4001, "input_mode": "text"},
    )
    assert r_long.status_code == 400
    assert r_long.json()["code"] == "INPUT_TOO_LONG"


# ---------------------------------------------------------------------------
# T10: Gemini unavailable returns structured 503/502 ErrorEnvelope (no fake data)
# ---------------------------------------------------------------------------


def test_t10_gemini_unavailable_returns_error_envelope(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Case A: Unconfigured server (no API key / ADC) -> 503 retryable=True
    client_no_key, _ = _build_client(api_key="")
    resp_unconfigured = client_no_key.post(
        "/api/session",
        json={"subject_id": "operating-systems", "topic": "Deadlocks"},
    )
    assert resp_unconfigured.status_code == 503
    body = resp_unconfigured.json()
    assert body["code"] == "GEMINI_UNAVAILABLE"
    assert body["retryable"] is True
    assert "graph" not in body

    # Case B: Runtime GeminiServiceError during /api/diagnose -> 502/503 ErrorEnvelope
    client, gemini = _build_client()
    sess = client.post(
        "/api/session",
        json={"subject_id": "algorithms", "topic": "Dynamic Programming"},
    ).json()

    def _raise_gemini_err(**_kwargs: Any) -> Any:
        raise GeminiServiceError(
            "Could not reach the AI service. Please try again.",
            code="GEMINI_UNAVAILABLE",
            status_code=503,
            retryable=True,
        )

    monkeypatch.setattr(gemini, "diagnose_submission", _raise_gemini_err)

    resp_diag = client.post(
        "/api/diagnose",
        json={
            "session_id": sess["session_id"],
            "student_input": "My recursive function loops forever.",
            "input_mode": "text",
        },
    )
    assert resp_diag.status_code in (502, 503)
    err_body = resp_diag.json()
    assert err_body["retryable"] is True
    assert err_body["code"] == "GEMINI_UNAVAILABLE"
    assert "diagnosis" not in err_body


# ---------------------------------------------------------------------------
# Full 8-step API flow + Answer Secrecy check
# ---------------------------------------------------------------------------


def test_full_8_step_api_flow_and_answer_secrecy(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, gemini = _build_client()

    # Step 1: POST /api/session (curated DP graph -> 0 Gemini calls)
    s_resp = client.post(
        "/api/session",
        json={"subject_id": "algorithms", "topic": "Dynamic Programming"},
    )
    assert s_resp.status_code == 200
    s_data = s_resp.json()
    sid = s_data["session_id"]
    assert s_data["calls_used"] == 0
    assert s_data["progress"]["overall_percent"] == 0
    assert s_data["progress"]["gemini_insight"] is None
    assert s_data["progress"]["history"] == []
    assert all(m["status"] == "pending" for m in s_data["progress"]["milestones"])

    # Mock Gemini methods for steps 3, 4, 6, 7
    def _fake_diagnose(**_kwargs: Any) -> tuple[DiagnosisSchema, int]:
        return (
            DiagnosisSchema(
                error_type="missing_prerequisite",
                summary="Recursive function has no base case and recomputes states.",
                evidence="fib(n) calls fib(n-1) + fib(n-2) unconditionally.",
                suspected_concept_id="overlapping-subproblems",
                confidence="high",
            ),
            1,
        )

    def _fake_checks(**_kwargs: Any) -> tuple[list[CheckQuestionInternalSchema], int]:
        return (
            [
                CheckQuestionInternalSchema(
                    id="chk-1",
                    concept_id="recursion",
                    prompt="What prevents infinite recursion?",
                    options=[
                        OptionSchema(id="a", text="A base case"),
                        OptionSchema(id="b", text="A print statement"),
                    ],
                    correct_option_id="a",
                    explanation="A base case stops recursive calls.",
                ),
                CheckQuestionInternalSchema(
                    id="chk-2",
                    concept_id="overlapping-subproblems",
                    prompt="Why is naive recursive Fibonacci slow?",
                    options=[
                        OptionSchema(id="a", text="It recomputes the same subproblems"),
                        OptionSchema(id="b", text="Addition is O(n^2)"),
                    ],
                    correct_option_id="a",
                    explanation="Subproblems repeat exponentially.",
                ),
            ],
            1,
        )

    def _fake_lesson(*, concept_id: str, **_kwargs: Any) -> tuple[LessonSchema, int]:
        return (
            LessonSchema(
                concept_id=concept_id,
                concept_name="Recursion",
                title="Adding a Clear Base Case",
                explanation="Every recursive function needs a stopping condition.",
                example="if n <= 1: return n",
                checkpoint_prompt="What happens if n == 0 with base case n <= 1?",
            ),
            1,
        )

    def _fake_question(*, concept_id: str, difficulty: str, **_kwargs: Any) -> tuple[QuestionInternalSchema, bool, int]:
        return (
            QuestionInternalSchema(
                id="q-retest-1",
                concept_id=concept_id,
                question_type="mcq",
                prompt="Which line is the base case in factorial(n)?",
                options=[
                    OptionSchema(id="a", text="if n == 0: return 1"),
                    OptionSchema(id="b", text="return n * factorial(n - 1)"),
                ],
                difficulty=difficulty,  # type: ignore[arg-type]
                correct_option_id="a",
                marking_guide="Option a stops recursion at n == 0.",
                explanation="n == 0 returns 1 without recursing.",
            ),
            True,
            2,
        )

    def _fake_final_eval(*, is_correct: bool, **_kwargs: Any) -> tuple[FinalEvaluationSchema, int]:
        return (
            FinalEvaluationSchema(
                overall_assessment="You fixed the missing base case and correctly identified the termination check.",
                understood_correctly=["Base cases stop infinite recursion cleanly."],
                remaining_gaps=["Next, practice spotting overlapping subproblems."],
                prerequisite_status="mastered" if is_correct else "needs_review",
                prerequisite_status_label=(
                    "Prerequisite cleared (evidence so far)"
                    if is_correct
                    else "Prerequisite still needs practice"
                ),
                study_tip="Write the base case before writing the recursive branch.",
            ),
            1,
        )

    monkeypatch.setattr(gemini, "diagnose_submission", _fake_diagnose)
    monkeypatch.setattr(gemini, "generate_check_questions", _fake_checks)
    monkeypatch.setattr(gemini, "generate_lesson", _fake_lesson)
    monkeypatch.setattr(gemini, "generate_retest_question", _fake_question)
    monkeypatch.setattr(gemini, "generate_final_evaluation", _fake_final_eval)

    # Step 2 & 3: POST /api/diagnose
    d_resp = client.post(
        "/api/diagnose",
        json={
            "session_id": sid,
            "student_input": "def fib(n): return fib(n-1) + fib(n-2)",
            "input_mode": "code",
        },
    )
    assert d_resp.status_code == 200
    d_data = d_resp.json()
    _assert_no_secret_keys(d_data)
    assert d_data["skip_lesson"] is False
    assert len(d_data["check_questions"]) == 2
    assert d_data["calls_used"] == 2
    assert d_data["concept_states"]["overlapping-subproblems"]["colour"] == "amber"
    assert "progress" in d_data
    assert len(d_data["progress"]["history"]) == 1
    assert d_data["progress"]["history"][0]["step"] == "diagnose"
    assert "delta_percent" in d_data["progress"]["history"][0]

    # Step 4 & 5: POST /api/check (student misses both -> root gap is recursion)
    c_resp = client.post(
        "/api/check",
        json={
            "session_id": sid,
            "answers": [
                {"question_id": "chk-1", "selected_option_id": "b"},
                {"question_id": "chk-2", "selected_option_id": "b"},
            ],
        },
    )
    assert c_resp.status_code == 200
    c_data = c_resp.json()
    assert c_data["root_gap_concept_id"] == "recursion"
    assert c_data["treated_as_slip"] is False
    assert c_data["concept_states"]["recursion"]["colour"] == "red"
    assert c_data["concept_states"]["recursion"]["label"] == "Gap confirmed"
    assert "progress" in c_data
    assert len(c_data["progress"]["history"]) == 2
    assert c_data["progress"]["history"][-1]["step"] == "check"

    # Step 6: POST /api/teach (defaults to root_gap_concept_id == recursion)
    t_resp = client.post("/api/teach", json={"session_id": sid})
    assert t_resp.status_code == 200
    t_data = t_resp.json()
    assert t_data["lesson"]["concept_id"] == "recursion"
    assert t_data["calls_used"] == 3
    assert "progress" in t_data
    assert len(t_data["progress"]["history"]) == 3
    assert t_data["progress"]["history"][-1]["step"] == "teach"
    assert t_data["progress"]["overall_percent"] > c_data["progress"]["overall_percent"]

    # Step 7: POST /api/question (answer secrecy enforced)
    q_resp = client.post("/api/question", json={"session_id": sid})
    assert q_resp.status_code == 200
    q_data = q_resp.json()
    _assert_no_secret_keys(q_data)
    assert q_data["verified"] is True
    assert q_data["question"]["concept_id"] == "recursion"
    assert q_data["calls_used"] == 5

    # Step 8: POST /api/evaluate (correct answer -> recursion turns green + Gemini final evaluation)
    e_resp = client.post(
        "/api/evaluate",
        json={
            "session_id": sid,
            "question_id": q_data["question"]["id"],
            "selected_option_id": "a",
        },
    )
    assert e_resp.status_code == 200
    e_data = e_resp.json()
    assert e_data["is_correct"] is True
    assert e_data["concept_name"] == "Recursion"
    assert e_data["checks_correct"] == 0
    assert e_data["checks_total"] == 2
    assert e_data["score_percent"] == 33
    assert e_data["correct_answer"] == "a"
    assert e_data["ai_evaluation"]["prerequisite_status"] == "mastered"
    assert e_data["ai_evaluation"]["prerequisite_status_label"] == "Prerequisite cleared (evidence so far)"
    assert len(e_data["ai_evaluation"]["understood_correctly"]) >= 1
    assert e_data["ai_evaluation"]["study_tip"]
    assert e_data["concept_states"]["recursion"]["colour"] == "green"
    assert e_data["concept_states"]["recursion"]["label"] == "Evidence so far"
    assert e_data["next_concept_id"] is not None
    assert e_data["calls_used"] == 6
    e_prog = e_data["progress"]
    assert e_prog["overall_percent"] > t_data["progress"]["overall_percent"]
    assert len(e_prog["history"]) == 4
    assert e_prog["history"][-1]["step"] == "evaluate"
    assert e_prog["history"][-1]["delta_percent"] > 0
    e_milestones = {m["id"]: m["status"] for m in e_prog["milestones"]}
    assert e_milestones["retest_performance"] == "completed"
    assert e_prog["gemini_insight"] == e_data["ai_evaluation"]["overall_assessment"]
    assert e_prog["gemini_next_advice"] == e_data["ai_evaluation"]["study_tip"]


def test_evaluate_written_answer_returns_final_evaluation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, gemini = _build_client()
    sess = client.post(
        "/api/session",
        json={"subject_id": "algorithms", "topic": "Dynamic Programming"},
    ).json()
    sid = sess["session_id"]

    def _fake_written_question(*, concept_id: str, difficulty: str, **_kwargs: Any) -> tuple[QuestionInternalSchema, bool, int]:
        return (
            QuestionInternalSchema(
                id="q-written-1",
                concept_id=concept_id,
                question_type="written",
                prompt="Explain why a base case is required in recursion.",
                options=[],
                difficulty=difficulty,  # type: ignore[arg-type]
                correct_option_id=None,
                marking_guide="Must state that the base case stops recursive calls.",
                explanation="Without a base case, recursion never terminates.",
            ),
            True,
            1,
        )

    def _fake_eval_written(**_kwargs: Any) -> tuple[bool, str, FinalEvaluationSchema, int]:
        return (
            True,
            "Clear explanation of termination.",
            FinalEvaluationSchema(
                overall_assessment="Strong written explanation covering termination.",
                understood_correctly=["Identified base case as the stopping condition."],
                remaining_gaps=[],
                prerequisite_status="mastered",
                prerequisite_status_label="Prerequisite cleared (evidence so far)",
                study_tip="Trace a small input like n=1 to verify your base case.",
            ),
            1,
        )

    monkeypatch.setattr(gemini, "generate_retest_question", _fake_written_question)
    monkeypatch.setattr(gemini, "evaluate_written_answer", _fake_eval_written)

    q_resp = client.post("/api/question", json={"session_id": sid, "concept_id": "recursion"})
    assert q_resp.status_code == 200
    _assert_no_secret_keys(q_resp.json())

    e_resp = client.post(
        "/api/evaluate",
        json={
            "session_id": sid,
            "question_id": "q-written-1",
            "written_answer": "A base case stops recursive calls so the stack does not overflow.",
        },
    )
    assert e_resp.status_code == 200
    e_data = e_resp.json()
    assert e_data["is_correct"] is True
    assert e_data["score_percent"] == 100
    assert e_data["checks_total"] == 0
    assert e_data["ai_evaluation"]["prerequisite_status"] == "mastered"
    assert e_data["calls_used"] == 2


def test_evaluate_gemini_unavailable_returns_error_envelope(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """T10 on /api/evaluate: if Gemini fails during final evaluation, return 503/502 ErrorEnvelope (never fabricate)."""
    client, gemini = _build_client()
    sess = client.post(
        "/api/session",
        json={"subject_id": "algorithms", "topic": "Dynamic Programming"},
    ).json()
    sid = sess["session_id"]

    def _fake_question(*, concept_id: str, difficulty: str, **_kwargs: Any) -> tuple[QuestionInternalSchema, bool, int]:
        return (
            QuestionInternalSchema(
                id="q-eval-err-1",
                concept_id=concept_id,
                question_type="mcq",
                prompt="What stops recursion?",
                options=[
                    OptionSchema(id="a", text="Base case"),
                    OptionSchema(id="b", text="Comment"),
                ],
                difficulty=difficulty,  # type: ignore[arg-type]
                correct_option_id="a",
                marking_guide="Base case stops recursion.",
                explanation="A base case terminates recursive calls.",
            ),
            True,
            2,
        )

    def _raise_eval_err(**_kwargs: Any) -> Any:
        raise GeminiServiceError(
            "Could not reach the AI service. Please try again.",
            code="GEMINI_UNAVAILABLE",
            status_code=503,
            retryable=True,
        )

    monkeypatch.setattr(gemini, "generate_retest_question", _fake_question)
    monkeypatch.setattr(gemini, "generate_final_evaluation", _raise_eval_err)

    q_resp = client.post("/api/question", json={"session_id": sid, "concept_id": "recursion"})
    assert q_resp.status_code == 200

    e_resp = client.post(
        "/api/evaluate",
        json={
            "session_id": sid,
            "question_id": "q-eval-err-1",
            "selected_option_id": "a",
        },
    )
    assert e_resp.status_code in (502, 503)
    err = e_resp.json()
    assert err["code"] == "GEMINI_UNAVAILABLE"
    assert err["retryable"] is True
    assert "ai_evaluation" not in err


