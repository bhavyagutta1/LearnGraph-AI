import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  ChevronRight,
  Layers,
  Network,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {
  ApiError,
  diagnoseSubmission,
  evaluateAnswer,
  getCatalog,
  getHealth,
  requestLesson,
  requestQuestion,
  startSession,
  submitCheckAnswers,
} from './api/client';
import { DiagnosisPanel } from './components/DiagnosisPanel';
import { KnowledgeGraph } from './components/KnowledgeGraph';
import { LearningProgressStrip } from './components/LearningProgressStrip';
import { LessonPanel } from './components/LessonPanel';
import {
  ProgressReportDrawer,
  type DrawerHealthStatus,
} from './components/ProgressReportDrawer';
import {
  ProgressStepper,
  type LoadingBannerState,
} from './components/ProgressStepper';
import { ResultsScreen } from './components/ResultsScreen';
import { RetestPanel } from './components/RetestPanel';
import { SavedGraphsDrawer } from './components/SavedGraphsDrawer';
import { SubmissionForm } from './components/SubmissionForm';
import { TopicPicker } from './components/TopicPicker';
import type {
  CheckAnswerSubmission,
  CheckResponse,
  ConceptStatesMap,
  DiagnoseResponse,
  DifficultyLevel,
  DomainGroup,
  EvaluateResponse,
  GraphSchema,
  InputMode,
  JourneyStep,
  LearningProgressSchema,
  LessonSchema,
  QuestionPublicSchema,
  SavedGraphEntry,
} from './types';
import {
  deleteSavedGraph,
  loadSavedGraphs,
  upsertSavedGraph,
} from './utils/savedGraphs';

interface ErrorBannerState {
  message: string;
  code: string;
  retryable: boolean;
}

