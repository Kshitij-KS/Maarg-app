import { readFileSync } from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it, vi } from "vitest";

import { lookupPin, nearestTown, placePhrase, readPin, resolvePlace, searchPlaces } from "@/lib/places";

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    try {
      const body = readFileSync(path.join(process.cwd(), "public", url), "utf8");
      return { ok: true, status: 200, json: async () => JSON.parse(body) };
    } catch {
      return { ok: false, status: 404 };
    }
  });
});
const first = async (q: string) => (await searchPlaces(q))[0]?.label ?? null;

describe("places", () => {
  it.each([
    ["Mumbai", /^Mumbai/], ["bombay", /^Mumbai/], ["madhepura", /^Madhepura/], ["Madhipura", /^Madhepura/],
    ["मुंबई", /^Mumbai/], ["मधेपुरा", /^Madhepura/], ["पटना", /^Patna/], ["दिल्ली", /Delhi/], ["लखनऊ", /^Lucknow/],
    ["जयपुर", /^Jaipur/], ["किशनगंज", /^Kishanganj/], ["चंडीगढ़", /^Chandigarh/], ["मुजफ्फरपुर", /^Muzaffarpur/], ["मुज़फ़्फ़रपुर", /^Muzaffarpur/],
    ["कटक", /^Cuttack/], ["पूर्णिया", /^Purnia/], ["कोलकाता", /^Kolkata/], ["गुड़गाँव", /^Gurugram|^Gurgaon/],
  ])("finds %s", async (q, want) => expect(await first(q)).toMatch(want));

  it("offers both Aurangabads instead of guessing", async () => {
    const labels = (await searchPlaces("Aurangabad")).map((p) => p.label).join(" | ");
    expect(labels).toContain("Bihar");
    expect(labels).toContain("Maharashtra");
  });
  it("picks a place alone only when there is one it could be", async () => {
    expect((await resolvePlace("मुंबई"))?.label).toMatch(/^Mumbai/);
    expect((await resolvePlace("दिल्ली"))?.label).toBe("Delhi");
    expect((await resolvePlace("Bombay"))?.label).toMatch(/^Mumbai/);
    expect((await resolvePlace("855107"))?.label).toMatch(/^855107/);
    expect(await resolvePlace("Aurangabad")).toBeNull();
    expect(await resolvePlace("Mumb")).toBeNull();
  });
  it("says when it doesn't know a place", async () => expect(await searchPlaces("xqzzv")).toEqual([]));
  it("looks up PIN codes", async () => {
    expect(await lookupPin("855107")).toMatchObject({ label: expect.stringMatching(/^855107, /) });
    expect(await lookupPin("999999")).toBe("unknown");
    expect(readPin("४०० ००१")).toBe("400001");
  });
  it("picks the place out of a sentence", () => {
    expect(placePhrase("Dialysis in Mumbai")).toBe("Mumbai");
    expect(placePhrase("मुंबई में डायलिसिस")).toBe("मुंबई");
    expect(placePhrase("dialysis")).toBeNull();
  });
  it("names a town near a position, and nothing when at sea", async () => {
    expect((await nearestTown({ lat: 25.92, lon: 86.79 }))?.label).toContain("Bihar");
    expect(await nearestTown({ lat: 8, lon: 65 })).toBeNull();
  });
});
