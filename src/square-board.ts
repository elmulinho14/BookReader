import type { Square } from 'chess.js';
import { Chessground } from 'chessground';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { h } from './dom';
import type { Piece, Placement } from './visual';

const ROLES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' } as const;
const ACCUSATIVE = { k: 'kralja', q: 'damu', r: 'topa', b: 'lovca', n: 'skakača', p: 'pešaka' } as const;
type Real = Exclude<Piece, ''>;
const parts = (p: Real) => [p[0], p[1]] as ['w' | 'b', keyof typeof ROLES];

export const pieceName = (p: Real): string => {
  const [color, type] = parts(p);
  return `${type === 'q' ? (color === 'w' ? 'belu' : 'crnu') : color === 'w' ? 'belog' : 'crnog'} ${ACCUSATIVE[type]}`;
};
/** A button with a drawn piece on it. */
export function pieceButton(p: Real, onclick: () => void): HTMLElement {
  const [color, type] = parts(p);
  return h('button.cg-wrap', { onclick, 'aria-label': pieceName(p), title: pieceName(p) },
    h('piece', { className: `${ROLES[type]} ${color === 'w' ? 'white' : 'black'}` }));
}
export const PIECES: Real[] = ['wk', 'wq', 'wr', 'wb', 'wn', 'wp', 'bk', 'bq', 'br', 'bb', 'bn', 'bp'];

/** A board for looking at and tapping squares. It holds any placement, even an empty one, and knows no rules. */
export class SquareBoard {
  readonly el = h('div.board-wrap');
  onTap: (s: Square) => void = () => {};
  private cover = h('div.cover', { hidden: true }, 'Tabla je sakrivena');
  private cg;

  constructor() {
    const surface = h('div.board', { onclick: (e: MouseEvent) => {
      const box = surface.getBoundingClientRect();
      const at = (x: number, size: number) => Math.min(7, Math.max(0, Math.floor((x / size) * 8)));
      this.onTap(`${'abcdefgh'[at(e.clientX - box.left, box.width)]}${8 - at(e.clientY - box.top, box.height)}` as Square);
    } });
    this.el.append(surface, this.cover);
    this.cg = Chessground(surface, { viewOnly: true, fen: '8/8/8/8/8/8/8/8', animation: { enabled: false }, drawable: { enabled: false } });
  }

  show(p: Placement) {
    this.cover.hidden = true;
    const rows = [8, 7, 6, 5, 4, 3, 2, 1].map((rank) => [...'abcdefgh'].map((file) => {
      const x = p[`${file}${rank}` as Square];
      return x ? (x[0] === 'w' ? x[1].toUpperCase() : x[1]) : '1';
    }).join(''));
    this.cg.set({ fen: rows.join('/') });
    this.mark([]);
  }
  hide() { this.show({}); this.cover.hidden = false; }
  mark(marks: [Square, string][]) { this.cg.setAutoShapes(marks.map(([s, brush]): DrawShape => ({ orig: s as Key, brush }))); }
  destroy() { this.cg.destroy(); }
}

/** Putting pieces on the board: pick one, then tap squares. Tapping a square that already has it takes it off. */
export function composer(board: SquareBoard, onDone: (p: Placement) => void): HTMLElement {
  const placed: Placement = {};
  let picked: Real | null = null;
  const buttons = PIECES.map((p) => pieceButton(p, () => pick(p)));
  const status = h('p.muted', { 'aria-live': 'polite' }, 'Izaberi figuru, pa dodirni polje.');
  const pick = (p: Real) => {
    picked = p;
    buttons.forEach((b, i) => b.classList.toggle('on', PIECES[i] === p));
    status.textContent = `Stavljaš ${pieceName(p)}. Ponovni dodir sklanja figuru.`;
  };
  board.show({});
  board.onTap = (s) => {
    if (placed[s] && (!picked || placed[s] === picked)) delete placed[s];
    else if (picked) placed[s] = picked;
    board.show(placed);
  };
  return h('div', {}, h('div.palette', {}, ...buttons), status,
    h('button.primary', { onclick: () => { board.onTap = () => {}; onDone(placed); } }, 'Proveri'));
}
