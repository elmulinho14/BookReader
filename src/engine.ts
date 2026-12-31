import { turnOf } from './tree';

export interface Score { type: 'cp' | 'mate'; value: number }
/** One engine line. The score is from the side to move. */
export interface Line { depth: number; score: Score; pv: string[] }
interface Search { fen: string; go: string; multipv?: number; onLines?: (lines: Line[]) => void }

/** Stockfish in a web worker. A new search replaces the running one. */
class Engine {
  private worker: Worker | null = null;
  private onLine: (line: string) => void = () => {};
  private running: Promise<unknown> = Promise.resolve();
  private latest = 0;

  private start(): Worker {
    if (!this.worker) {
      this.worker = new Worker(`${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`);
      this.worker.onmessage = (e: MessageEvent<string>) => this.onLine(e.data);
      this.worker.postMessage('uci');
    }
    return this.worker;
  }

  stop() {
    this.latest++;
    this.worker?.postMessage('stop');
  }

  /** Resolves with the final lines, or null when another search or stop() took over. */
  async search({ fen, go, multipv = 1, onLines }: Search): Promise<Line[] | null> {
    const worker = this.start();
    this.stop();
    const ticket = this.latest;
    const previous = this.running;
    let finish!: () => void;
    this.running = new Promise<void>((r) => (finish = r));
    await previous;
    if (ticket !== this.latest) { finish(); return null; }
    return new Promise((resolve, reject) => {
      const lines: Line[] = [];
      worker.onerror = () => { this.worker = null; finish(); reject(new Error('Stockfish se nije pokrenuo')); };
      this.onLine = (text) => {
        const m = /^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+) (?!lowerbound|upperbound).*? pv (.+)$/.exec(text);
        if (m) {
          lines[Number(m[2]) - 1] = { depth: Number(m[1]), score: { type: m[3] as Score['type'], value: Number(m[4]) }, pv: m[5].trim().split(' ') };
          if (ticket === this.latest) onLines?.(lines.filter(Boolean));
        }
        if (text.startsWith('bestmove')) {
          finish();
          resolve(ticket === this.latest ? lines.filter(Boolean) : null);
        }
      };
      worker.postMessage(`setoption name MultiPV value ${multipv}`);
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(go);
    });
  }
}
export const engine = new Engine();

/**
 * Whether a move is good enough not to count as a mistake. When the author mates, it must mate too. Otherwise it must be
 * within 0.6 pawns, or still clearly winning (+2 or more) with at least half of the author's advantage.
 */
export function comparable(book: Score, played: Score): boolean {
  if (played.type === 'mate') return played.value > 0 || (book.type === 'mate' && book.value < 0);
  if (book.type === 'mate') return book.value < 0;
  return played.value >= book.value - 60 || (played.value >= 200 && played.value >= book.value / 2);
}

export async function asGoodAsBook(fen: string, book: string, played: string): Promise<boolean | null> {
  const lines = await engine.search({ fen, multipv: 2, go: `go movetime 1500 searchmoves ${book} ${played}` });
  if (!lines) return null;
  const score = (uci: string) => lines.find((l) => l.pv[0] === uci)?.score;
  const [b, p] = [score(book), score(played)];
  return b && p ? comparable(b, p) : false;
}

export function scoreText(score: Score, fen: string): string {
  const v = turnOf(fen) === 'w' ? score.value : -score.value;
  if (score.type === 'mate') return `${v < 0 ? '−' : ''}#${Math.abs(v)}`;
  return `${v < 0 ? '−' : '+'}${(Math.abs(v) / 100).toFixed(1)}`;
}
