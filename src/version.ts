/** Built assets named in a page. Their names change with their contents. */
export const assetsIn = (html: string): string[] => [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((m) => m[1]).sort();

let stale = false;
/** Whether a newer version is published and downloaded, so that reloading brings it in. */
export const isStale = () => stale;

/** An app left open for days would keep running old code, so ask now and then whether there is a newer one. */
export async function checkVersion() {
  if (stale) return;
  try {
    // Reloading reads this same address, so the browser's copy has to be refreshed too.
    const res = await fetch(location.pathname + location.search, { cache: 'reload' });
    if (!res.ok) return;
    const published = assetsIn(await res.text());
    const running = assetsIn(document.head.innerHTML);
    if (published.every((a) => running.includes(a))) return;
    // The service worker keeps what is fetched here, so the new version opens without a connection as well.
    const got = await Promise.all(published.map((a) => fetch(a)));
    stale = got.every((r) => r.ok);
  } catch { /* Offline: ask again later. */ }
}
