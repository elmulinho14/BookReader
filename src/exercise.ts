import { Board, arrow, circle, lineText, play } from './board';
import type { Exercise } from './content';
import { figurines, h, paragraphs, plural } from './dom';
import { asGoodAsBook, engine } from './engine';
import { type Attempt, type Step, advance, compile, help, maxPoints, mistake, newAttempt, note as noteTry, partial, skipVariation } from './solve';
import { renderMoves } from './study';
import { type Node, moveLabel, turnOf } from './tree';

/** The author's remark on a move. When it runs on into the line that follows, the line is included. */
function authorNote(n: Node): string {
  const line: string[] = [];
  for (let m = n.children[0]; m; m = m.children[0]) line.push(m.uci);
  return [n.after, lineText(n.fen, line)].filter(Boolean).join(' ');
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs one attempt at an exercise: the reader finds the solver's moves, the app plays the opponent. */
export class Solving {
  readonly boardEl: HTMLElement;
  readonly panelEl: HTMLElement;
  private board = new Board((uci) => void this.tried(uci));
  private steps: Step[];
  private message = h('div.message', { 'aria-live': 'polite' });
  private actions = h('div.actions');
  private branch = h('div.branch');
  private log = h('div');
  private hintLevel = 0;
  private alive = true;

  constructor(
    private root: Node, exercise: Exercise, private attempt: Attempt = newAttempt(),
    private save: (a: Attempt) => void, private finished: (a: Attempt) => void,
  ) {
    this.steps = compile(root);
    const white = turnOf(root.fen) === 'w';
    this.board.orientation = white ? 'white' : 'black';
    this.boardEl = h('div.board-col', {}, this.board.el, h('div.toolbar', {},
      h('button', { title: 'Okreni tablu', 'aria-label': 'Okreni tablu', onclick: () => this.board.flip() }, '⇅'),
      h('button', { onclick: () => navigator.clipboard.writeText(this.fen) }, 'FEN')));
    this.panelEl = h('div.panel', {},
      h('h2', {}, `Vežba ${exercise.id} `, h('span.stars', { title: plural(exercise.stars, 'poen', 'poena', 'poena') }, '★'.repeat(exercise.stars))),
      h('p.to-move', {}, white ? '△ Beli je na potezu' : '▼ Crni je na potezu'),
      ...paragraphs(exercise.text ?? ''), this.branch, this.message, this.actions, this.log);
    void this.next();
  }

  destroy() { this.alive = false; engine.stop(); this.board.destroy(); }

  /** The position before the current step. */
  private get fen() { return this.attempt.step ? this.steps[this.attempt.step - 1].node.fen : this.root.fen; }
  private get step(): Step | undefined { return this.steps[this.attempt.step]; }

  private update(a: Attempt) { this.attempt = a; this.save(a); }
  private say(kind: 'info' | 'good' | 'bad', ...content: (string | HTMLElement)[]) {
    this.message.className = `message ${kind}`;
    this.message.replaceChildren(...content);
  }

  private show(movable: boolean) {
    const last = this.attempt.step ? this.steps[this.attempt.step - 1].node : null;
    this.board.set(this.fen, { last: last?.uci, movable });
    const seen = new Set(this.steps.slice(0, this.attempt.step).map((s) => s.node));
    seen.delete(this.root);
    this.log.replaceChildren(renderMoves(this.root, last, null, (n) => seen.has(n)));
    // The opponent's branch currently being solved is the latest one entered and not yet left.
    const open: Step[] = [];
    for (const s of this.steps.slice(0, this.attempt.step)) {
      if (s.kind === 'back') open.pop();
      else if (s.branch) open.push(s);
    }
    this.branch.textContent = open.map((s) => `Varijanta ${s.branch!.index} od ${s.branch!.total}: ${figurines(moveLabel(s.node, true))}`).join(' › ');
  }

  private async next(): Promise<void> {
    this.hintLevel = 0;
    this.actions.replaceChildren();
    const step = this.step;
    if (!step) {
      this.show(false);
      await wait(700);
      if (this.alive) this.finished(this.attempt);
      return;
    }
    if (step.kind === 'find') return this.ask();
    this.show(false);
    if (step.kind === 'back') {
      this.say('good', 'Ova varijanta je rešena. Vraćamo se na poziciju pre protivnikovog odgovora.');
      const go = h('button.primary', { onclick: () => { this.update(advance(this.attempt, this.steps)); void this.next(); } }, 'Nastavi');
      this.actions.replaceChildren(go);
      go.focus();
      return;
    }
    await wait(550);
    if (!this.alive) return;
    this.update(advance(this.attempt, this.steps));
    return this.next();
  }

  /** What to do now, naming the reply on the board so a sideline is not taken for the mainline. */
  private task(): (string | HTMLElement)[] {
    const { node, branch } = this.steps[this.attempt.step - 1] ?? {};
    if (!node) return ['Nađi najbolji potez.'];
    const line = !branch ? '' : branch.main ? 'Glavna varijanta: ' : 'Sporedna varijanta: ';
    return [line, 'protivnik je odigrao ', h('b', {}, figurines(moveLabel(node, true))), '. Nađi nastavak.']
      .filter(Boolean).map((x, i) => (i === 0 && typeof x === 'string' ? x[0].toUpperCase() + x.slice(1) : x));
  }

  private ask(keepMessage = false) {
    this.show(true);
    if (!keepMessage) this.say('info', ...this.task());
    this.actions.replaceChildren(
      ...(this.hintLevel < 2 ? [h('button', { onclick: () => this.hint() }, this.hintLevel ? 'Pokaži potez' : 'Pomoć')] : []),
      ...(this.attempt.step ? [h('button', { onclick: () => { this.update(skipVariation(this.attempt, this.steps)); void this.next(); } }, 'Preskoči ostatak varijante')] : []));
  }

  private hint() {
    const { uci } = this.step!.node;
    if (this.hintLevel === 0) this.update(help(this.attempt));
    this.hintLevel++;
    this.say('info', this.hintLevel === 1 ? 'Potez vuče označena figura.' : 'Odigraj označeni potez.');
    this.ask(true);
    this.board.shapes([this.hintLevel === 1 ? circle(uci.slice(0, 2)) : arrow(uci)]);
  }

  private async tried(uci: string) {
    const { node } = this.step!;
    const from = this.fen;
    const played = play(from, uci);
    if (!played) return this.ask(true);
    const isBook = uci === node.uci || (played.mate && node.san.endsWith('#'));
    if (isBook) {
      this.update(advance(this.attempt, this.steps));
      this.say('good', 'Tačno!');
      return this.next();
    }
    this.actions.replaceChildren();
    this.board.set(played.fen, { last: uci, movable: false });
    const name = figurines(played.san);
    const inBook = node.parent!.children.find((n) => n.uci === uci);

    if (inBook?.partial) {
      const equal = inBook.partial >= maxPoints(this.steps.slice(this.attempt.step));
      this.update(partial(this.attempt, inBook.partial, played.san));
      this.say('info', `${name}: ${figurines(authorNote(inBook))} ${equal ? 'Nađi i drugo rešenje.' : 'Nađi jači potez.'}`);
      await wait(900);
      if (this.alive) this.ask(true);
      return;
    }
    if (!inBook || inBook.good) {
      this.say('info', `${name}… proveravam.`);
      const good = inBook?.good || await asGoodAsBook(from, node.uci, uci).catch(() => false);
      if (!this.alive) return;
      if (good) {
        this.update(noteTry(this.attempt, 'good', played.san));
        this.say('info', `${name} je dobar potez, ali autor traži drugi. ${inBook ? figurines(authorNote(inBook)) : ''} Ovo se ne računa kao greška.`);
        await wait(700);
        if (this.alive) this.ask(true);
        return;
      }
    } else await wait(700);
    if (!this.alive) return;

    this.update(mistake(this.attempt, played.san));
    const line: string[] = [];
    for (let n = inBook?.children[0]; n; n = n.children[0]) line.push(n.uci);
    const note = inBook ? authorNote(inBook) : '';
    const why = h('button.link', { onclick: () => void this.refute(from, uci, line) }, 'Zašto ne?');
    this.say('bad', `${name} nije rešenje. ${note ? `Autor: ${figurines(note)} ` : ''}Probaj ponovo. `, why);
    this.ask(true);
  }

  /** Plays out the author's refutation of a wrong move, or the engine's when the author gives none. */
  private async refute(from: string, uci: string, line: string[]) {
    const wrong = play(from, uci)!;
    this.actions.replaceChildren();
    this.board.set(wrong.fen, { last: uci, movable: false });
    if (!line.length) {
      this.say('info', 'Stockfish traži odgovor…');
      const lines = await engine.search({ fen: wrong.fen, go: 'go movetime 1500' }).catch(() => null);
      if (!this.alive) return;
      line = lines?.[0]?.pv.slice(0, 5) ?? [];
    }
    let stop = false;
    this.actions.replaceChildren(h('button.primary', { onclick: () => { stop = true; this.say('info', 'Nađi najbolji potez.'); this.ask(true); } }, 'Nazad na zadatak'));
    if (!line.length) return this.say('info', 'Posle ovog poteza nema nastavka.');
    this.say('info', `Posle ${figurines(wrong.san)} sledi ${figurines(lineText(wrong.fen, line))}`);
    let fen = wrong.fen;
    for (const move of line) {
      await wait(900);
      if (!this.alive || stop) return;
      const m = play(fen, move);
      if (!m) return;
      fen = m.fen;
      this.board.set(fen, { last: move, movable: false });
    }
  }
}
