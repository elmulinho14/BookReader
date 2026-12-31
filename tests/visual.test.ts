import { expect, it } from 'vitest';
import { mergeProgress } from '../src/progress';
import { type Done, type Level, type VisualExercise, barrier, count, isRight, lineOf, materialText, plies, questions, readyForNext, result, resultKey, samePlacement, visualBooks, warmup } from '../src/visual';

const ex = (fen: string, moves: string): VisualExercise => ({ id: 1, players: '', event: '', fen, moves, before: '', after: '' });
// White takes on d8 twice; Black takes back once.
const e = ex('3r2k1/3r1ppp/8/8/8/8/3R1PPP/3R2K1 w - - 0 1', '1.Rxd7 Rxd7 2.Rxd7');
const random = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const done = (n: number, right: boolean, at = 0): Done => ({ plies: n, result: { ...result(right ? 0 : 1, 0, 1, 10), doneAt: at } });

it('follows the moves to the final position', () => {
  const l = lineOf(e);
  expect(plies(e)).toBe(3);
  expect([l.final.d7, l.final.d8, l.final.d1]).toEqual(['wr', undefined, undefined]);
  expect([...l.touched].sort()).toEqual(['d1', 'd2', 'd7', 'd8']);
  expect(materialText(l.final)).toBe('Beli ima više: topa.');
  expect(materialText(l.start)).toBe('Materijal je jednak.');
});
it('calls a bishop for a knight level', () => {
  expect(materialText({ a1: 'wb', b1: 'bn' })).toBe('Jednako: beli ima lovca, crni skakača.');
  expect(materialText({ a1: 'wb', b1: 'bn', c2: 'wp' })).toBe('Beli ima više: lovca i pešaka. Crni ima više: skakača.');
});
it('counts a pawn taken en passant and a promotion', () => {
  expect(lineOf(ex('6k1/8/8/3pP3/8/8/8/6K1 w - d6 0 2', '2.exd6')).touched.sort()).toEqual(['d5', 'd6', 'e5']);
  expect(materialText(lineOf(ex('6k1/3P4/8/8/8/8/8/6K1 w - - 0 1', '1.d8=Q+')).final)).toBe('Beli ima više: damu.');
});
it('asks questions with exactly one right answer, about what changed when the position is in view', () => {
  for (const level of [1, 2, 3] as Level[])
    for (let seed = 1; seed < 200; seed++) {
      const [material, a, b, find] = questions(e, level, random(seed));
      const { final, touched } = lineOf(e);
      if (material.kind !== 'material' || a.kind !== 'square' || b.kind !== 'square' || find.kind !== 'find') throw new Error('order');
      expect(new Set(material.options).size).toBe(material.options.length);
      expect(material.options.length).toBeGreaterThanOrEqual(3);
      expect(material.options).toContain(material.answer);
      expect(a.square).not.toBe(b.square);
      expect(a.answer).toBe(final[a.square] ?? '');
      if (level === 1) expect([a, b].every((q) => touched.includes(q.square))).toBe(true);
      else expect(touched).not.toContain(b.square);
      if (level === 1) expect(find.piece[1]).toBe('r');
    }
});
it('marks tapped squares in any order and a missing piece', () => {
  expect(isRight({ kind: 'find', piece: 'wr', answer: ['a1', 'd7'] }, ['d7', 'a1'])).toBe(true);
  expect(isRight({ kind: 'find', piece: 'wr', answer: ['a1', 'd7'] }, ['d7'])).toBe(false);
  expect(isRight({ kind: 'find', piece: 'br', answer: [] }, [])).toBe(true);
  expect(isRight({ kind: 'square', square: 'd8', answer: '' }, '')).toBe(true);
});
it('puts the barrier at the longest length answered right four times out of five', () => {
  const five = (n: number, right: number) => Array.from({ length: 5 }, (_, i) => done(n, i < right));
  expect(barrier([])).toBeNull();
  expect(barrier(five(4, 5).slice(1))).toBeNull();
  expect(barrier([...five(4, 5), ...five(6, 4), ...five(8, 3)])).toBe(6);
  // Early failures stop counting once ten later ones are there.
  expect(barrier([...Array.from({ length: 10 }, (_, i) => done(6, false, i)), ...Array.from({ length: 10 }, (_, i) => done(6, true, 100 + i))])).toBe(6);
  expect(readyForNext(five(4, 5))).toBe(false);
  expect(readyForNext([...five(4, 5), ...five(6, 3)])).toBe(true);
});
it('counts a second look as not remembered', () => {
  expect(result(0, 0, 1, 5).earned).toBe(1);
  expect(result(0, 1, 1, 5).earned).toBe(0);
});
it('keeps the earlier of two first tries from different devices', () => {
  const store = (at: number, wrong: number) => ({ v: { 1: { exercises: { [resultKey(1, 2)]: { ...result(wrong, 0, 1, 5), doneAt: at } } } } });
  expect(mergeProgress(store(20, 0), store(10, 1)).v[1].exercises['1/2'].mistakes).toBe(1);
  expect(mergeProgress(store(10, 1), store(20, 0)).v[1].exercises['1/2'].mistakes).toBe(1);
});
it('shows a few real pieces for the warm-up, always with both kings', () => {
  for (let seed = 1; seed < 50; seed++) {
    const p = warmup(e, 4, random(seed));
    expect(count(p)).toBe(4);
    expect(Object.values(p)).toEqual(expect.arrayContaining(['wk', 'bk']));
  }
  expect(samePlacement({ a1: 'wr' }, { a1: 'wr', b1: '' })).toBe(true);
  expect(samePlacement({ a1: 'wr' }, { a2: 'wr' })).toBe(false);
});
it('finds visualization books among the files', () => {
  const files = { '/content/a/visualization.yaml': 'title: T\nauthor: A\nintro: I\nchapters: []', '/content/b/book.yaml': 'title: X' };
  expect(visualBooks(files).map((b) => [b.id, b.title])).toEqual([['a', 'T']]);
});
