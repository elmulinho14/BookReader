import { describe, expect, it } from 'vitest';
import { advance, compile, help, maxPoints, mistake, newAttempt, note, partial, skipVariation, type Attempt } from '../src/solve';
import { parseTree, toPgn, walk } from '../src/tree';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const show = (moves: string) =>
  compile(parseTree(START, moves)).map((s) => `${s.kind}:${s.node.san || 'start'}${s.branch ? `(${s.branch.index}/${s.branch.total})` : ''}`);
const run = (a: Attempt, steps: ReturnType<typeof compile>, n: number) => {
  for (let i = 0; i < n; i++) a = advance(a, steps);
  return a;
};

describe('parseTree', () => {
  it('keeps nested variations, comments and awards', () => {
    const root = parseTree(START, '{intro} 1.e4! e5 ({Or} 1...c5 {Sicilian} 2.Nf3 (2.c3 d5)) 2.Nf3 {[%pts 2] good} +-');
    const [e4] = root.children;
    expect(root.after).toBe('intro');
    expect(e4.glyph).toBe('!');
    expect(e4.children.map((n) => [n.san, n.before, n.after])).toEqual([['e5', '', ''], ['c5', 'Or', 'Sicilian']]);
    expect(e4.children[1].children.map((n) => n.san)).toEqual(['Nf3', 'c3']);
    expect(e4.children[0].children[0]).toMatchObject({ points: 2, after: 'good', evaluation: '+-' });
  });
  it('reads the mark for alternatives the author also likes', () => {
    const [e4, d4] = parseTree(START, '1.e4 ({Also} 1.d4 {[%good] fine})').children;
    expect([e4.good, d4.good, d4.after]).toEqual([false, true, 'fine']);
  });
  it('rejects illegal moves and false check signs', () => {
    expect(() => parseTree(START, '1.e5')).toThrow(/Illegal/);
    expect(() => parseTree(START, '1.e4+')).toThrow(/should be e4/);
    expect(() => parseTree(START, '1.e4 (1.d4')).toThrow(/Unbalanced/);
  });
  it('survives a round trip through PGN', () => {
    const a = parseTree(START, '1.e4 e5 (1...c5 2.Nf3 (2.c3)) (1...e6 2.d4) 2.Nf3 Nc6');
    const b = parseTree(START, toPgn(a).split('\n\n')[1]);
    expect([...walk(b)].map((n) => n.fen)).toEqual([...walk(a)].map((n) => n.fen));
  });
});

describe('compile', () => {
  it('solves the mainline before the sidelines, at every depth', () => {
    expect(show('1.e4 e5 (1...c5 2.Nf3 d6 (2...e6 3.d4) 3.d4) (1...e6 2.d4) 2.Nf3')).toEqual([
      'find:e4',
      'reply:e5(1/3)', 'find:Nf3', 'back:e4',
      'reply:c5(2/3)', 'find:Nf3', 'reply:d6(1/2)', 'find:d4', 'back:Nf3', 'reply:e6(2/2)', 'find:d4', 'back:e4',
      'reply:e6(3/3)', 'find:d4',
    ]);
  });
  it('puts a sideline with points before a mainline without them', () => {
    expect(show('1.e4 e5 (1...c5 2.Nf3) (1...e6 2.d4 {[%pts 1]}) 2.Nf3')).toEqual([
      'find:e4', 'reply:e6(1/3)', 'find:d4', 'back:e4', 'reply:e5(2/3)', 'find:Nf3', 'back:e4', 'reply:c5(3/3)', 'find:Nf3',
    ]);
  });
  it('ignores solver alternatives and unanswered replies', () => {
    expect(show('1.e4 (1.d4 d5 2.c4) e5 (1...c5) 2.Nf3')).toEqual(['find:e4', 'reply:e5', 'find:Nf3']);
  });
});

describe('scoring', () => {
  const steps = compile(parseTree(START, '1.e4 {[%pts 1]} e5 (1...c5 2.Nf3) 2.Nf3 {[%pts 2]} Nc6 3.Bb5'));
  it('awards everything for a clean solution', () => {
    const a = run(newAttempt(), steps, steps.length);
    expect(a).toMatchObject({ earned: 3, done: true });
    expect(maxPoints(steps)).toBe(3);
  });
  it('a mistake in a sideline without points costs nothing', () => {
    const a = run(mistake(run(newAttempt(), steps, 7)), steps, steps.length - 7);
    expect(a).toMatchObject({ earned: 3, mistakes: 1, done: true });
  });
  it('a mistake costs the award its line leads to, and no other', () => {
    const own = compile(parseTree(START, '1.e4 e5 (1...c5 2.Nf3 {[%pts 1]}) 2.Nf3 Nc6 3.Bb5 {[%pts 2]}'));
    const at = (san: string, ply: number) => own.findIndex((s) => s.kind === 'find' && s.node.san === san && s.node.parent!.san === ['', 'c5', 'e5', 'Nc6'][ply]);
    const wrongAt = (i: number) => run(mistake(run(newAttempt(), own, i), 'h3'), own, own.length - i).earned;
    expect(wrongAt(at('Nf3', 1))).toBe(2);
    expect(wrongAt(at('Nf3', 2))).toBe(1);
    expect(wrongAt(at('Bb5', 3))).toBe(1);
    expect(wrongAt(0)).toBe(0);
  });
  it('the first answer decides: a mistake after an equally good move costs nothing', () => {
    const good = note(newAttempt(), 'good', 'd4');
    expect(run(mistake(good, 'h3'), steps, steps.length).earned).toBe(3);
    expect(run(note(mistake(newAttempt(), 'h3'), 'good', 'd4'), steps, steps.length).earned).toBe(2);
  });
  it('help costs the award; mistakes after the last award cost nothing', () => {
    expect(run(help(newAttempt()), steps, steps.length).earned).toBe(2);
    expect(run(mistake(run(newAttempt(), steps, 6)), steps, steps.length - 6).earned).toBe(3);
  });
  it('partial credit caps the next award', () => {
    const a = run(partial(run(newAttempt(), steps, 2), 1), steps, steps.length - 2);
    expect(a).toMatchObject({ earned: 2, mistakes: 0 });
  });
  it('a first answer worth part of the points keeps them, whatever is tried next', () => {
    const own = compile(parseTree(START, '1.d4 {[%pts 3]} (1.e4 {[%partial 2]}) (1.Nf3 {[%partial 1]}) 1...d5 2.c4'));
    const finish = (a: Attempt) => run(a, own, own.length).earned;
    const e4 = partial(newAttempt(), 2, 'e4');
    expect(finish(mistake(e4, 'h3'))).toBe(2);
    expect(finish(help(e4))).toBe(2);
    expect(finish(partial(e4, 1, 'Nf3'))).toBe(2);
    expect(finish(partial(mistake(newAttempt(), 'h3'), 2, 'e4'))).toBe(0);
  });
  it('partial credit limits everything that is left, not just one award', () => {
    expect(run(partial(newAttempt(), 1), steps, steps.length).earned).toBe(1);
    expect(run(partial(newAttempt(), 3), steps, steps.length).earned).toBe(3);
  });
  it('skipping stops at the return and forfeits only the points inside that line', () => {
    const a = skipVariation(run(newAttempt(), steps, 2), steps);
    expect(steps[a.step].kind).toBe('back');
    expect(run(a, steps, steps.length - a.step).earned).toBe(1);
    expect(skipVariation(run(newAttempt(), steps, 7), steps)).toMatchObject({ earned: 3, done: true });
  });
});
