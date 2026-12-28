import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Map,
  XCircle,
} from 'lucide-react';
import type {
  CheckAnswerSubmission,
  CheckResponse,
  DiagnosisSchema,
  ErrorType,
  GraphSchema,
  PublicCheckQuestion,
} from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';

interface DiagnosisPanelProps {
  graph: GraphSchema;
  diagnosis: DiagnosisSchema;
  skipLesson: boolean;
  checkQuestions: PublicCheckQuestion[];
  checkResult: CheckResponse | null;
  busy: boolean;
  onSubmitChecks: (answers: CheckAnswerSubmission[]) => void;
  onSkipToHarderQuestion: () => void;
  onViewGraph: () => void;
  onStartLesson: () => void;
}

const ERROR_TYPE_META: Record<
  ErrorType,
  { label: string; badgeClass: string }
> = {
  concept_gap: {
    label: 'Concept gap',
    badgeClass: 'border-red-200 bg-red-50 text-status-red',
  },
  missing_prerequisite: {
    label: 'Missing prerequisite',
    badgeClass: 'border-red-200 bg-red-50 text-status-red',
  },
  logic_error: {
    label: 'Logic error',
    badgeClass: 'border-amber-200 bg-amber-50 text-status-amber',
  },
  syntax_error: {
    label: 'Syntax error',
    badgeClass: 'border-amber-200 bg-amber-50 text-status-amber',
  },
  calculation_slip: {
    label: 'Calculation slip',
    badgeClass: 'border-amber-200 bg-amber-50 text-status-amber',
  },
  incomplete_answer: {
    label: 'Incomplete answer',
    badgeClass: 'border-amber-200 bg-amber-50 text-status-amber',
  },
  no_error: {
    label: 'No error found',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-status-green',
  },
  unsure: {
    label: 'Unsure — needs check',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
  },
};

