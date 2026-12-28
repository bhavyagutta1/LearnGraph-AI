import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Circle,
  Compass,
  Lightbulb,
  TrendingUp,
} from 'lucide-react';
import type {
  LearningProgressSchema,
  MasteryStatus,
  MilestoneStatus,
} from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';

interface LearningIntelligencePanelProps {
  progress: LearningProgressSchema;
}

const MILESTONE_META: Record<
  MilestoneStatus,
  { label: string; pillClass: string; Icon: typeof CheckCircle2; iconClass: string }
> = {
  completed: {
    label: 'Completed',
    pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    Icon: CheckCircle2,
    iconClass: 'text-teal-600',
  },
  improving: {
    label: 'Improving',
    pillClass: 'border-sky-200 bg-sky-50 text-sky-800',
    Icon: TrendingUp,
    iconClass: 'text-sky-600',
  },
  needs_review: {
    label: 'Needs review',
    pillClass: 'border-amber-200 bg-amber-50 text-status-amber',
    Icon: AlertCircle,
    iconClass: 'text-status-amber',
  },
  pending: {
    label: 'Pending',
    pillClass: 'border-slate-200 bg-slate-50 text-slate-600',
    Icon: Circle,
    iconClass: 'text-slate-300',
  },
};

const MASTERY_META: Record<
  MasteryStatus,
  { pillClass: string; dotClass: string }
> = {
  mastered: {
    pillClass: 'border-emerald-200 bg-emerald-50 text-status-green',
    dotClass: 'bg-status-green',
  },
  learning: {
    pillClass: 'border-sky-200 bg-sky-50 text-sky-800',
    dotClass: 'bg-sky-500',
  },
  needs_review: {
    pillClass: 'border-red-200 bg-red-50 text-status-red',
    dotClass: 'bg-status-red',
  },
  not_started: {
    pillClass: 'border-slate-200 bg-slate-50 text-status-grey',
    dotClass: 'bg-status-grey',
  },
};

export function LearningIntelligencePanel({
  progress,
}: LearningIntelligencePanelProps) {
  const clampedPercent = Math.max(0, Math.min(100, progress.overall_percent));

  return (
    <section className="rounded-2xl border border-sky-100 bg-white p-5 shadow-saas space-y-5">
      {/* Header + split provenance badges */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-sky-100/80 pb-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-100">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900">
              Learning Intelligence
            </h2>
            <p className="text-[11px] text-slate-500">
              Live evidence &amp; mastery tracker
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <ProvenanceBadge variant="objective" label="Objective Score · Server" />
          {progress.gemini_insight && <ProvenanceBadge variant="gemini" />}
        </div>
      </div>

      {/* Overall Progress Hero */}
      <div className="rounded-xl border border-sky-100 bg-sky-50/45 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Overall Progress
            </span>
            <p className="mt-0.5 text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {clampedPercent}%
            </p>
          </div>
          <span className="text-[11px] font-medium text-slate-500 text-right">
            Computed from verified session evidence
          </span>
        </div>
        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-sky-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-teal-400 to-sky-500 transition-all duration-300"
            style={{ width: `${clampedPercent}%` }}
          />
        </div>
      </div>

      {/* 4 Journey Milestones */}
      <div>
        <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Journey Milestones
        </h3>
        <ul className="space-y-2">
          {progress.milestones.map((m) => {
            const meta = MILESTONE_META[m.status] ?? MILESTONE_META.pending;
            const StatusIcon = meta.Icon;
            return (
              <li
                key={m.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-sky-100/70 bg-[#F9FCFE] px-3 py-2"
              >
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <StatusIcon className={`h-4 w-4 shrink-0 ${meta.iconClass}`} />
                  <span>{m.label}</span>
                </span>
                <span
                  className={[
                    'rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap',
                    meta.pillClass,
                  ].join(' ')}
                >
                  {meta.label}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Gemini Learning Insight Box */}
      <div>
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Qualitative Learning Insight
        </h3>
        {progress.gemini_insight ? (
          <div className="rounded-xl border border-sky-200/80 bg-sky-50/75 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <ProvenanceBadge variant="gemini" />
            </div>
            <p className="text-xs sm:text-[13px] leading-relaxed text-slate-800">
              {progress.gemini_insight}
            </p>
            {progress.gemini_next_advice && (
              <div className="flex items-start gap-1.5 border-t border-sky-200/60 pt-2 text-xs text-slate-700">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 text-teal-600 shrink-0" />
                <span>{progress.gemini_next_advice}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-500">
            Submit an answer to receive Gemini 4&apos;s qualitative learning insight.
          </div>
        )}
      </div>

      {/* Concept-Wise Mastery Tracker */}
      <div>
        <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Concept-Wise Mastery ({progress.concept_progress.length})
        </h3>
        <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {progress.concept_progress.map((item) => {
            const meta =
              MASTERY_META[item.mastery_status] ?? MASTERY_META.not_started;
            return (
              <li
                key={item.concept_id}
                className="flex items-start justify-between gap-2 rounded-xl border border-sky-100/80 bg-white px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {item.concept_name}
                  </p>
                  {item.evidence_note && (
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                      {item.evidence_note}
                    </p>
                  )}
                </div>
                <span
                  className={[
                    'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap shrink-0',
                    meta.pillClass,
                  ].join(' ')}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                  <span>{item.mastery_label}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Progress History Timeline */}
      {progress.history.length > 0 && (
        <div>
          <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Progress Timeline
          </h3>
          <ol className="space-y-2 border-l-2 border-sky-100 pl-3.5">
            {progress.history.map((entry, idx) => {
              const deltaPositive = entry.delta_percent > 0;
              const deltaNegative = entry.delta_percent < 0;
              const deltaText = deltaPositive
                ? `+${entry.delta_percent}%`
                : `${entry.delta_percent}%`;

              return (
                <li key={`${entry.step}-${idx}`} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[19px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-teal-500"
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800">
                        {entry.label}
                      </p>
                      {entry.outcome && (
                        <p className="text-[11px] text-slate-500 leading-snug">
                          {entry.outcome}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                        {entry.overall_percent}%
                      </span>
                      <span
                        className={[
                          'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums',
                          deltaPositive
                            ? 'bg-teal-50 text-teal-700 ring-1 ring-teal-200'
                            : deltaNegative
                              ? 'bg-amber-50 text-status-amber ring-1 ring-amber-200'
                              : 'bg-slate-100 text-slate-600',
                        ].join(' ')}
                      >
                        {deltaText}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {/* Deterministic Next Recommendation Footer */}
      {progress.recommended_next_concept_name && (
        <div className="rounded-xl border border-sky-100 bg-[#F6FBFE] p-3.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Compass className="h-3.5 w-3.5 text-sky-600 shrink-0" />
              Next: {progress.recommended_next_concept_name}
            </span>
            <ProvenanceBadge variant="deterministic" />
          </div>
          {progress.recommended_next_reason && (
            <p className="text-xs leading-relaxed text-slate-600">
              {progress.recommended_next_reason}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
