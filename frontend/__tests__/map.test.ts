import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { decodeDots, tintDots } from "@/lib/dots";
import { haversineKm } from "@/lib/geo";
import { frame, TILE, toX, toY } from "@/lib/mercator";
import { nearestOnce, realHospitals } from "@/lib/osm";

const places = join(process.cwd(), "public/places");

describe("India in dots", () => {
  const dots = decodeDots(new Uint8Array(readFileSync(join(places, "dots.bin"))));
  it("covers the country", () => {
    expect(dots.length).toBeGreaterThan(9000);
    for (const [lat, lon] of [[28.6, 77.2], [19.1, 72.9], [13.1, 80.2], [26.3, 87.76]] as const)
      expect(dots.some((d) => haversineKm(d.lat, d.lon, lat, lon) < 15)).toBe(true);
  });
  it("has none in the middle of the Bay of Bengal", () => {
    expect(dots.filter((d) => haversineKm(d.lat, d.lon, 17, 88.5) < 200)).toEqual([]);
  });
  it("colours by distance to the nearest hospital that can help", () => {
    const at = (lat: number) => ({ lat, lon: 80, size: 1 as const });
    expect([...tintDots([at(20), at(20.5), at(25)], [{ lat: 20.1, lon: 80 }])]).toEqual([1, 2, 3]);
    expect([...tintDots([at(20)], [])]).toEqual([3]);
  });
});

describe("PIN codes", () => {
  it("sit in the part of India their first digits say, or say they are only the middle of a district", () => {
    // Bijnor's 246 codes were once 1,100 km south, in Telangana.
    const file = JSON.parse(readFileSync(join(places, "pins/24.json"), "utf8")) as { labels: string[]; pins: Record<string, [number, number, number]> };
    const [lat, lon, label] = file.pins["6722"]!;
    expect(haversineKm(lat, lon, 29.37, 78.14)).toBeLessThan(5);
    expect(file.labels[label]).toBe("middle of Bijnor district, Uttar Pradesh");
  });
  it("are all inside India's box", () => {
    for (const name of readdirSync(join(places, "pins"))) {
      const file = JSON.parse(readFileSync(join(places, "pins", name), "utf8")) as { pins: Record<string, [number, number]> };
      for (const [lat, lon] of Object.values(file.pins)) {
        expect(lat).toBeGreaterThan(6);
        expect(lat).toBeLessThan(37.2);
        expect(lon).toBeGreaterThan(68);
        expect(lon).toBeLessThan(97.6);
      }
    }
  });
});

describe("Framing", () => {
  const size = { width: 400, height: 800 }, covered = { left: 50, right: 100, top: 120, bottom: 480 };
  it("keeps every point clear of the buttons and the panel", () => {
    const points = [{ lat: 25.92, lon: 86.79 }, { lat: 25.88, lon: 86.6 }, { lat: 26.1, lon: 87 }];
    const camera = frame(points, size, covered);
    const world = TILE * 2 ** camera.zoom;
    for (const p of points) {
      const x = 200 + (toX(p.lon) - toX(camera.lon)) * world, y = 400 + (toY(p.lat) - toY(camera.lat)) * world;
      expect(x).toBeGreaterThanOrEqual(49.9);
      expect(x).toBeLessThanOrEqual(300.1);
      expect(y).toBeGreaterThanOrEqual(119.9);
      expect(y).toBeLessThanOrEqual(320.1);
    }
  });
  it("doesn't zoom in without end on one point", () => {
    expect(frame([{ lat: 20, lon: 80 }], size, covered, 13).zoom).toBe(13);
  });
});

describe("Real hospitals from the open map", () => {
  afterEach(() => vi.unstubAllGlobals());
  const h = (name: string, lat: number, km: number) => ({ id: `${name}${lat}`, name, lat, lon: 80, km });
  it("lists one hospital once, nearest first", () => {
    const rows = nearestOnce([h("City Hospital", 20.001, 2), h("City hospital", 20, 1), h("Other", 20.01, 3), h("City Hospital", 21, 9)], 8);
    expect(rows.map((r) => [r.name, r.km])).toEqual([["City hospital", 1], ["Other", 3], ["City Hospital", 9]]);
  });
  it("won't follow a tile address to another site", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => ({ tiles: ["https://evil.example/{z}/{x}/{y}.pbf"] }) }));
    await expect(realHospitals({ lat: 20, lon: 80 })).rejects.toThrow("unexpected tile address");
  });
});
