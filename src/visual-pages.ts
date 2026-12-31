import { SQUARES } from 'chess.js';
import { h, paragraphs, plural } from './dom';
import { Drill, type Given, type Outcome, questionText } from './drill';
import { chapterProgress, saveFirst } from './progress';
import { SquareBoard, composer, pieceButton } from './square-board';
import { Study } from './study';
import { type Done, LEVELS, LEVEL_NAMES, type Level, type Placement, type Result, type VisualBook, type VisualChapter, type VisualExercise, WARMUP, barrier, lineOf, plies, readyForNext, result, resultKey, samePlacement, warmup } from './visual';

interface Page {
  page(crumbs: (HTMLElement | string)[], ...content: (HTMLElement | null)[]): void;
  own<T extends { destroy(): void }>(x: T): T;
  /** Drops whatever the current page owns, before drawing another one at the same address. */
  reset(): void;
}

export const VISUAL_URL = '#/vizuelizacija';
const LEVEL_KEY = 'bookreader:level';
const currentLevel = (): Level => LEVELS.find((l) => String(l) === localStorage.getItem(LEVEL_KEY)) ?? 1;
/** Warm-ups are kept next to the chapters of the book, under a number no chapter has. */
const WARMUP_CHAPTER = 0;

export const tabs = (active: 'books' | 'visual') => h('nav.tabs', { 'aria-label': 'Delovi aplikacije' },
  h('a', { href: '#/', 'aria-current': active === 'books' && 'page' }, 'Knjige'),
  h('a', { href: VISUAL_URL, 'aria-current': active === 'visual' && 'page' }, 'Vizuelizacija'));

const link = (href: string, text: string) => h('a', { href }, text);
const all = (b: VisualBook) => b.chapters.flatMap((c) => c.exercises.map((e) => ({ c, e })));
type Item = ReturnType<typeof all>[number];
const resultOf = (b: VisualBook, { c, e }: Item, level: Level) =>
  chapterProgress(b.id, c.number).exercises[resultKey(e.id, level)] as Result | undefined;
const doneAt = (b: VisualBook, level: Level): Done[] =>
  all(b).flatMap((x) => { const r = resultOf(b, x, level); return r ? [{ plies: plies(x.e), result: r }] : []; });
const bestWarmup = (b: VisualBook) =>
  Math.max(0, ...Object.keys(chapterProgress(b.id, WARMUP_CHAPTER).exercises).map((k) => Number(k.replace('warm-', ''))));
const pliesText = (n: number) => plural(n, 'polupotez', 'polupoteza', 'polupoteza');

export function visualPage(books: VisualBook[], [kind, which, item]: string[], ui: Page) {
  const b = books[0];
  if (!b) {
    ui.page(['BookReader'], tabs('visual'), h('h1', {}, 'Vizuelizacija'), h('p', {}, 'Još nema vežbi na ovom uređaju. Poveži se sa GitHub-om na strani „Knjige“.'));
    return;
  }
  if (kind === 'zagrevanje') return warmupPage(b, ui);
  const n = Number(which);
  const c = kind === 'poglavlje' ? b.chapters.find((x) => x.number === n) : undefined;
  const list = c ? all(b).filter((x) => x.c === c) : kind === 'duzina' ? all(b).filter((x) => plies(x.e) === n) : [];
  if (!list.length) return overview(b, ui);
  const url = `${VISUAL_URL}/${kind}/${n}`;
  const title = c ? `${c.number}. ${c.title}` : pliesText(n);
  const at = list.findIndex((x) => x.e.id === Number(item));
  if (at < 0) return listPage(b, list, url, title, c, ui);
  exercisePage(b, list, at, url, title, ui);
}

function levelPicker(onChange: () => void) {
  const level = currentLevel();
  return h('div.levels', { role: 'group', 'aria-label': 'Stepen' }, ...LEVELS.map((l) =>
    h('button', { className: l === level ? 'on' : '', 'aria-pressed': String(l === level), onclick: () => { localStorage.setItem(LEVEL_KEY, String(l)); onChange(); } }, `${l}. ${LEVEL_NAMES[l]}`)));
}

