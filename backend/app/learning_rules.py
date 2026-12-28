from __future__ import annotations

from collections import deque
from typing import Optional

from backend.app.schemas import (
    CheckAnswerItem,
    CheckQuestionInternalSchema,
    CheckResultItem,
    ConceptProgressItem,
    ConceptStateSchema,
    ConceptStatus,
    DiagnosisSchema,
    GraphSchema,
    LearningProgressSchema,
    MasteryStatus,
    MilestoneItem,
    MilestoneStatus,
    ProgressHistoryEntry,
)


STATUS_MAP: dict[ConceptStatus, tuple[str, str]] = {
    "correct": ("green", "Evidence so far"),
    "incorrect": ("red", "Gap confirmed"),
    "suspected": ("amber", "Suspected gap"),
    "unchecked": ("grey", "Not checked"),
}


def make_concept_state(status: ConceptStatus) -> ConceptStateSchema:
    colour, label = STATUS_MAP[status]
    return ConceptStateSchema(status=status, colour=colour, label=label)  # type: ignore[arg-type]


def init_concept_states(graph: GraphSchema) -> dict[str, ConceptStateSchema]:
    return {concept.id: make_concept_state("unchecked") for concept in graph.concepts}


def clone_states(
    states: dict[str, ConceptStateSchema],
) -> dict[str, ConceptStateSchema]:
    return {cid: st.model_copy() for cid, st in states.items()}


def apply_diagnosis(
    states: dict[str, ConceptStateSchema],
    diagnosis: DiagnosisSchema,
) -> dict[str, ConceptStateSchema]:
    updated = clone_states(states)
    if diagnosis.error_type in {"no_error", "unsure"}:
        return updated
    cid = diagnosis.suspected_concept_id
    if cid in updated and updated[cid].status == "unchecked":
        updated[cid] = make_concept_state("suspected")
    return updated


def _concept_name_map(graph: GraphSchema) -> dict[str, str]:
    return {c.id: c.name for c in graph.concepts}


def get_requires_prerequisites(
    graph: GraphSchema,
    concept_id: str,
    *,
    transitive: bool = True,
) -> list[str]:
    """Return concept IDs that `concept_id` requires (direct or transitive)."""
    direct_prereqs: dict[str, list[str]] = {c.id: [] for c in graph.concepts}
    for link in graph.links:
        if link.type == "requires" and link.to in direct_prereqs:
            direct_prereqs[link.to].append(link.from_id)

    if not transitive:
        return list(direct_prereqs.get(concept_id, []))

    visited: set[str] = set()
    ordered: list[str] = []
    queue = deque(direct_prereqs.get(concept_id, []))
    while queue:
        prereq = queue.popleft()
        if prereq in visited:
            continue
        visited.add(prereq)
        ordered.append(prereq)
        for parent in direct_prereqs.get(prereq, []):
            if parent not in visited:
                queue.append(parent)
    return ordered


def get_requires_dependents(
    graph: GraphSchema,
    concept_id: str,
    *,
    transitive: bool = False,
) -> list[str]:
    """Return concept IDs that require `concept_id`."""
    direct_deps: dict[str, list[str]] = {c.id: [] for c in graph.concepts}
    for link in graph.links:
        if link.type == "requires" and link.from_id in direct_deps:
            direct_deps[link.from_id].append(link.to)

    if not transitive:
        return list(direct_deps.get(concept_id, []))

    visited: set[str] = set()
    ordered: list[str] = []
    queue = deque(direct_deps.get(concept_id, []))
    while queue:
        dep = queue.popleft()
        if dep in visited:
            continue
        visited.add(dep)
        ordered.append(dep)
        for nxt in direct_deps.get(dep, []):
            if nxt not in visited:
                queue.append(nxt)
    return ordered


def topological_order(graph: GraphSchema) -> list[str]:
    """Deterministic topological ordering over 'requires' links."""
    concept_index = {c.id: idx for idx, c in enumerate(graph.concepts)}
    adjacency: dict[str, list[str]] = {c.id: [] for c in graph.concepts}
    in_degree: dict[str, int] = {c.id: 0 for c in graph.concepts}

    for link in graph.links:
        if link.type == "requires" and link.from_id in adjacency and link.to in in_degree:
            adjacency[link.from_id].append(link.to)
            in_degree[link.to] += 1

    ready = sorted(
        (cid for cid, deg in in_degree.items() if deg == 0),
        key=lambda cid: concept_index[cid],
    )
    order: list[str] = []
    while ready:
        node = ready.pop(0)
        order.append(node)
        for nxt in adjacency[node]:
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                ready.append(nxt)
                ready.sort(key=lambda cid: concept_index[cid])

    # Fallback append any remaining nodes (should not happen on validated DAGs)
    for c in graph.concepts:
        if c.id not in order:
            order.append(c.id)
    return order


