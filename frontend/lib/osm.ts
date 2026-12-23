import type { Point } from "@/lib/assess";
import { haversineKm } from "@/lib/geo";
import { inTime } from "@/lib/in-time";
import { toX, toY } from "@/lib/mercator";

/** Real hospitals near a point, from the open street map. Maarg knows only that they exist. */
export type RealHospital = Point & { id: string; name: string; km: number };

const HOST = "https://tiles.openfreemap.org";
const Z = 14;

/** Nine map squares, about 3 km each way. Called only when someone asks. */
export async function realHospitals(from: Point, limit = 8): Promise<RealHospital[]> {
  const signal = inTime(15_000);
  const get = async (url: string) => {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error(`${url} ${r.status}`);
    return r;
  };
  const [{ VectorTile }, { PbfReader }, { tiles }] = await Promise.all([
    import("@mapbox/vector-tile"), import("pbf"), get(`${HOST}/planet`).then((r) => r.json() as Promise<{ tiles: string[] }>),
  ]);
  const template = tiles[0] ?? "";
  if (!template.startsWith(`${HOST}/`)) throw new Error("unexpected tile address");

  const cx = Math.floor(toX(from.lon) * 2 ** Z), cy = Math.floor(toY(from.lat) * 2 ** Z);
  const squares = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [cx + dx, cy + dy] as const));
  const found = await Promise.all(squares.map(async ([x, y]) => {
    const url = template.replace("{z}", String(Z)).replace("{x}", String(x)).replace("{y}", String(y));
    const layer = new VectorTile(new PbfReader(new Uint8Array(await (await get(url)).arrayBuffer()))).layers.poi;
    const here: RealHospital[] = [];
    for (let i = 0; layer && i < layer.length; i += 1) {
      const feature = layer.feature(i);
      const { subclass, name, "name:en": english } = feature.properties;
      if (subclass !== "hospital" || !(english || name)) continue;
      const shape = feature.toGeoJSON(x, y, Z).geometry;
      if (shape.type !== "Point") continue;
      const [lon, lat] = shape.coordinates as [number, number];
      const label = String(english || name).slice(0, 90);
      here.push({ id: `osm-${lat.toFixed(5)},${lon.toFixed(5)}`, name: label, lat, lon, km: haversineKm(from.lat, from.lon, lat, lon) });
    }
    return here;
  }));
  return nearestOnce(found.flat(), limit);
}

/** One hospital is often drawn twice, as a building and as a point. */
export function nearestOnce(all: RealHospital[], limit: number) {
  const kept: RealHospital[] = [];
  for (const h of all.sort((a, b) => a.km - b.km)) {
    const same = (o: RealHospital) => o.name.toLowerCase() === h.name.toLowerCase() && haversineKm(o.lat, o.lon, h.lat, h.lon) < 0.6;
    if (!kept.some(same)) kept.push(h);
    if (kept.length === limit) break;
  }
  return kept;
}
