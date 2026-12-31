import { beforeEach, expect, it, vi } from 'vitest';
import type { Store } from '../src/progress';
import { newAttempt } from '../src/solve';

/** Two devices share one fake GitHub; each has its own storage and its own copy of the app. */
const b64 = (s: string) => Buffer.from(s).toString('base64');
let remote: { progress: string; sha: number; files: Record<string, string>; puts: number; blobs: number; race?: () => void };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function fakeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if ((init.headers as Record<string, string>).Authorization !== 'Bearer good') return json({}, 401);
  const path = url.split('/BookReader-data')[1];
  if (path.startsWith('/git/trees')) return json({ tree: Object.entries(remote.files).map(([p, c]) => ({ type: 'blob', path: p, sha: `${p.length}-${b64(c)}` })) });
  if (path.startsWith('/git/blobs/')) { remote.blobs++; return json({ content: path.split('-').at(-1) }); }
  if (init.method === 'PUT') {
    const body = JSON.parse(init.body as string);
    if (body.sha !== String(remote.sha)) return json({}, 409);
    expect(body.branch).toBe('progress');
    remote.progress = Buffer.from(body.content, 'base64').toString();
    remote.sha++; remote.puts++;
    return json({});
  }
  const res = json({ content: b64(remote.progress), sha: String(remote.sha) });
  remote.race?.(); remote.race = undefined;
  return res;
}

async function device() {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) };
  vi.resetModules();
  vi.stubGlobal('localStorage', storage);
  const [github, progress, transfer] = await Promise.all([import('../src/github'), import('../src/progress'), import('../src/transfer')]);
  const use = <T>(f: () => T): T => { vi.stubGlobal('localStorage', storage); return f(); };
  return { github, data, use, store: () => use(progress.loadStore), save: (s: Store) => use(() => progress.saveStore(s)), files: () => use(transfer.storedFiles).files };
}
const done = (earned: number, doneAt?: number) => ({ ...newAttempt(), step: 5, earned, done: true, ...(doneAt && { doneAt }) });
const one = (id: string, a: ReturnType<typeof done>): Store => ({ b: { 1: { exercises: { [id]: a } } } });

beforeEach(() => {
  remote = { progress: '{}', sha: 1, files: { 'x/book.yaml': 'title: Šah ♘' }, puts: 0, blobs: 0 };
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
});

it('shares books and progress between devices, and then goes quiet', async () => {
  const mac = await device();
  mac.save(one('1-1', done(1)));
  await mac.use(() => mac.github.connect('good'));
  expect(mac.files()).toEqual({ '/content/x/book.yaml': 'title: Šah ♘' });
  const phone = await device();
  phone.save(one('1-2', done(2, 50)));
  await phone.use(() => phone.github.connect('good'));
  await mac.use(() => mac.github.sync());
  expect(mac.store()).toEqual(phone.store());
  expect(Object.keys(mac.store().b[1].exercises).sort()).toEqual(['1-1', '1-2']);
  const { puts, blobs } = remote;
  await phone.use(() => phone.github.sync());
  await mac.use(() => mac.github.sync());
  expect([remote.puts, remote.blobs]).toEqual([puts, blobs]);
});

it('keeps the attempt that was finished first, whichever device syncs last', async () => {
  const mac = await device(), phone = await device();
  mac.save(one('1-1', done(0, 100)));
  phone.save(one('1-1', done(1, 200)));
  await phone.use(() => phone.github.connect('good'));
  await mac.use(() => mac.github.connect('good'));
  await phone.use(() => phone.github.sync());
  expect(phone.store().b[1].exercises['1-1'].earned).toBe(0);
  expect(mac.store()).toEqual(phone.store());
});

it('merges again when another device saves in between', async () => {
  const mac = await device();
  mac.save(one('1-1', done(1)));
  remote.race = () => { remote.progress = JSON.stringify(one('1-2', done(2))); remote.sha++; };
  await mac.use(() => mac.github.connect('good'));
  expect(Object.keys(JSON.parse(remote.progress).b[1].exercises).sort()).toEqual(['1-1', '1-2']);
  expect(mac.github.state.kind).toBe('ok');
});

it('does not keep a key that does not work, and forgets the key on disconnect', async () => {
  const phone = await device();
  await expect(phone.use(() => phone.github.connect('bad'))).rejects.toThrow(/Ključ ne važi/);
  expect(phone.github.isConnected()).toBe(false);
  await phone.use(() => phone.github.connect('good'));
  phone.use(phone.github.disconnect);
  expect([...phone.data.values()].join()).not.toContain('good');
});

it('takes over a corrected score for the same attempt', async () => {
  const phone = await device();
  phone.save(one('1-1', done(0, 100)));
  remote.progress = JSON.stringify(one('1-1', done(2, 100)));
  await phone.use(() => phone.github.connect('good'));
  expect(phone.store().b[1].exercises['1-1'].earned).toBe(2);
  expect(JSON.parse(remote.progress).b[1].exercises['1-1'].earned).toBe(2);
});
