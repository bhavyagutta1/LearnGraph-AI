import { useState } from 'react';
import { ArrowRight, Code2, FileText, ShieldCheck } from 'lucide-react';
import type { GraphSource, InputMode } from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';

interface SubmissionFormProps {
  subject: string;
  topic: string;
  graphSource: GraphSource;
  acceptsCode: boolean;
  initialInput: string;
  initialMode: InputMode;
  busy: boolean;
  onSubmit: (studentInput: string, inputMode: InputMode) => void;
}

const MAX_INPUT_CHARS = 4000;

export function SubmissionForm({
  subject,
  topic,
  graphSource,
  acceptsCode,
  initialInput,
  initialMode,
  busy,
  onSubmit,
}: SubmissionFormProps) {
  const [inputMode, setInputMode] = useState<InputMode>(
    acceptsCode ? initialMode : 'text'
  );
  const [text, setText] = useState<string>(initialInput);
  const [validationError, setValidationError] = useState<string | null>(null);

  const charCount = text.length;
  const isOverLimit = charCount > MAX_INPUT_CHARS;
  const isNearLimit = charCount > MAX_INPUT_CHARS * 0.85 && !isOverLimit;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setValidationError(
        'Please enter your answer, question, or attempt before submitting.'
      );
      return;
    }
    if (text.length > MAX_INPUT_CHARS) {
      setValidationError(
        `Your submission is ${text.length.toLocaleString()} characters. Please keep it under ${MAX_INPUT_CHARS.toLocaleString()} characters.`
      );
      return;
    }
    setValidationError(null);
    onSubmit(text, acceptsCode ? inputMode : 'text');
  };

  return (
    <section className="rounded-2xl border border-sky-100 bg-white p-6 shadow-saas">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-sky-100/80 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-600">
            Step 2 of 8 · Submit your attempt
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
            Share your answer, reasoning, or code
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Paste a solution you wrote, explain how you think{' '}
            <span className="font-semibold text-slate-900">{topic}</span> works, or
            describe where you got stuck.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-sky-100 bg-sky-50/70 px-3 py-0.5 text-xs font-semibold text-sky-800">
            {subject}: {topic}
          </span>
          {graphSource === 'reviewed' ? (
            <ProvenanceBadge variant="reviewed" />
          ) : (
            <ProvenanceBadge variant="gemini" />
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Text vs Code toggle when accepts_code is true */}
        {acceptsCode && (
          <div className="flex items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Input format"
              className="inline-flex rounded-xl border border-sky-100 bg-sky-50/60 p-1"
            >
              <button
                type="button"
                disabled={busy}
                onClick={() => setInputMode('text')}
                className={[
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                  inputMode === 'text'
                    ? 'bg-white text-sky-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900',
                ].join(' ')}
              >
                <FileText className="h-3.5 w-3.5" />
                Written answer
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setInputMode('code')}
                className={[
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                  inputMode === 'code'
                    ? 'bg-white text-sky-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900',
                ].join(' ')}
              >
                <Code2 className="h-3.5 w-3.5" />
                Code
              </button>
            </div>
            <span className="text-xs font-medium text-slate-500">
              {inputMode === 'code' ? 'Monospace code editor' : 'Plain text'}
            </span>
          </div>
        )}

        <div>
          <label htmlFor="student-submission-textarea" className="sr-only">
            Your answer or code
          </label>
          <textarea
            id="student-submission-textarea"
            rows={inputMode === 'code' ? 11 : 7}
            value={text}
            disabled={busy}
            spellCheck={inputMode !== 'code'}
            onChange={(e) => {
              setText(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder={
              inputMode === 'code'
                ? 'Paste your function or snippet here, along with any note about what went wrong...'
                : 'Write your explanation, solution attempt, or question here...'
            }
            className={[
              'w-full rounded-xl border p-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2',
              inputMode === 'code'
                ? 'font-mono text-[13px] leading-relaxed bg-slate-50/80'
                : 'leading-relaxed bg-white',
              isOverLimit
                ? 'border-status-red focus:border-status-red focus:ring-red-100'
                : 'border-slate-200 focus:border-sky-400 focus:ring-sky-100',
            ].join(' ')}
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-teal-600 shrink-0" />
              <span>
                No personal details needed. Code is read as text and never executed.
              </span>
            </span>
            <span
              className={[
                'font-mono font-semibold tabular-nums',
                isOverLimit
                  ? 'text-status-red'
                  : isNearLimit
                    ? 'text-status-amber'
                    : 'text-slate-500',
              ].join(' ')}
            >
              {charCount.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()} chars
            </span>
          </div>

          {validationError && (
            <p role="alert" className="mt-2 text-xs font-medium text-status-red">
              {validationError}
            </p>
          )}
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={busy || isOverLimit}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>Diagnose my understanding</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </form>
    </section>
  );
}
