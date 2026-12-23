import { haversineKm } from "@/lib/geo";

/** India drawn from its own PIN codes: 6 KB, so there is a map before any street map arrives. */
export type Dot = { lat: number; lon: number; size: 1 | 2 | 3 };

// Keep in step with scripts/build-dots.mjs.
const LAT0 = 6, LON0 = 68, COLS = 300, STEP = 0.1;

export function decodeDots(bytes: Uint8Array): Dot[] {
  const dots: Dot[] = [];
  for (let i = 0; i < bytes.length * 4; i += 1) {
    const size = (bytes[i >> 2]! >> ((i & 3) * 2)) & 3;
    if (!size) continue;
    dots.push({
      lat: LAT0 + (Math.floor(i / COLS) + 0.5) * STEP,
      lon: LON0 + ((i % COLS) + 0.5) * STEP,
      size: size as Dot["size"],
    });
  }
  return dots;
}

export const DOTS_URL = "/places/dots.bin";
let hit: Promise<Dot[]> | null = null;
export function loadDots() {
  hit ??= fetch(DOTS_URL).then(async (r) => {
    if (!r.ok) throw new Error(`${DOTS_URL} ${r.status}`);
    return decodeDots(new Uint8Array(await r.arrayBuffer()));
  });
  hit.catch(() => { hit = null; });
  return hit;
}

/** 1 near, 2 far, 3 too far: how each part of India stands from the nearest of these points. */
export function tintDots(dots: Dot[], points: { lat: number; lon: number }[], near = 25, far = 100): Uint8Array {
  const spots = [...new Map(points.map((p) => [`${p.lat.toFixed(2)},${p.lon.toFixed(2)}`, p])).values()];
  return Uint8Array.from(dots, (dot) => {
    let best = Infinity;
    for (const p of spots) {
      // A degree of latitude is 111 km, so most points never need the full sum.
      if (Math.abs(p.lat - dot.lat) * 111 >= best) continue;
      best = Math.min(best, haversineKm(dot.lat, dot.lon, p.lat, p.lon));
      if (best <= near) break;
    }
    return best <= near ? 1 : best <= far ? 2 : 3;
  });
}
