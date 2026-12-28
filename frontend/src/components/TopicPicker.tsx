import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Code2 } from 'lucide-react';
import type { DomainGroup, SubjectEntry } from '../types';

interface TopicPickerProps {
  domains: DomainGroup[];
  catalogLoading: boolean;
  busy: boolean;
  onStartTopic: (subjectId: string, topic: string) => void;
}

const MAX_TOPIC_LENGTH = 120;

export function TopicPicker({
  domains,
  catalogLoading,
  busy,
  onStartTopic,
}: TopicPickerProps) {
  const [selectedDomainId, setSelectedDomainId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [topicInput, setTopicInput] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (domains.length > 0 && !selectedDomainId) {
      const firstDomain = domains[0];
      setSelectedDomainId(firstDomain.id);
      if (firstDomain.subjects.length > 0) {
        setSelectedSubjectId(firstDomain.subjects[0].subject_id);
      }
    }
  }, [domains, selectedDomainId]);

  const activeDomain: DomainGroup | undefined =
    domains.find((d) => d.id === selectedDomainId) ?? domains[0];

  const activeSubject: SubjectEntry | undefined =
    activeDomain?.subjects.find((s) => s.subject_id === selectedSubjectId) ??
    activeDomain?.subjects[0];

  const handleSelectDomain = (domain: DomainGroup) => {
    setSelectedDomainId(domain.id);
    setSelectedSubjectId(domain.subjects[0]?.subject_id ?? '');
    setTopicInput('');
    setValidationError(null);
  };

  const handleSelectSubject = (subject: SubjectEntry) => {
    setSelectedSubjectId(subject.subject_id);
    setTopicInput('');
    setValidationError(null);
  };

  const handleSelectChip = (topic: string) => {
    setTopicInput(topic);
    setValidationError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;

    const trimmed = topicInput.trim();
    if (!trimmed) {
      setValidationError('Pick a suggested topic or type a topic name to begin.');
      return;
    }
    if (trimmed.length > MAX_TOPIC_LENGTH) {
      setValidationError(`Topic name must be ${MAX_TOPIC_LENGTH} characters or fewer.`);
      return;
    }

    setValidationError(null);
    onStartTopic(activeSubject.subject_id, trimmed);
  };

  if (catalogLoading) {
    return (
      <section className="rounded-2xl border border-sky-100 bg-white p-8 shadow-saas">
        <p className="text-sm text-slate-500">Loading subject catalog...</p>
      </section>
    );
  }

  if (domains.length === 0) {
    return (
      <section className="rounded-2xl border border-sky-100 bg-white p-8 shadow-saas">
        <p className="text-sm text-slate-500">
          No subjects are available yet. Please retry once the server is ready.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-sky-100 bg-white p-6 sm:p-9 shadow-saas">
      {/* Editorial hero intro */}
      <div className="mb-8 border-b border-sky-100/80 pb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
          Step 01 · Personalized Concept Diagnosis
        </p>
        <h2 className="mt-2 max-w-2xl text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 leading-tight">
          Pinpoint the exact concept you&apos;re missing — then master it.
        </h2>
        <p className="mt-2.5 max-w-2xl text-sm sm:text-[15px] leading-relaxed text-slate-600">
          Choose a subject and topic below to load its interactive knowledge graph,
          diagnose your answer with Gemini 4, and verify your understanding step by step.
        </p>
      </div>

      {/* Domain selector */}
      <div className="mb-7">
        <label className="mb-2.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
          Domain
        </label>
        <div
          role="tablist"
          aria-label="Subject domains"
          className="flex flex-wrap gap-2"
        >
          {domains.map((domain) => {
            const isSelected = domain.id === activeDomain?.id;
            return (
              <button
                key={domain.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSelectDomain(domain)}
                disabled={busy}
                className={[
                  'rounded-xl border px-4 py-2 text-sm font-semibold transition-all',
                  isSelected
                    ? 'border-sky-600 bg-sky-600 text-white shadow-sm shadow-sky-600/20'
                    : 'border-sky-100 bg-sky-50/50 text-slate-700 hover:border-sky-200 hover:bg-sky-50',
                ].join(' ')}
              >
                {domain.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Subject cards */}
      {activeDomain && (
        <div className="mb-8">
          <label className="mb-2.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
            Subject · {activeDomain.subjects.length} available
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeDomain.subjects.map((subj) => {
              const isSelected = subj.subject_id === activeSubject?.subject_id;
              return (
                <button
                  key={subj.subject_id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleSelectSubject(subj)}
                  className={[
                    'flex flex-col items-start justify-between rounded-xl border p-4 text-left transition-all',
                    isSelected
                      ? 'border-sky-400 bg-sky-50/70 ring-2 ring-sky-100'
                      : 'border-slate-200/80 bg-white hover:border-sky-200 hover:bg-sky-50/30',
                  ].join(' ')}
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <span className="text-sm font-bold tracking-tight text-slate-900">
                      {subj.subject}
                    </span>
                    {subj.accepts_code ? (
                      <span
                        title="Supports code submissions"
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200/80 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 shrink-0"
                      >
                        <Code2 className="h-3 w-3" />
                        Code
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 shrink-0">
                        <BookOpen className="h-3 w-3" />
                        Theory
                      </span>
                    )}
                  </div>
                  <span className="mt-2 text-xs text-slate-500">
                    {subj.topics.length} suggested{' '}
                    {subj.topics.length === 1 ? 'topic' : 'topics'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Topics + custom topic input */}
      {activeSubject && (
        <form onSubmit={handleSubmit} className="space-y-5 border-t border-sky-100/80 pt-6">
          <div>
            <label className="mb-2.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700">
              Suggested topics in {activeSubject.subject}
            </label>
            <div className="flex flex-wrap gap-2">
              {activeSubject.topics.map((topic) => {
                const isSelected =
                  topicInput.trim().toLowerCase() === topic.toLowerCase();
                return (
                  <button
                    key={topic}
                    type="button"
                    disabled={busy}
                    onClick={() => handleSelectChip(topic)}
                    className={[
                      'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all',
                      isSelected
                        ? 'border-teal-500 bg-teal-500 text-white shadow-sm shadow-teal-500/20'
                        : 'border-sky-100 bg-sky-50/50 text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800',
                    ].join(' ')}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="custom-topic-input"
                className="text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700"
              >
                Or type any topic in {activeSubject.subject}
              </label>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {topicInput.length}/{MAX_TOPIC_LENGTH}
              </span>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="custom-topic-input"
                type="text"
                value={topicInput}
                disabled={busy}
                maxLength={MAX_TOPIC_LENGTH + 20}
                onChange={(e) => {
                  setTopicInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder={`e.g. ${activeSubject.topics[0] ?? 'Enter a topic'}`}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-100"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm shadow-sky-600/20 transition-all hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60 shrink-0"
              >
                <span>Start topic</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            {validationError && (
              <p role="alert" className="mt-2 text-xs font-medium text-status-red">
                {validationError}
              </p>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
