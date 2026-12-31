import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import './style.css';
import { lineText } from './board';
import { type Book, type Chapter, type Exercise, type Position, treeOf } from './content';
import { figurines, h, paragraphs, plural } from './dom';
import { NEW_TOKEN_URL, REPO_NAME, connect, disconnect, isConnected, onSync, startSync, state, sync } from './github';
import { Solving } from './exercise';
import { chapterProgress, markLessonRead, saveFirst, summarize } from './progress';
import { type Attempt, awards, compile, newAttempt } from './solve';
import { Study } from './study';
import { exportBundle, imageUrl, importBundle, openLibrary, openVisual } from './transfer';
import { type Node, moveLabel, turnOf } from './tree';
import { checkVersion, isStale } from './version';
import { VISUAL_URL, tabs, visualPage } from './visual-pages';

let books = await openLibrary();
let visual = openVisual();
const app = document.getElementById('app')!;
let cleanup: (() => void)[] = [];

const link = (href: string, ...children: (string | HTMLElement)[]) => h('a', { href }, ...children);
const page = (crumbs: (HTMLElement | string)[], ...content: (HTMLElement | null)[]) =>
  app.replaceChildren(h('header', {}, h('nav', {}, ...crumbs.flatMap((c, i) => (i ? [' › ', c] : [c])))), h('main', {}, ...content));
const own = <T extends { destroy(): void }>(x: T): T => { cleanup.push(() => x.destroy()); return x; };
const chapterUrl = (b: Book, c: Chapter) => `#/${b.id}/${c.number}`;
const isClean = (a: Attempt) => !a.mistakes && !a.helps;

const reset = () => { cleanup.forEach((f) => f()); cleanup = []; };

function heading(p: Position) {
  return h('div.game', {}, p.players && h('strong', {}, p.players), p.event && h('span', {}, p.event));
}
function checkNote(b: Book, p: Position) {
  if (!p.check) return null;
  const src = p.image && imageUrl(`/content/${b.id}/${p.image}`);
  return h('div.check', {}, h('strong', {}, 'Proveri: '), p.check, src ? h('img', { src, alt: 'Originalni dijagram iz knjige' }) : null);
}

function syncStatus(): string {
  if (state.kind === 'busy') return 'Sinhronizujem…';
  if (state.kind === 'error') return state.message;
  if (state.kind === 'ok') return `Sinhronizovano u ${state.at.toLocaleTimeString('sr-Latn', { hour: '2-digit', minute: '2-digit' })}.`;
  return '';
}

function github() {
  const status = h('p.sync-status', { 'aria-live': 'polite' }, syncStatus());
  if (isConnected())
    return h('section', {}, h('h2', {}, 'GitHub'), status, h('div.actions', {},
      h('button', { onclick: () => void sync() }, 'Sinhronizuj'),
      h('button', { onclick: () => { disconnect(); home(); } }, 'Odjavi ovaj uređaj')));
  const input = h('input', { type: 'password', id: 'token', autocomplete: 'off', placeholder: 'github_pat_…', required: true }) as HTMLInputElement;
  const button = h('button.primary', { type: 'submit' }, 'Poveži') as HTMLButtonElement;
  return h('section', {}, h('h2', {}, 'Poveži sa GitHub-om'),
    h('p', {}, 'Tvoja poglavlja i skor čuvaju se u privatnom repou i isti su na svim uređajima.'),
    h('ol', {},
      h('li', {}, h('a', { href: NEW_TOKEN_URL, target: '_blank', rel: 'noreferrer' }, 'Napravi pristupni ključ'), ' na GitHub-u.'),
      h('li', {}, 'Kod „Repository access“ izaberi „Only select repositories“, pa ', h('b', {}, REPO_NAME), '.'),
      h('li', {}, 'Kod „Permissions“ proveri da je Contents na „Read and write“, pa klikni „Generate token“.'),
      h('li', {}, 'Kopiraj ključ i nalepi ga ovde. Ostaje samo u ovom browseru.')),
    h('form.actions', { onsubmit: async (e: Event) => {
      e.preventDefault();
      button.disabled = true;
      status.textContent = 'Proveravam ključ…';
      try { await connect(input.value.trim()); } catch (err) { status.textContent = (err as Error).message; }
      button.disabled = false;
    } }, h('label', { for: 'token' }, 'Ključ'), input, button), status);
}

