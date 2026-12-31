/**
 * Checks every processed chapter: legal positions, legal moves, correct check/mate signs, points that add up.
 * With --engine, also asks Stockfish about each solution, which exposes misread diagrams.
 * Add chapter numbers to check only those: npm run check -- --engine 2
 */
import { spawn } from 'node:child_process';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Exercise, type Position, parseChapter, treeOf } from '../src/content';
import { compile, maxPoints } from '../src/solve';
import { walk } from '../src/tree';
import { lineOf, visualBooks } from '../src/visual';

const withEngine = process.argv.includes('--engine');
let problems = 0;
const problem = (where: string, what: string) => { problems++; console.log(`GREŠKA  ${where}: ${what}`); };

const start = () => spawn('node', ['node_modules/stockfish/bin/stockfish-19-lite-single.js']);
type Engine = ReturnType<typeof start>;
const engines = withEngine ? Array.from({ length: 4 }, start) : [];
function evaluate(engine: Engine, fen: string, moves: string[]): Promise<Map<string, number>> {
  return new Promise((resolve) => {
    const scores = new Map<string, number>();
    let buffer = '';
    const onData = (data: Buffer) => {
      buffer += data;
      const lines = buffer.split('\n');
      buffer = lines.pop()!;
      for (const line of lines) {
        const m = / score (cp|mate) (-?\d+) .* pv (\S+)/.exec(line);
        if (m) scores.set(m[3], m[1] === 'cp' ? Number(m[2]) : Number(m[2]) > 0 ? 100000 - Number(m[2]) : -100000 - Number(m[2]));
        if (line.startsWith('bestmove')) { engine.stdout.off('data', onData); resolve(scores); }
      }
    };
    engine.stdout.on('data', onData);
    engine.stdin.write(`setoption name MultiPV value ${moves.length || 1}\nposition fen ${fen}\ngo movetime 700${moves.length ? ` searchmoves ${moves.join(' ')}` : ''}\n`);
  });
}

async function checkPosition(where: string, dir: string, p: Position) {
  try {
    const tree = treeOf(p);
    if (!tree.children.length && !p.text) problem(where, 'nema ni poteza ni teksta');
    if (p.check) console.log(`PROVERI ${where}: ${p.check}`);
    if (p.image && !existsSync(join(dir, p.image))) problem(where, `nema slike ${p.image}`);
    return tree;
  } catch (e) {
    problem(where, (e as Error).message);
    return null;
  }
}

for (const file of globSync('content/*/visualization.yaml')) {
  let total = 0;
  for (const c of visualBooks({ [file]: readFileSync(file, 'utf8') })[0].chapters)
    for (const e of c.exercises) {
      total++;
      try { if (!lineOf(e).nodes.length) problem(`${file} vežba ${e.id}`, 'nema poteza'); } catch (err) { problem(`${file} vežba ${e.id}`, (err as Error).message); }
    }
  console.log(`${file}: ${total} vežbi vizuelizacije`);
}

const only = process.argv.filter((a) => /^\d+$/.test(a)).map(Number);
const jobs: ((engine: Engine) => Promise<void>)[] = [];

for (const file of globSync('content/*/chapter-*.yaml').sort()) {
  const chapter = parseChapter(readFileSync(file, 'utf8'));
  if (only.length && !only.includes(chapter.number)) continue;
  const dir = dirname(file);
  let total = 0;
  for (const p of chapter.lesson) await checkPosition(`${file} dijagram ${p.id}`, dir, p);
  for (const p of chapter.exercises as Exercise[]) {
    const where = `${file} vežba ${p.id}`;
    const tree = await checkPosition(where, dir, p);
    if (!tree) continue;
    const steps = compile(tree);
    const points = maxPoints(steps);
    total += points;
    if (points !== p.stars) problem(where, `poeni ${points}, a zvezdica ${p.stars}`);
    const inTree = [...walk(tree)].reduce((s, n) => s + n.points, 0);
    if (inTree !== points) problem(where, 'poeni stoje na potezu koji se ne igra u vežbi');
    for (const { kind, node } of steps) {
      if (kind === 'find') jobs.push(async (engine) => {
      const best = [...(await evaluate(engine, node.parent!.fen, []))].sort((a, b) => b[1] - a[1])[0];
      if (best[0] === node.uci) return;
      const score = (await evaluate(engine, node.parent!.fen, [node.uci])).get(node.uci)!;
      if (score < best[1] - 60 && score < 90000) console.log(`ENGINE  ${where}: ${node.san} (${score}), bolje ${best[0]} (${best[1]})`);
      });
    }
  }
  if (total !== chapter.scoring.max) problem(file, `ukupno ${total} poena, a u knjizi ${chapter.scoring.max}`);
  console.log(`${file}: ${chapter.lesson.length} dijagrama, ${chapter.exercises.length} vežbi, ${total} poena`);
}
await Promise.all(engines.map(async (engine) => {
  for (let job = jobs.shift(); job; job = jobs.shift()) await job(engine);
  engine.kill();
}));
process.exit(problems ? 1 : 0);
