import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { assess } from "@/lib/assess";
import { CARES } from "@/lib/care";
import { CARE, COPY, reasonText, SURE, tag, UNCOVERED, VERDICT } from "@/lib/copy";
import { VERIFIED_CONTACTS } from "@/lib/facility-contacts";
import rows from "@/public/data/hospitals.json";
import type { FacilityTrustRecord } from "@/lib/types";

const blanks = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : /\.tsx?$/.test(name) ? [full] : [];
  });

describe("copy", () => {
  it("has Hindi for everything, with the same blanks to fill", () => {
    const pairs = [
      ...Object.values(COPY), ...Object.values(VERDICT), ...Object.values(SURE), ...Object.values(UNCOVERED),
      ...Object.values(CARE).flatMap((c) => [c.name, c.hint]),
    ];
    for (const [en, hi] of pairs) {
      expect(hi, en).toMatch(/[\u0900-\u097f]/);
      expect(blanks(hi), en).toEqual(blanks(en));
    }
  });

  it("never shows a raw code or an unfilled blank for any hospital", () => {
    for (const h of rows as unknown as FacilityTrustRecord[]) {
      for (const care of CARES) {
        const a = assess(h, care.id);
        if (!a) continue;
        for (const lang of ["en", "hi"] as const) {
          const text = `${tag(lang, a.verdict, care.id)} ${reasonText(lang, a)}`;
          expect(text).not.toMatch(/_|\{|\}|undefined|mock-facility/);
        }
      }
    }
  });
});

describe("safety", () => {
  const source = [...files("app"), ...files("components")].map((f) => [f, readFileSync(f, "utf8")] as const);
  it("dials only 112 until a number is verified", () => {
    expect(VERIFIED_CONTACTS).toEqual({});
    for (const [file, text] of source) {
      for (const link of text.match(/tel:[^"`'\s]+/g) ?? []) expect(link, file).toBe("tel:112");
    }
  });
  it("prints no demo passwords or invented totals", () => {
    for (const [file, text] of source) {
      expect(text, file).not.toMatch(/PortalDemo|portal-demo|10,247|1\.4B|Run the pitch/);
    }
  });
});
