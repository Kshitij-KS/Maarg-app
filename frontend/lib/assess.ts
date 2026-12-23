import { careById, RULES, type CareId, type ItemId } from "@/lib/care";
import { haversineKm } from "@/lib/geo";
import type { CapabilityClaim, FacilityTrustRecord } from "@/lib/types";

/** Same rules as backend/app/shared/assessment.py. Both are tested against one case file. */
export type Verdict = "supported" | "check" | "avoid";
export type Reason =
  | "named" | "missing" | "says_no" | "contradicted" | "related_only" | "thin"
  | "partial_detail" | "no_detail";

export type Assessment = {
  care: CareId;
  verdict: Verdict;
  reason: Reason;
  missing: ItemId[];
  named: ItemId[];
  notNamed: ItemId[];
};

const boilerplate = RULES.boilerplate.map((pattern) => new RegExp(pattern, "i"));
export const isBoilerplate = (sentence: string) =>
  boilerplate.some((pattern) => pattern.test(sentence.trim()));

const denials = RULES.denials.map((pattern) => new RegExp(pattern, "i"));
/** The parts of a text that say what is there. "No anaesthetist" doesn't name one. */
const affirmed = (text: string) =>
  text
    .replace(/\bno\.\s*(?=\d)/gi, "") // "Ward No. 2" is a number
    .split(/[.!?](?=\s|$)|[;\n]|\bbut\b/i)
    .filter((part) => !denials.some((d) => d.test(part)));

function namedItems(claims: CapabilityClaim[]): ItemId[] {
  const blob = claims
    .flatMap((claim) => [
      ...claim.citations.map((c) => c.sentence).filter((s) => !isBoilerplate(s)),
      ...(claim.inference_detail?.supporting_equipment ?? []),
    ])
    .flatMap(affirmed)
    .join(" \n ");
  return (Object.entries(RULES.items) as [ItemId, string[]][])
    .filter(([, patterns]) => patterns.some((pattern) => new RegExp(pattern, "i").test(blob)))
    .map(([item]) => item);
}

/** The answer for one kind of care, or null when the record never mentions it. */
export function assess(facility: FacilityTrustRecord, careId: CareId): Assessment | null {
  const care = careById(careId)!;
  const claims = facility.capabilities.filter((c) => care.capabilities.includes(c.capability));
  const related = facility.capabilities.filter(
    (c) => care.related.includes(c.capability) && c.claim_present,
  );
  const answer = (verdict: Verdict, reason: Reason, rest: Partial<Assessment> = {}): Assessment => ({
    care: careId, verdict, reason, missing: [], named: [], notNamed: [], ...rest,
  });

  if (!claims.length && !related.length) return null;
  if (claims.length && !claims.some((c) => c.claim_present)) return answer("avoid", "says_no");

  const present = claims.filter((c) => c.claim_present);
  const considered = present.length ? present : related;
  const companions = facility.capabilities.filter((c) => c.capability in care.companions);

  const missing = new Set<ItemId>(
    companions.filter((c) => !c.claim_present).map((c) => care.companions[c.capability]!),
  );
  let contradicted = false;
  for (const claim of considered) {
    for (const flag of claim.flags ?? []) {
      const item = RULES.missing_flags[flag.toLowerCase()];
      if (item) missing.add(item);
      if (flag.toUpperCase() === "EQUIPMENT_CLAIM_MISMATCH") contradicted = true;
    }
    if (claim.inference_detail?.contradictions?.length) contradicted = true;
  }
  if (missing.size) return answer("avoid", "missing", { missing: [...missing] });
  if (contradicted) return answer("avoid", "contradicted");

  const relevant = [...care.must_name, ...care.should_name];
  const named = namedItems([...considered, ...companions.filter((c) => c.claim_present)]).filter(
    (item) => relevant.includes(item),
  );
  const notNamed = relevant.filter((item) => !named.includes(item));
  const rest = { named, notNamed };
  if (!claims.length) return answer("check", "related_only", rest);

  const best = considered.reduce((a, b) => (b.trust_score > a.trust_score ? b : a));
  const width = best.confidence_interval_high - best.confidence_interval_low;
  if (best.trust_score < RULES.min_trust || width >= RULES.max_interval_width) {
    return answer("check", "thin", rest);
  }
  if (care.must_name.some((item) => !named.includes(item))) {
    return answer("check", named.length ? "partial_detail" : "no_detail", rest);
  }
  return answer("supported", "named", rest);
}

export type Need = { item: ItemId; state: "yes" | "no" | "ask" };
/** What the care needs, and whether this record names it, lacks it, or never says. */
export function checklist(facility: FacilityTrustRecord, answer: Assessment): Need[] {
  if (answer.reason === "says_no") return [];
  const care = careById(answer.care)!;
  const wanted = [...care.capabilities, ...care.related, ...Object.keys(care.companions)];
  const named = namedItems(facility.capabilities.filter((c) => c.claim_present && wanted.includes(c.capability)));
  return [...new Set([...care.must_name, ...care.should_name, ...answer.missing])].map((item) => ({
    item, state: answer.missing.includes(item) ? "no" : named.includes(item) ? "yes" : "ask",
  }));
}

export type Point = { lat: number; lon: number };
export type Result = { facility: FacilityTrustRecord; answer: Assessment; km: number };

const ORDER: Record<Verdict, number> = { supported: 0, check: 1, avoid: 2 };

/**
 * Within reach, supported hospitals come first and unsafe ones stay visible, last.
 * Beyond that only distance counts, and unsafe ones are left out.
 */
export function findCare(facilities: FacilityTrustRecord[], care: CareId, from: Point) {
  const all = facilities.flatMap((facility): Result[] => {
    const answer = assess(facility, care);
    return answer
      ? [{ facility, answer, km: haversineKm(from.lat, from.lon, facility.lat, facility.lon) }]
      : [];
  });
  const near = all
    .filter((r) => r.km <= RULES.near_km)
    .sort((a, b) => ORDER[a.answer.verdict] - ORDER[b.answer.verdict] || a.km - b.km);
  const far = all
    .filter((r) => r.km > RULES.near_km && r.answer.verdict !== "avoid")
    .sort((a, b) => a.km - b.km);
  const nearestSupported = all
    .filter((r) => r.answer.verdict === "supported")
    .sort((a, b) => a.km - b.km)[0];
  return { near, far, nearestSupported };
}
