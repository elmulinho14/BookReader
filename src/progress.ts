import type { Chapter } from './content';
import type { Attempt } from './solve';

const KEY = 'bookreader:v1';
interface ChapterProgress { lessonRead?: boolean; exercises: Record<string, Attempt> }
export type Store = Record<string, Record<number, ChapterProgress>>;

export const loadStore = (): Store => JSON.parse(localStorage.getItem(KEY) ?? '{}');
export const saveStore = (store: Store) => localStorage.setItem(KEY, JSON.stringify(store));

/** Which of two attempts at the same exercise counts. The answer does not depend on the order of the arguments. */
function first(a: Attempt, b: Attempt): Attempt {
  // Finished beats unfinished, then the earlier finish wins. Attempts from before times were recorded count as earliest.
  const key = (x: Attempt) => (x.done ? [1, -(x.doneAt ?? 0), x.earned, -x.mistakes - x.helps] : [0, x.step, x.mistakes + x.helps, 0]);
  const [ka, kb] = [key(a), key(b)];
  const i = ka.findIndex((v, n) => v !== kb[n]);
  return i < 0 || ka[i] > kb[i] ? a : b;
}

/** Combines progress from two devices. */
export function mergeProgress(here: Store, there: Store): Store {
  const out = structuredClone(here);
  for (const [book, chapters] of Object.entries(there))
    for (const [n, theirs] of Object.entries(chapters)) {
      const ours = ((out[book] ??= {})[Number(n)] ??= { exercises: {} });
      if (theirs.lessonRead) ours.lessonRead = true;
      for (const [id, attempt] of Object.entries(theirs.exercises))
        ours.exercises[id] = ours.exercises[id] ? first(ours.exercises[id], attempt) : attempt;
    }
  return out;
}

let milestone = () => {};
/** Calls back when a lesson or a first attempt is finished. */
export const onProgress = (f: () => void) => { milestone = f; };

export function chapterProgress(book: string, chapter: number): ChapterProgress {
  return loadStore()[book]?.[chapter] ?? { exercises: {} };
}
function update(book: string, chapter: number, change: (p: ChapterProgress) => void) {
  const store = loadStore();
  const p = ((store[book] ??= {})[chapter] ??= { exercises: {} });
  change(p);
  saveStore(store);
}
export function markLessonRead(book: string, chapter: number) {
  update(book, chapter, (p) => { p.lessonRead = true; });
  milestone();
}

/** Saves the first attempt. Once it is finished it never changes. */
export function saveFirst(book: string, chapter: number, id: string, a: Attempt) {
  update(book, chapter, (p) => { if (!p.exercises[id]?.done) p.exercises[id] = a.done ? { ...a, doneAt: Date.now() } : a; });
  if (a.done) milestone();
}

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
