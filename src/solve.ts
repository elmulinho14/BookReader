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
  /** No mistake or help since the last award. */
  clean: boolean;
  /** Points still available after a move the author gives only partial points for. */
  cap: number | null;
  done: boolean;
  /** When it was finished (ms), to tell which of two devices was first. */
  doneAt?: number;
  /** What was tried at which step, for the review: a wrong move, an equally good one, or help. */
  tries?: Try[];
  /** Points collected at each step that awards any. Missing in attempts from before this was recorded. */
  awards?: [step: number, points: number][];
}
export interface Try { step: number; kind: 'wrong' | 'good' | 'help'; san?: string }

export const newAttempt = (): Attempt =>
  ({ step: 0, earned: 0, mistakes: 0, helps: 0, clean: true, cap: null, done: false, tries: [], awards: [] });

export const note = (a: Attempt, kind: Try['kind'], san?: string): Attempt =>
  ({ ...a, ...(a.tries && { tries: [...a.tries, { step: a.step, kind, ...(san && { san }) }] }) });

export const mistake = (a: Attempt, san?: string): Attempt => ({ ...note(a, 'wrong', san), mistakes: a.mistakes + 1, clean: false });
export const help = (a: Attempt): Attempt => ({ ...note(a, 'help'), helps: a.helps + 1, clean: false });
export const partial = (a: Attempt, points: number): Attempt => ({ ...a, cap: Math.min(points, a.cap ?? points) });

/** Completes the current step, collecting the points awarded there. */
export function advance(a: Attempt, steps: Step[]): Attempt {
  const { kind, node } = steps[a.step];
  const next = { ...a, step: a.step + 1, done: a.step + 1 >= steps.length };
  if (kind === 'back' || !node.points) return next;
  const award = a.clean ? Math.min(node.points, a.cap ?? node.points) : 0;
  return { ...next, earned: a.earned + award, clean: true, cap: a.cap === null ? null : a.cap - award,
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
  /** Whether some of those moves are in sidelines that do not lead to the award. */
  sidelines: boolean;
}
/** Where the points are, in the order they come up while solving. */
export function awards(steps: Step[]): Award[] {
  const out: Award[] = [];
  let moves = 0;
  let sidelines = false;
  steps.forEach(({ kind, node }, step) => {
    if (kind === 'find') moves++;
    if (kind === 'back' && moves) sidelines = true;
    if (kind !== 'back' && node.points) { out.push({ step, node, moves, sidelines }); moves = 0; sidelines = false; }
  });
  return out;
}
