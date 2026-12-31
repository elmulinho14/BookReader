import { type Store, loadStore, mergeProgress, onProgress, saveStore } from './progress';
import { storeFiles, storedFiles } from './transfer';

/**
 * Keeps books and progress in a private GitHub repository. Books are read from the main branch; progress is one file on
 * its own branch, so the app's commits never collide with new chapters.
 */
const REPO = 'elmulinho14/BookReader-data';
const API = `https://api.github.com/repos/${REPO}`;
const TOKEN_KEY = 'bookreader:github';
const SHAS_KEY = 'bookreader:shas';
export const NEW_TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?name=BookReader&description=BookReader+na+mom+ure%C4%91aju&contents=write';
export const REPO_NAME = REPO.split('/')[1];

export const isConnected = (): boolean => !!localStorage.getItem(TOKEN_KEY);
export const disconnect = () => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(SHAS_KEY); report('off'); };

class GitHubError extends Error { constructor(readonly status: number, message: string) { super(message); } }

async function request(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(API + path, {
      ...init, cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...init.headers, Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new GitHubError(0, 'Nema veze sa GitHub-om. Sve radi i dalje, a sinhronizacija će se ponoviti.');
  }
  if (res.ok) return res;
  throw new GitHubError(res.status,
    res.status === 401 ? 'Ključ ne važi ili je istekao. Napravi novi.'
    : res.status === 404 ? `Ključ nema pristup repou ${REPO_NAME}.`
    : res.status === 403 ? 'Ključ nema dozvolu „Contents: Read and write“, ili je GitHub privremeno ograničio pristup.'
    : `GitHub je vratio grešku ${res.status}.`);
}

const encode = (s: string) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(''));
const decode = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

/** Downloads books that changed since last time. Returns whether there were any. */
async function pullBooks(token: string): Promise<boolean> {
  const { tree } = await (await request(token, '/git/trees/main?recursive=1')).json() as { tree: { type: string; path: string; sha: string }[] };
  const known = JSON.parse(localStorage.getItem(SHAS_KEY) ?? '{}') as Record<string, string>;
  const stored = storedFiles();
  const wanted = tree.filter((f) => f.type === 'blob' && /^[^/]+\/(?:[^/]+\.yaml|diagrams\/[^/]+\.png)$/.test(f.path));
  const missing = wanted.filter((f) => known[f.path] !== f.sha || !(`/content/${f.path}` in { ...stored.files, ...stored.images }));
  if (!missing.length) return false;
  const files: Record<string, string> = {}, images: Record<string, string> = {};
  await Promise.all(missing.map(async (f) => {
    const { content } = await (await request(token, `/git/blobs/${f.sha}`)).json() as { content: string };
    if (f.path.endsWith('.png')) images[`/content/${f.path}`] = `data:image/png;base64,${content.replace(/\s/g, '')}`;
    else files[`/content/${f.path}`] = decode(content);
  }));
  storeFiles({ files, images });
  localStorage.setItem(SHAS_KEY, JSON.stringify(Object.fromEntries(wanted.map((f) => [f.path, f.sha]))));
  return true;
}

/** Merges progress both ways. Returns whether anything changed on this device. */
async function syncProgress(token: string, retries = 3): Promise<boolean> {
  const { content, sha } = await (await request(token, '/contents/progress.json?ref=progress')).json() as { content: string; sha: string };
  const remote = JSON.parse(decode(content)) as Store;
  const before = canonical(loadStore());
  const merged = mergeProgress(loadStore(), remote);
  const after = canonical(merged);
  if (after !== before) saveStore(merged);
  if (after !== canonical(remote)) {
    try {
      await request(token, '/contents/progress.json', {
        method: 'PUT', body: JSON.stringify({ message: 'Napredak', branch: 'progress', sha, content: encode(`${JSON.stringify(merged)}\n`) }),
      });
    } catch (e) {
      // Another device saved in between: read again and merge again.
      if (retries && e instanceof GitHubError && (e.status === 409 || e.status === 422)) return (await syncProgress(token, retries - 1)) || after !== before;
      throw e;
    }
  }
  return after !== before;
}
/** JSON with sorted keys, so equal progress compares equal whatever order it was recorded in. */
const canonical = (v: unknown): string => JSON.stringify(v, (_, x: unknown) =>
  x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x);

export type SyncState = { kind: 'off' | 'busy' } | { kind: 'ok'; at: Date } | { kind: 'error'; message: string };
export let state: SyncState = { kind: 'off' };
let listener: (changed: boolean) => void = () => {};
/** Called after every step of a sync; `changed` when books or progress on this device are different now. */
export const onSync = (f: typeof listener) => { listener = f; };
function report(next: SyncState | 'off', changed = false) { state = next === 'off' ? { kind: 'off' } : next; listener(changed); }

let running: Promise<void> | null = null;
let again = false;
/** Syncs books and progress. Calls made while a sync is running are answered by one more round. */
export function sync(): Promise<void> {
  if (running) { again = true; return running; }
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return Promise.resolve();
  report({ kind: 'busy' });
  running = (async () => {
    let changed = false;
    try {
      do {
        again = false;
        changed = (await syncProgress(token)) || changed;
        changed = (await pullBooks(token)) || changed;
      } while (again);
      running = null;
      if (isConnected()) report({ kind: 'ok', at: new Date() }, changed);
    } catch (e) {
      running = null;
      if (isConnected()) report({ kind: 'error', message: (e as Error).message }, changed);
    }
  })();
  return running;
}

/** Checks the key against the repository before keeping it. */
export async function connect(token: string) {
  await request(token, '/git/trees/main');
  localStorage.setItem(TOKEN_KEY, token);
  void navigator.storage?.persist?.();
  await sync();
}

export function startSync() {
  onProgress(() => void sync());
  addEventListener('online', () => void sync());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void sync(); });
  void sync();
}