function overview(b: VisualBook, ui: Page) {
  const level = currentLevel();
  const redraw = () => overview(b, ui);
  const items = all(b);
  const done = doneAt(b, level);
  const limit = barrier(done);
  const next = items.find((x) => !resultOf(b, x, level));
  const better = level < 3 && readyForNext(done);
  const best = bestWarmup(b);
  const lengths = [...new Set(items.map((x) => plies(x.e)))].sort((x, y) => x - y);
  const progress = (xs: Item[]) => {
    const rs = xs.map((x) => resultOf(b, x, level)).filter((r) => r != null);
    return h('span.muted', {}, rs.length ? `${rs.filter((r) => r.earned).length} tačno · ${rs.length}/${xs.length}` : `0/${xs.length}`);
  };
  ui.page(['BookReader'], tabs('visual'), h('h1', {}, 'Vizuelizacija'), levelPicker(redraw),
    better ? h('p.notice', {}, `Od poslednjih 10 vežbi bar 8 ti je tačno. Probaj stepen „${LEVEL_NAMES[(level + 1) as Level]}“.`) : null,
    h('div.cards', {},
      h('div.card', {}, h('h2', {}, 'Zagrevanje'), h('p.muted', {}, best ? `Do sada najviše ${plural(best, 'figura', 'figure', 'figura')}.` : 'Zapamti nekoliko figura, pa ih vrati na mesta.'),
        h('a.primary', { href: `${VISUAL_URL}/zagrevanje` }, 'Zagrej se')),
      next ? h('div.card', {}, h('h2', {}, 'Vežbe'), h('p.muted', {}, `Sledeća: ${next.e.id}, ${pliesText(plies(next.e))}`),
        h('a.primary', { href: `${VISUAL_URL}/poglavlje/${next.c.number}/${next.e.id}` }, done.length ? 'Nastavi' : 'Počni')) : null,
      h('div.card', {}, h('h2', {}, 'Tvoja granica'), h('p.big', {}, limit ? pliesText(limit) : '–'),
        h('p.muted', {}, limit ? 'Najduža varijanta sa bar 80% tačnih na ovom stepenu.' : 'Pojaviće se posle bar 5 vežbi iste dužine sa 80% tačnih.'))),
    h('details.scoring', { open: !done.length }, h('summary', {}, 'Kako se vežba'), ...paragraphs(b.intro)),
    h('h2', {}, 'Poglavlja'),
    h('ol.chapters', {}, ...b.chapters.map((c) => h('li', {}, h('span.no', {}, String(c.number)), link(`${VISUAL_URL}/poglavlje/${c.number}`, c.title), progress(items.filter((x) => x.c === c))))),
    h('h2', {}, 'Po dužini'),
    h('ol.chapters', {}, ...lengths.map((n) => h('li', {}, h('span.no', {}, n === limit ? '●' : ''), link(`${VISUAL_URL}/duzina/${n}`, pliesText(n)), progress(items.filter((x) => plies(x.e) === n))))),
    h('p.muted', {}, `Vežbe: ${b.author}, ${b.title}`));
}

function listPage(b: VisualBook, list: Item[], url: string, title: string, c: VisualChapter | undefined, ui: Page) {
  const level = currentLevel();
  ui.page([link(VISUAL_URL, 'Vizuelizacija'), title], h('h1', {}, title), levelPicker(() => listPage(b, list, url, title, c, ui)),
    h('div.grid', {}, ...list.map((x) => {
      const r = resultOf(b, x, level);
      return h('a.tile', { href: `${url}/${x.e.id}`, className: `tile${r ? (r.earned ? ' clean' : ' flawed') : ''}` },
        h('strong', {}, String(x.e.id)), h('span.muted', {}, `${plies(x.e)} pp`), h('small', {}, !r ? 'nije rađena' : r.earned ? 'tačno' : r.mistakes ? 'uz greške' : 'uz pomoć'));
    })),
    c ? h('details.scoring', {}, h('summary', {}, 'O ovom poglavlju'), ...paragraphs(c.intro)) : null);
}

const shown = (g: Given, a: Given['answer']): HTMLElement | string => {
  if (g.question.kind === 'square') return a ? pieceIcon(a as Parameters<typeof pieceButton>[0]) : 'prazno';
  return typeof a === 'string' ? a : a.length ? a.join(', ') : 'nema na tabli';
};
const pieceIcon = (p: Parameters<typeof pieceButton>[0]) => {
  const b = pieceButton(p, () => {});
  return h('span.cg-wrap.piece-icon', { role: 'img', 'aria-label': b.getAttribute('aria-label') }, b.firstElementChild as HTMLElement);
};

