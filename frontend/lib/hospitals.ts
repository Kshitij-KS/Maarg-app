import meta from "@/data/meta.json";
import { inTime } from "@/lib/in-time";
import type { FacilityTrustRecord, PinCodeDesert } from "@/lib/types";

export const META = meta as {
  sample: boolean;
  source: string | null;
  hospitals: number;
  recordDate: string;
};
export const HOSPITALS_URL = "/data/hospitals.json";

function once<T>(url: string): () => Promise<T> {
  let hit: Promise<T> | null = null;
  return () => {
    hit ??= fetch(url, { signal: inTime(20_000) }).then((r) => {
      if (!r.ok) throw new Error(`${url} ${r.status}`);
      return r.json() as Promise<T>;
    });
    hit.catch(() => { hit = null; });
    return hit;
  };
}
/** Shipped with the site, so this never waits for the backend. */
export const loadHospitals = once<FacilityTrustRecord[]>(HOSPITALS_URL);
export const loadCoverage = once<PinCodeDesert[]>("/data/coverage.json");
