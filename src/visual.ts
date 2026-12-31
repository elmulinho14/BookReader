import { Chess, type Color, type PieceSymbol, SQUARES, type Square } from 'chess.js';
import { parse } from 'yaml';
import type { Attempt } from './solve';
import { type Node, parseTree } from './tree';

/** A position and moves to play through in the head. The moves are given, not searched for. */
export interface VisualExercise {
  id: number;
  players: string;
  event: string;
  fen: string;
  moves: string;
  /** Shown with the moves. */
  before: string;
  /** The author's remarks and verdict, shown after answering. */
  after: string;
  /** An extra question from the author, answered in `after`. */
  ask?: string;
}
export interface VisualChapter { number: number; title: string; intro: string; exercises: VisualExercise[] }
export interface VisualBook { id: string; title: string; author: string; intro: string; chapters: VisualChapter[] }

const FILE = /([^/]+)\/visualization\.yaml$/;
export function visualBooks(files: Record<string, string>): VisualBook[] {
  return Object.entries(files).flatMap(([path, source]) => {
    const id = FILE.exec(path)?.[1];
    return id ? [{ ...(parse(source) as Omit<VisualBook, 'id'>), id }] : [];
  });
}

/** 1: the starting position stays in view, 2: an empty board, 3: nothing. */
export type Level = 1 | 2 | 3;
/** The order in which they get harder. */
export const LEVELS: Level[] = [1, 2, 3];
export const LEVEL_NAMES: Record<Level, string> = { 1: 'Pozicija se vidi', 2: 'Prazna tabla', 3: 'Bez table' };

/** A piece as colour and type, for example "wq". An empty square is "". */
export type Piece = `${Color}${PieceSymbol}` | '';
export type Placement = Partial<Record<Square, Piece>>;

export function placement(fen: string): Placement {
  const out: Placement = {};
  for (const row of new Chess(fen).board()) for (const p of row) if (p) out[p.square] = `${p.color}${p.type}`;
  return out;
}
export const count = (p: Placement): number => Object.keys(p).length;

export interface Line { root: Node; nodes: Node[]; start: Placement; final: Placement; /** Squares some piece left, entered or was taken on. */ touched: Square[] }
const lines = new WeakMap<VisualExercise, Line>();
export function lineOf(e: VisualExercise): Line {
  let line = lines.get(e);
  if (!line) {
    const root = parseTree(e.fen, e.moves);
    const nodes: Node[] = [];
    for (let n = root.children[0]; n; n = n.children[0]) nodes.push(n);
    const touched = new Set<Square>();
    let before = placement(e.fen);
    for (const n of nodes) {
      const after = placement(n.fen);
      for (const s of SQUARES) if (before[s] !== after[s]) touched.add(s);
      before = after;
    }
    line = { root, nodes, start: placement(e.fen), final: before, touched: [...touched] };
    lines.set(e, line);
  }
  return line;
}
export const plies = (e: VisualExercise): number => lineOf(e).nodes.length;

const ORDER = ['q', 'r', 'b', 'n', 'p'] as const;
/** White's pieces minus Black's, by type. */
type Balance = number[];
const balance = (p: Placement): Balance =>
  ORDER.map((t) => Object.values(p).reduce((s, x) => s + (x === `w${t}` ? 1 : x === `b${t}` ? -1 : 0), 0));

