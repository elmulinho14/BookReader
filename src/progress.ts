import type { Chapter } from './content';
import type { Attempt } from './solve';

const KEY = 'bookreader:v1';
interface ChapterProgress { lessonRead?: boolean; exercises: Record<string, Attempt> }
export type Store = Record<string, Record<number, ChapterProgress>>;

export const loadStore = (): Store => JSON.parse(localStorage.getItem(KEY) ?? '{}');
export const saveStore = (store: Store) => localStorage.setItem(KEY, JSON.stringify(store));

/** Combines progress from two devices. An attempt finished here stays; otherwise the one further along wins. */
export function mergeProgress(here: Store, there: Store): Store {
  const out = structuredClone(here);
  for (const [book, chapters] of Object.entries(there))
    for (const [n, theirs] of Object.entries(chapters)) {
      const ours = ((out[book] ??= {})[Number(n)] ??= { exercises: {} });
      if (theirs.lessonRead) ours.lessonRead = true;
      for (const [id, attempt] of Object.entries(theirs.exercises)) {
        const own = ours.exercises[id];
        if (!own || (!own.done && (attempt.done || attempt.step > own.step))) ours.exercises[id] = attempt;
      }
    }
  return out;
}

export function chapterProgress(book: string, chapter: number): ChapterProgress {
  return loadStore()[book]?.[chapter] ?? { exercises: {} };
}
function update(book: string, chapter: number, change: (p: ChapterProgress) => void) {
  const store = loadStore();
  const p = ((store[book] ??= {})[chapter] ??= { exercises: {} });
  change(p);
  saveStore(store);
}
export const markLessonRead = (book: string, chapter: number) => update(book, chapter, (p) => { p.lessonRead = true; });

/** Saves the first attempt. Once it is finished it never changes. */
export const saveFirst = (book: string, chapter: number, id: string, a: Attempt) =>
  update(book, chapter, (p) => { if (!p.exercises[id]?.done) p.exercises[id] = a; });

export interface Summary { solved: number; total: number; earned: number; max: number; complete: boolean; grade: string | null }
export function summarize(chapter: Chapter, exercises: Record<string, Attempt>): Summary {
  const done = chapter.exercises.map((e) => exercises[e.id]).filter((a) => a?.done);
  const earned = done.reduce((s, a) => s + a.earned, 0);
  const complete = done.length === chapter.exercises.length;
  const grade = [...chapter.scoring.grades].sort((a, b) => b.min - a.min).find((g) => earned >= g.min);
  return {
    solved: done.length, total: chapter.exercises.length, earned, max: chapter.scoring.max, complete,
    grade: complete ? grade?.label ?? 'Ispod prolaza' : null,
  };
}