export function DiagnosisPanel({
  graph,
  diagnosis,
  skipLesson,
  checkQuestions,
  checkResult,
  busy,
  onSubmitChecks,
  onSkipToHarderQuestion,
  onViewGraph,
  onStartLesson,
}: DiagnosisPanelProps) {
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});

  const conceptNameById = (id: string | null) => {
    if (!id) return null;
    return graph.concepts.find((c) => c.id === id)?.name ?? id;
  };

  const suspectedName = conceptNameById(diagnosis.suspected_concept_id);
  const rootGapName = checkResult
    ? conceptNameById(checkResult.root_gap_concept_id)
    : null;
  const errorMeta = ERROR_TYPE_META[diagnosis.error_type] ?? {
    label: diagnosis.error_type,
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
  };

  const allAnswered =
    checkQuestions.length > 0 &&
    checkQuestions.every((q) => Boolean(selectedOptions[q.id]));

  const handleCheckSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allAnswered) return;
    const answers: CheckAnswerSubmission[] = checkQuestions.map((q) => ({
      question_id: q.id,
      selected_option_id: selectedOptions[q.id],
    }));
    onSubmitChecks(answers);
  };

  return (
    <div className="space-y-5">
      {/* Step 3: Diagnosis summary card */}
      <section className="rounded-2xl border border-sky-100 bg-white p-6 shadow-saas">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-sky-100/80 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-600">
              Step 3 of 8 · Initial diagnosis
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
              What we spotted in your answer
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ProvenanceBadge variant="gemini" />
            <span
              className={[
                'rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                errorMeta.badgeClass,
              ].join(' ')}
            >
              {errorMeta.label}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              Confidence: {diagnosis.confidence}
            </span>
          </div>
        </div>

        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-slate-800">{diagnosis.summary}</p>

          {diagnosis.evidence && (
            <div className="rounded-xl border border-sky-100 bg-sky-50/40 px-4 py-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Evidence from your submission
              </p>
              <blockquote className="mt-1.5 border-l-2 border-sky-300 pl-3 text-sm italic text-slate-700">
                {diagnosis.evidence}
              </blockquote>
            </div>
          )}

          {suspectedName && !skipLesson && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-600">Suspected concept:</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-0.5 text-xs font-semibold text-status-amber">
                <HelpCircle className="h-3.5 w-3.5" />
                {suspectedName} (Suspected gap)
              </span>
            </div>
          )}
        </div>

        {/* T8: No error found — skip lesson and offer a harder question */}
        {skipLesson && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 text-status-green shrink-0" />
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-status-green">
                  No mistake found in your answer
                </h3>
                <p className="mt-1 text-sm text-slate-800">
                  Your explanation looks solid, so we will skip the remedial lesson. Ready
                  to test your understanding with a harder question?
                </p>
                <div className="mt-3.5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onSkipToHarderQuestion}
                    className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700 disabled:opacity-60"
                  >
                    <span>Try a harder question</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onViewGraph}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-sky-200 hover:bg-sky-50/50"
                  >
                    <Map className="h-4 w-4 text-sky-600" />
                    <span>Expand concept graph</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Step 4: Check questions to confirm root gap */}
      {!skipLesson && checkQuestions.length > 0 && (
        <section className="rounded-2xl border border-sky-100 bg-white p-6 shadow-saas">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-2 border-b border-sky-100/80 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-600">
                Step 4 of 8 · Confirm the root gap
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                Quick check ({checkQuestions.length}{' '}
                {checkQuestions.length === 1 ? 'question' : 'questions'})
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Answer these short checks so deterministic graph rules can pinpoint the
                earliest missing prerequisite.
              </p>
            </div>
            <ProvenanceBadge variant="gemini" />
          </div>

          <form onSubmit={handleCheckSubmit} className="space-y-5">
            {checkQuestions.map((q, idx) => {
              const resultItem = checkResult?.results.find(
                (r) => r.question_id === q.id
              );
              const qConceptName = conceptNameById(q.concept_id);

              return (
                <fieldset
                  key={q.id}
                  className="rounded-xl border border-sky-100/90 bg-sky-50/30 p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <legend className="text-sm font-semibold text-slate-900">
                      {idx + 1}. {q.prompt}
                    </legend>
                    {qConceptName && (
                      <span className="rounded-full border border-sky-100 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                        Checks: {qConceptName}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {q.options.map((opt) => {
                      const isChosen = selectedOptions[q.id] === opt.id;
                      const isCorrectOpt = resultItem?.correct_option_id === opt.id;
                      const isWrongChosen =
                        Boolean(resultItem) && isChosen && !resultItem?.is_correct;

                      let optionClasses =
                        'border-slate-200/90 bg-white text-slate-800 hover:border-sky-300';
                      if (resultItem) {
                        if (isCorrectOpt) {
                          optionClasses =
                            'border-emerald-300 bg-emerald-50 text-slate-900';
                        } else if (isWrongChosen) {
                          optionClasses = 'border-red-300 bg-red-50 text-slate-900';
                        } else {
                          optionClasses =
                            'border-slate-200/70 bg-white text-slate-500 opacity-80';
                        }
                      } else if (isChosen) {
                        optionClasses =
                          'border-sky-500 bg-sky-50/80 text-slate-900 ring-2 ring-sky-100';
                      }

                      return (
                        <label
                          key={opt.id}
                          className={[
                            'flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-all',
                            Boolean(resultItem) || busy ? 'cursor-default' : '',
                            optionClasses,
                          ].join(' ')}
                        >
                          <input
                            type="radio"
                            name={`check-${q.id}`}
                            value={opt.id}
                            checked={isChosen}
                            disabled={Boolean(resultItem) || busy}
                            onChange={() =>
                              setSelectedOptions((prev) => ({
                                ...prev,
                                [q.id]: opt.id,
                              }))
                            }
                            className="mt-0.5 h-4 w-4 text-sky-600 focus:ring-sky-500"
                          />
                          <span className="font-mono text-xs font-semibold uppercase text-slate-500 mt-0.5">
                            {opt.id}.
                          </span>
                          <span className="flex-1">{opt.text}</span>
                          {resultItem && isCorrectOpt && (
                            <CheckCircle2 className="h-4 w-4 text-status-green shrink-0 mt-0.5" />
                          )}
                          {resultItem && isWrongChosen && (
                            <XCircle className="h-4 w-4 text-status-red shrink-0 mt-0.5" />
                          )}
                        </label>
                      );
                    })}
                  </div>

                  {resultItem && (
                    <div
                      className={[
                        'mt-3 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed',
                        resultItem.is_correct
                          ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
                          : 'border-red-200 bg-red-50/80 text-red-950',
                      ].join(' ')}
                    >
                      <span className="font-semibold">
                        {resultItem.is_correct ? 'Correct.' : 'Not quite.'}
                      </span>{' '}
                      {resultItem.explanation}
                    </div>
                  )}
                </fieldset>
              );
            })}

            {!checkResult && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!allAnswered || busy}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>Confirm my gap</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </form>

          {/* Root gap result banner after /api/check (Deterministic) */}
          {checkResult && (
            <div className="mt-5 rounded-xl border border-sky-200/80 bg-sky-50/50 p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 text-sky-600 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {checkResult.treated_as_slip
                          ? 'All checks passed — likely a slip'
                          : `Root gap identified: ${rootGapName ?? 'Concept'}`}
                      </h3>
                      {!checkResult.treated_as_slip && rootGapName && (
                        <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-status-red">
                          Gap confirmed
                        </span>
                      )}
                    </div>
                    <ProvenanceBadge variant="deterministic" />
                  </div>
                  <p className="text-sm text-slate-600">{checkResult.root_gap_reason}</p>

                  <div className="flex flex-wrap gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onViewGraph}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-sky-200 hover:bg-sky-50/60"
                    >
                      <Map className="h-4 w-4 text-sky-600" />
                      <span>Focus knowledge graph</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onStartLesson}
                      className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700 disabled:opacity-60"
                    >
                      <span>Start focused lesson</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