function transfer() {
  const status = h('p', { 'aria-live': 'polite' });
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const file = (input as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      importBundle(await file.text());
      books = await openLibrary();
      visual = openVisual();
      home();
      app.querySelector('.transfer p')!.textContent = 'Učitano.';
    } catch (e) {
      status.textContent = (e as Error).name === 'QuotaExceededError' ? 'Nema dovoljno mesta u browseru.' : (e as Error).message;
    }
  } });
  return h('section.transfer', {}, h('h2', {}, 'Prenos fajlom'),
    h('div.actions', {}, h('button', { onclick: () => input.click() }, 'Učitaj fajl'),
      books.length ? h('button', { onclick: () => exportBundle().catch((e: Error) => { status.textContent = e.message; }) }, 'Sačuvaj fajl') : null, input),
    status, h('p.muted', {}, 'Fajl sadrži knjige i tvoj napredak. Za svaku vežbu važi pokušaj koji je prvi završen.'));
}

function home() {
  page(['BookReader'], tabs('books'), ...(books.length ? books.map((b) => h('section', {},
    h('h1', {}, b.title), h('p.muted', {}, b.author),
    h('ol.chapters', {}, ...b.chapters.map((title, i) => {
      const c = b.ready.get(i + 1);
      if (!c) return h('li.pending', {}, h('span.no', {}, String(i + 1)), h('span', {}, title), h('span.muted', {}, 'nije obrađeno'));
      const p = chapterProgress(b.id, c.number);
      const s = summarize(c, p.exercises);
      return h('li', {}, h('span.no', {}, String(i + 1)), link(chapterUrl(b, c), title),
        h('span.muted', {}, `${p.lessonRead ? 'lekcija ✓ · ' : ''}vežbe ${s.solved}/${s.total}`),
        h('span.score', {}, s.solved ? `${s.earned}/${s.max}${s.grade ? ` · ${s.grade}` : ''}` : ''));
    })))) : [h('h1', {}, 'Još nema knjiga'), h('p', {}, 'Poveži se sa GitHub-om ili učitaj fajl sa drugog uređaja.')]), github(), transfer());
}

function chapterPage(b: Book, c: Chapter, onlyMistakes = false) {
  const p = chapterProgress(b.id, c.number);
  const s = summarize(c, p.exercises);
  const url = chapterUrl(b, c);
  const shown = c.exercises.filter((e) => !onlyMistakes || (p.exercises[e.id]?.done && !isClean(p.exercises[e.id])));
  const passed = s.earned >= Math.min(...c.scoring.grades.map((g) => g.min));
  page([link('#/', 'BookReader'), b.title],
    h('h1', {}, `${c.number}. ${c.title}`),
    h('div.cards', {},
      h('div.card', {}, h('h2', {}, 'Lekcija'), h('p.muted', {}, plural(c.lesson.filter((x) => /^\d/.test(x.id)).length, 'dijagram', 'dijagrama', 'dijagrama') + (p.lessonRead ? ' · pročitano ✓' : '')),
        h('a.primary', { href: `${url}/lekcija/1` }, p.lessonRead ? 'Pročitaj ponovo' : 'Čitaj lekciju')),
      h('div.card', {}, h('h2', {}, 'Rezultat'),
        h('p.big', {}, `${s.earned} / ${s.max}`),
        h('p.muted', {}, s.complete ? s.grade! : `Rešeno ${s.solved} od ${s.total}. Ocena stiže kad završiš sve vežbe.`),
        s.complete && !passed ? h('p', {}, c.scoring.below) : null,
        h('p.muted', {}, c.scoring.grades.map((g) => `${g.min}+ ${g.label.toLowerCase()}`).join(' · ')))),
    h('h2', {}, 'Vežbe'),
    h('label.toggle', {}, h('input', { type: 'checkbox', checked: onlyMistakes, onchange: () => chapterPage(b, c, !onlyMistakes) }), ' Samo one sa greškama ili pomoći'),
    shown.length ? h('div.grid', {}, ...shown.map((e) => {
      const a = p.exercises[e.id];
      const status = !a ? 'nerešena' : !a.done ? 'započeta' : isClean(a) ? 'bez greške' : 'uz greške ili pomoć';
      return h('a.tile', { href: `${url}/vezba/${c.exercises.indexOf(e) + 1}`, className: `tile${a?.done ? (isClean(a) ? ' clean' : ' flawed') : ''}` },
        h('strong', {}, e.id), h('span.stars', {}, '★'.repeat(e.stars)), h('span', {}, a?.done ? `${a.earned}/${e.stars}` : ''), h('small', {}, status));
    })) : h('p.muted', {}, 'Nema takvih vežbi.'));
}

