import { CheckCircle2, GitBranch, ShieldCheck, Sparkles } from 'lucide-react';

export type ProvenanceVariant = 'gemini' | 'deterministic' | 'reviewed' | 'objective';

interface ProvenanceBadgeProps {
  variant: ProvenanceVariant;
  label?: string;
}

const CONFIG: Record<
  ProvenanceVariant,
  {
    defaultLabel: string;
    classes: string;
    iconClass: string;
    Icon: typeof Sparkles;
  }
> = {
  gemini: {
    defaultLabel: 'AI-generated · Gemini 4',
    classes: 'border-sky-200 bg-sky-50 text-sky-800',
    iconClass: 'text-teal-500',
    Icon: Sparkles,
  },
  deterministic: {
    defaultLabel: 'Graph Rules · Deterministic',
    classes: 'border-slate-200 bg-slate-50 text-slate-700',
    iconClass: 'text-slate-500',
    Icon: GitBranch,
  },
  reviewed: {
    defaultLabel: 'Reviewed',
    classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    iconClass: 'text-emerald-600',
    Icon: ShieldCheck,
  },
  objective: {
    defaultLabel: 'Objective Grade · Server',
    classes: 'border-slate-200 bg-slate-50 text-slate-700',
    iconClass: 'text-slate-500',
    Icon: CheckCircle2,
  },
};

export function ProvenanceBadge({ variant, label }: ProvenanceBadgeProps) {
  const { defaultLabel, classes, iconClass, Icon } = CONFIG[variant];
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap',
        classes,
      ].join(' ')}
    >
      <Icon className={`h-3 w-3 shrink-0 ${iconClass}`} />
      <span>{label ?? defaultLabel}</span>
    </span>
  );
}
