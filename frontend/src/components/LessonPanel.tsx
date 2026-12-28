import { useState } from 'react';
import { ArrowRight, BookOpen, Lightbulb } from 'lucide-react';
import type { LessonSchema } from '../types';
import { ProvenanceBadge } from './ProvenanceBadge';

interface LessonPanelProps {
  lesson: LessonSchema;
  busy: boolean;
  onProceedToRetest: () => void;
}

export function LessonPanel({
  lesson,
  busy,
  onProceedToRetest,
}: LessonPanelProps) {
  const [reflection, setReflection] = useState('');

  const looksLikeCode =
    lesson.example.includes('\n') &&
    /[{}();=]|def |function |class |return |SELECT |for |while /.test(lesson.example);

  return (
    <section className="rounded-2xl border border-sky-100 bg-white p-6 sm:p-7 shadow-saas">
      <div className="mb-6 border-b border-sky-100/80 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
            Step 06 · Focused Lesson
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <ProvenanceBadge variant="gemini" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-0.5 text-xs font-semibold text-teal-800">
              <BookOpen className="h-3.5 w-3.5 text-teal-600" />
              {lesson.concept_name}
            </span>
          </div>
        </div>
        <h2 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          {lesson.title}
        </h2>
      </div>

      <div className="space-y-6">
        {/* 01 · Core Idea */}
        <div className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
            01 · Core Idea
          </h3>
          <p className="whitespace-pre-wrap text-[15px] leading-7 text-slate-800">
            {lesson.explanation}
          </p>
        </div>

        {/* 02 · Worked Example */}
        <div className="rounded-xl border border-sky-100 bg-[#F4FAFD] p-5">
          <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
            02 · Worked Example
          </h3>
          <pre
            className={[
              'overflow-x-auto whitespace-pre-wrap text-slate-900',
              looksLikeCode
                ? 'font-mono text-[13px] leading-6'
                : 'font-sans text-[14.5px] leading-7',
            ].join(' ')}
          >
            {lesson.example}
          </pre>
        </div>

        {/* 03 · Quick Checkpoint */}
        <div className="rounded-xl border border-teal-200/80 bg-teal-50/45 p-5">
          <div className="flex items-start gap-2.5">
            <Lightbulb className="mt-0.5 h-4 w-4 text-teal-600 shrink-0" />
            <div className="flex-1 space-y-2.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-teal-800">
                03 · Quick Checkpoint
              </h3>
              <p className="text-sm leading-6 text-slate-800">
                {lesson.checkpoint_prompt}
              </p>
              <textarea
                rows={2}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                placeholder="Optional: jot down your quick reflection before the re-test..."
                className="w-full rounded-xl border border-teal-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-sky-100/80 pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={onProceedToRetest}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>Start verified re-test</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