export default function App() {
  const [health, setHealth] = useState<DrawerHealthStatus>({ state: 'loading' });
  const [domains, setDomains] = useState<DomainGroup[]>([]);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(true);
  const [reportDrawerOpen, setReportDrawerOpen] = useState<boolean>(false);
  const [savedDrawerOpen, setSavedDrawerOpen] = useState<boolean>(false);
  const [savedGraphs, setSavedGraphs] = useState<SavedGraphEntry[]>(() =>
    loadSavedGraphs()
  );

  const [currentStep, setCurrentStep] = useState<JourneyStep>(1);
  const [maxReachedStep, setMaxReachedStep] = useState<JourneyStep>(1);

  // Active session state
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [subjectId, setSubjectId] = useState<string>('');
  const [subjectName, setSubjectName] = useState<string>('');
  const [topicName, setTopicName] = useState<string>('');
  const [acceptsCode, setAcceptsCode] = useState<boolean>(false);
  const [graph, setGraph] = useState<GraphSchema | null>(null);
  const [conceptStates, setConceptStates] = useState<ConceptStatesMap | null>(null);
  const [progress, setProgress] = useState<LearningProgressSchema | null>(null);
  const [callsUsed, setCallsUsed] = useState<number>(0);
  const [callsLimit, setCallsLimit] = useState<number>(20);

  // Journey artifacts
  const [lastStudentInput, setLastStudentInput] = useState<string>('');
  const [lastInputMode, setLastInputMode] = useState<InputMode>('text');
  const [diagnosisRes, setDiagnosisRes] = useState<DiagnoseResponse | null>(null);
  const [checkRes, setCheckRes] = useState<CheckResponse | null>(null);
  const [lesson, setLesson] = useState<LessonSchema | null>(null);
  const [retestQuestion, setRetestQuestion] = useState<QuestionPublicSchema | null>(
    null
  );
  const [retestVerified, setRetestVerified] = useState<boolean>(false);
  const [evaluationRes, setEvaluationRes] = useState<EvaluateResponse | null>(null);

  // Honest active request & error state
  const [loading, setLoading] = useState<LoadingBannerState>({
    active: false,
    label: '',
    usesGemini: false,
  });
  const [errorBanner, setErrorBanner] = useState<ErrorBannerState | null>(null);
  const retryActionRef = useRef<(() => void) | null>(null);

  const advanceTo = (step: JourneyStep) => {
    setCurrentStep(step);
    setMaxReachedStep((prev) => (step > prev ? step : prev));
  };

  const openReportDrawer = () => {
    setSavedDrawerOpen(false);
    setReportDrawerOpen(true);
  };

  const openSavedDrawer = () => {
    setReportDrawerOpen(false);
    setSavedDrawerOpen(true);
  };

  const handleApiError = (err: unknown, retryFn: () => void) => {
    retryActionRef.current = retryFn;
    if (err instanceof ApiError) {
      setErrorBanner({
        message: err.detail,
        code: err.code,
        retryable: err.retryable,
      });
    } else if (err instanceof Error) {
      setErrorBanner({
        message: err.message,
        code: 'UNKNOWN_ERROR',
        retryable: true,
      });
    } else {
      setErrorBanner({
        message: 'Something went wrong. Please try again.',
        code: 'UNKNOWN_ERROR',
        retryable: true,
      });
    }
  };

  const checkHealth = useCallback(async () => {
    try {
      const res = await getHealth();
      setHealth({
        state: 'online',
        geminiConfigured: res.gemini_configured,
        model: res.model,
      });
    } catch {
      setHealth({ state: 'offline' });
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setErrorBanner(null);
    try {
      const data = await getCatalog();
      setDomains(data.domains);
      retryActionRef.current = null;
    } catch (err) {
      handleApiError(err, () => {
        void loadCatalog();
      });
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
    void loadCatalog();
  }, [checkHealth, loadCatalog]);

  // Auto-save active session's knowledge graph & latest evidence to localStorage
  useEffect(() => {
    if (!sessionId || !subjectId || !subjectName || !topicName || !graph || !conceptStates) {
      return;
    }
    const updated = upsertSavedGraph({
      subject_id: subjectId,
      subject: subjectName,
      topic: topicName,
      accepts_code: acceptsCode,
      graph,
      concept_states: conceptStates,
      overall_percent: progress?.overall_percent ?? 0,
    });
    setSavedGraphs(updated);
  }, [
    sessionId,
    subjectId,
    subjectName,
    topicName,
    acceptsCode,
    graph,
    conceptStates,
    progress,
  ]);

  const resetToTopicPicker = () => {
    setSessionId(null);
    setSubjectId('');
    setSubjectName('');
    setTopicName('');
    setAcceptsCode(false);
    setGraph(null);
    setConceptStates(null);
    setProgress(null);
    setCallsUsed(0);
    setLastStudentInput('');
    setLastInputMode('text');
    setDiagnosisRes(null);
    setCheckRes(null);
    setLesson(null);
    setRetestQuestion(null);
    setRetestVerified(false);
    setEvaluationRes(null);
    setErrorBanner(null);
    retryActionRef.current = null;
    setCurrentStep(1);
    setMaxReachedStep(1);
  };

  // Step 1 -> Step 2: Start session (loads reviewed graph or generates with Gemini)
  const handleStartTopic = async (chosenSubjectId: string, topic: string) => {
    setErrorBanner(null);
    setLoading({
      active: true,
      label: `Gemini is preparing the concept graph for ${topic}...`,
      usesGemini: true,
    });
    try {
      const res = await startSession({ subject_id: chosenSubjectId, topic });
      setSessionId(res.session_id);
      setSubjectId(res.subject_id);
      setSubjectName(res.subject);
      setTopicName(res.topic);
      setAcceptsCode(res.accepts_code);
      setGraph(res.graph);
      setConceptStates(res.concept_states);
      setProgress(res.progress ?? null);
      setCallsUsed(res.calls_used);
      setCallsLimit(res.calls_limit);
      setLastStudentInput('');
      setLastInputMode('text');
      setDiagnosisRes(null);
      setCheckRes(null);
      setLesson(null);
      setRetestQuestion(null);
      setRetestVerified(false);
      setEvaluationRes(null);
      retryActionRef.current = null;
      setCurrentStep(2);
      setMaxReachedStep(2);
    } catch (err) {
      handleApiError(err, () => {
        void handleStartTopic(chosenSubjectId, topic);
      });
    } finally {
      setLoading({ active: false, label: '', usesGemini: false });
    }
  };

  // Reopen a locally saved graph with 0 Gemini calls
  const handleOpenSavedGraph = async (entry: SavedGraphEntry) => {
    setSavedDrawerOpen(false);
    setErrorBanner(null);
    setLoading({
      active: true,
      label: `Opening saved knowledge graph for ${entry.topic}...`,
      usesGemini: false,
    });
    try {
      const res = await startSession({
        subject_id: entry.subject_id,
        topic: entry.topic,
        saved_graph: entry.graph,
      });
      setSessionId(res.session_id);
      setSubjectId(res.subject_id);
      setSubjectName(res.subject);
      setTopicName(res.topic);
      setAcceptsCode(res.accepts_code);
      setGraph(res.graph);
      setConceptStates(res.concept_states);
      setProgress(res.progress ?? null);
      setCallsUsed(res.calls_used);
      setCallsLimit(res.calls_limit);
      setLastStudentInput('');
      setLastInputMode('text');
      setDiagnosisRes(null);
      setCheckRes(null);
      setLesson(null);
      setRetestQuestion(null);
      setRetestVerified(false);
      setEvaluationRes(null);
      retryActionRef.current = null;
      setCurrentStep(2);
      setMaxReachedStep(2);
    } catch (err) {
      handleApiError(err, () => {
        void handleOpenSavedGraph(entry);
      });
    } finally {
      setLoading({ active: false, label: '', usesGemini: false });
    }
  };

  const handleDeleteSavedGraph = (id: string) => {
    setSavedGraphs(deleteSavedGraph(id));
  };

  // Step 2 -> Step 3/4: Diagnose student attempt
  const handleDiagnose = async (studentInput: string, inputMode: InputMode) => {
    if (!sessionId) return;
    setErrorBanner(null);
    setLastStudentInput(studentInput);
    setLastInputMode(inputMode);
    setLoading({
      active: true,
      label: 'Gemini is analyzing your answer and crafting check questions...',
      usesGemini: true,
    });
    try {
      const res = await diagnoseSubmission({
        session_id: sessionId,
        student_input: studentInput,
        input_mode: inputMode,
      });
      setDiagnosisRes(res);
      setCheckRes(null);
      setLesson(null);
      setRetestQuestion(null);
      setEvaluationRes(null);
      setConceptStates(res.concept_states);
      if (res.progress) setProgress(res.progress);
      setCallsUsed(res.calls_used);
      setCallsLimit(res.calls_limit);
      retryActionRef.current = null;
      advanceTo(res.skip_lesson ? 3 : 4);
    } catch (err) {
      handleApiError(err, () => {
        void handleDiagnose(studentInput, inputMode);
      });
    } finally {
      setLoading({ active: false, label: '', usesGemini: false });
    }
  };

  // Step 4 -> Step 5: Mark check answers & find root gap (100% deterministic, NO Gemini)
  const handleSubmitChecks = async (answers: CheckAnswerSubmission[]) => {
    if (!sessionId) return;
    setErrorBanner(null);
    setLoading({
      active: true,
      label: 'Applying graph rules to confirm your root gap...',
      usesGemini: false,
    });
    try {
      const res = await submitCheckAnswers({
        session_id: sessionId,
        answers,
      });
      setCheckRes(res);
      setConceptStates(res.concept_states);
      if (res.progress) setProgress(res.progress);
      retryActionRef.current = null;
      setMaxReachedStep((prev) => (prev < 5 ? 5 : prev));
    } catch (err) {
      handleApiError(err, () => {
        void handleSubmitChecks(answers);
      });
    } finally {
      setLoading({ active: false, label: '', usesGemini: false });
    }
  };

  // Step 5 -> Step 6: Request focused lesson on root gap (or chosen concept)
  const handleRequestLesson = async (conceptId?: string) => {
    if (!sessionId) return;
    setErrorBanner(null);
    setLoading({
      active: true,
      label: 'Gemini is generating your personalized lesson...',
      usesGemini: true,
    });
    try {
      const res = await requestLesson({
        session_id: sessionId,
        concept_id: conceptId ?? checkRes?.root_gap_concept_id ?? undefined,
      });
      setLesson(res.lesson);
      if (res.progress) setProgress(res.progress);
      setCallsUsed(res.calls_used);
      setCallsLimit(res.calls_limit);
      retryActionRef.current = null;
      advanceTo(6);
    } catch (err) {
      handleApiError(err, () => {
        void handleRequestLesson(conceptId);
      });
    } finally {
      setLoading({ active: false, label: '', usesGemini: false });
    }
  };

  // Step 6 -> Step 7: Generate & independently verify new question
  const handleRequestQuestion = async (
    conceptId?: string,
    difficulty: DifficultyLevel = 'standard'
  ) => {
    if (!sessionId) return;
    setErrorBanner(null);
    setLoading({
      active: true,
      label: 'Gemini is writing and independently verifying your re-test question...',
      usesGemini: true,
    });
    try {
      const res = await requestQuestion({
        session_id: sessionId,
        concept_id:
          conceptId ??
          lesson?.concept_id ??
          checkRes?.root_gap_concept_id ??
          graph?.target,
        difficulty,
      });
      setRetestQuestion(res.question);
      setRetestVerified(res.verified);
      setEvaluationRes(null);
      setCallsUsed(res.calls_used);
      setCallsLimit(res.calls_limit);
      retryActionRef.current = null;
      advanceTo(7);
    } catch (err) {
      handleApiError(err, () => {
        void handleRequestQuestion(conceptId, difficulty);
      });
    } finally {
      setLoading({ active: false, label: '', usesGemini: false });
    }
  };

  // Step 7 -> Step 8: Evaluate answer + Gemini written evaluation -> ResultsScreen
  const handleEvaluateAnswer = async (payload: {
    selectedOptionId?: string | null;
    writtenAnswer?: string | null;
  }) => {
    if (!sessionId || !retestQuestion) return;
    setErrorBanner(null);
    setLoading({
      active: true,
      label: 'Gemini is writing your personalized understanding evaluation...',
      usesGemini: true,
    });
    try {
      const res = await evaluateAnswer({
        session_id: sessionId,
        question_id: retestQuestion.id,
        selected_option_id: payload.selectedOptionId ?? null,
        written_answer: payload.writtenAnswer ?? null,
      });
      setEvaluationRes(res);
      setConceptStates(res.concept_states);
      if (res.progress) setProgress(res.progress);
      setCallsUsed(res.calls_used);
      setCallsLimit(res.calls_limit);
      retryActionRef.current = null;
      advanceTo(8);
    } catch (err) {
      handleApiError(err, () => {
        void handleEvaluateAnswer(payload);
      });
    } finally {
      setLoading({ active: false, label: '', usesGemini: false });
    }
  };

  const busy = loading.active;

  // Balanced 6+6 centerpiece split on Steps 2, 3, 4, 6, 7
  const showSideGraph =
    Boolean(sessionId && graph && conceptStates) &&
    currentStep !== 1 &&
    currentStep !== 5 &&
    currentStep !== 8;

  // Compact Learning Progress Strip shown on Steps 2-7 once a session is active
  const showProgressStrip =
    Boolean(sessionId && progress) && currentStep >= 2 && currentStep <= 7;

  const statusDotClass =
    health.state === 'online'
      ? health.geminiConfigured
        ? 'bg-teal-500'
        : 'bg-status-amber'
      : health.state === 'offline'
        ? 'bg-status-red'
        : 'bg-slate-300';

  return (
    <div className="min-h-screen text-ink">
      {/* Frosted airy SaaS top navbar */}
      <header className="sticky top-0 z-20 border-b border-sky-100/90 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          {/* Turquoise-to-sky brand mark + active topic breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-sky-500 text-white shadow-sm shadow-sky-500/20">
                <Network className="h-4.5 w-4.5" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight text-slate-900 leading-tight">
                  LearnGraph AI
                </h1>
                <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
                  Personalized concept diagnosis
                </p>
              </div>
            </div>

            {sessionId && (
              <div className="hidden items-center gap-1.5 border-l border-sky-100 pl-3 text-xs text-slate-500 md:flex min-w-0">
                <span className="truncate font-medium text-slate-700">{subjectName}</span>
                <ChevronRight className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                <span className="truncate rounded-full bg-sky-50 px-2.5 py-0.5 font-semibold text-sky-800">
                  {topicName}
                </span>
              </div>
            )}
          </div>

          {/* Right controls: Saved Graphs + Gemini Progress Report + call budget + Change Topic */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openSavedDrawer}
              className="inline-flex items-center gap-2 rounded-xl border border-sky-100 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(14,116,144,0.04)] transition-all hover:border-sky-200 hover:bg-sky-50/70 hover:text-sky-900"
            >
              <Layers className="h-3.5 w-3.5 text-sky-600 shrink-0" />
              <span>Saved Graphs</span>
              {savedGraphs.length > 0 && (
                <span className="rounded-full bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-sky-700 ring-1 ring-sky-200/80">
                  {savedGraphs.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={openReportDrawer}
              className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-gradient-to-r from-teal-50/90 to-sky-50/90 px-3.5 py-1.5 text-xs font-semibold text-sky-900 shadow-[0_1px_2px_rgba(14,116,144,0.06)] transition-all hover:border-sky-300 hover:from-teal-50 hover:to-sky-100/80"
            >
              <span className={`h-2 w-2 rounded-full shrink-0 ${statusDotClass}`} />
              <BarChart3 className="h-3.5 w-3.5 text-teal-600 shrink-0" />
              <span>Gemini Progress Report</span>
              {progress && (
                <span className="rounded-full bg-white/90 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-sky-700 ring-1 ring-sky-200/80">
                  {progress.overall_percent}%
                </span>
              )}
            </button>

            {sessionId && (
              <>
                <span className="hidden rounded-full border border-sky-100 bg-sky-50/70 px-2.5 py-1 font-mono text-xs font-medium text-sky-800 sm:inline-block tabular-nums">
                  {callsUsed}/{callsLimit} calls
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={resetToTopicPicker}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-200 hover:bg-sky-50/60 hover:text-sky-800 disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Change Topic</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        {/* Crisp 8-step journey bar + live honest request banner */}
        <ProgressStepper
          currentStep={currentStep}
          maxReachedStep={maxReachedStep}
          onSelectStep={(step) => setCurrentStep(step)}
          loading={loading}
        />

        {/* Visible, non-cluttering Gemini Learning Progress Strip (Steps 2–7) */}
        {showProgressStrip && progress && (
          <LearningProgressStrip
            progress={progress}
            onOpenFullReport={openReportDrawer}
          />
        )}

        {/* Structured error banner with Try again button (T10) */}
        {errorBanner && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50/90 px-5 py-4 text-sm shadow-saas sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 text-status-red shrink-0" />
              <div>
                <p className="font-semibold text-status-red">
                  Unable to complete this step
                </p>
                <p className="mt-0.5 text-slate-800">{errorBanner.message}</p>
                <p className="mt-1 font-mono text-[11px] text-slate-500">
                  Code: {errorBanner.code}
                </p>
              </div>
            </div>
            {errorBanner.retryable && retryActionRef.current && (
              <button
                type="button"
                disabled={busy}
                onClick={() => retryActionRef.current?.()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-status-red px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-800 disabled:opacity-60 shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Try again</span>
              </button>
            )}
          </div>
        )}

        {/* Step 1: Full-width Topic Picker */}
        {currentStep === 1 && (
          <TopicPicker
            domains={domains}
            catalogLoading={catalogLoading}
            busy={busy}
            onStartTopic={(chosenSubjectId, topic) =>
              void handleStartTopic(chosenSubjectId, topic)
            }
          />
        )}

        {/* Steps 2, 3, 4, 6, 7: Balanced 6+6 centerpiece split with Knowledge Graph as visual star */}
        {showSideGraph && graph && conceptStates && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-6 space-y-5">
              {currentStep === 2 && (
                <SubmissionForm
                  subject={subjectName}
                  topic={topicName}
                  graphSource={graph.source}
                  acceptsCode={acceptsCode}
                  initialInput={lastStudentInput}
                  initialMode={lastInputMode}
                  busy={busy}
                  onSubmit={(input, mode) => void handleDiagnose(input, mode)}
                />
              )}

              {(currentStep === 3 || currentStep === 4) && diagnosisRes && (
                <DiagnosisPanel
                  graph={graph}
                  diagnosis={diagnosisRes.diagnosis}
                  skipLesson={diagnosisRes.skip_lesson}
                  checkQuestions={diagnosisRes.check_questions}
                  checkResult={checkRes}
                  busy={busy}
                  onSubmitChecks={(answers) => void handleSubmitChecks(answers)}
                  onSkipToHarderQuestion={() =>
                    void handleRequestQuestion(graph.target, 'harder')
                  }
                  onViewGraph={() => advanceTo(5)}
                  onStartLesson={() => void handleRequestLesson()}
                />
              )}

              {currentStep === 6 && lesson && (
                <LessonPanel
                  lesson={lesson}
                  busy={busy}
                  onProceedToRetest={() =>
                    void handleRequestQuestion(lesson.concept_id, 'standard')
                  }
                />
              )}

              {currentStep === 7 && retestQuestion && (
                <RetestPanel
                  graph={graph}
                  question={retestQuestion}
                  verified={retestVerified}
                  evaluation={evaluationRes}
                  busy={busy}
                  onSubmitAnswer={(payload) => void handleEvaluateAnswer(payload)}
                  onViewResults={() => advanceTo(8)}
                />
              )}
            </div>

            {/* Centerpiece sticky Interactive Knowledge Graph */}
            <aside className="lg:col-span-6 lg:sticky lg:top-20">
              <KnowledgeGraph
                graph={graph}
                conceptStates={conceptStates}
                rootGapConceptId={checkRes?.root_gap_concept_id}
                recommendedNextId={evaluationRes?.next_concept_id}
                stepHeading="Interactive Knowledge Graph"
                onStudyConcept={(cid) => void handleRequestLesson(cid)}
                busy={busy}
                compact
              />
            </aside>
          </div>
        )}

        {/* Step 5: Full-focus Interactive Knowledge Graph */}
        {currentStep === 5 && graph && conceptStates && (
          <KnowledgeGraph
            graph={graph}
            conceptStates={conceptStates}
            rootGapConceptId={checkRes?.root_gap_concept_id}
            recommendedNextId={evaluationRes?.next_concept_id}
            stepHeading="Step 05 · Knowledge Graph"
            primaryActionLabel={
              diagnosisRes?.skip_lesson
                ? 'Try a harder question'
                : 'Start focused lesson'
            }
            onPrimaryAction={() => {
              if (diagnosisRes?.skip_lesson) {
                void handleRequestQuestion(graph.target, 'harder');
              } else {
                void handleRequestLesson();
              }
            }}
            onStudyConcept={(cid) => void handleRequestLesson(cid)}
            busy={busy}
          />
        )}

        {/* Step 8: Dedicated Final AI Evaluation & Results Screen */}
        {currentStep === 8 &&
          graph &&
          retestQuestion &&
          evaluationRes &&
          conceptStates && (
            <ResultsScreen
              graph={graph}
              conceptStates={conceptStates}
              question={retestQuestion}
              evaluation={evaluationRes}
              rootGapConceptId={checkRes?.root_gap_concept_id ?? null}
              busy={busy}
              onPracticeConcept={(cid, diff) =>
                void handleRequestQuestion(cid, diff)
              }
              onLearnConcept={(cid) => void handleRequestLesson(cid)}
              onOpenProgressReport={openReportDrawer}
              onStartNewTopic={resetToTopicPicker}
            />
          )}
      </main>

      {/* Slide-over Gemini Progress Report Drawer */}
      <ProgressReportDrawer
        open={reportDrawerOpen}
        onClose={() => setReportDrawerOpen(false)}
        health={health}
        subjectName={subjectName}
        topicName={topicName}
        progress={progress}
      />

      {/* Slide-over My Saved Knowledge Graphs Drawer */}
      <SavedGraphsDrawer
        open={savedDrawerOpen}
        onClose={() => setSavedDrawerOpen(false)}
        savedGraphs={savedGraphs}
        busy={busy}
        onStudySavedGraph={(entry) => void handleOpenSavedGraph(entry)}
        onDeleteSavedGraph={handleDeleteSavedGraph}
      />
    </div>
  );
}
