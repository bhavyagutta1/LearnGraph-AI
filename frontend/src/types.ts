export type GraphSource = 'reviewed' | 'ai-generated';
export type LinkType = 'requires' | 'part_of';
export type ConceptStatus = 'correct' | 'incorrect' | 'suspected' | 'unchecked';
export type ConceptColour = 'green' | 'red' | 'amber' | 'grey';
export type InputMode = 'text' | 'code';
export type ConfidenceLevel = 'low' | 'medium' | 'high';
export type QuestionType = 'mcq' | 'written';
export type DifficultyLevel = 'foundational' | 'standard' | 'harder';
export type PrerequisiteStatus = 'mastered' | 'needs_review';
export type MasteryStatus = 'not_started' | 'learning' | 'needs_review' | 'mastered';
export type MilestoneStatus = 'pending' | 'improving' | 'needs_review' | 'completed';

export type ErrorType =
  | 'concept_gap'
  | 'missing_prerequisite'
  | 'logic_error'
  | 'syntax_error'
  | 'calculation_slip'
  | 'incomplete_answer'
  | 'no_error'
  | 'unsure';

export type JourneyStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface ErrorEnvelope {
  detail: string;
  code: string;
  retryable: boolean;
}

export interface HealthResponse {
  status: string;
  model: string;
  gemini_configured: boolean;
}

export interface SubjectEntry {
  domain: string;
  domain_name: string;
  subject_id: string;
  subject: string;
  accepts_code: boolean;
  topics: string[];
}

export interface DomainGroup {
  id: string;
  name: string;
  subjects: SubjectEntry[];
}

export interface CatalogResponse {
  domains: DomainGroup[];
}

export interface ConceptNode {
  id: string;
  name: string;
  description: string;
}

export interface GraphLink {
  from: string;
  to: string;
  type: LinkType;
}

export interface CommonMistake {
  id: string;
  concept_id: string;
  description: string;
}

export interface GraphSchema {
  subject_id: string;
  topic: string;
  source: GraphSource;
  target: string;
  concepts: ConceptNode[];
  links: GraphLink[];
  mistakes: CommonMistake[];
}

export interface ConceptState {
  status: ConceptStatus;
  colour: ConceptColour;
  label: string;
}

export type ConceptStatesMap = Record<string, ConceptState>;

export interface DiagnosisSchema {
  error_type: ErrorType;
  summary: string;
  evidence: string;
  suspected_concept_id: string | null;
  confidence: ConfidenceLevel;
}

export interface QuestionOption {
  id: string;
  text: string;
}

export interface PublicCheckQuestion {
  id: string;
  concept_id: string;
  prompt: string;
  options: QuestionOption[];
}

export interface CheckAnswerSubmission {
  question_id: string;
  selected_option_id: string;
}

export interface CheckResultItem {
  question_id: string;
  concept_id: string;
  selected_option_id: string;
  correct_option_id: string;
  is_correct: boolean;
  explanation: string;
}

export interface LessonSchema {
  concept_id: string;
  concept_name: string;
  title: string;
  explanation: string;
  example: string;
  checkpoint_prompt: string;
}

export interface QuestionPublicSchema {
  id: string;
  concept_id: string;
  question_type: QuestionType;
  prompt: string;
  options: QuestionOption[];
  difficulty: DifficultyLevel;
}

export interface FinalEvaluationSchema {
  overall_assessment: string;
  understood_correctly: string[];
  remaining_gaps: string[];
  prerequisite_status: PrerequisiteStatus;
  prerequisite_status_label: string;
  study_tip: string;
}

export interface MilestoneItem {
  id: string;
  label: string;
  status: MilestoneStatus;
}

export interface ConceptProgressItem {
  concept_id: string;
  concept_name: string;
  mastery_status: MasteryStatus;
  mastery_label: string;
  evidence_note: string;
}

export interface ProgressHistoryEntry {
  step: string;
  label: string;
  overall_percent: number;
  delta_percent: number;
  outcome: string;
}

export interface LearningProgressSchema {
  overall_percent: number;
  milestones: MilestoneItem[];
  concept_progress: ConceptProgressItem[];
  history: ProgressHistoryEntry[];
  gemini_insight: string | null;
  gemini_next_advice: string | null;
  recommended_next_concept_id: string | null;
  recommended_next_concept_name: string | null;
  recommended_next_reason: string;
}

export interface SavedGraphEntry {
  id: string;
  subject_id: string;
  subject: string;
  topic: string;
  accepts_code: boolean;
  graph: GraphSchema;
  concept_states: ConceptStatesMap;
  overall_percent: number;
  saved_at: string;
  last_viewed_at: string;
}

/* Request & Response contracts */

export interface StartSessionRequest {
  subject_id: string;
  topic: string;
  saved_graph?: GraphSchema;
}

export interface StartSessionResponse {
  session_id: string;
  subject_id: string;
  subject: string;
  accepts_code: boolean;
  topic: string;
  graph: GraphSchema;
  concept_states: ConceptStatesMap;
  calls_used: number;
  calls_limit: number;
  progress?: LearningProgressSchema;
}

export interface DiagnoseRequest {
  session_id: string;
  student_input: string;
  input_mode: InputMode;
}

export interface DiagnoseResponse {
  session_id: string;
  diagnosis: DiagnosisSchema;
  skip_lesson: boolean;
  check_questions: PublicCheckQuestion[];
  concept_states: ConceptStatesMap;
  calls_used: number;
  calls_limit: number;
  progress?: LearningProgressSchema;
}

export interface CheckRequest {
  session_id: string;
  answers: CheckAnswerSubmission[];
}

export interface CheckResponse {
  session_id: string;
  results: CheckResultItem[];
  root_gap_concept_id: string | null;
  root_gap_reason: string;
  treated_as_slip: boolean;
  concept_states: ConceptStatesMap;
  progress?: LearningProgressSchema;
}

export interface TeachRequest {
  session_id: string;
  concept_id?: string;
}

export interface TeachResponse {
  session_id: string;
  lesson: LessonSchema;
  calls_used: number;
  calls_limit: number;
  progress?: LearningProgressSchema;
}

export interface QuestionRequest {
  session_id: string;
  concept_id?: string;
  difficulty?: DifficultyLevel;
}

export interface QuestionResponse {
  session_id: string;
  question: QuestionPublicSchema;
  verified: boolean;
  calls_used: number;
  calls_limit: number;
}

export interface EvaluateRequest {
  session_id: string;
  question_id: string;
  selected_option_id?: string | null;
  written_answer?: string | null;
}

export interface EvaluateResponse {
  session_id: string;
  question_id: string;
  concept_id: string;
  concept_name: string;
  is_correct: boolean;
  score_percent: number;
  checks_correct: number;
  checks_total: number;
  feedback: string;
  correct_answer: string;
  ai_evaluation: FinalEvaluationSchema;
  concept_states: ConceptStatesMap;
  next_concept_id: string | null;
  next_concept_name: string | null;
  next_step_reason: string;
  calls_used: number;
  calls_limit: number;
  progress?: LearningProgressSchema;
}
