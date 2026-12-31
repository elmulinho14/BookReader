import { Board, arrow, lineText, play } from './board';
import { figurines, h, plural } from './dom';
import { type Line, engine, scoreText } from './engine';
import { type Node, moveLabel, toPgn, turnOf } from './tree';

/** Renders moves with nested variations. Only nodes passing `visible` are shown. */
export function renderMoves(root: Node, current: Node | null, onClick: ((n: Node) => void) | null, visible: (n: Node) => boolean = () => true): HTMLElement {
  const text = (s: string, cls: string) => (s ? h(`span.${cls}`, {}, `${figurines(s)} `) : null);
  const move = (n: Node, num: boolean) =>
    h('button.move', { className: `move${n === current ? ' current' : ''}`, disabled: !onClick, onclick: () => onClick?.(n) },
      figurines(moveLabel(n, num)) + (n.evaluation ? ` ${n.evaluation}` : ''),
      n.points ? h('span.points', { title: plural(n.points, 'poen', 'poena', 'poena') }, `★${n.points}`) : null);
  // A remark that continues the sentence (", but...") follows its move without a space.
  const gap = (s: string) => (/^[,.;:]/.test(s) ? '' : ' ');
  const line = (from: Node, into: HTMLElement, num = true) => {
    for (let p = from; p.children.length; p = p.children[0]) {
      const [main, ...sides] = p.children;
      const shown = visible(main);
      if (shown) {
        into.append(...[text(main.before, 'note'), move(main, num), gap(main.after), text(main.after, 'comment')].filter((x) => x != null));
      }
      const shownSides = sides.filter(visible);
      for (const s of shownSides) {
        const block = h('div.sideline', {}, text(s.before, 'note'), move(s, true), gap(s.after), text(s.after, 'comment'));
        line(s, block, !!s.after);
        into.append(block);
      }
      if (!shown) break;
      num = shownSides.length > 0 || !!main.after;
    }
  };
  const el = h('div.moves', {}, root.after && visible(root) ? h('p.comment', {}, figurines(root.after)) : null);
  line(root, el);
  return el;
}

const copy = (what: () => string) => async (e: Event) => {
  const button = e.currentTarget as HTMLButtonElement;
  const label = button.textContent;
  await navigator.clipboard.writeText(what());
  button.textContent = 'Kopirano';
  setTimeout(() => (button.textContent = label), 1200);
};