def select_check_concepts(
    graph: GraphSchema,
    suspected_concept_id: str,
    *,
    max_count: int = 3,
) -> list[str]:
    """Select 1..max_count concepts covering suspected_concept_id and its requires prerequisites."""
    valid_ids = {c.id for c in graph.concepts}
    if suspected_concept_id not in valid_ids:
        suspected_concept_id = graph.target

    # BFS backwards along 'requires' gives direct prerequisites before deeper ones
    prereqs = get_requires_prerequisites(graph, suspected_concept_id, transitive=True)
    chosen = [suspected_concept_id]
    for prereq in prereqs:
        if len(chosen) >= max_count:
            break
        if prereq not in chosen:
            chosen.append(prereq)

    # Order from earliest prerequisite to suspected concept using topological order
    topo_rank = {cid: idx for idx, cid in enumerate(topological_order(graph))}
    chosen.sort(key=lambda cid: topo_rank.get(cid, 0))
    return chosen


def grade_check_answers(
    check_questions: list[CheckQuestionInternalSchema],
    answers: list[CheckAnswerItem],
    states: dict[str, ConceptStateSchema],
) -> tuple[list[CheckResultItem], dict[str, ConceptStateSchema]]:
    """Mark MCQ check questions on the server and update concept states."""
    question_map = {q.id: q for q in check_questions}
    updated = clone_states(states)
    results: list[CheckResultItem] = []

    for answer in answers:
        question = question_map.get(answer.question_id)
        if question is None:
            continue
        selected = answer.selected_option_id.strip().lower()
        correct = question.correct_option_id.strip().lower()
        is_correct = selected == correct

        results.append(
            CheckResultItem(
                question_id=question.id,
                concept_id=question.concept_id,
                selected_option_id=answer.selected_option_id,
                correct_option_id=question.correct_option_id,
                is_correct=is_correct,
                explanation=question.explanation,
            )
        )

        if question.concept_id in updated:
            if not is_correct:
                updated[question.concept_id] = make_concept_state("incorrect")
            elif updated[question.concept_id].status != "incorrect":
                updated[question.concept_id] = make_concept_state("correct")

    return results, updated


def find_root_gap(
    graph: GraphSchema,
    states: dict[str, ConceptStateSchema],
    suspected_concept_id: str,
) -> tuple[str, str, bool]:
    """
    Deterministic Root Gap Rule (BRD Section 6):
    Find the failed (incorrect) concept that has no failed prerequisites along
    transitive 'requires' links. If no concept failed, fall back to
    suspected_concept_id and mark treated_as_slip=True.
    """
    names = _concept_name_map(graph)
    valid_ids = set(names.keys())
    fallback_id = suspected_concept_id if suspected_concept_id in valid_ids else graph.target

    failed = {cid for cid, st in states.items() if st.status == "incorrect" and cid in valid_ids}
    if not failed:
        fallback_name = names.get(fallback_id, fallback_id)
        reason = (
            f"All check questions were answered correctly, so the original mistake may be a slip. "
            f"We can still briefly review '{fallback_name}' or move straight to a practice question."
        )
        return fallback_id, reason, True

    root_candidates: list[str] = []
    for cid in failed:
        prereqs = set(get_requires_prerequisites(graph, cid, transitive=True))
        if prereqs.isdisjoint(failed):
            root_candidates.append(cid)

    if not root_candidates:
        root_candidates = list(failed)

    topo_rank = {cid: idx for idx, cid in enumerate(topological_order(graph))}
    suspected_ancestors = set(get_requires_prerequisites(graph, fallback_id, transitive=True))
    suspected_ancestors.add(fallback_id)

    # Prefer a root candidate that is on the prerequisite chain of suspected_concept_id,
    # then pick the earliest in topological order.
    root_candidates.sort(
        key=lambda cid: (0 if cid in suspected_ancestors else 1, topo_rank.get(cid, 0))
    )
    chosen = root_candidates[0]
    chosen_name = names.get(chosen, chosen)

    other_failed_dependents = [
        names.get(dep, dep)
        for dep in get_requires_dependents(graph, chosen, transitive=True)
        if dep in failed
    ]
    if other_failed_dependents:
        deps_text = ", ".join(other_failed_dependents)
        reason = (
            f"'{chosen_name}' is the earliest confirmed gap with no failed prerequisites, "
            f"and it is required before {deps_text}."
        )
    else:
        reason = (
            f"'{chosen_name}' was missed on the check and has no failed prerequisites, "
            f"making it the root gap to fix first."
        )
    return chosen, reason, False


