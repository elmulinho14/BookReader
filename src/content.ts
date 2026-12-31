import { parse } from 'yaml';
import { type Node, parseTree } from './tree';

export interface Position {
  id: string;
  title?: string;
  /** Translated text shown before the diagram. */
  text?: string;
  players?: string;
  event?: string;
  fen: string;
  moves: string;
  /** Set when the diagram or a move could not be read with certainty. */
  check?: string;
  /** File name of the original diagram, relative to the book folder. */
  image?: string;
}
export interface Exercise extends Position { stars: number; theme?: string }
export interface Grade { min: number; label: string }
export interface Chapter {
  number: number;
  title: string;
  intro: string;
  lesson: Position[];
  /** The author's closing words, shown after the last diagram. */
  outro?: string;
  exercises: Exercise[];
  scoring: { max: number; grades: Grade[]; below: string };
}
export interface Book { id: string; title: string; author: string; chapters: string[]; ready: Map<number, Chapter> }

export function parseChapter(source: string): Chapter {
  return parse(source) as Chapter;
}

const trees = new WeakMap<Position, Node>();
export function treeOf(p: Position): Node {
  let tree = trees.get(p);
  if (!tree) {
    tree = parseTree(p.fen, p.moves ?? '');
    trees.set(p, tree);
  }
  return tree;
}

/** Builds the library from files keyed by path: content/<book>/book.yaml and content/<book>/chapter-NN.yaml. */
export function buildLibrary(files: Record<string, string>): Book[] {
  const books = new Map<string, Book>();
  const idOf = (path: string) => path.split('/').at(-2)!;
  for (const [path, source] of Object.entries(files)) {
    if (!path.endsWith('/book.yaml')) continue;
    const meta = parse(source) as Pick<Book, 'title' | 'author' | 'chapters'>;
    books.set(idOf(path), { ...meta, id: idOf(path), ready: new Map() });
  }
  for (const [path, source] of Object.entries(files)) {
    if (!/\/chapter-\d+\.yaml$/.test(path)) continue;
    const chapter = parseChapter(source);
    books.get(idOf(path))?.ready.set(chapter.number, chapter);
  }
  return [...books.values()];
}
