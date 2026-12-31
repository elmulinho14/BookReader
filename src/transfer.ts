import { type Book, buildLibrary, treeOf } from './content';
import { type Store, loadStore, mergeProgress, saveStore } from './progress';

/** Books and progress in one file, for moving between devices. */
interface Bundle { format: 'bookreader'; version: 1; files: Record<string, string>; images: Record<string, string>; progress: Store }
type Content = Pick<Bundle, 'files' | 'images'>;

const KEY = 'bookreader:library';
let content: Content = { files: {}, images: {} };

/** Reads books loaded from files on this device, plus the content/ folder when running from the project. */
export async function openLibrary(): Promise<Book[]> {
  const stored = JSON.parse(localStorage.getItem(KEY) ?? '{"files":{},"images":{}}') as Content;
  const local: Content = import.meta.env.DEV ? await import('./local-content') : { files: {}, images: {} };
  content = { files: { ...stored.files, ...local.files }, images: { ...stored.images, ...local.images } };
  return buildLibrary(content.files);
}
export const imageUrl = (path: string): string | undefined => content.images[path];

export async function exportBundle() {
  const bundle: Bundle = { format: 'bookreader', version: 1, ...content, progress: loadStore() };
  const file = new File([JSON.stringify(bundle)], 'bookreader.json', { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch((e: Error) => { if (e.name !== 'AbortError') throw e; });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export function parseBundle(text: string): Bundle {
  let b: Bundle;
  try { b = JSON.parse(text); } catch { throw new Error('Ovo nije BookReader fajl.'); }
  if (b?.format !== 'bookreader' || typeof b.files !== 'object') throw new Error('Ovo nije BookReader fajl.');
  if (b.version !== 1) throw new Error('Fajl je iz novije verzije aplikacije. Osveži stranicu pa probaj ponovo.');
  for (const book of buildLibrary(b.files))
    for (const c of book.ready.values()) [...c.lesson, ...c.exercises].forEach(treeOf); // throws on unreadable positions
  return b;
}

/** Adds the books in the file to this device and fills in progress that is missing here. */
export function importBundle(text: string) {
  const b = parseBundle(text);
  const stored = JSON.parse(localStorage.getItem(KEY) ?? '{"files":{},"images":{}}') as Content;
  localStorage.setItem(KEY, JSON.stringify({ files: { ...stored.files, ...b.files }, images: { ...stored.images, ...b.images } }));
  saveStore(mergeProgress(loadStore(), b.progress ?? {}));
  void navigator.storage?.persist?.();
}
