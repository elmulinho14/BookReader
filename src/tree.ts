import { Chess } from 'chess.js';

export type Color = 'w' | 'b';

/** A position in the variation tree, together with the move that led to it. children[0] is the mainline. */
export interface Node {
  id: number;
  san: string;
  uci: string;
  color: Color;
  moveNo: number;
  fen: string;
  glyph: string;
  evaluation: string;
  before: string;
  after: string;
  /** Points the author awards on reaching this move. */
  points: number;
  /** On a weaker solver move the author still rewards: the most the rest of the exercise can then be worth. */
  partial: number;
  /** Set on a solver's alternative that the author calls good as well. */
  good: boolean;
  parent: Node | null;
  children: Node[];
}

const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*']);
const EVALS = new Set(['+-', '-+', '=', '±', '∓', '⩲', '⩱', '∞']);

/** Parses PGN movetext with nested variations and comments. Throws on any illegal move or wrong check/mate sign. */
export function parseTree(fen: string, movetext: string): Node {
  let nextId = 0;
  const blank = (): Node => ({
    id: nextId++, san: '', uci: '', color: 'w', moveNo: 0, fen, glyph: '', evaluation: '',
    before: '', after: '', points: 0, partial: 0, good: false, parent: null, children: [],
  });
  new Chess(fen); // validates the position
  const root = blank();
  let cur = root;
  let pendingBefore = '';
  let fresh = false; // just after "(" and before its first move
  const stack: Node[] = [];

  for (const token of movetext.match(/\{[^}]*\}|[()]|[^\s(){}]+/g) ?? []) {
    if (token === '(') {
      if (!cur.parent) throw new Error('Variation before any move');
      stack.push(cur);
      cur = cur.parent;
      fresh = true;
    } else if (token === ')') {
      const back = stack.pop();
      if (!back || fresh) throw new Error('Empty or unbalanced variation');
      cur = back;
    } else if (token.startsWith('{')) {
      const target = cur;
      const text = token.slice(1, -1)
        .replace(/\[%(pts|partial) (\d+)\]/g, (_, key: string, n: string) => {
          if (key === 'pts') target.points = Number(n);
          else target.partial = Number(n);
          return '';
        })
        .replace('[%good]', () => { target.good = true; return ''; })
        .replace(/\s+/g, ' ').trim();
      if (!text) continue;
      if (fresh) pendingBefore = text;
      else cur.after = cur.after ? `${cur.after} ${text}` : text;
    } else if (EVALS.has(token)) {
      cur.evaluation = token;
    } else if (RESULTS.has(token)) {
      cur.evaluation = token;
    } else {
      const match = /^(?:\d+\.+)?([^!?]*)([!?]{0,2})$/.exec(token);
      if (!match) throw new Error(`Cannot read "${token}"`);
      const [, san, glyph] = match;
      if (!san) continue; // a bare move number
      const chess = new Chess(cur.fen);
      const moveNo = chess.moveNumber();
      let move;
      try {
        move = chess.move(san);
      } catch {
        throw new Error(`Illegal move ${token} in ${cur.fen}`);
      }
      const sign = (s: string) => (/[+#]$/.exec(s) ?? [''])[0];
      if (sign(move.san) !== sign(san)) throw new Error(`${token} should be ${move.san} in ${cur.fen}`);
      const node: Node = {
        ...blank(), san: move.san, uci: move.from + move.to + (move.promotion ?? ''), color: move.color,
        moveNo, fen: chess.fen(), glyph, before: pendingBefore, parent: cur, children: [],
      };
      if (cur.children.some((c) => c.uci === node.uci)) throw new Error(`Duplicate variation ${token}`);
      cur.children.push(node);
      cur = node;
      pendingBefore = '';
      fresh = false;
    }
  }
  if (stack.length) throw new Error('Unbalanced variation');
  return root;
}

export function* walk(node: Node): Generator<Node> {
  for (const child of node.children) {
    yield child;
    yield* walk(child);
  }
}

export const turnOf = (fen: string): Color => fen.split(' ')[1] as Color;

export const moveLabel = (n: Node, withNumber: boolean): string =>
  (n.color === 'w' ? `${n.moveNo}.` : withNumber ? `${n.moveNo}...` : '') + n.san + n.glyph;

/** The tree as PGN movetext, for copying. */
export function toPgn(root: Node): string {
  const comment = (s: string) => (s ? ` {${s}}` : '');
  const line = (from: Node): string => {
    let out = '';
    let p = from;
    let num = true;
    while (p.children.length) {
      const [main, ...sides] = p.children;
      out += ` ${moveLabel(main, num)}${comment(main.after)}`;
      for (const s of sides) out += ` (${s.before ? `{${s.before}} ` : ''}${moveLabel(s, true)}${comment(s.after)}${line(s)})`;
      num = sides.length > 0 || !!main.after;
      p = main;
    }
    return out;
  };
  return `[SetUp "1"]\n[FEN "${root.fen}"]\n\n${(comment(root.after) + line(root)).trim()} *`;
}
