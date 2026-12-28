import type { SavedGraphEntry } from '../types';

const STORAGE_KEY = 'learngraph_saved_graphs_v1';
const MAX_SAVED_GRAPHS = 50;

export function makeSavedGraphId(subjectId: string, topic: string): string {
  return `${subjectId}::${topic.toLowerCase().trim()}`;
}

function isValidEntry(value: unknown): value is SavedGraphEntry {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Partial<SavedGraphEntry>;
  return (
    typeof item.id === 'string' &&
    typeof item.subject_id === 'string' &&
    typeof item.subject === 'string' &&
    typeof item.topic === 'string' &&
    typeof item.graph === 'object' &&
    item.graph !== null &&
    Array.isArray(item.graph.concepts) &&
    typeof item.concept_states === 'object' &&
    item.concept_states !== null &&
    typeof item.saved_at === 'string' &&
    typeof item.last_viewed_at === 'string'
  );
}

function sortByLastViewed(entries: SavedGraphEntry[]): SavedGraphEntry[] {
  return [...entries].sort((a, b) =>
    b.last_viewed_at.localeCompare(a.last_viewed_at)
  );
}

function persist(entries: SavedGraphEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota or private-mode errors cleanly
  }
}

export function loadSavedGraphs(): SavedGraphEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(isValidEntry);
    return sortByLastViewed(valid);
  } catch {
    return [];
  }
}

export function upsertSavedGraph(
  entry: Omit<SavedGraphEntry, 'id' | 'saved_at' | 'last_viewed_at'>
): SavedGraphEntry[] {
  const existing = loadSavedGraphs();
  const id = makeSavedGraphId(entry.subject_id, entry.topic);
  const now = new Date().toISOString();
  const prev = existing.find((item) => item.id === id);

  const nextEntry: SavedGraphEntry = {
    ...entry,
    id,
    saved_at: prev?.saved_at ?? now,
    last_viewed_at: now,
  };

  const merged = sortByLastViewed([
    nextEntry,
    ...existing.filter((item) => item.id !== id),
  ]).slice(0, MAX_SAVED_GRAPHS);

  persist(merged);
  return merged;
}

export function deleteSavedGraph(id: string): SavedGraphEntry[] {
  const existing = loadSavedGraphs();
  const next = sortByLastViewed(existing.filter((item) => item.id !== id));
  persist(next);
  return next;
}
