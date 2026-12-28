import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  DifficultyLevel,
  EvaluateResponse,
  GraphSchema,
  QuestionPublicSchema,
} from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';

interface RetestPanelProps {
  graph: GraphSchema;
  question: QuestionPublicSchema;
  verified: boolean;
  evaluation: EvaluateResponse | null;
  busy: boolean;
  onSubmitAnswer: (payload: {
    selectedOptionId?: string | null;
    writtenAnswer?: string | null;
  }) => void;
  onViewResults: () => void;
}

const MAX_WRITTEN_CHARS = 4000;

const DIFFICULTY_LABEL: Record<DifficultyLevel, string> = {
  foundational: 'Foundational',
  standard: 'Standard',
  harder: 'Harder',
};

export function RetestPanel({
  graph,
  question,
  verified,
  evaluation,
  busy,
  onSubmitAnswer,
  onViewResults,
}: RetestPanelProps) {
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [writtenAnswer, setWrittenAnswer] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedOption('');
    setWrittenAnswer('');
    setValidationError(null);
  }, [question.id]);

  const conceptName =
    graph.concepts.find((c) => c.id === question.concept_id)?.name ??
    question.concept_id;

  const isMcq = question.question_type === 'mcq' && question.options.length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isMcq) {
      if (!selectedOption) {
        setValidationError('Please select an option before submitting.');
        return;
      }
      setValidationError(null);
      onSubmitAnswer({ selectedOptionId: selectedOption, writtenAnswer: null });
    } else {
      const trimmed = writtenAnswer.trim();
      if (!trimmed) {
        setValidationError('Please write your answer before submitting.');
        return;
      }
      if (writtenAnswer.length > MAX_WRITTEN_CHARS) {
        setValidationError(
          `Answer must be ${MAX_WRITTEN_CHARS.toLocaleString()} characters or fewer.`
        );
        return;
      }
      setValidationError(null);
      onSubmitAnswer({ selectedOptionId: null, writtenAnswer });
    }
  };

  return (
    <section className="rounded-2xl border border-sky-100 bg-white p-6 shadow-saas">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-sky-100/80 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-600">
            Step 7 of 8 · Re-test
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
            Check your understanding of {conceptName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ProvenanceBadge variant="gemini" />
          <span className="rounded-full border border-sky-100 bg-sky-50/70 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
            Difficulty: {DIFFICULTY_LABEL[question.difficulty]}
          </span>
          {verified && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Verified question
            </span>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="whitespace-pre-wrap text-sm sm:text-base font-medium leading-relaxed text-slate-900">
          {question.prompt}
        </p>

        {isMcq ? (
          <div className="space-y-2.5">
            {question.options.map((opt) => {
              const isChosen = selectedOption === opt.id;
              const isCorrectOpt =
                evaluation &&
                evaluation.correct_answer.toLowerCase() === opt.id.toLowerCase();
              const isWrongChosen =
                Boolean(evaluation) && isChosen && !evaluation?.is_correct;

              let optionClasses =
                'border-slate-200/90 bg-white text-slate-800 hover:border-sky-300';
              if (evaluation) {
                if (isCorrectOpt) {
                  optionClasses = 'border-emerald-300 bg-emerald-50 text-slate-900';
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
                    'flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm transition-all',
                    Boolean(evaluation) || busy ? 'cursor-default' : '',
                    optionClasses,
                  ].join(' ')}
                >
                  <input
                    type="radio"
                    name={`retest-${question.id}`}
                    value={opt.id}
                    checked={isChosen}
                    disabled={Boolean(evaluation) || busy}
                    onChange={() => {
                      setSelectedOption(opt.id);
                      if (validationError) setValidationError(null);
                    }}
                    className="mt-0.5 h-4 w-4 text-sky-600 focus:ring-sky-500"
                  />
                  <span className="font-mono text-xs font-semibold uppercase text-slate-500 mt-0.5">
                    {opt.id}.
                  </span>
                  <span className="flex-1">{opt.text}</span>
                  {evaluation && isCorrectOpt && (
                    <CheckCircle2 className="h-4 w-4 text-status-green shrink-0 mt-0.5" />
                  )}
                  {evaluation && isWrongChosen && (
                    <XCircle className="h-4 w-4 text-status-red shrink-0 mt-0.5" />
                  )}
                </label>
              );
            })}
          </div>
        ) : (
          <div>
            <textarea
              rows={6}
              value={writtenAnswer}
              disabled={Boolean(evaluation) || busy}
              onChange={(e) => {
                setWrittenAnswer(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="Write your answer clearly..."
              className="w-full rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50"
            />
            <div className="mt-1.5 flex justify-end">
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {writtenAnswer.length.toLocaleString()} /{' '}
                {MAX_WRITTEN_CHARS.toLocaleString()} chars
              </span>
            </div>
          </div>
        )}

        {validationError && (
          <p role="alert" className="text-xs font-medium text-status-red">
            {validationError}
          </p>
        )}

        <div className="flex justify-end pt-1">
          {!evaluation ? (
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>Submit answer for evaluation</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onViewResults}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700"
            >
              <span>View final evaluation &amp; results</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