function exercisePage(b: VisualBook, list: Item[], at: number, url: string, title: string, ui: Page) {
  const { c, e } = list[at];
  const level = currentLevel();
  const crumbs = [link(VISUAL_URL, 'Vizuelizacija'), link(url, title), `Vežba ${e.id}`];
  const heading = () => h('h2', {}, `Vežba ${e.id} `, h('span.muted', {}, `${pliesText(plies(e))} · ${LEVEL_NAMES[level].toLowerCase()}`));
  const next = [...list.slice(at + 1), ...list.slice(0, at)].find((x) => !resultOf(b, x, level)) ?? list[at + 1];

  const solve = (again: boolean) => {
    ui.reset();
    const d = ui.own(new Drill(e, level, heading(), (o) => {
      if (!again) saveFirst(b.id, c.number, resultKey(e.id, level), o.result);
      review(o.result, o, again);
    }));
    ui.page(crumbs, h('div.study', {}, d.boardEl, d.panelEl));
  };
  const review = (r: Result, o: Outcome | null, again: boolean) => {
    ui.reset();
    const study = ui.own(new Study(lineOf(e).root));
    const total = o ? o.given.length + (o.rebuilt === null ? 0 : 1) : 0;
    const verdict = r.earned ? 'Sve tačno' : o && r.mistakes ? `${total - r.mistakes} od ${total} tačno` : r.mistakes ? plural(r.mistakes, 'greška', 'greške', 'grešaka') : 'Tačno, ali uz ponovno gledanje';
    ui.page(crumbs, h('div.study', {}, study.boardEl, h('div.panel', {}, heading(),
      h('p.result', {}, h('strong', {}, verdict), ` · jasnoća ${r.clarity} · ${r.seconds} s${again ? ' · ponovni pokušaj se ne računa' : ''}`),
      o ? h('ul.answers', {}, ...o.given.map((g) => h('li', { className: g.right ? 'right' : 'wrong' }, `${questionText(g.question).replace(/^Dodirni polja na kojima vidiš/, 'Gde vidiš').replace(/\.$/, '?')} `,
        h('b', {}, shown(g, g.question.answer)), ...(g.right ? [] : [h('span', {}, ' – ti: ', shown(g, g.answer))]))),
      o.rebuilt === null ? null : h('li', { className: o.rebuilt ? 'right' : 'wrong' }, `Završna pozicija ${o.rebuilt ? 'je dobro složena' : 'nije dobro složena'}.`)) : null,
      h('p.muted', {}, 'Pusti poteze jedan po jedan i uporedi ih sa slikom koju si imao.'),
      study.movesEl,
      e.ask ? h('p', {}, h('b', {}, `Autor još pita: ${e.ask}`)) : null,
      ...paragraphs(e.after),
      h('div.game', {}, h('strong', {}, e.players), h('span', {}, e.event)),
      h('div.pager', {}, h('button', { onclick: () => solve(true) }, 'Uradi ponovo'),
        next ? h('a.primary', { href: `${url}/${next.e.id}` }, 'Sledeća vežba →') : h('a.primary', { href: VISUAL_URL }, 'Pregled')))));
  };

  const first = resultOf(b, list[at], level);
  if (first) review(first, null, false);
  else solve(false);
}

function warmupPage(b: VisualBook, ui: Page) {
  const board = ui.own(new SquareBoard());
  const panel = h('div.panel');
  const pool = all(b).map((x) => x.e);
  const pick = (size: number): VisualExercise => {
    const big = pool.filter((e) => Object.keys(lineOf(e).final).length >= size);
    return big[Math.floor(Math.random() * big.length)];
  };
  let size = Math.max(WARMUP.min, bestWarmup(b));
  let streak = 0;
  const title = () => h('h2', {}, 'Zagrevanje ', h('span.muted', {}, plural(size, 'figura', 'figure', 'figura')));

  const round = (target: Placement) => {
    board.show(target);
    panel.replaceChildren(title(), h('p', {}, 'Zapamti gde stoje figure. Pokušaj da ih vidiš na mestu, a ne da nabrajaš polja.'),
      h('button.primary', { onclick: () => panel.replaceChildren(title(), composer(board, (p) => check(target, p))) }, 'Zapamtio sam'));
  };
  const check = (target: Placement, mine: Placement) => {
    const right = samePlacement(target, mine);
    const played = size;
    // Two clean rounds in a row add a piece, two misses in a row take one away.
    streak = right ? Math.max(1, streak + 1) : Math.min(-1, streak - 1);
    if (streak === 2) {
      saveFirst(b.id, WARMUP_CHAPTER, `warm-${size}`, result(0, 0, 1, 0));
      size = Math.min(WARMUP.max, size + 1);
      streak = 0;
    } else if (streak === -2) { size = Math.max(WARMUP.min, size - 1); streak = 0; }
    board.show(target);
    board.mark(SQUARES.filter((s) => target[s] || mine[s]).map((s) => [s, target[s] === mine[s] ? 'green' : 'red']));
    panel.replaceChildren(h('h2', {}, right ? 'Tačno' : 'Nije sasvim'),
      h('p', {}, right ? 'Sve figure su na svom mestu.' : 'Ovo je prava pozicija. Crveno su polja na kojima se tvoja razlikuje.'),
      ...(size === played ? [] : [h('p.muted', {}, `Sledeća pozicija ima ${plural(size, 'figuru', 'figure', 'figura')}.`)]),
      h('div.pager', {}, h('a', { href: VISUAL_URL }, 'Dosta je'), h('button.primary', { onclick: () => round(warmup(pick(size), size)) }, 'Sledeća')));
  };
  ui.page([link(VISUAL_URL, 'Vizuelizacija'), 'Zagrevanje'], h('div.study', {}, h('div.board-col', {}, board.el), panel));
  round(warmup(pick(size), size));
}
