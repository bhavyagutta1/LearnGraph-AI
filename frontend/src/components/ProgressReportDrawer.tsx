import { useEffect } from 'react';
import { BarChart3, Sparkles, X } from 'lucide-react';
import type { LearningProgressSchema } from '../types';
import { LearningIntelligencePanel } from './LearningIntelligencePanel';

export type DrawerHealthStatus =
  | { state: 'loading' }
  | { state: 'online'; geminiConfigured: boolean; model: string }
  | { state: 'offline' };

interface ProgressReportDrawerProps {
  open: boolean;
  onClose: () => void;
  health: DrawerHealthStatus;
  subjectName: string;
  topicName: string;
  progress: LearningProgressSchema | null;
}

export function ProgressReportDrawer({
  open,
  onClose,
  health,
  subjectName,
  topicName,
  progress,
}: ProgressReportDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gemini-progress-report-title"
      className="fixed inset-0 z-50 flex justify-end"
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/25 backdrop-blur-[2px] transition-opacity"
      />

      {/* Slide-over drawer */}
      <div className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-sky-100 bg-[#F4FAFD] shadow-2xl">
        {/* Drawer header */}
        <div className="flex items-start justify-between gap-3 border-b border-sky-100 bg-white/95 px-5 py-4 backdrop-blur-sm">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-sky-500 text-white shrink-0">
                <BarChart3 className="h-4 w-4" />
              </div>
              <h2
                id="gemini-progress-report-title"
                className="text-base font-bold tracking-tight text-slate-900"
              >
                Gemini Progress Report
              </h2>
            </div>

            {subjectName && topicName && (
              <p className="truncate text-xs font-medium text-slate-500">
                {subjectName} · <span className="text-sky-800">{topicName}</span>
              </p>
            )}

            {/* Honest backend health status */}
            <div className="pt-0.5">
              {health.state === 'online' && health.geminiConfigured && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200/80 bg-teal-50/80 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                  <span>Gemini 4 · Connected</span>
                  <span className="font-mono text-[10px] font-medium text-teal-700/80">
                    {health.model}
                  </span>
                </span>
              )}

              {health.state === 'online' && !health.geminiConfigured && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-status-amber">
                  <span className="h-1.5 w-1.5 rounded-full bg-status-amber" />
                  <span>Gemini 4 · Not configured</span>
                </span>
              )}

              {health.state === 'offline' && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-status-red">
                  <span className="h-1.5 w-1.5 rounded-full bg-status-red" />
                  <span>Backend offline</span>
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            aria-label="Close Gemini Progress Report"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {progress ? (
            <LearningIntelligencePanel progress={progress} />
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-sky-100 bg-white px-6 py-12 text-center shadow-saas">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                <Sparkles className="h-5 w-5 text-teal-500" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-slate-900">
                No active learning session yet
              </h3>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-600">
                Choose a topic and submit your first answer to generate your live Gemini
                progress report.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
