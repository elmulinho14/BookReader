import { expect, it } from 'vitest';
import { type Score, comparable } from '../src/engine';

const cp = (value: number): Score => ({ type: 'cp', value });
const mate = (value: number): Score => ({ type: 'mate', value });

it.each([
  ['nearly equal', cp(100), cp(50), true],
  ['clearly worse', cp(150), cp(50), false],
  ['still clearly winning', cp(445), cp(257), true],
  ['winning, but most of the advantage is gone', cp(900), cp(300), false],
  ['a missed mate', mate(3), cp(900), false],
  ['another mate', mate(2), mate(5), true],
])('%s', (_, book, played, ok) => expect(comparable(book, played)).toBe(ok));
