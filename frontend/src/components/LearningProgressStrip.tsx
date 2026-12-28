import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  TrendingUp,
} from 'lucide-react';
import type { LearningProgressSchema, MilestoneStatus } from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';

interface LearningProgressStripProps {
  progress: LearningProgressSchema;
  onOpenFullReport: () => void;
}

const MILESTONE_PILL: Record<
  MilestoneStatus,
  { classes: string; Icon: typeof CheckCircle2; iconClass: string }
> = {
  completed: {
    classes: 'border-emerald-200 bg-emerald-50/90 text-emerald-800',
    Icon: CheckCircle2,
    iconClass: 'text-teal-600',
  },
  improving: {
    classes: 'border-sky-200 bg-sky-50 text-sky-800',
    Icon: TrendingUp,
    iconClass: 'text-sky-600',
  },
  needs_review: {
    classes: 'border-amber-200 bg-amber-50 text-status-amber',
    Icon: AlertCircle,
    iconClass: 'text-status-amber',
  },
  pending: {
    classes: 'border-slate-200/80 bg-slate-50/80 text-slate-500',
    Icon: Circle,
    iconClass: 'text-slate-300',
  },
};

export function LearningProgressStrip({
  progress,
  onOpenFullReport,
}: LearningProgressStripProps) {
  const clampedPercent = Math.max(0, Math.min(100, progress.overall_percent));

  return (
    <section
      aria-label="Gemini learning progress summary"
      className="rounded-2xl border border-sky-100 bg-white px-5 py-4 shadow-saas space-y-3"
    >
      {/* Top row: Overall % + turquoise-sky progress bar + 4 inline milestone pills */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3.5 min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
              Progress
            </span>
            <span className="text-xl font-bold tracking-tight tabular-nums text-slate-900">
              {clampedPercent}%
            </span>
          </div>

          <div className="h-2 w-28 sm:w-36 overflow-hidden rounded-full bg-sky-100 shrink-0">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-400 to-sky-500 transition-all duration-300"
              style={{ width: `${clampedPercent}%` }}
            />
          </div>

          <ProvenanceBadge variant="objective" label="Objective Score · Server" />
        </div>

        {/* 4 compact inline milestone pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {progress.milestones.map((m) => {
            const meta = MILESTONE_PILL[m.status] ?? MILESTONE_PILL.pending;
            const StatusIcon = meta.Icon;
            return (
              <span
                key={m.id}
                className={[
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
                  meta.classes,
                ].join(' ')}
              >
                <StatusIcon className={`h-3 w-3 shrink-0 ${meta.iconClass}`} />
                <span>{m.label}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Bottom row: 1-line honest Gemini 4 Insight preview + Full Report button */}
      <div className="flex flex-col gap-2 border-t border-sky-100/80 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          {progress.gemini_insight ? (
            <>
              <ProvenanceBadge variant="gemini" />
              <p className="truncate text-xs sm:text-[13px] font-medium text-slate-700">
                {progress.gemini_insight}
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-500">
              Submit an answer for Gemini 4&apos;s qualitative learning insight.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenFullReport}
          className="inline-flex items-center gap-1 self-start rounded-lg px-2 py-1 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-50 hover:text-sky-900 shrink-0 sm:self-auto"
        >
          <span>Full Report</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
}
