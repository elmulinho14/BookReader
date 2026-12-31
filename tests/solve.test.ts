import { describe, expect, it } from 'vitest';
import { advance, compile, help, maxPoints, mistake, newAttempt, partial, skipVariation, type Attempt } from '../src/solve';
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
  it('solves sidelines before the mainline, at every depth', () => {
    expect(show('1.e4 e5 (1...c5 2.Nf3 d6 (2...e6 3.d4) 3.d4) (1...e6 2.d4) 2.Nf3')).toEqual([
      'find:e4',
      'reply:c5(1/3)', 'find:Nf3', 'reply:e6(1/2)', 'find:d4', 'back:Nf3', 'reply:d6(2/2)', 'find:d4', 'back:e4',
      'reply:e6(2/3)', 'find:d4', 'back:e4',
      'reply:e5(3/3)', 'find:Nf3',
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
  it('a mistake in a sideline costs the next award only', () => {
    const a = run(mistake(run(newAttempt(), steps, 2)), steps, steps.length - 2);
    expect(a).toMatchObject({ earned: 1, mistakes: 1, done: true });
  });
  it('help costs the award; mistakes after the last award cost nothing', () => {
    expect(run(help(newAttempt()), steps, steps.length).earned).toBe(2);
    expect(run(mistake(run(newAttempt(), steps, 6)), steps, steps.length - 6).earned).toBe(3);
  });
  it('partial credit caps the next award', () => {
    const a = run(partial(run(newAttempt(), steps, 5), 1), steps, steps.length - 5);
    expect(a).toMatchObject({ earned: 2, mistakes: 0 });
  });
  it('partial credit limits everything that is left, not just one award', () => {
    expect(run(partial(newAttempt(), 1), steps, steps.length).earned).toBe(1);
    expect(run(partial(newAttempt(), 3), steps, steps.length).earned).toBe(3);
  });
  it('skipping a sideline stops at the return and forfeits its section', () => {
    const a = skipVariation(run(newAttempt(), steps, 2), steps);
    expect(steps[a.step].kind).toBe('back');
    expect(run(a, steps, steps.length - a.step).earned).toBe(1);
  });
});
