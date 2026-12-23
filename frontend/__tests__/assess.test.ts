import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { assess, findCare } from "@/lib/assess";
import { careById, matchCares, matchUncovered, type CareId } from "@/lib/care";
import { caresWithCoverage, coverage } from "@/lib/coverage";
import type { FacilityTrustRecord, PinCodeDesert } from "@/lib/types";

const read = (file: string) => JSON.parse(readFileSync(path.join(process.cwd(), file), "utf8"));
const cases = read("../backend/tests/fixtures/assessment_cases.json");
const hospitals: FacilityTrustRecord[] = read("public/data/hospitals.json");
const deserts: PinCodeDesert[] = read("public/data/coverage.json");
const byId = (id: string) => hospitals.find((h) => h.facility_id === id)!;
const MUMBAI = { lat: 19.076, lon: 72.8777 };
const MADHEPURA = { lat: 25.921, lon: 86.792 };

describe("shipped data", () => {
  it("matches the backend, so the site and the API can't disagree", () => {
    expect(hospitals).toEqual(read("../backend/fixtures/mock_gold_facility_trust.json"));
    expect(deserts).toEqual(read("../backend/fixtures/mock_gold_pin_desert.json"));
    expect(read("data/care-rules.json")).toEqual(read("../backend/app/shared/care_rules.json"));
  });
  it("is labelled as sample data", () => {
    expect(read("data/meta.json").sample).toBe(true);
  });
});

describe("assess", () => {
  it("gives the same answers as the backend", () => {
    const list = Object.entries(cases as Record<string, { verdict: string; reason: string; missing: string[]; named: string[]; not_named: string[] } | null>);
    expect(list.length).toBeGreaterThan(5);
    for (const [key, want] of list) {
      const [id, care] = key.split(":") as [string, CareId];
      const got = assess(byId(id), care);
      expect.soft(
        got && { verdict: got.verdict, reason: got.reason, missing: got.missing, named: got.named, not_named: got.notNamed }, key,
      ).toEqual(want);
    }
  });
  it("never takes a machine or a denial for a doctor", () => {
    const naming: { sentence: string; named: string[]; verdict: string }[] = read("../backend/tests/fixtures/naming_cases.json");
    const claim = byId("F00001").capabilities.find((c) => c.capability === "c_section")!;
    for (const { sentence, named, verdict } of naming) {
      const facility = {
        ...byId("F00001"),
        capabilities: [{ ...claim, flags: [], inference_detail: null, citations: [{ ...claim.citations[0]!, sentence }] }],
      };
      expect.soft(assess(facility, "c_section"), sentence).toMatchObject({ named, verdict });
    }
  });
  it("never recommends the hospital with no anaesthetist", () => {
    expect(assess(byId("F00002"), "c_section")).toMatchObject({ verdict: "avoid", missing: ["anaesthetist"] });
  });
});

describe("findCare", () => {
  it("puts nearby Mumbai hospitals before Madhepura for dialysis in Mumbai", () => {
    const { near, far } = findCare(hospitals, "dialysis", MUMBAI);
    expect(near.length).toBeGreaterThan(0);
    expect(near.every((r) => r.km <= 100)).toBe(true);
    expect(near.some((r) => r.facility.district === "Madhepura")).toBe(false);
    expect(far.map((r) => r.km)).toEqual([...far.map((r) => r.km)].sort((a, b) => a - b));
  });
  it("lists supported first and keeps the unsafe one visible, last", () => {
    const { near } = findCare(hospitals, "c_section", MADHEPURA);
    expect(near[0]!.facility.facility_id).toBe("F00001");
    expect(near.at(-1)!.answer.verdict).toBe("avoid");
  });
});

describe("understanding what was asked", () => {
  it.each<[string, CareId]>([
    ["dialysis in Mumbai", "dialysis"], ["NICU", "newborn"], ["neonatal ICU near Patna", "newborn"], ["ICU", "icu"],
  ])("%s", (text, care) => expect(matchCares(text)).toEqual([care]));
  it("knows what it doesn't cover", () => {
    expect(matchUncovered("snake bite")).toEqual(["snakebite"]);
    expect(matchCares("heart attack")).toEqual([]);
  });
  it("treats NICU and neonatal ICU as one care", () => {
    expect(careById("newborn")!.capabilities).toEqual(expect.arrayContaining(["nicu", "neonatal_icu"]));
  });
});

describe("coverage", () => {
  it("counts each PIN code once and agrees with search", () => {
    for (const care of caresWithCoverage(deserts)) {
      const areas = coverage(deserts, hospitals, care);
      expect(new Set(areas.map((a) => a.pin)).size).toBe(areas.length);
      for (const a of areas) if (a.nearest) expect(a.nearest.answer.verdict).toBe("supported");
    }
  });
  it("still includes PIN 855107", () => {
    const all = caresWithCoverage(deserts).flatMap((care) => coverage(deserts, hospitals, care));
    expect(all.some((a) => a.pin === "855107")).toBe(true);
  });
});
