from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

from backend.app.graph_validator import assert_valid_graph
from backend.app.schemas import (
    CatalogDomainSchema,
    CatalogResponse,
    CatalogSubjectSchema,
    GraphSchema,
)


class CatalogStore:
    """Loads subject catalog and dynamically discovers pre-saved graphs from backend/data/."""

    def __init__(self, data_dir: Path) -> None:
        self._data_dir = data_dir
        self._subjects: list[CatalogSubjectSchema] = []
        self._subjects_by_id: dict[str, CatalogSubjectSchema] = {}
        self._graphs_by_key: dict[tuple[str, str], GraphSchema] = {}
        self.reload()

    def reload(self) -> None:
        catalog_path = self._data_dir / "catalog.json"
        raw_catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
        self._subjects = [CatalogSubjectSchema.model_validate(item) for item in raw_catalog]
        self._subjects_by_id = {subj.subject_id: subj for subj in self._subjects}

        self._graphs_by_key = {}
        graphs_dir = self._data_dir / "graphs"
        if graphs_dir.is_dir():
            for graph_file in sorted(graphs_dir.glob("*.json")):
                raw_graph = json.loads(graph_file.read_text(encoding="utf-8"))
                graph = assert_valid_graph(GraphSchema.model_validate(raw_graph))
                key = (graph.subject_id.strip().lower(), graph.topic.strip().lower())
                self._graphs_by_key[key] = graph

    def get_catalog(self) -> CatalogResponse:
        domains_map: dict[str, CatalogDomainSchema] = {}
        domain_order: list[str] = []

        for subject in self._subjects:
            if subject.domain not in domains_map:
                domain_order.append(subject.domain)
                domains_map[subject.domain] = CatalogDomainSchema(
                    id=subject.domain,
                    name=subject.domain_name,
                    subjects=[],
                )
            domains_map[subject.domain].subjects.append(subject)

        return CatalogResponse(domains=[domains_map[d] for d in domain_order])

    def get_subject(self, subject_id: str) -> Optional[CatalogSubjectSchema]:
        return self._subjects_by_id.get(subject_id.strip())

    def find_saved_graph(self, subject_id: str, topic: str) -> Optional[GraphSchema]:
        key = (subject_id.strip().lower(), topic.strip().lower())
        graph = self._graphs_by_key.get(key)
        return graph.model_copy(deep=True) if graph is not None else None