/** A board for reading a variation tree: step through it, try your own moves, switch the engine on. */
export class Study {
  readonly boardEl: HTMLElement;
  readonly movesEl = h('div');
  private board = new Board((uci) => this.played(uci));
  private banner = h('div.banner');
  private lines = h('div.engine-lines');
  private engineOn = false;
  private explore: { fen: string; uci: string }[] = [];
  private current: Node;
  private onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const action = { ArrowRight: () => this.next(), ArrowLeft: () => this.prev(), ArrowUp: () => this.first(), ArrowDown: () => this.last(), f: () => this.board.flip() }[e.key];
    if (action) { e.preventDefault(); action(); }
  };

  constructor(private root: Node, private hidden = false) {
    this.current = root;
    this.board.orientation = turnOf(root.fen) === 'w' ? 'white' : 'black';
    const button = (label: string, title: string, onclick: (e: Event) => void) => h('button', { title, 'aria-label': title, onclick }, label);
    const engineButton = button('Stockfish', 'Uključi ili isključi analizu', () => {
      this.engineOn = !this.engineOn;
      engineButton.classList.toggle('on', this.engineOn);
      this.lines.classList.toggle('on', this.engineOn);
      this.analyse();
      this.follow();
    });
    this.boardEl = h('div.board-col', {}, this.board.el,
      h('div.toolbar', {},
        button('⏮', 'Početak (↑)', () => this.first()), button('◀', 'Nazad (←)', () => this.prev()),
        button('▶', 'Napred (→)', () => this.next()), button('⏭', 'Kraj (↓)', () => this.last()),
        button('⇅', 'Okreni tablu (f)', () => this.board.flip()), engineButton,
        button('FEN', 'Kopiraj poziciju', copy(() => this.fen)),
        button('PGN', 'Kopiraj varijante', copy(() => (this.hidden ? toPgn({ ...this.root, children: [], after: '' }) : toPgn(this.root))))),
      this.banner, this.lines);
    addEventListener('keydown', this.onKey);
    this.render();
  }

  get fen() { return this.explore.at(-1)?.fen ?? this.current.fen; }

  reveal() { this.hidden = false; this.goto(this.root); }

  destroy() {
    removeEventListener('keydown', this.onKey);
    if (this.engineOn) engine.stop();
    this.engineOn = false;
    this.board.destroy();
  }

  goto(n: Node) { this.current = n; this.explore = []; this.render(); }
  private first() { this.goto(this.root); }
  private last() {
    if (this.hidden) return;
    let n = this.current;
    while (n.children.length) n = n.children[0];
    this.goto(n);
  }
  private next() { if (!this.hidden && !this.explore.length && this.current.children.length) this.goto(this.current.children[0]); }
  private prev() {
    if (this.explore.length) { this.explore.pop(); this.render(); } else if (this.current.parent) this.goto(this.current.parent);
  }
  private played(uci: string) {
    const known = !this.hidden && !this.explore.length && this.current.children.find((c) => c.uci === uci);
    if (known) return this.goto(known);
    const m = play(this.fen, uci);
    if (m) this.explore.push({ fen: m.fen, uci });
    this.render();
  }

  private render() {
    this.board.set(this.fen, { last: this.explore.at(-1)?.uci ?? this.current.uci, movable: true });
    this.banner.replaceChildren(...(this.explore.length
      ? [h('span', {}, `Tvoja varijanta: ${figurines(lineText(this.current.fen, this.explore.map((x) => x.uci)))}`),
        h('button', { onclick: () => this.goto(this.current) }, this.hidden ? 'Vrati poziciju' : 'Nazad na liniju')]
      : []));
    this.movesEl.replaceChildren(...(this.hidden ? [] : [renderMoves(this.root, this.explore.length ? null : this.current, (n) => this.goto(n))]));
    this.follow();
    this.analyse();
  }

  /** Keeps the current move in sight. The board stays where it is: on phones only the text next to it scrolls. */
  private follow() {
    const target = this.movesEl.querySelector('.current') ?? this.movesEl.firstElementChild;
    const panel = this.movesEl.closest('.panel');
    if (!target || !panel) return;
    if (getComputedStyle(panel).overflowY !== 'auto') { target.scrollIntoView({ block: 'nearest' }); return; }
    const box = panel.getBoundingClientRect();
    const y = target.getBoundingClientRect().top - box.top;
    // Leave room below the move for the author's remark.
    if (y < 0 || y > box.height * 0.65) panel.scrollTop += y - box.height * 0.2;
  }

  private async analyse() {
    this.lines.replaceChildren();
    if (!this.engineOn) { engine.stop(); this.board.shapes([]); return; }
    const fen = this.fen;
    const show = (lines: Line[]) => {
      if (!this.engineOn || fen !== this.fen) return;
      this.lines.replaceChildren(...lines.map((l) => h('div', {}, h('b', {}, scoreText(l.score, fen)), ` ${figurines(lineText(fen, l.pv.slice(0, 8)))}`)),
        h('small', {}, `dubina ${lines[0].depth}`));
      this.board.shapes([arrow(lines[0].pv[0], 'paleBlue')]);
    };
    let shown = 0;
    try {
      const lines = await engine.search({ fen, multipv: 3, go: 'go movetime 8000', onLines: (l) => { if (performance.now() - shown > 250) { shown = performance.now(); show(l); } } });
      if (lines?.length) show(lines);
      else if (lines) this.lines.replaceChildren('Partija je završena.');
    } catch (e) {
      this.lines.replaceChildren((e as Error).message);
    }
  }
}