const NAMES = { q: ['damu', 'dame', 'dama'], r: ['topa', 'topa', 'topova'], b: ['lovca', 'lovca', 'lovaca'], n: ['skakača', 'skakača', 'skakača'], p: ['pešaka', 'pešaka', 'pešaka'] };
function balanceText(b: Balance): string {
  const side = (sign: number) => ORDER.flatMap((t, i) => {
    const n = b[i] * sign;
    return n <= 0 ? [] : n === 1 ? [NAMES[t][0]] : [`${n} ${NAMES[t][n < 5 ? 1 : 2]}`];
  });
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} i ${xs.at(-1)}` : xs[0]);
  const [w, k] = [side(1), side(-1)];
  if (!w.length && !k.length) return 'Materijal je jednak.';
  // A bishop for a knight is level material, as the author counts it.
  if (!b[0] && !b[1] && !b[4] && b[2] === -b[3]) return `Jednako: beli ima ${list(w)}, crni ${list(k)}.`;
  return [w.length && `Beli ima više: ${list(w)}.`, k.length && `Crni ima više: ${list(k)}.`].filter(Boolean).join(' ');
}
export const materialText = (p: Placement): string => balanceText(balance(p));

export type Question =
  | { kind: 'material'; options: string[]; answer: string }
  | { kind: 'square'; square: Square; answer: Piece }
  | { kind: 'find'; piece: Exclude<Piece, ''>; answer: Square[] };
export type Answer = string | Square[];

type Random = () => number;
const shuffle = <T>(xs: T[], random: Random): T[] =>
  xs.map((x) => [random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

/** The author's question about material and three about where things are. Counting captures is not enough to answer those. */
export function questions(e: VisualExercise, level: Level, random: Random = Math.random): Question[] {
  const { nodes, start, final, touched } = lineOf(e);
  const right = materialText(final);
  const b = balance(final);
  const pawn = (d: number) => balanceText(b.map((n, i) => (i === 4 ? n + d : n)));
  // Likely slips first: a recapture missed, or nothing counted at all.
  const slips = [materialText(placement(nodes.at(-2)?.fen ?? e.fen)), materialText(start), ...shuffle([pawn(1), pawn(-1)], random), pawn(2)];
  const wrong = [...new Set(slips)].filter((x) => x !== right).slice(0, 3);

  const mixed = shuffle(touched, random);
  const first = mixed[0];
  // Whoever followed the moves with the position in view is asked only about what changed; otherwise what stayed is just as hard.
  const still = shuffle(Object.keys(start) as Square[], random).find((s) => !touched.includes(s));
  const second = (level > 1 && still) || mixed.find((s) => s !== first && !final[s] !== !final[first]) || mixed[1];

  const where = (p: Piece, on: Placement) => (Object.keys(on) as Square[]).filter((s) => on[s] === p).sort();
  const known = [...new Set(Object.values(start))].filter((p): p is Exclude<Piece, ''> => !!p && p[1] !== 'p');
  const moved = known.filter((p) => String(where(p, start)) !== String(where(p, final)));
  const piece = shuffle(level === 1 && moved.length ? moved : known, random)[0];

  return [
    { kind: 'material', options: shuffle([right, ...wrong], random), answer: right },
    ...[first, second].map((square) => ({ kind: 'square' as const, square, answer: final[square] ?? '' })),
    { kind: 'find', piece, answer: where(piece, final) },
  ];
}
export const isRight = (q: Question, a: Answer): boolean =>
  (q.kind === 'find' ? String([...a].sort()) === String(q.answer) : a === q.answer);

/** The whole final position is rebuilt only when it is small enough to do on a phone. */
export const REBUILD_MAX = 8;
export const samePlacement = (a: Placement, b: Placement): boolean => SQUARES.every((s) => (a[s] || '') === (b[s] || ''));

/** The first try at an exercise on one level. It is an Attempt, so it is saved and merged like the ones from books. */
export interface Result extends Attempt { clarity: number; seconds: number }
export function result(wrong: number, peeks: number, clarity: number, seconds: number): Result {
  return { step: 0, earned: wrong || peeks ? 0 : 1, mistakes: wrong, helps: peeks, cap: null, done: true, clarity, seconds };
}
export const resultKey = (id: number, level: Level): string => `${id}/${level}`;

export interface Done { plies: number; result: Result }
const RECENT = 10;
const ENOUGH = 5;
const share = (xs: Done[]) => xs.filter((x) => x.result.earned).length / xs.length;
const latest = (xs: Done[]) => [...xs].sort((a, b) => (b.result.doneAt ?? 0) - (a.result.doneAt ?? 0)).slice(0, RECENT);

/** The greatest length still answered right at least 80% of the time, from the last ten of that length. Null until five are done. */
export function barrier(done: Done[]): number | null {
  const lengths = [...new Set(done.map((d) => d.plies))].sort((a, b) => b - a);
  return lengths.find((n) => {
    const xs = latest(done.filter((d) => d.plies === n));
    return xs.length >= ENOUGH && share(xs) >= 0.8;
  }) ?? null;
}
/** Eight of the last ten right means the next level is worth trying. */
export const readyForNext = (done: Done[]): boolean => done.length >= RECENT && share(latest(done)) >= 0.8;

export const WARMUP = { min: 3, max: 12 };
/** Kings and a few other pieces from a real final position, so that they stand where pieces do stand. */
export function warmup(e: VisualExercise, size: number, random: Random = Math.random): Placement {
  const all = Object.entries(lineOf(e).final) as [Square, Piece][];
  const kings = all.filter(([, p]) => p[1] === 'k');
  const rest = shuffle(all.filter(([, p]) => p[1] !== 'k'), random);
  return Object.fromEntries([...kings, ...rest].slice(0, size));
}
