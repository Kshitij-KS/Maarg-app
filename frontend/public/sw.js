/*
 * Keeps Maarg working when the connection doesn't. After one visit, search, the records
 * and the light map open offline. Pages come from the network first, so nothing goes stale.
 */
const VERSION = "maarg-1";
const FILES = `${VERSION}-files`, PAGES = `${VERSION}-pages`, TILES = `${VERSION}-tiles`;
const START = ["/", "/search", "/emergency", "/hi", "/hi/search", "/hi/emergency"];
const OFFLINE = "/offline.html";
const DATA = [OFFLINE, "/data/hospitals.json", "/places/major.json", "/places/dots.bin"];

/** A saved page is no use without its scripts and fonts, so those are saved with it. */
const savePages = async () => {
  const pages = await caches.open(PAGES);
  const parts = new Set();
  await Promise.all(START.map(async (path) => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(path);
    const html = await response.clone().text();
    for (const [part] of html.matchAll(/\/_next\/static\/[\w./%()[\]-]+\.(?:js|css|woff2)/g)) parts.add(part);
    await pages.put(path, response);
  }));
  await (await caches.open(FILES)).addAll([...parts]);
};
self.addEventListener("install", (event) => {
  event.waitUntil(Promise.all([
    savePages(),
    caches.open(FILES).then((c) => c.addAll(DATA)),
  ]).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith("maarg-") && !n.startsWith(`${VERSION}-`)).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

const keep = async (name, key, response, most) => {
  if (!response.ok) return;
  const cache = await caches.open(name);
  await cache.put(key, response);
  if (most) {
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - most)).map((k) => cache.delete(k)));
  }
};
/** Saved copy at once. */
const cacheFirst = async (event, name, most) => {
  const hit = await caches.match(event.request);
  if (hit) return hit;
  const response = await fetch(event.request);
  event.waitUntil(keep(name, event.request, response.clone(), most));
  return response;
};
/** Saved copy at once, and a fresh one for next time. */
const freshen = async (event, name) => {
  const next = fetch(event.request).then((r) => { event.waitUntil(keep(name, event.request, r.clone())); return r; });
  const hit = await caches.match(event.request);
  if (hit) { event.waitUntil(next.catch(() => undefined)); return hit; }
  return next;
};
/** The network, unless it is slow or gone. What someone searched for is never saved. */
const networkFirst = async (event, key) => {
  const fresh = fetch(event.request).then((r) => { event.waitUntil(keep(PAGES, key, r.clone(), 80)); return r; });
  const hit = await caches.match(key);
  if (!hit) return event.request.mode === "navigate" ? fresh.catch(() => caches.match(OFFLINE)) : fresh;
  const late = new Promise((resolve) => setTimeout(() => resolve(hit), 3000));
  return Promise.race([fresh.catch(() => hit), late]);
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === "https://tiles.openfreemap.org") {
    if (!url.pathname.endsWith("/planet")) event.respondWith(cacheFirst(event, TILES, 400));
    else event.respondWith(freshen(event, TILES));
    return;
  }
  if (url.origin !== self.location.origin || /^\/(portal|api|_vercel)(\/|$)/.test(url.pathname)) return;
  if (url.pathname.startsWith("/_next/static/")) event.respondWith(cacheFirst(event, FILES, 200));
  else if (/^\/(places|data)\//.test(url.pathname)) event.respondWith(freshen(event, FILES));
  else if (request.mode === "navigate") event.respondWith(networkFirst(event, url.pathname));
  else if (url.searchParams.has("_rsc")) event.respondWith(networkFirst(event, `${url.pathname}?rsc=${request.headers.get("next-router-prefetch") ?? ""}`));
});
