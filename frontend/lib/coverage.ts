import { findCare, type Result, type Verdict } from "@/lib/assess";
import { careForCapability, NEAR_KM, type CareId } from "@/lib/care";
import type { FacilityTrustRecord, PinCodeDesert } from "@/lib/types";

export type Area = {
  pin: string;
  district: string;
  state: string;
  lat: number;
  lon: number;
  people: number;
  nearest: Result | undefined;
  verdict: Verdict;
};

/**
 * One row per PIN code, worst first. Distance is worked out from the same answers
 * patients see, so this page can't call a hospital good that search warns about.
 */
export function coverage(rows: PinCodeDesert[], facilities: FacilityTrustRecord[], care: CareId): Area[] {
  const areas = new Map<string, Area>();
  for (const row of rows) {
    if (careForCapability(row.capability)?.id !== care) continue;
    const known = areas.get(row.pin_code);
    if (known) {
      known.people = Math.max(known.people, row.population ?? 0);
      continue;
    }
    const nearest = findCare(facilities, care, row).nearestSupported;
    areas.set(row.pin_code, {
      pin: row.pin_code, district: row.district, state: row.state, lat: row.lat, lon: row.lon,
      people: row.population ?? 0,
      nearest,
      verdict: !nearest || nearest.km > NEAR_KM ? "avoid" : nearest.km > 25 ? "check" : "supported",
    });
  }
  return [...areas.values()].sort((a, b) => (b.nearest?.km ?? Infinity) - (a.nearest?.km ?? Infinity) || b.people - a.people);
}

export const caresWithCoverage = (rows: PinCodeDesert[]): CareId[] => [
  ...new Set(rows.flatMap((row) => careForCapability(row.capability)?.id ?? [])),
];
