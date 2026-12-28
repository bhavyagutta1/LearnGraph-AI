import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Compass,
  Lightbulb,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type {
  ConceptStatesMap,
  DifficultyLevel,
  EvaluateResponse,
  GraphSchema,
  QuestionPublicSchema,
} from '../types';
import { KnowledgeGraph } from './KnowledgeGraph';
import { ProvenanceBadge } from './ProvenanceBadge';

interface ResultsScreenProps {
  graph: GraphSchema;
  conceptStates: ConceptStatesMap;
  question: QuestionPublicSchema;
  evaluation: EvaluateResponse;
  rootGapConceptId: string | null;
  busy: boolean;
  onPracticeConcept: (conceptId: string, difficulty: DifficultyLevel) => void;
  onLearnConcept: (conceptId: string) => void;
  onOpenProgressReport: () => void;
  onStartNewTopic: () => void;
}

export function ResultsScreen({
  graph,
  conceptStates,
  question,
  evaluation,
  rootGapConceptId,
  busy,
  onPracticeConcept,
  onLearnConcept,
  onOpenProgressReport,
  onStartNewTopic,
}: ResultsScreenProps) {
  const { ai_evaluation: aiEval } = evaluation;

  const isMcq = question.question_type === 'mcq' && question.options.length > 0;
  const resolvedCorrectAnswer = (() => {
    if (!isMcq) return evaluation.correct_answer;
    const match = question.options.find(
      (opt) => opt.id.toLowerCase() === evaluation.correct_answer.toLowerCase()
    );
    return match ? `${match.id.toUpperCase()}. ${match.text}` : evaluation.correct_answer;
  })();

  const isMastered = aiEval.prerequisite_status === 'mastered';

  return (
    <div className="space-y-6">
      {/* 1. Executive Final Score & Prerequisite Mastery Hero */}
      <section className="rounded-2xl border border-sky-100 bg-white p-6 sm:p-8 shadow-saas">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sky-100/80 pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
              Step 08 · Final Evaluation &amp; Mastery
            </p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {evaluation.concept_name} — Session Summary
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ProvenanceBadge variant="objective" />
            <ProvenanceBadge variant="gemini" />
            <button
              type="button"
              onClick={onOpenProgressReport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100/80"
            >
              <BarChart3 className="h-3.5 w-3.5 text-teal-600" />
              <span>Full Gemini Progress Report</span>
            </button>
          </div>
        </div>

        {/* Airy KPI Stat Tiles */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-sky-100 bg-[#F4FAFD] p-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Objective Score
            </span>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {evaluation.score_percent}%
            </p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-sky-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal-400 to-sky-500 transition-all"
                style={{
                  width: `${Math.max(4, Math.min(100, evaluation.score_percent))}%`,
                }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-sky-100 bg-white p-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Re-test Verdict
            </span>
            <div className="mt-2.5">
              <span
                className={[
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold',
                  evaluation.is_correct
                    ? 'border-emerald-200 bg-emerald-50 text-status-green'
                    : 'border-red-200 bg-red-50 text-status-red',
                ].join(' ')}
              >
                {evaluation.is_correct ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <XCircle className="h-3.5 w-3.5" />
                )}
                {evaluation.is_correct ? 'Correct' : 'Needs Review'}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500">Graded objectively on server</p>
          </div>

          <div className="rounded-xl border border-sky-100 bg-white p-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Check Questions
            </span>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
              {evaluation.checks_total > 0
                ? `${evaluation.checks_correct} / ${evaluation.checks_total}`
                : 'Skipped'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {evaluation.checks_total > 0
                ? 'Diagnostic checks passed'
                : 'No initial mistake found'}
            </p>
          </div>

          <div className="rounded-xl border border-sky-100 bg-white p-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Prerequisite Status
            </span>
            <div className="mt-2.5">
              <span
                className={[
                  'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold leading-snug',
                  isMastered
                    ? 'border-emerald-200 bg-emerald-50 text-status-green'
                    : 'border-amber-200 bg-amber-50 text-status-amber',
                ].join(' ')}
              >
                {isMastered ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{aiEval.prerequisite_status_label}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Objective Grading Feedback */}
        <div className="mt-5 rounded-xl border border-sky-100/90 bg-[#F4FAFD] px-5 py-4 space-y-2">
          <p className="text-sm sm:text-[15px] leading-7 text-slate-800">
            {evaluation.feedback}
          </p>
          {!evaluation.is_correct && resolvedCorrectAnswer && (
            <p className="text-xs text-slate-700">
              <span className="font-semibold uppercase tracking-[0.1em] text-slate-500">
                Expected answer:{' '}
              </span>
              <span className="font-semibold text-slate-900">
                {resolvedCorrectAnswer}
              </span>
            </p>
          )}
        </div>
      </section>

      {/* 2. Gemini 4 Written Evaluation Card */}
      <section className="rounded-2xl border border-sky-100 bg-white p-6 sm:p-7 shadow-saas">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-sky-100/80 pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
              Overall Assessment
            </p>
            <h3 className="mt-1 text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              Gemini 4 Understanding Evaluation
            </h3>
          </div>
          <ProvenanceBadge variant="gemini" />
        </div>

        <p className="text-[15px] leading-7 text-slate-800">
          {aiEval.overall_assessment}
        </p>

        {/* Clean 2-column Understood Correctly vs Remaining Gaps */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-5">
            <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-status-green">
              <CheckCircle2 className="h-4 w-4" />
              Understood Correctly
            </h4>
            {aiEval.understood_correctly.length > 0 ? (
              <ul className="mt-3 space-y-2.5 text-sm leading-6 text-slate-800">
                {aiEval.understood_correctly.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-status-green shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
                Keep practicing this concept — your first check evidence will appear here.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-5">
            <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-status-amber">
              <AlertCircle className="h-4 w-4" />
              Remaining Gaps
            </h4>
            {aiEval.remaining_gaps.length > 0 ? (
              <ul className="mt-3 space-y-2.5 text-sm leading-6 text-slate-800">
                {aiEval.remaining_gaps.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-status-amber shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
                No remaining misconceptions flagged for this concept.
              </p>
            )}
          </div>
        </div>

        {/* Study Tip */}
        {aiEval.study_tip && (
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-teal-200/80 bg-teal-50/50 px-5 py-4">
            <Lightbulb className="mt-0.5 h-4 w-4 text-teal-600 shrink-0" />
            <div className="text-sm leading-6 text-slate-800">
              <span className="font-semibold text-teal-800">Study Tip: </span>
              <span>{aiEval.study_tip}</span>
            </div>
          </div>
        )}
      </section>

      {/* 3. Prominent Recommended Next Concept Action Bar */}
      <section className="rounded-2xl border border-sky-100 bg-white p-6 sm:p-7 shadow-saas">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-sky-600 shrink-0" />
            <h3 className="text-lg font-bold tracking-tight text-slate-900">
              {evaluation.next_concept_name
                ? `Recommended Next Concept: ${evaluation.next_concept_name}`
                : 'Next Step'}
            </h3>
          </div>
          <ProvenanceBadge variant="deterministic" />
        </div>

        <p className="text-sm leading-6 text-slate-600">
          {evaluation.next_step_reason}
        </p>

        <div className="mt-5 flex flex-wrap gap-2.5">
          {evaluation.next_concept_id && evaluation.next_concept_name && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  onPracticeConcept(
                    evaluation.next_concept_id!,
                    evaluation.is_correct ? 'standard' : 'foundational'
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700 disabled:opacity-60"
              >
                <span>Practice {evaluation.next_concept_name}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onLearnConcept(evaluation.next_concept_id!)}
                className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-2.5 text-sm font-semibold text-sky-800 transition-colors hover:bg-sky-100/70 disabled:opacity-60"
              >
                <BookOpen className="h-4 w-4 text-teal-600" />
                <span>Learn {evaluation.next_concept_name}</span>
              </button>
            </>
          )}

          {!evaluation.is_correct ? (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                onPracticeConcept(question.concept_id, 'foundational')
              }
              className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-status-red transition-colors hover:bg-red-100/70 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry This Concept</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onPracticeConcept(question.concept_id, 'harder')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-sky-200 hover:bg-sky-50/50 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5 text-sky-600" />
              <span>Try a Harder Question Here</span>
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onStartNewTopic}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-900"
          >
            <span>Choose Another Topic</span>
          </button>
        </div>
      </section>

      {/* 4. Full-width Centerpiece Knowledge Graph */}
      <KnowledgeGraph
        graph={graph}
        conceptStates={conceptStates}
        rootGapConceptId={evaluation.is_correct ? null : rootGapConceptId}
        recommendedNextId={evaluation.next_concept_id}
        stepHeading="Updated Concept Graph & Mastery"
        onStudyConcept={(cid) => onLearnConcept(cid)}
        busy={busy}
      />
    </div>
  );
}