def choose_next_concept(
    graph: GraphSchema,
    states: dict[str, ConceptStateSchema],
    completed_concept_id: str,
    *,
    passed: bool,
) -> tuple[Optional[str], Optional[str], str]:
    """
    Deterministic Next Concept Rule (BRD Section 4 & 7):
    - If re-test failed, stay on the same concept.
    - If re-test passed, pick the next unfinished concept whose 'requires'
      prerequisites are all satisfied ('correct'), preferring a direct dependent
      leading toward graph.target, or graph.target itself if ready.
    """
    names = _concept_name_map(graph)
    completed_name = names.get(completed_concept_id, completed_concept_id)

    if not passed:
        return (
            completed_concept_id,
            completed_name,
            f"Let's keep practicing '{completed_name}' before moving to concepts that depend on it.",
        )

    topo = topological_order(graph)
    topo_rank = {cid: idx for idx, cid in enumerate(topo)}
    target_chain = set(get_requires_prerequisites(graph, graph.target, transitive=True))
    target_chain.add(graph.target)
    direct_dependents = set(get_requires_dependents(graph, completed_concept_id, transitive=False))

    def prereqs_satisfied(cid: str) -> bool:
        prereqs = get_requires_prerequisites(graph, cid, transitive=False)
        return all(states.get(p) is not None and states[p].status == "correct" for p in prereqs)

    unfinished = [
        cid
        for cid in topo
        if cid in states and states[cid].status != "correct"
    ]
    ready = [cid for cid in unfinished if prereqs_satisfied(cid)]

    if ready:
        status_priority = {"incorrect": 0, "suspected": 1, "unchecked": 2, "correct": 3}

        def sort_key(cid: str) -> tuple[int, int, int, int]:
            is_direct_dep_toward_target = 0 if (cid in direct_dependents and cid in target_chain) else 1
            is_direct_dep = 0 if cid in direct_dependents else 1
            is_in_target_chain = 0 if cid in target_chain else 1
            return (
                is_direct_dep_toward_target,
                is_direct_dep,
                is_in_target_chain,
                status_priority.get(states[cid].status, 2) * 100 + topo_rank.get(cid, 0),
            )

        ready.sort(key=sort_key)
        nxt = ready[0]
        nxt_name = names.get(nxt, nxt)
        if nxt in direct_dependents:
            reason = (
                f"With positive evidence on '{completed_name}', all prerequisites for "
                f"'{nxt_name}' are now ready."
            )
        elif nxt == graph.target:
            reason = (
                f"All prerequisites are satisfied, so you are ready for the target concept '{nxt_name}'."
            )
        else:
            reason = f"'{nxt_name}' has all prerequisites satisfied and is the next concept in order."
        return nxt, nxt_name, reason

    if unfinished:
        # Pick the earliest unfinished concept in topological order (e.g. another branch)
        nxt = unfinished[0]
        nxt_name = names.get(nxt, nxt)
        return (
            nxt,
            nxt_name,
            f"Next up is '{nxt_name}', which helps complete the remaining prerequisites for this topic.",
        )

    return (
        None,
        None,
        "You have positive evidence across all concepts in this topic graph so far.",
    )


