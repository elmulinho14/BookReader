import { type Node, turnOf } from './tree';

/**
 * One beat of solving an exercise:
 * - find:  the reader must play `node`
 * - reply: the opponent plays `node`
 * - back:  a sideline is finished and the board returns to `node`
 */
export interface Step {
  kind: 'find' | 'reply' | 'back';
  node: Node;
  /** Which of the opponent's replies this is, when there are several to solve. */
  branch?: { index: number; total: number };
}

/** Flattens the solution into steps, solving every opponent sideline before the mainline continues. */
export function compile(root: Node): Step[] {
  const solver = turnOf(root.fen);
  const steps: Step[] = [];
  const visit = (at: Node) => {
    if (!at.children.length) return;
    const [main, ...others] = at.children;
    if (main.color === solver) {
      steps.push({ kind: 'find', node: main });
      visit(main);
      return;
    }
    // A reply the author leaves without an answer has nothing to find; it only shows up in the review.
    const sidelines = others.filter((n) => n.children.length > 0);
    const total = sidelines.length + 1;
    sidelines.forEach((node, i) => {
      steps.push({ kind: 'reply', node, branch: { index: i + 1, total } });
      visit(node);
      steps.push({ kind: 'back', node: at });
    });
    steps.push({ kind: 'reply', node: main, ...(total > 1 && { branch: { index: total, total } }) });
    visit(main);
  };
  visit(root);
  return steps;
}

export interface Attempt {
  step: number;
  earned: number;
  mistakes: number;
  helps: number;
  /** Points still available after a move the author gives only partial points for. */
  cap: number | null;
  done: boolean;
  /** When it was finished (ms), to tell which of two devices was first. */
  doneAt?: number;
  /** What was tried at which step: a wrong move, an equally good one, or help. Missing in attempts from before this was recorded. */
  tries?: Try[];
  /** Points collected at each step that awards any. Missing in attempts from before this was recorded. */
  awards?: [step: number, points: number][];
}
export interface Try { step: number; kind: 'wrong' | 'good' | 'help'; san?: string }

export const newAttempt = (): Attempt =>
  ({ step: 0, earned: 0, mistakes: 0, helps: 0, cap: null, done: false, tries: [], awards: [] });

export const note = (a: Attempt, kind: Try['kind'], san?: string): Attempt =>
  ({ ...a, tries: [...(a.tries ?? []), { step: a.step, kind, ...(san && { san }) }] });

export const mistake = (a: Attempt, san?: string): Attempt => ({ ...note(a, 'wrong', san), mistakes: a.mistakes + 1 });
export const help = (a: Attempt): Attempt => ({ ...note(a, 'help'), helps: a.helps + 1 });
export const partial = (a: Attempt, points: number): Attempt => ({ ...a, cap: Math.min(points, a.cap ?? points) });

/** The solver's moves an award stands for: those leading to it, from the previous award on the same line. */
function movesFor(award: Node): Node[] {
  const out: Node[] = [];
  let root = award;
  while (root.parent) root = root.parent;
  for (let n = award; n.parent; n = n.parent) {
    if (n !== award && n.points) break;
    if (n.color === turnOf(root.fen)) out.push(n);
  }
  return out;
}

/** The first answer at a step decides, as on paper: after an equally good move, a later mistake there costs nothing. */
function missed(a: Attempt, steps: Step[], node: Node): boolean {
  const answer = a.tries?.find((t) => steps[t.step].node === node && steps[t.step].kind === 'find');
  return !!answer && answer.kind !== 'good';
}

/** Completes the current step, collecting the points awarded there. */
export function advance(a: Attempt, steps: Step[]): Attempt {
  const { kind, node } = steps[a.step];
  const next = { ...a, step: a.step + 1, done: a.step + 1 >= steps.length };
  if (kind === 'back' || !node.points) return next;
  const award = movesFor(node).some((n) => missed(a, steps, n)) ? 0 : Math.min(node.points, a.cap ?? node.points);
  return { ...next, earned: a.earned + award, cap: a.cap === null ? null : a.cap - award,
    ...(a.awards && { awards: [...a.awards, [a.step, award]] }) };
}

/** Gives up the rest of the current variation, up to the return to the branching point or the end. */
export function skipVariation(a: Attempt, steps: Step[]): Attempt {
  let next = a;
  do {
    if (steps[next.step].kind === 'find') next = help(next);
    next = advance(next, steps);
  } while (!next.done && steps[next.step].kind !== 'back');
  return next;
}

export const maxPoints = (steps: Step[]): number =>
  steps.reduce((sum, s) => sum + (s.kind === 'back' ? 0 : s.node.points), 0);

export interface Award {
  step: number;
  node: Node;
  /** How many moves have to be found without a mistake or help for these points. */
  moves: number;
}
/** Where the points are, in the order they come up while solving. */
export const awards = (steps: Step[]): Award[] => steps.flatMap(({ kind, node }, step) =>
  kind !== 'back' && node.points ? [{ step, node, moves: movesFor(node).length }] : []);
