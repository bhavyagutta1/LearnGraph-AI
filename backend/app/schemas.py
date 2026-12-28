from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


ErrorType = Literal[
    "concept_gap",
    "missing_prerequisite",
    "logic_error",
    "syntax_error",
    "calculation_slip",
    "incomplete_answer",
    "no_error",
    "unsure",
]

ConfidenceLevel = Literal["low", "medium", "high"]
DifficultyLevel = Literal["foundational", "standard", "harder"]
LinkType = Literal["requires", "part_of"]
GraphSource = Literal["reviewed", "ai-generated"]
ConceptStatus = Literal["correct", "incorrect", "suspected", "unchecked"]
ConceptColour = Literal["green", "red", "amber", "grey"]
ConceptLabel = Literal[
    "Evidence so far",
    "Gap confirmed",
    "Suspected gap",
    "Not checked",
]
PrerequisiteStatus = Literal["mastered", "needs_review"]
MasteryStatus = Literal["not_started", "learning", "needs_review", "mastered"]
MilestoneStatus = Literal["pending", "improving", "needs_review", "completed"]


class ErrorEnvelope(BaseModel):
    detail: str
    code: str
    retryable: bool = False


class ConceptSchema(BaseModel):
    id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)


class LinkSchema(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    from_id: str = Field(..., alias="from", min_length=1)
    to: str = Field(..., min_length=1)
    type: LinkType


class MistakeSchema(BaseModel):
    id: str = Field(..., min_length=1)
    concept_id: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)