def compute_learning_progress(
    graph: GraphSchema,
    states: dict[str, ConceptStateSchema],
    *,
    taught_concept_ids: set[str],
    diagnosis: Optional[DiagnosisSchema],
    skip_lesson: bool,
    check_results: list[CheckResultItem],
    retest_outcomes: list[tuple[str, bool]],
    root_gap_concept_id: Optional[str],
    history: list[ProgressHistoryEntry],
    gemini_insight: Optional[str],
    gemini_next_advice: Optional[str],
    recommended_next: Optional[tuple[Optional[str], Optional[str], str]] = None,
) -> LearningProgressSchema:
    """
    Deterministic Learning Progress computation from server-verified evidence only.
    Zero invented percentages; starts at 0% on a fresh session.
    """
    names = _concept_name_map(graph)
    passed_retests = {cid for cid, ok in retest_outcomes if ok}
    latest_retest_failed: dict[str, bool] = {}
    for cid, ok in retest_outcomes:
        latest_retest_failed[cid] = not ok

    concept_progress: list[ConceptProgressItem] = []
    total_points = 0

    for concept in graph.concepts:
        cid = concept.id
        st = states.get(cid)
        status = st.status if st is not None else "unchecked"

        if status == "correct":
            m_status: MasteryStatus = "mastered"
            m_label = "Mastered (evidence so far)"
            points = 100
            note = "Passed re-test" if cid in passed_retests else "Answered check correctly"
        elif status == "incorrect" and latest_retest_failed.get(cid, False):
            m_status = "needs_review"
            m_label = "Needs review"
            points = 20
            note = "Missed re-test question"
        elif cid in taught_concept_ids:
            m_status = "learning"
            m_label = "Learning"
            points = 35
            note = "Lesson studied; ready for re-test"
        elif status == "suspected":
            m_status = "learning"
            m_label = "Learning"
            points = 25
            note = "Suspected gap from diagnosis"
        elif status == "incorrect":
            m_status = "needs_review"
            m_label = "Needs review"
            points = 20
            note = "Gap confirmed on check"
        else:
            m_status = "not_started"
            m_label = "Not started"
            points = 0
            note = "Not checked yet"

        total_points += points
        concept_progress.append(
            ConceptProgressItem(
                concept_id=cid,
                concept_name=concept.name,
                mastery_status=m_status,
                mastery_label=m_label,
                evidence_note=note,
            )
        )

    overall_percent = (
        round(total_points / len(graph.concepts)) if graph.concepts else 0
    )

    # Milestones derived honestly from actual session events
    m1_status: MilestoneStatus = "completed" if diagnosis is not None else "pending"
    m2_status: MilestoneStatus = (
        "completed" if (bool(check_results) or skip_lesson) else "pending"
    )

    any_retest_passed = any(ok for _, ok in retest_outcomes)
    any_check_failed = any(not item.is_correct for item in check_results)
    if any_retest_passed or skip_lesson:
        m3_status: MilestoneStatus = "completed"
    elif taught_concept_ids:
        m3_status = "improving"
    elif any_check_failed:
        m3_status = "needs_review"
    else:
        m3_status = "pending"

    if retest_outcomes:
        m4_status: MilestoneStatus = "completed" if retest_outcomes[-1][1] else "needs_review"
    else:
        m4_status = "pending"

    milestones = [
        MilestoneItem(id="initial_understanding", label="Initial understanding", status=m1_status),
        MilestoneItem(id="prerequisite_diagnosis", label="Prerequisite diagnosis", status=m2_status),
        MilestoneItem(id="concept_understanding", label="Concept understanding", status=m3_status),
        MilestoneItem(id="retest_performance", label="Retest performance", status=m4_status),
    ]

    if recommended_next is not None:
        rec_id, rec_name, rec_reason = recommended_next
    elif skip_lesson:
        rec_id = graph.target
        rec_name = names.get(graph.target, graph.target)
        rec_reason = "No error was detected; try a harder question on the target concept."
    elif root_gap_concept_id and root_gap_concept_id in states and states[root_gap_concept_id].status != "correct":
        rec_id = root_gap_concept_id
        rec_name = names.get(root_gap_concept_id, root_gap_concept_id)
        rec_reason = f"Focus on '{rec_name}', the confirmed root gap with no failed prerequisites."
    elif diagnosis is not None and diagnosis.suspected_concept_id in names:
        rec_id = diagnosis.suspected_concept_id
        rec_name = names.get(rec_id, rec_id)
        rec_reason = f"Complete the short checks to confirm whether '{rec_name}' is the root gap."
    else:
        rec_id = graph.target
        rec_name = names.get(graph.target, graph.target)
        rec_reason = f"Submit an answer or question to diagnose your understanding of '{rec_name}'."

    return LearningProgressSchema(
        overall_percent=overall_percent,
        milestones=milestones,
        concept_progress=concept_progress,
        history=[entry.model_copy() for entry in history],
        gemini_insight=gemini_insight,
        gemini_next_advice=gemini_next_advice,
        recommended_next_concept_id=rec_id,
        recommended_next_concept_name=rec_name,
        recommended_next_reason=rec_reason,
    )
