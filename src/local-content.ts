/** The content/ folder next to the code. Only imported by the dev server, so a build can never contain a book. */
export const files = import.meta.glob<string>('/content/*/*.yaml', { query: '?raw', import: 'default', eager: true });
export const images = import.meta.glob<string>('/content/*/diagrams/*', { query: '?inline', import: 'default', eager: true });