const ALWAYS = 'bookreader:reveal';
function lesson(b: Book, c: Chapter, n: number) {
  const p = c.lesson[n - 1];
  const url = `${chapterUrl(b, c)}/lekcija`;
  const last = n === c.lesson.length;
  const always = localStorage.getItem(ALWAYS) === '1';
  // Opening moves that only lead up to a diagram are not a problem to think about.
  const root = treeOf(p);
  const open = always || !/^\d/.test(p.id) || !root.children.length;
  const study = own(new Study(root, !open));
  const reveal = h('button.primary', { onclick: () => { reveal.remove(); study.reveal(); } }, 'Prikaži poteze');
  const section = p.title ?? c.lesson.slice(0, n).findLast((x) => x.title)?.title ?? '';
  page([link('#/', 'BookReader'), link(chapterUrl(b, c), `${c.number}. ${c.title}`), `Lekcija ${n}/${c.lesson.length}`],
    h('div.study', {}, study.boardEl, h('div.panel', {},
      ...(n === 1 ? paragraphs(c.intro) : []),
      h('h2', {}, section),
      ...paragraphs(p.text ?? ''),
      h('h3', {}, `${/^\d/.test(p.id) ? 'Dijagram ' : ''}${p.id} `, h('span.muted', {}, turnOf(p.fen) === 'w' ? '△ beli na potezu' : '▼ crni na potezu')),
      heading(p), checkNote(b, p),
      open ? null : h('p.muted', {}, 'Prvo sam razmisli o poziciji. Autor savetuje bar 5 minuta.'),
      open ? null : reveal, study.movesEl,
      ...(last && c.outro ? [h('div.outro', {}, ...paragraphs(c.outro))] : []),
      h('div.pager', {},
        n > 1 ? link(`${url}/${n - 1}`, '← Prethodni') : h('span'),
        last ? h('button.primary', { onclick: () => { markLessonRead(b.id, c.number); location.hash = chapterUrl(b, c); } }, 'Završi lekciju')
          : h('a.primary', { href: `${url}/${n + 1}` }, 'Sledeći →')),
      h('label.toggle', {}, h('input', { type: 'checkbox', checked: always, onchange: () => { localStorage.setItem(ALWAYS, always ? '0' : '1'); route(); } }), ' Uvek prikaži sve'))));
}

/** Which moves the author gives points for, and how this attempt did there. */
function scoring(e: Exercise, a: Attempt, study: Study, root: Node) {
  const steps = compile(root);
  const path = (n: Node) => { const ucis: string[] = []; for (let m = n; m.parent; m = m.parent) ucis.unshift(m.uci); return figurines(lineText(root.fen, ucis)); };
  const show = (n: Node) => h('button.link.line', { onclick: () => study.goto(n) }, path(n));
  const points = (x: number) => plural(x, 'poen', 'poena', 'poena');
  const partials: Node[] = [];
  const collect = (n: Node) => n.children.forEach((m) => { if (m.partial) partials.push(m); collect(m); });
  collect(root);
  const verdict = { good: 'dobar potez, nije greška', partial: 'autor za njega daje deo poena', wrong: 'greška' };
  const at = (step: number) => figurines(moveLabel(steps[step].node, true));
  const tries = (a.tries ?? []).map((t) => h('li', {}, `Na mestu poteza ${at(t.step)}: `,
    t.kind === 'help' ? 'pomoć ili preskočeno' : `${figurines(t.san ?? '')} – ${verdict[t.kind]}`));
  return h('details.scoring', { open: a.earned < e.stars }, h('summary', {}, 'Bodovanje'),
    h('ul', {}, ...awards(steps).map(({ step, node, moves }) => {
      const got = a.awards?.find(([s]) => s === step)?.[1];
      return h('li', {}, show(node), ` – ${points(node.points)}`, got === undefined ? '' : `, ti: ${got}`,
        h('small', {}, `${moves > 1 ? `Treba naći ${plural(moves, 'potez', 'poteza', 'poteza')} u ovoj liniji` : 'Treba naći ovaj potez'} bez greške i pomoći.`));
    }), ...partials.map((n) => h('li', {}, show(n), ` – najviše ${points(n.partial)} za celu vežbu`))),
    tries.length ? h('div', {}, h('b', {}, 'Tvoj pokušaj'), h('ul', {}, ...tries)) : null);
}

