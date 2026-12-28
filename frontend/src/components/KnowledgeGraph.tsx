import { useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { ArrowRight, BookOpen, Info, MousePointerClick, X } from 'lucide-react';
import type {
  ConceptColour,
  ConceptNode,
  ConceptState,
  ConceptStatesMap,
  GraphSchema,
} from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';

interface KnowledgeGraphProps {
  graph: GraphSchema;
  conceptStates: ConceptStatesMap;
  rootGapConceptId?: string | null;
  recommendedNextId?: string | null;
  stepHeading?: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  onStudyConcept?: (conceptId: string) => void;
  busy?: boolean;
  compact?: boolean;
}

type ConceptFlowNodeData = {
  concept: ConceptNode;
  state: ConceptState;
  isRootGap: boolean;
  isRecommendedNext: boolean;
  isTarget: boolean;
  isSelected: boolean;
};

type ConceptFlowNodeType = Node<ConceptFlowNodeData, 'concept'>;

const DEFAULT_STATE: ConceptState = {
  status: 'unchecked',
  colour: 'grey',
  label: 'Not checked',
};

const COLOUR_STYLES: Record<
  ConceptColour,
  {
    accentBar: string;
    badgeBg: string;
    badgeBorder: string;
    dot: string;
    text: string;
    hex: string;
  }
> = {
  green: {
    accentBar: 'border-l-[#15803D]',
    badgeBg: 'bg-emerald-50',
    badgeBorder: 'border-emerald-200',
    dot: 'bg-status-green',
    text: 'text-status-green',
    hex: '#15803D',
  },
  red: {
    accentBar: 'border-l-[#B91C1C]',
    badgeBg: 'bg-red-50',
    badgeBorder: 'border-red-200',
    dot: 'bg-status-red',
    text: 'text-status-red',
    hex: '#B91C1C',
  },
  amber: {
    accentBar: 'border-l-[#B45309]',
    badgeBg: 'bg-amber-50',
    badgeBorder: 'border-amber-200',
    dot: 'bg-status-amber',
    text: 'text-status-amber',
    hex: '#B45309',
  },
  grey: {
    accentBar: 'border-l-[#64748B]',
    badgeBg: 'bg-slate-100',
    badgeBorder: 'border-slate-200',
    dot: 'bg-status-grey',
    text: 'text-status-grey',
    hex: '#64748B',
  },
};

function ConceptFlowNode({ data }: NodeProps<ConceptFlowNodeType>) {
  const palette = COLOUR_STYLES[data.state.colour] ?? COLOUR_STYLES.grey;

  return (
    <div
      className={[
        'w-[244px] rounded-xl border border-sky-100/95 border-l-4 bg-white px-3.5 py-3 shadow-[0_2px_10px_rgba(14,116,144,0.07)] transition-all',
        palette.accentBar,
        data.isSelected
          ? 'ring-2 ring-sky-500 ring-offset-2 ring-offset-[#F4FAFD]'
          : 'hover:border-sky-200 hover:shadow-[0_8px_20px_-6px_rgba(2,132,199,0.16)]',
      ].join(' ')}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-white !bg-sky-400"
      />

      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-bold tracking-tight leading-snug text-slate-900">
          {data.concept.name}
        </p>
        {data.isRootGap && (
          <span className="shrink-0 rounded-full bg-status-red px-2 py-0.5 text-[10px] font-semibold text-white">
            Root gap
          </span>
        )}
        {!data.isRootGap && data.isRecommendedNext && (
          <span className="shrink-0 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-semibold text-white">
            Next
          </span>
        )}
        {!data.isRootGap && !data.isRecommendedNext && data.isTarget && (
          <span className="shrink-0 rounded-full bg-slate-700 px-2 py-0.5 text-[10px] font-medium text-white">
            Target
          </span>
        )}
      </div>

      {/* Concise 1-line concept description preview */}
      <p className="mt-1 truncate text-[11px] text-slate-500">
        {data.concept.description}
      </p>

      {/* Explicit colour + text status badge (BRD Section 6) */}
      <div className="mt-2.5">
        <span
          className={[
            'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
            palette.badgeBorder,
            palette.badgeBg,
            palette.text,
          ].join(' ')}
        >
          <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${palette.dot}`} />
          <span>{data.state.label}</span>
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-white !bg-sky-400"
      />
    </div>
  );
}

const NODE_TYPES = {
  concept: ConceptFlowNode,
};

function computeLayeredPositions(graph: GraphSchema): Record<string, { x: number; y: number }> {
  const concepts = graph.concepts;
  const ranks: Record<string, number> = {};
  const hasRequiresEdge = new Set<string>();

  for (const c of concepts) {
    ranks[c.id] = 0;
  }

  const requiresLinks = graph.links.filter((l) => l.type === 'requires');
  for (const link of requiresLinks) {
    hasRequiresEdge.add(link.from);
    hasRequiresEdge.add(link.to);
  }

  const maxIterations = Math.max(1, concepts.length);
  for (let i = 0; i < maxIterations; i += 1) {
    let changed = false;
    for (const link of requiresLinks) {
      if (link.from in ranks && link.to in ranks) {
        const nextRank = ranks[link.from] + 1;
        if (nextRank > ranks[link.to]) {
          ranks[link.to] = nextRank;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  const partOfLinks = graph.links.filter((l) => l.type === 'part_of');
  for (const link of partOfLinks) {
    if (!hasRequiresEdge.has(link.from) && link.to in ranks) {
      ranks[link.from] = ranks[link.to] + 1;
    }
  }

  const layers = new Map<number, ConceptNode[]>();
  for (const c of concepts) {
    const r = ranks[c.id] ?? 0;
    const list = layers.get(r) ?? [];
    list.push(c);
    layers.set(r, list);
  }

  const sortedRanks = Array.from(layers.keys()).sort((a, b) => a - b);
  const positions: Record<string, { x: number; y: number }> = {};

  const H_STEP = 286;
  const V_STEP = 166;

  sortedRanks.forEach((rank, layerIdx) => {
    const row = layers.get(rank) ?? [];
    const totalWidth = (row.length - 1) * H_STEP;
    const startX = -totalWidth / 2;

    row.forEach((concept, colIdx) => {
      positions[concept.id] = {
        x: Math.round(startX + colIdx * H_STEP),
        y: layerIdx * V_STEP,
      };
    });
  });

  return positions;
}

export function KnowledgeGraph({
  graph,
  conceptStates,
  rootGapConceptId = null,
  recommendedNextId = null,
  stepHeading = 'Step 05 · Knowledge Graph',
  primaryActionLabel,
  onPrimaryAction,
  onStudyConcept,
  busy = false,
  compact = false,
}: KnowledgeGraphProps) {
  const [selectedConceptId, setSelectedConceptId] = useState<string | null>(
    compact ? null : rootGapConceptId ?? recommendedNextId ?? graph.target ?? null
  );

  useEffect(() => {
    if (compact) return;
    if (rootGapConceptId) {
      setSelectedConceptId(rootGapConceptId);
    } else if (recommendedNextId) {
      setSelectedConceptId(recommendedNextId);
    }
  }, [rootGapConceptId, recommendedNextId, graph.topic, compact]);

  const positions = useMemo(() => computeLayeredPositions(graph), [graph]);

  const masteryStats = useMemo(() => {
    const total = graph.concepts.length;
    const evidenced = graph.concepts.filter(
      (c) => conceptStates[c.id]?.status === 'correct'
    ).length;
    const percent = total > 0 ? Math.round((evidenced / total) * 100) : 0;
    return { total, evidenced, percent };
  }, [graph.concepts, conceptStates]);

  const nodes: ConceptFlowNodeType[] = useMemo(() => {
    return graph.concepts.map((concept) => {
      const state = conceptStates[concept.id] ?? DEFAULT_STATE;
      const pos = positions[concept.id] ?? { x: 0, y: 0 };
      return {
        id: concept.id,
        type: 'concept',
        position: pos,
        data: {
          concept,
          state,
          isRootGap: concept.id === rootGapConceptId,
          isRecommendedNext: concept.id === recommendedNextId,
          isTarget: concept.id === graph.target,
          isSelected: concept.id === selectedConceptId,
        },
      };
    });
  }, [
    graph,
    conceptStates,
    positions,
    rootGapConceptId,
    recommendedNextId,
    selectedConceptId,
  ]);

  const edges: Edge[] = useMemo(() => {
    return graph.links.map((link, index) => {
      const isRequires = link.type === 'requires';
      const fromStatus = conceptStates[link.from]?.status;
      const toStatus = conceptStates[link.to]?.status;

      // Subtle animated sky-teal flow on `requires` edges connected to an active gap
      const highlightsActiveGap =
        isRequires &&
        (link.from === rootGapConceptId ||
          link.to === rootGapConceptId ||
          fromStatus === 'incorrect' ||
          toStatus === 'incorrect' ||
          fromStatus === 'suspected' ||
          toStatus === 'suspected');

      const strokeColor = highlightsActiveGap
        ? '#0284C7'
        : isRequires
          ? '#334155'
          : '#94A3B8';

      return {
        id: `edge-${index}-${link.from}-${link.to}`,
        source: link.from,
        target: link.to,
        type: 'smoothstep',
        animated: highlightsActiveGap,
        label: isRequires ? 'requires' : 'part of',
        labelStyle: {
          fill: highlightsActiveGap
            ? '#0369A1'
            : isRequires
              ? '#0F172A'
              : '#64748B',
          fontSize: 10,
          fontWeight: isRequires ? 600 : 500,
        },
        labelBgStyle: {
          fill: '#F4FAFD',
          fillOpacity: 0.95,
        },
        labelBgPadding: [5, 2] as [number, number],
        style: isRequires
          ? {
              stroke: strokeColor,
              strokeWidth: highlightsActiveGap ? 2.2 : 1.8,
            }
          : {
              stroke: '#94A3B8',
              strokeWidth: 1.5,
              strokeDasharray: '6 4',
            },
        markerEnd: isRequires
          ? {
              type: MarkerType.ArrowClosed,
              color: strokeColor,
              width: 18,
              height: 18,
            }
          : undefined,
      };
    });
  }, [graph.links, conceptStates, rootGapConceptId]);

  const selectedConcept = useMemo(
    () => graph.concepts.find((c) => c.id === selectedConceptId) ?? null,
    [graph.concepts, selectedConceptId]
  );

  const selectedState = selectedConcept
    ? conceptStates[selectedConcept.id] ?? DEFAULT_STATE
    : null;

  const selectedMistakes = useMemo(() => {
    if (!selectedConcept) return [];
    return graph.mistakes.filter((m) => m.concept_id === selectedConcept.id);
  }, [graph.mistakes, selectedConcept]);

  const selectedPrerequisites = useMemo(() => {
    if (!selectedConcept) return [];
    const reqIds = graph.links
      .filter((l) => l.type === 'requires' && l.to === selectedConcept.id)
      .map((l) => l.from);
    return graph.concepts.filter((c) => reqIds.includes(c.id));
  }, [graph.concepts, graph.links, selectedConcept]);

  return (
    <section className="rounded-2xl border border-sky-100 bg-white p-5 sm:p-6 shadow-saas">
      {/* Crisp header bar */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2.5 border-b border-sky-100/80 pb-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
            {stepHeading}
          </p>
          <h2 className="mt-1 text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
            {graph.topic}
          </h2>
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
            <MousePointerClick className="h-3.5 w-3.5 text-sky-600 shrink-0" />
            <span>Click any node to inspect details &amp; common mistakes</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {graph.source === 'reviewed' ? (
            <ProvenanceBadge variant="reviewed" />
          ) : (
            <ProvenanceBadge variant="gemini" />
          )}
          {!compact && <ProvenanceBadge variant="deterministic" />}
          {primaryActionLabel && onPrimaryAction && (
            <button
              type="button"
              disabled={busy}
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700 disabled:opacity-60"
            >
              <span>{primaryActionLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mastery progress bar */}
      <div className="mb-3.5 rounded-xl border border-sky-100 bg-sky-50/40 px-3.5 py-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-800">
            Concept mastery (Evidence so far)
          </span>
          <span className="font-mono font-semibold tabular-nums text-teal-700">
            {masteryStats.evidenced}/{masteryStats.total} concepts ({masteryStats.percent}
            %)
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sky-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-teal-400 to-sky-500 transition-all duration-300"
            style={{ width: `${masteryStats.percent}%` }}
          />
        </div>
      </div>

      {/* Explicit colour + text label legend pills (BRD Section 6) */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100/80 bg-[#F4FAFD] px-3 py-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-white px-2.5 py-0.5 font-semibold text-status-green">
            <span className="h-2 w-2 rounded-full bg-status-green" />
            Evidence so far
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200/80 bg-white px-2.5 py-0.5 font-semibold text-status-red">
            <span className="h-2 w-2 rounded-full bg-status-red" />
            Gap confirmed
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-white px-2.5 py-0.5 font-semibold text-status-amber">
            <span className="h-2 w-2 rounded-full bg-status-amber" />
            Suspected gap
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-semibold text-status-grey">
            <span className="h-2 w-2 rounded-full bg-status-grey" />
            Not checked
          </span>
        </div>

        <div className="flex items-center gap-3 px-1 text-slate-600 font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-slate-700" />
            Requires
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-slate-400" />
            Part of
          </span>
        </div>
      </div>

      {/* Centerpiece React Flow canvas + click-to-inspect details drawer */}
      <div
        className={
          compact
            ? 'space-y-3.5'
            : 'grid grid-cols-1 gap-4 lg:grid-cols-3'
        }
      >
        <div
          className={[
            'overflow-hidden rounded-xl border border-sky-100 bg-[#F4FAFD]',
            !compact && selectedConcept ? 'lg:col-span-2' : !compact ? 'lg:col-span-3' : '',
            compact ? 'h-[440px] lg:h-[520px]' : 'h-[460px] sm:h-[540px]',
          ].join(' ')}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            fitView
            fitViewOptions={{ padding: 0.18 }}
            minZoom={0.35}
            maxZoom={1.6}
            nodesDraggable={false}
            nodesConnectable={false}
            onNodeClick={(_, node) => setSelectedConceptId(node.id)}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="#CBE4F0" gap={20} size={1.2} />
            <Controls showInteractive={false} />
            {!compact && (
              <MiniMap
                className="hidden sm:block"
                nodeColor={(n) => {
                  const d = n.data as ConceptFlowNodeData | undefined;
                  const colour = d?.state?.colour ?? 'grey';
                  return COLOUR_STYLES[colour].hex;
                }}
                maskColor="rgba(244, 250, 253, 0.75)"
              />
            )}
          </ReactFlow>
        </div>

        {/* Selected concept detail drawer */}
        {selectedConcept && selectedState && (
          <aside className="flex flex-col justify-between rounded-xl border border-sky-100 bg-[#F4FAFD] p-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
                    <Info className="h-3 w-3" />
                    Concept details
                  </span>
                  <h3 className="mt-0.5 text-sm sm:text-base font-bold tracking-tight text-slate-900">
                    {selectedConcept.name}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Close concept details"
                  onClick={() => setSelectedConceptId(null)}
                  className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-sky-100/70 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <span
                  className={[
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                    COLOUR_STYLES[selectedState.colour].badgeBorder,
                    COLOUR_STYLES[selectedState.colour].badgeBg,
                    COLOUR_STYLES[selectedState.colour].text,
                  ].join(' ')}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${COLOUR_STYLES[selectedState.colour].dot}`}
                  />
                  {selectedState.label}
                </span>
              </div>

              <p className="text-xs sm:text-sm leading-relaxed text-slate-700">
                {selectedConcept.description}
              </p>

              {selectedPrerequisites.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                    Requires first
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedPrerequisites.map((pre) => (
                      <button
                        key={pre.id}
                        type="button"
                        onClick={() => setSelectedConceptId(pre.id)}
                        className="rounded-lg border border-sky-100 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:text-sky-700"
                      >
                        {pre.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selectedMistakes.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                    Common mistakes
                  </p>
                  <ul className="mt-1.5 space-y-1.5 text-xs text-slate-700">
                    {selectedMistakes.map((m) => (
                      <li
                        key={m.id}
                        className="rounded-lg border border-sky-100/90 bg-white px-3 py-2"
                      >
                        {m.description}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {onStudyConcept && (
              <div className="mt-4 border-t border-sky-100 pt-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onStudyConcept(selectedConcept.id)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-50 disabled:opacity-60"
                >
                  <BookOpen className="h-3.5 w-3.5 text-teal-600" />
                  <span>Teach {selectedConcept.name}</span>
                </button>
              </div>
            )}
          </aside>
        )}
      </div>
    </section>
  );
}
