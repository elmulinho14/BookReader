import type { Square } from 'chess.js';
import { lineText } from './board';
import { figurines, h, plural } from './dom';
import { PIECES, SquareBoard, composer, pieceButton, pieceName } from './square-board';
import { type Answer, type Level, type Placement, type Question, REBUILD_MAX, type Result, type VisualExercise, count, isRight, lineOf, questions, result, samePlacement } from './visual';

export interface Given { question: Question; answer: Answer; right: boolean }
export interface Outcome { result: Result; given: Given[]; /** Whether the final position was rebuilt correctly, if it was asked for. */ rebuilt: boolean | null }

export function questionText(q: Question): string {
  if (q.kind === 'material') return 'Kakav je odnos materijala na kraju?';
  if (q.kind === 'square') return `Šta je na polju ${q.square}?`;
  return `Dodirni polja na kojima vidiš ${pieceName(q.piece)}.`;
}

/** On the first level the reader chooses whether the starting position stays in view during the questions. */
const KEEP_KEY = 'bookreader:keep-pieces';
const keepPieces = () => localStorage.getItem(KEEP_KEY) === 'yes';

/** One visualization exercise from the diagram to the last answer. Nothing is judged until the end. */
export class Drill {
  readonly boardEl: HTMLElement;
  readonly panelEl = h('div.panel');
  private board = new SquareBoard();
  private given: Given[] = [];
  private asked: Question[];
  private peeks = 0;
  private clarity = 0;
  private since = 0;
  private spent = 0;

  constructor(private e: VisualExercise, private level: Level, private heading: HTMLElement, private onDone: (o: Outcome) => void) {
    this.boardEl = h('div.board-col', {}, this.board.el);
    this.asked = questions(e, level);
    if (level === 1) this.follow();
    else this.memorize();
  }
  destroy() { this.board.destroy(); }

  private panel(...content: (HTMLElement | null)[]) {
    this.panelEl.replaceChildren(this.heading, ...content.filter((x) => x != null));
    this.panelEl.scrollTop = 0;
  }
  private memorize() {
    this.board.show(lineOf(this.e).start);
    this.panel(h('p', {}, 'Zapamti poziciju. Kad si spreman, figure nestaju i dobijaš poteze.'),
      h('button.primary', { onclick: () => this.follow() }, 'Zapamtio sam'));
  }

  private follow() {
    if (this.level === 1) this.board.show(lineOf(this.e).start);
    else if (this.level === 2) this.board.show({});
    else this.board.hide();
    this.since = performance.now();
    const pause = () => { this.spent += performance.now() - this.since; };
    const { nodes } = lineOf(this.e);
    const rate = (n: number, text: string) => h('button', { onclick: () => { pause(); this.clarity = n; this.ask(0); } }, h('b', {}, String(n)), ` ${text}`);
    this.panel(
      h('p', {}, figurines(this.e.before)),
      h('p.line-to-follow', {}, figurines(lineText(this.e.fen, nodes.map((n) => n.uci)))),
      h('p', {}, 'Odigraj poteze u glavi. Koliko jasno vidiš završnu poziciju?'),
      this.level === 1 ? h('label.option', {},
        h('input', { type: 'checkbox', checked: !keepPieces(), onchange: (ev: Event) => localStorage.setItem(KEEP_KEY, (ev.target as HTMLInputElement).checked ? 'no' : 'yes') }),
        'Skloni figure pre pitanja') : null,
      h('div.choices', {}, rate(1, 'Jasno vidim sve'), rate(2, 'Vidim većinu'), rate(3, 'Ne vidim promene')),
      this.level > 1 ? h('p', {}, h('button.link', { onclick: () => { pause(); this.peeks++; this.memorize(); } }, 'Pogledaj poziciju ponovo'), h('small', {}, ' Računa se kao pomoć.')) : null);
  }

  private ask(i: number) {
    const q = this.asked[i];
    if (!q) { this.rebuild(); return; }
    const kept = this.level === 1 && keepPieces();
    if (kept) this.board.show(lineOf(this.e).start);
    else if (this.level === 3 && q.kind !== 'find') this.board.hide();
    else this.board.show({});
    this.board.onTap = () => {};
    const answer = (a: Answer) => { this.given.push({ question: q, answer: a, right: isRight(q, a) }); this.ask(i + 1); };
    const title = [h('p.muted', {}, `Pitanje ${i + 1} od ${this.asked.length}`), h('h3', {}, questionText(q)),
      kept ? h('p.muted', {}, 'Na tabli je početna pozicija, a pitanje je o završnoj.') : null];
    if (q.kind === 'material') {
      this.panel(...title, h('div.choices', {}, ...q.options.map((o) => h('button', { onclick: () => answer(o) }, o))));
    } else if (q.kind === 'square') {
      this.panel(...title, h('div.palette', {}, ...PIECES.map((p) => pieceButton(p, () => answer(p)))),
        h('button', { onclick: () => answer('') }, 'Polje je prazno'));
    } else {
      const tapped = new Set<Square>();
      const done = h('button.primary', { onclick: () => answer([...tapped]) }) as HTMLButtonElement;
      const update = () => {
        this.board.mark([...tapped].map((s) => [s, 'blue']));
        done.textContent = tapped.size ? `Gotovo (${[...tapped].join(', ')})` : 'Nema na tabli';
      };
      this.board.onTap = (s) => { if (!tapped.delete(s)) tapped.add(s); update(); };
      update();
      this.panel(...title, done);
    }
  }

  private rebuild() {
    const { final } = lineOf(this.e);
    this.board.onTap = () => {};
    const n = count(final);
    if (n > REBUILD_MAX) { this.finish(null); return; }
    this.panel(h('h3', {}, 'Složi završnu poziciju'), h('p', {}, `Na tabli ${n === 1 ? 'je ostala' : 'je ostalo'} ${plural(n, 'figura', 'figure', 'figura')}, zajedno sa pešacima.`),
      composer(this.board, (p: Placement) => this.finish(samePlacement(p, final))));
  }

  private finish(rebuilt: boolean | null) {
    const wrong = this.given.filter((g) => !g.right).length + (rebuilt === false ? 1 : 0);
    this.onDone({ result: result(wrong, this.peeks, this.clarity, Math.round(this.spent / 1000)), given: this.given, rebuilt });
  }
}