function exercise(b: Book, c: Chapter, n: number) {
  const e: Exercise = c.exercises[n - 1];
  const url = `${chapterUrl(b, c)}/vezba`;
  const crumbs = [link('#/', 'BookReader'), link(chapterUrl(b, c), `${c.number}. ${c.title}`), `Vežba ${n}/${c.exercises.length}`];
  const solve = (again: boolean) => {
    reset();
    const start = again ? newAttempt() : chapterProgress(b.id, c.number).exercises[e.id] ?? newAttempt();
    const s = own(new Solving(treeOf(e), e, start, (a) => { if (!again) saveFirst(b.id, c.number, e.id, a); }, (a) => review(a, again)));
    page(crumbs, again ? h('p.notice', {}, 'Ponovno rešavanje: skor poglavlja ostaje onaj iz prvog pokušaja.') : null,
      h('div.study', {}, s.boardEl, s.panelEl));
    const note = checkNote(b, e);
    if (note) s.panelEl.append(note);
  };

  const review = (a: Attempt, again: boolean) => {
    reset();
    const root = treeOf(e);
    const study = own(new Study(root));
    const errors = [a.mistakes && plural(a.mistakes, 'greška', 'greške', 'grešaka'), a.helps && plural(a.helps, 'pomoć', 'pomoći', 'pomoći')].filter(Boolean).join(', ') || 'bez greške';
    page(crumbs, h('div.study', {}, study.boardEl, h('div.panel', {},
      h('h2', {}, `Vežba ${e.id} `, h('span.stars', {}, '★'.repeat(e.stars))),
      h('p.result', {}, h('strong', {}, `${a.earned}/${e.stars}`), ` ${again ? 'u ponovnom pokušaju' : 'iz prvog pokušaja'} · ${errors}`),
      e.theme ? h('p', {}, h('em', {}, figurines(e.theme))) : null,
      heading(e), checkNote(b, e), scoring(e, a, study, root), study.movesEl,
      h('div.pager', {}, h('button', { onclick: () => solve(true) }, 'Reši ponovo'),
        n < c.exercises.length ? h('a.primary', { href: `${url}/${n + 1}` }, 'Sledeća vežba →') : h('a.primary', { href: chapterUrl(b, c) }, 'Rezultat poglavlja')))));
  };

  const first = chapterProgress(b.id, c.number).exercises[e.id];
  if (first?.done) review(first, false);
  else solve(false);
}

function route() {
  reset();
  if (location.hash.startsWith(VISUAL_URL)) return visualPage(visual, location.hash.split('/').slice(2), { page, own, reset });
  const [, bookId, chapterNo, view, item] = location.hash.split('/');
  const b = books.find((x) => x.id === bookId);
  const c = b?.ready.get(Number(chapterNo));
  if (!b || !c) return home();
  const n = Number(item);
  if (view === 'lekcija' && c.lesson[n - 1]) return lesson(b, c, n);
  if (view === 'vezba' && c.exercises[n - 1]) return exercise(b, c, n);
  chapterPage(b, c);
}
addEventListener('hashchange', () => {
  // Between two pages nothing is lost: progress is saved after every move.
  if (isStale()) { location.reload(); return; }
  route();
  scrollTo(0, 0);
  if (import.meta.env.PROD) void checkVersion();
});
if (import.meta.env.PROD) document.addEventListener('visibilitychange', () => { if (!document.hidden) void checkVersion(); });
route();
onSync(async (changed) => {
  if (changed) { books = await openLibrary(); visual = openVisual(); }
  // Never redraw under someone who is reading or solving; they get the news on the next page.
  if (app.querySelector('.study')) return;
  const status = app.querySelector('.sync-status');
  if (changed || !status || (state.kind === 'ok' && app.querySelector('#token'))) route();
  else status.textContent = syncStatus();
});
startSync();
if (import.meta.env.PROD) void navigator.serviceWorker?.register(`${import.meta.env.BASE_URL}sw.js`).catch(console.warn);
