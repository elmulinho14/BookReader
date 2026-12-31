/** Minimal element helper: h('div.card', { onclick }, child, ...). */
type Child = globalThis.Node | string | null | false | undefined;
export function h<K extends string>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElement {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name);
  if (classes.length) el.className = classes.join(' ');
  for (const [key, value] of Object.entries(props)) {
    if (key in el) (el as unknown as Record<string, unknown>)[key] = value;
    else if (value !== false && value != null) el.setAttribute(key, String(value));
  }
  el.append(...children.filter((c): c is globalThis.Node | string => c != null && c !== false && c !== ''));
  return el;
}

const GLYPHS: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
/** Piece letters in moves become figurines; ordinary words are left alone. */
export const figurines = (s: string): string =>
  s.replace(/(?<![\p{L}])([KQRBN])(?=[a-h]?[1-8]?x?[a-h][1-8])/gu, (c) => `${GLYPHS[c]}\uFE0E`)
    .replace(/(?<=[a-h][18]=)[QRBN]/g, (c) => `${GLYPHS[c]}\uFE0E`);

export const paragraphs = (text: string): HTMLElement[] =>
  text.trim().split(/\n+/).filter(Boolean).map((p) => h('p', {}, figurines(p)));

/** Serbian plural: 1 poen, 2 poena, 5 poena / 1 vežba, 2 vežbe, 5 vežbi. */
export function plural(n: number, one: string, few: string, many: string): string {
  const d = n % 10, t = n % 100;
  return `${n} ${d === 1 && t !== 11 ? one : d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many}`;
}
