import { expect, it } from 'vitest';
import { advance, awards, compile, maxPoints, mistake, newAttempt } from '../src/solve';
import { parseTree } from '../src/tree';

const steps = compile(parseTree('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', '1.e4 {[%pts 1]} 1...Ke7 (1...Kd7 2.e5) 2.Ke2 {[%pts 2]}'));

it('lists awards with the moves they depend on, sidelines included', () => {
  expect(awards(steps).map((a) => [a.node.san, a.node.points, a.moves, a.sidelines])).toEqual([['e4', 1, 1, false], ['Ke2', 2, 2, true]]);
});
it('records tries and what each award brought', () => {
  let a = newAttempt();
  a = advance(a, steps);
  while (steps[a.step].kind !== 'find') a = advance(a, steps);
  a = mistake(a, 'Kd2');
  while (!a.done) a = advance(a, steps);
  expect(a.awards!.map(([, p]) => p)).toEqual([1, 0]);
  expect(a.awards!.map(([s]) => s)).toEqual(awards(steps).map((x) => x.step));
  expect(a.tries).toEqual([{ step: 2, kind: 'wrong', san: 'Kd2' }]);
  expect(a.earned).toBeLessThan(maxPoints(steps));
});
