import { Chess, type Square } from 'chess.js';
import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { h } from './dom';
import { turnOf } from './tree';

const PIECES = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' } as const;
const keys = (uci?: string) => (uci ? [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key] : undefined);

/** The chessboard: legal moves only, drag or click, promotion choice, right-click arrows. */
export class Board {
  readonly el = h('div.board-wrap');
  private cg: Api;
  private fen = '';
  orientation: 'white' | 'black' = 'white';

  constructor(private onMove: (uci: string) => void) {
    const surface = h('div.board');
    this.el.append(surface);
    this.cg = Chessground(surface, {
      animation: { duration: 180 },
      highlight: { lastMove: true, check: true },
      premovable: { enabled: false },
      movable: { free: false, showDests: true, events: { after: (from, to) => this.played(from, to) } },
    });
  }

  set(fen: string, opts: { last?: string; movable: boolean; shapes?: DrawShape[] }) {
    this.fen = fen;
    this.el.querySelector('.promotion')?.remove();
    const chess = new Chess(fen);
    const dests = new Map<Key, Key[]>();
    if (opts.movable)
      for (const m of chess.moves({ verbose: true })) dests.set(m.from, [...(dests.get(m.from) ?? []), m.to]);
    const turn = turnOf(fen) === 'w' ? 'white' : 'black';
    this.cg.set({
      fen, orientation: this.orientation, turnColor: turn, lastMove: keys(opts.last), check: chess.inCheck(),
      movable: { color: opts.movable ? turn : undefined, dests },
    });
    this.cg.setAutoShapes(opts.shapes ?? []);
  }

  /** Draws arrows without touching the position, so a drag or promotion in progress survives. */
  shapes(shapes: DrawShape[]) { this.cg.setAutoShapes(shapes); }

  flip() {
    this.orientation = this.orientation === 'white' ? 'black' : 'white';
    this.cg.set({ orientation: this.orientation });
  }

  destroy() { this.cg.destroy(); }

  private played(from: Key, to: Key) {
    const piece = new Chess(this.fen).get(from as Square);
    if (piece?.type !== 'p' || !/[18]$/.test(to)) return this.onMove(from + to);
    const choose = (e: Event, p: string) => { e.stopPropagation(); overlay.remove(); this.onMove(from + to + p); };
    const overlay = h('div.promotion', { onclick: () => this.set(this.fen, { movable: true }) },
      ...Object.entries(PIECES).map(([p, name]) =>
        h('button.cg-wrap', { onclick: (e: Event) => choose(e, p), 'aria-label': name },
          h('piece', { className: `${name} ${piece.color === 'w' ? 'white' : 'black'}` }))));
    this.el.append(overlay);
  }
}

export const arrow = (uci: string, brush = 'green'): DrawShape =>
  ({ orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush });
export const circle = (square: string, brush = 'green'): DrawShape => ({ orig: square as Key, brush });

/** Plays a UCI move; null when it is illegal. */
export function play(fen: string, uci: string): { fen: string; san: string; mate: boolean } | null {
  const chess = new Chess(fen);
  try {
    const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { fen: chess.fen(), san: m.san, mate: chess.isCheckmate() };
  } catch {
    return null;
  }
}

/** Numbered move text for a line of UCI moves. */
export function lineText(fen: string, ucis: string[]): string {
  const out: string[] = [];
  for (const [i, uci] of ucis.entries()) {
    const [, turn, , , , no] = fen.split(' ');
    const m = play(fen, uci);
    if (!m) break;
    out.push((turn === 'w' ? `${no}.` : i === 0 ? `${no}...` : '') + m.san);
    fen = m.fen;
  }
  return out.join(' ');
}