class GraphSchema(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    subject_id: str = Field(..., min_length=1)
    topic: str = Field(..., min_length=1)
    source: GraphSource
    target: str = Field(..., min_length=1)
    concepts: list[ConceptSchema]
    links: list[LinkSchema]
    mistakes: list[MistakeSchema]


class ConceptStateSchema(BaseModel):
    status: ConceptStatus
    colour: ConceptColour
    label: ConceptLabel


class DiagnosisSchema(BaseModel):
    error_type: ErrorType
    summary: str = Field(..., min_length=1)
    evidence: str = Field(..., min_length=1)
    suspected_concept_id: str = Field(..., min_length=1)
    confidence: ConfidenceLevel
    learning_insight: Optional[str] = Field(default=None, exclude=True)
    next_advice: Optional[str] = Field(default=None, exclude=True)


class OptionSchema(BaseModel):
    id: str = Field(..., min_length=1)
    text: str = Field(..., min_length=1)


class CheckQuestionPublicSchema(BaseModel):
    id: str = Field(..., min_length=1)
    concept_id: str = Field(..., min_length=1)
    prompt: str = Field(..., min_length=1)
    options: list[OptionSchema] = Field(..., min_length=2)


class CheckQuestionInternalSchema(CheckQuestionPublicSchema):
    correct_option_id: str = Field(..., min_length=1)
    explanation: str = Field(..., min_length=1)

    def to_public(self) -> CheckQuestionPublicSchema:
        return CheckQuestionPublicSchema(
            id=self.id,
            concept_id=self.concept_id,
            prompt=self.prompt,
            options=self.options,
        )


class LessonSchema(BaseModel):
    concept_id: str = Field(..., min_length=1)
    concept_name: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    explanation: str = Field(..., min_length=1)
    example: str = Field(..., min_length=1)
    checkpoint_prompt: str = Field(..., min_length=1)
    learning_insight: Optional[str] = Field(default=None, exclude=True)
    next_advice: Optional[str] = Field(default=None, exclude=True)


class QuestionPublicSchema(BaseModel):
    id: str = Field(..., min_length=1)
    concept_id: str = Field(..., min_length=1)
    question_type: Literal["mcq", "written"]
    prompt: str = Field(..., min_length=1)
    options: list[OptionSchema] = Field(default_factory=list)
    difficulty: DifficultyLevel = "standard"


class QuestionInternalSchema(QuestionPublicSchema):
    correct_option_id: Optional[str] = None
    marking_guide: str = ""
    explanation: str = ""

    def to_public(self) -> QuestionPublicSchema:
        return QuestionPublicSchema(
            id=self.id,
            concept_id=self.concept_id,
            question_type=self.question_type,
            prompt=self.prompt,
            options=self.options,
            difficulty=self.difficulty,
        )


class MilestoneItem(BaseModel):
    id: str = Field(..., min_length=1)
    label: str = Field(..., min_length=1)
    status: MilestoneStatus


class ConceptProgressItem(BaseModel):
    concept_id: str = Field(..., min_length=1)
    concept_name: str = Field(..., min_length=1)
    mastery_status: MasteryStatus
    mastery_label: str = Field(..., min_length=1)
    evidence_note: str = Field(..., min_length=1)


class ProgressHistoryEntry(BaseModel):
    step: str = Field(..., min_length=1)
    label: str = Field(..., min_length=1)
    overall_percent: int = Field(..., ge=0, le=100)
    delta_percent: int
    outcome: str = Field(..., min_length=1)


class LearningProgressSchema(BaseModel):
    overall_percent: int = Field(..., ge=0, le=100)
    milestones: list[MilestoneItem]
    concept_progress: list[ConceptProgressItem]
    history: list[ProgressHistoryEntry] = Field(default_factory=list)
    gemini_insight: Optional[str] = None
    gemini_next_advice: Optional[str] = None
    recommended_next_concept_id: Optional[str] = None
    recommended_next_concept_name: Optional[str] = None
    recommended_next_reason: str = ""


# --- Catalog & Health ---


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    model: str
    gemini_configured: bool


class CatalogSubjectSchema(BaseModel):
    domain: str
    domain_name: str
    subject_id: str
    subject: str
    accepts_code: bool
    topics: list[str]


class CatalogDomainSchema(BaseModel):
    id: str
    name: str
    subjects: list[CatalogSubjectSchema]


class CatalogResponse(BaseModel):
    domains: list[CatalogDomainSchema]


# --- API Requests & Responses ---


class SessionCreateRequest(BaseModel):
    subject_id: str = Field(..., min_length=1)
    topic: str = Field(..., min_length=1)
    saved_graph: Optional[GraphSchema] = None


class SessionCreateResponse(BaseModel):
    session_id: str
    subject_id: str
    subject: str
    accepts_code: bool
    topic: str
    graph: GraphSchema
    concept_states: dict[str, ConceptStateSchema]
    progress: LearningProgressSchema
    calls_used: int
    calls_limit: int


class DiagnoseRequest(BaseModel):
    session_id: str = Field(..., min_length=1)
    student_input: str = Field(..., min_length=1)
    input_mode: Literal["text", "code"] = "text"


class DiagnoseResponse(BaseModel):
    session_id: str
    diagnosis: DiagnosisSchema
    skip_lesson: bool
    check_questions: list[CheckQuestionPublicSchema]
    concept_states: dict[str, ConceptStateSchema]
    progress: LearningProgressSchema
    calls_used: int
    calls_limit: int


class CheckAnswerItem(BaseModel):
    question_id: str = Field(..., min_length=1)
    selected_option_id: str = Field(..., min_length=1)


class CheckRequest(BaseModel):
    session_id: str = Field(..., min_length=1)
    answers: list[CheckAnswerItem] = Field(..., min_length=1)


class CheckResultItem(BaseModel):
    question_id: str
    concept_id: str
    selected_option_id: str
    correct_option_id: str
    is_correct: bool
    explanation: str


class CheckResponse(BaseModel):
    session_id: str
    results: list[CheckResultItem]
    root_gap_concept_id: str
    root_gap_reason: str
    treated_as_slip: bool
    concept_states: dict[str, ConceptStateSchema]
    progress: LearningProgressSchema


class TeachRequest(BaseModel):
    session_id: str = Field(..., min_length=1)
    concept_id: Optional[str] = None


class TeachResponse(BaseModel):
    session_id: str
    lesson: LessonSchema
    progress: LearningProgressSchema
    calls_used: int
    calls_limit: int


class QuestionRequest(BaseModel):
    session_id: str = Field(..., min_length=1)
    concept_id: Optional[str] = None
    difficulty: Optional[DifficultyLevel] = None


class QuestionResponse(BaseModel):
    session_id: str
    question: QuestionPublicSchema
    verified: bool
    calls_used: int
    calls_limit: int


class EvaluateRequest(BaseModel):
    session_id: str = Field(..., min_length=1)
    question_id: str = Field(..., min_length=1)
    selected_option_id: Optional[str] = None
    written_answer: Optional[str] = None


class FinalEvaluationSchema(BaseModel):
    overall_assessment: str = Field(..., min_length=1)
    understood_correctly: list[str] = Field(default_factory=list)
    remaining_gaps: list[str] = Field(default_factory=list)
    prerequisite_status: PrerequisiteStatus
    prerequisite_status_label: str = Field(..., min_length=1)
    study_tip: str = Field(..., min_length=1)


class EvaluateResponse(BaseModel):
    session_id: str
    question_id: str
    concept_id: str
    concept_name: str
    is_correct: bool
    score_percent: int = Field(..., ge=0, le=100)
    checks_correct: int = Field(..., ge=0)
    checks_total: int = Field(..., ge=0)
    feedback: str
    correct_answer: str
    ai_evaluation: FinalEvaluationSchema
    concept_states: dict[str, ConceptStateSchema]
    next_concept_id: Optional[str] = None
    next_concept_name: Optional[str] = None
    next_step_reason: str
    progress: LearningProgressSchema
    calls_used: int
    calls_limit: int
