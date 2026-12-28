from __future__ import annotations

import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional

from backend.app.schemas import (
    CheckQuestionInternalSchema,
    CheckResultItem,
    ConceptStateSchema,
    DiagnosisSchema,
    GraphSchema,
    LessonSchema,
    ProgressHistoryEntry,
    QuestionInternalSchema,
)


class SessionNotFoundError(KeyError):
    pass


class RateLimitError(RuntimeError):
    def __init__(self, detail: str, code: str) -> None:
        self.detail = detail
        self.code = code
        super().__init__(detail)


@dataclass
class SessionRecord:
    session_id: str
    subject_id: str
    subject: str
    accepts_code: bool
    topic: str
    graph: GraphSchema
    concept_states: dict[str, ConceptStateSchema]
    calls_used: int = 0
    last_student_input: str = ""
    last_input_mode: str = "text"
    diagnosis: Optional[DiagnosisSchema] = None
    skip_lesson: bool = False
    check_questions: list[CheckQuestionInternalSchema] = field(default_factory=list)
    check_results: list[CheckResultItem] = field(default_factory=list)
    root_gap_concept_id: Optional[str] = None
    treated_as_slip: bool = False
    lesson: Optional[LessonSchema] = None
    questions: dict[str, QuestionInternalSchema] = field(default_factory=dict)
    taught_concept_ids: set[str] = field(default_factory=set)
    retest_outcomes: list[tuple[str, bool]] = field(default_factory=list)
    progress_history: list[ProgressHistoryEntry] = field(default_factory=list)
    last_overall_percent: int = 0
    gemini_insight: Optional[str] = None
    gemini_next_advice: Optional[str] = None


class SessionStore:
    """In-memory temporary session store with per-session and UTC-daily Gemini call caps."""

    def __init__(self, max_calls_per_session: int, max_calls_per_day: int) -> None:
        self._lock = threading.Lock()
        self._sessions: dict[str, SessionRecord] = {}
        self._max_calls_per_session = max_calls_per_session
        self._max_calls_per_day = max_calls_per_day
        self._daily_date = self._today_utc()
        self._daily_calls = 0

    @staticmethod
    def _today_utc() -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")

    def _roll_day_if_needed(self) -> None:
        today = self._today_utc()
        if today != self._daily_date:
            self._daily_date = today
            self._daily_calls = 0

    @property
    def max_calls_per_session(self) -> int:
        return self._max_calls_per_session

    @property
    def max_calls_per_day(self) -> int:
        return self._max_calls_per_day

    def create_session(
        self,
        *,
        subject_id: str,
        subject: str,
        accepts_code: bool,
        topic: str,
        graph: GraphSchema,
        concept_states: dict[str, ConceptStateSchema],
        initial_calls: int = 0,
    ) -> SessionRecord:
        session_id = str(uuid.uuid4())
        record = SessionRecord(
            session_id=session_id,
            subject_id=subject_id,
            subject=subject,
            accepts_code=accepts_code,
            topic=topic,
            graph=graph,
            concept_states=concept_states,
            calls_used=initial_calls,
        )
        with self._lock:
            self._sessions[session_id] = record
        return record

    def get_session(self, session_id: str) -> SessionRecord:
        with self._lock:
            record = self._sessions.get(session_id)
        if record is None:
            raise SessionNotFoundError(f"Session '{session_id}' was not found or has expired.")
        return record

    def check_budget(self, session_id: Optional[str] = None, needed: int = 1) -> None:
        with self._lock:
            self._roll_day_if_needed()
            if self._daily_calls + needed > self._max_calls_per_day:
                raise RateLimitError(
                    "The daily AI call limit for this app has been reached. Please try again tomorrow.",
                    code="DAILY_LIMIT_REACHED",
                )
            if session_id is not None:
                record = self._sessions.get(session_id)
                if record is None:
                    raise SessionNotFoundError(
                        f"Session '{session_id}' was not found or has expired."
                    )
                if record.calls_used + needed > self._max_calls_per_session:
                    raise RateLimitError(
                        "This session has reached its AI call limit. Start a new session to continue.",
                        code="SESSION_LIMIT_REACHED",
                    )

    def record_calls(self, count: int, session_id: Optional[str] = None) -> None:
        if count <= 0:
            return
        with self._lock:
            self._roll_day_if_needed()
            self._daily_calls += count
            if session_id is not None and session_id in self._sessions:
                self._sessions[session_id].calls_used += count
