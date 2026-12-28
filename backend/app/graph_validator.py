from __future__ import annotations

from collections import deque

from backend.app.schemas import GraphSchema


MIN_CONCEPTS = 5
MAX_CONCEPTS = 10
MIN_MISTAKES = 3
VALID_LINK_TYPES = {"requires", "part_of"}


class GraphValidationError(ValueError):
    def __init__(self, errors: list[str]) -> None:
        self.errors = errors
        super().__init__("; ".join(errors))


def validate_graph(graph: GraphSchema) -> list[str]:
    errors: list[str] = []

    if not graph.subject_id.strip():
        errors.append("Graph subject_id must be non-empty.")
    if not graph.topic.strip():
        errors.append("Graph topic must be non-empty.")

    concept_count = len(graph.concepts)
    if concept_count < MIN_CONCEPTS or concept_count > MAX_CONCEPTS:
        errors.append(
            f"Graph must have between {MIN_CONCEPTS} and {MAX_CONCEPTS} concepts (got {concept_count})."
        )

    concept_ids: set[str] = set()
    for concept in graph.concepts:
        cid = concept.id.strip()
        if not cid:
            errors.append("Concept id must be non-empty.")
            continue
        if cid in concept_ids:
            errors.append(f"Duplicate concept id '{cid}'.")
        concept_ids.add(cid)

        if not concept.name.strip():
            errors.append(f"Concept '{cid}' must have a non-empty name.")
        desc = concept.description.strip()
        if not desc:
            errors.append(f"Concept '{cid}' must have a non-empty one-line description.")
        elif "\n" in desc or "\r" in desc:
            errors.append(f"Concept '{cid}' description must be a single line.")

    if graph.target not in concept_ids:
        errors.append(f"Graph target '{graph.target}' does not exist in concepts.")

    requires_count = 0
    seen_links: set[tuple[str, str, str]] = set()
    adjacency: dict[str, list[str]] = {cid: [] for cid in concept_ids}
    in_degree: dict[str, int] = {cid: 0 for cid in concept_ids}

    for link in graph.links:
        if link.type not in VALID_LINK_TYPES:
            errors.append(f"Invalid link type '{link.type}'.")
            continue
        if link.from_id not in concept_ids:
            errors.append(f"Link source '{link.from_id}' does not exist in concepts.")
            continue
        if link.to not in concept_ids:
            errors.append(f"Link target '{link.to}' does not exist in concepts.")
            continue
        if link.from_id == link.to:
            errors.append(f"Self-loop link on concept '{link.from_id}' is not allowed.")
            continue

        key = (link.from_id, link.to, link.type)
        if key in seen_links:
            errors.append(f"Duplicate link '{link.from_id}' -> '{link.to}' ({link.type}).")
            continue
        seen_links.add(key)

        if link.type == "requires":
            requires_count += 1
            adjacency[link.from_id].append(link.to)
            in_degree[link.to] += 1

    if requires_count < 1:
        errors.append("Graph must have at least one 'requires' link.")

    # Kahn's algorithm cycle detection on 'requires' links
    if concept_ids:
        queue = deque(cid for cid, deg in in_degree.items() if deg == 0)
        visited = 0
        while queue:
            node = queue.popleft()
            visited += 1
            for nxt in adjacency[node]:
                in_degree[nxt] -= 1
                if in_degree[nxt] == 0:
                    queue.append(nxt)
        if visited < len(concept_ids):
            errors.append("Graph contains a cycle in 'requires' links.")

    if len(graph.mistakes) < MIN_MISTAKES:
        errors.append(
            f"Graph must have at least {MIN_MISTAKES} mistakes (got {len(graph.mistakes)})."
        )

    mistake_ids: set[str] = set()
    for mistake in graph.mistakes:
        mid = mistake.id.strip()
        if not mid:
            errors.append("Mistake id must be non-empty.")
            continue
        if mid in mistake_ids:
            errors.append(f"Duplicate mistake id '{mid}'.")
        mistake_ids.add(mid)

        if not mistake.description.strip():
            errors.append(f"Mistake '{mid}' must have a non-empty description.")
        if mistake.concept_id not in concept_ids:
            errors.append(
                f"Mistake '{mid}' references unknown concept_id '{mistake.concept_id}'."
            )

    return errors


def assert_valid_graph(graph: GraphSchema) -> GraphSchema:
    errors = validate_graph(graph)
    if errors:
        raise GraphValidationError(errors)
    return graph
