import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import type { JourneyStep } from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';

export interface LoadingBannerState {
  active: boolean;
  label: string;
  usesGemini: boolean;
}

interface ProgressStepperProps {
  currentStep: JourneyStep;
  maxReachedStep: JourneyStep;
  onSelectStep: (step: JourneyStep) => void;
  loading: LoadingBannerState;
}

const STEPS: { step: JourneyStep; label: string }[] = [
  { step: 1, label: 'Choose' },
  { step: 2, label: 'Submit' },
  { step: 3, label: 'Diagnose' },
  { step: 4, label: 'Confirm' },
  { step: 5, label: 'Map' },
  { step: 6, label: 'Learn' },
  { step: 7, label: 'Re-test' },
  { step: 8, label: 'Results' },
];

export function ProgressStepper({
  currentStep,
  maxReachedStep,
  onSelectStep,
  loading,
}: ProgressStepperProps) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!loading.active) {
      setElapsedMs(0);
      return;
    }
    const startedAt = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);
    return () => window.clearInterval(id);
  }, [loading.active, loading.label]);

  return (
    <div className="space-y-3">
      {/* Crisp 8-step journey bar */}
      <nav
        aria-label="Learning journey steps"
        className="rounded-2xl border border-sky-100 bg-white px-3.5 py-2.5 shadow-saas sm:px-5"
      >
        <ol className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 sm:justify-between">
          {STEPS.map(({ step, label }, index) => {
            const isCurrent = step === currentStep;
            const isCompleted = step < currentStep;
            const isClickable = step <= maxReachedStep && !loading.active;

            return (
              <li key={step} className="flex items-center shrink-0">
                <button
                  type="button"
                  disabled={!isClickable}
                  onClick={() => isClickable && onSelectStep(step)}
                  className={[
                    'flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all',
                    isCurrent
                      ? 'bg-sky-50 text-sky-800 ring-1 ring-sky-200'
                      : isCompleted
                        ? 'text-slate-700 hover:bg-sky-50/60 hover:text-sky-700'
                        : isClickable
                          ? 'text-slate-500 hover:bg-sky-50/60 hover:text-sky-700'
                          : 'cursor-not-allowed text-slate-400',
                  ].join(' ')}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  <span
                    className={[
                      'flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold transition-colors',
                      isCurrent
                        ? 'bg-gradient-to-br from-teal-500 to-sky-500 text-white shadow-sm'
                        : isCompleted
                          ? 'bg-teal-50 text-teal-700 ring-1 ring-teal-200'
                          : 'bg-slate-100 text-slate-500',
                    ].join(' ')}
                  >
                    {isCompleted ? <Check className="h-3 w-3" /> : step}
                  </span>
                  <span>{label}</span>
                </button>
                {index < STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={[
                      'mx-1 hidden h-px w-3.5 xl:inline-block',
                      isCompleted ? 'bg-teal-200' : 'bg-sky-100',
                    ].join(' ')}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Honest active request banner: turquoise-sky ONLY when a real Gemini call is in flight */}
      {loading.active && (
        <div
          role="status"
          aria-live="polite"
          className={[
            'flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 text-sm shadow-saas',
            loading.usesGemini
              ? 'border-teal-200/80 bg-gradient-to-r from-teal-50/90 via-sky-50/90 to-white text-ink'
              : 'border-slate-200 bg-white text-ink',
          ].join(' ')}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <Loader2
              className={[
                'h-4 w-4 animate-spin shrink-0',
                loading.usesGemini ? 'text-teal-600' : 'text-slate-600',
              ].join(' ')}
            />
            <ProvenanceBadge
              variant={loading.usesGemini ? 'gemini' : 'deterministic'}
              label={
                loading.usesGemini
                  ? 'Gemini 4 · Live Request'
                  : 'Graph Rules · Deterministic'
              }
            />
            <span className="font-medium text-slate-800">{loading.label}</span>
          </div>
          <span
            className={[
              'rounded-lg px-2 py-0.5 font-mono text-xs font-semibold tabular-nums shrink-0',
              loading.usesGemini
                ? 'bg-sky-100/80 text-sky-800'
                : 'bg-slate-100 text-slate-700',
            ].join(' ')}
          >
            {(elapsedMs / 1000).toFixed(1)}s
          </span>
        </div>
      )}
    </div>
  );
}
