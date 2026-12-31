import { expect, it } from 'vitest';
import { mergeProgress } from '../src/progress';
import { newAttempt } from '../src/solve';
import { parseBundle } from '../src/transfer';

const at = (step: number, earned: number, done: boolean) => ({ ...newAttempt(), step, earned, done });

it('merging keeps attempts finished here and fills in the rest', () => {
  const here = { b: { 1: { exercises: { a: at(5, 1, true), b: at(1, 0, false) } } } };
  const there = { b: { 1: { lessonRead: true, exercises: { a: at(5, 0, true), b: at(3, 1, true), c: at(2, 0, false) } }, 2: { exercises: { d: at(1, 1, true) } } } };
  const merged = mergeProgress(here, there);
  expect(merged.b[1].lessonRead).toBe(true);
  expect(Object.entries(merged.b[1].exercises).map(([id, a]) => [id, a.step, a.earned])).toEqual([['a', 5, 1], ['b', 3, 1], ['c', 2, 0]]);
  expect(merged.b[2].exercises.d.earned).toBe(1);
  expect(here.b[1].exercises.b.step).toBe(1);
});
it('refuses files that are not bundles or hold illegal moves', () => {
  expect(() => parseBundle('hello')).toThrow(/nije BookReader/);
  expect(() => parseBundle('{"files":{}}')).toThrow(/nije BookReader/);
  const files = {
    '/content/x/book.yaml': 'title: X\nauthor: Y\nchapters: [Z]',
    '/content/x/chapter-01.yaml': 'number: 1\nlesson: [{ id: "1", fen: "8/8/8/8/8/8/7K/7k w - - 0 1", moves: "1.e4" }]\nexercises: []',
  };
  expect(() => parseBundle(JSON.stringify({ format: 'bookreader', version: 1, files, images: {}, progress: {} }))).toThrow();
});
