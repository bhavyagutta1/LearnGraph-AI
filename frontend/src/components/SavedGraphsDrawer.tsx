import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  HardDrive,
  Layers,
  Network,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { SavedGraphEntry } from '../types';
import { KnowledgeGraph } from './KnowledgeGraph';
import { ProvenanceBadge } from './ProvenanceBadge';

interface SavedGraphsDrawerProps {
  open: boolean;
  onClose: () => void;
  savedGraphs: SavedGraphEntry[];
  busy: boolean;
  onStudySavedGraph: (entry: SavedGraphEntry) => void;
  onDeleteSavedGraph: (id: string) => void;
}

function formatSavedTime(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const diffMs = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export function SavedGraphsDrawer({
  open,
  onClose,
  savedGraphs,
  busy,
  onStudySavedGraph,
  onDeleteSavedGraph,
}: SavedGraphsDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setPreviewId(null);
      setSearchQuery('');
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const previewEntry = useMemo(
    () => savedGraphs.find((g) => g.id === previewId) ?? null,
    [savedGraphs, previewId]
  );

  const filteredGraphs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return savedGraphs;
    return savedGraphs.filter(
      (g) =>
        g.topic.toLowerCase().includes(q) || g.subject.toLowerCase().includes(q)
    );
  }, [savedGraphs, searchQuery]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-graphs-drawer-title"
      className="fixed inset-0 z-50 flex justify-end"
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/25 backdrop-blur-[2px] transition-opacity"
      />

      {/* Slide-over drawer — expands cleanly for in-drawer flowchart preview */}
      <div
        className={[
          'relative z-10 flex h-full w-full flex-col border-l border-sky-100 bg-[#F4FAFD] shadow-2xl transition-all duration-200',
          previewEntry ? 'max-w-2xl' : 'max-w-lg',
        ].join(' ')}
      >
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-sky-100 bg-white/95 px-5 py-4 backdrop-blur-sm">
          {previewEntry ? (
            <div className="min-w-0 space-y-1.5">
              <button
                type="button"
                onClick={() => setPreviewId(null)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 transition-colors hover:text-sky-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Library</span>
              </button>
              <h2
                id="saved-graphs-drawer-title"
                className="truncate text-base font-bold tracking-tight text-slate-900"
              >
                {previewEntry.topic}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500">
                  {previewEntry.subject}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                  <HardDrive className="h-2.5 w-2.5 text-slate-500" />
                  Saved locally
                </span>
                {previewEntry.graph.source === 'reviewed' ? (
                  <ProvenanceBadge variant="reviewed" />
                ) : (
                  <ProvenanceBadge variant="gemini" />
                )}
              </div>
            </div>
          ) : (
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-sky-500 text-white shrink-0">
                  <Layers className="h-4 w-4" />
                </div>
                <h2
                  id="saved-graphs-drawer-title"
                  className="text-base font-bold tracking-tight text-slate-900"
                >
                  My Saved Knowledge Graphs
                </h2>
                <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-800 tabular-nums">
                  {savedGraphs.length} saved
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Automatically saved in this browser as you study.
              </p>
            </div>
          )}

          <button
            type="button"
            aria-label="Close Saved Knowledge Graphs"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-sky-200 hover:bg-sky-50 hover:text-slate-900 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {previewEntry ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(14,116,144,0.04)]">
                <p className="text-xs text-slate-600">
                  Previewing your saved graph without leaving your current step.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onStudySavedGraph(previewEntry)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700 disabled:opacity-60"
                >
                  <span>Study This Topic (No AI Regenerate)</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <KnowledgeGraph
                graph={previewEntry.graph}
                conceptStates={previewEntry.concept_states}
                stepHeading="Saved Locally · Interactive Flowchart"
                compact
              />
            </div>
          ) : savedGraphs.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-sky-100 bg-white px-6 py-12 text-center shadow-saas">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                <Network className="h-5 w-5 text-teal-500" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-slate-900">
                No saved knowledge graphs yet
              </h3>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-600">
                Every knowledge graph you view is automatically saved here so you can
                revisit it anytime.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Search filter when 3+ graphs are saved */}
              {savedGraphs.length >= 3 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by topic or subject..."
                    className="w-full rounded-xl border border-sky-100 bg-white py-2 pl-9 pr-3.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100"
                  />
                </div>
              )}

              {filteredGraphs.length === 0 ? (
                <p className="rounded-xl border border-sky-100 bg-white p-6 text-center text-xs text-slate-500">
                  No saved graphs match &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                filteredGraphs.map((entry) => {
                  const pct = Math.max(0, Math.min(100, entry.overall_percent));
                  return (
                    <article
                      key={entry.id}
                      className="rounded-2xl border border-sky-100 bg-white p-4 shadow-saas space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold tracking-tight text-slate-900">
                            {entry.topic}
                          </h3>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                            <span className="font-medium text-slate-600">
                              {entry.subject}
                            </span>
                            <span>·</span>
                            <span>{entry.graph.concepts.length} concepts</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatSavedTime(entry.last_viewed_at)}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          aria-label={`Delete saved graph for ${entry.topic}`}
                          onClick={() => onDeleteSavedGraph(entry.id)}
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-status-red shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Honest provenance badges */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          <HardDrive className="h-2.5 w-2.5 text-slate-500" />
                          Saved locally
                        </span>
                        {entry.graph.source === 'reviewed' ? (
                          <ProvenanceBadge variant="reviewed" />
                        ) : (
                          <ProvenanceBadge variant="gemini" />
                        )}
                      </div>

                      {/* Slim turquoise-to-sky saved progress bar */}
                      <div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-500">
                            Saved progress
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-teal-700">
                            {pct}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-sky-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-teal-400 to-sky-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {/* Crisp actions */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPreviewId(entry.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-sky-600/15 transition-all hover:bg-sky-700"
                        >
                          <Network className="h-3.5 w-3.5" />
                          <span>View Flowchart</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onStudySavedGraph(entry)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/60 px-3.5 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100/70 disabled:opacity-60"
                        >
                          <span>Study Topic</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
