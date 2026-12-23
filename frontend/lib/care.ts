import rulesJson from "@/data/care-rules.json";

export type CareId = "c_section" | "birth" | "newborn" | "trauma" | "dialysis" | "icu" | "surgery";
export type ItemId =
  | "operating_theatre" | "anaesthetist" | "obstetrician" | "dialysis_machine" | "dialysis_staff"
  | "newborn_warmer" | "newborn_doctor" | "trauma_room" | "trauma_doctor" | "ventilator";
export type UncoveredId =
  | "heart" | "stroke" | "snakebite" | "burns" | "poisoning" | "breathing" | "blood" | "cancer";

export type Care = {
  id: CareId;
  urgent: boolean;
  capabilities: string[];
  related: string[];
  companions: Record<string, ItemId>;
  must_name: ItemId[];
  should_name: ItemId[];
  keywords: string[];
};

type Rules = {
  min_trust: number;
  max_interval_width: number;
  near_km: number;
  boilerplate: string[];
  denials: string[];
  items: Record<ItemId, string[]>;
  missing_flags: Record<string, ItemId>;
  cares: Care[];
  not_covered: { id: UncoveredId; keywords: string[] }[];
};

export const RULES = rulesJson as unknown as Rules;
export const CARES = RULES.cares;
export const NEAR_KM = RULES.near_km;

export function careById(id: string | null | undefined): Care | undefined {
  return CARES.find((care) => care.id === id);
}

export function careForCapability(capability: string): Care | undefined {
  return CARES.find((care) => care.capabilities.includes(capability));
}

const LETTER = "[\\p{L}\\p{M}\\p{N}_]";
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wholeWord = (keyword: string) =>
  new RegExp(`(?<!${LETTER})${escape(keyword)}(?!${LETTER})`, "giu");

function match<T extends string>(text: string, entries: { id: T; keywords: string[] }[]): T[] {
  const pairs = entries
    .flatMap((entry) => entry.keywords.map((keyword) => [keyword, entry.id] as const))
    .sort((a, b) => b[0].length - a[0].length);
  const found: T[] = [];
  let remaining = text;
  for (const [keyword, id] of pairs) {
    const next = remaining.replace(wholeWord(keyword), " | ");
    if (next !== remaining && !found.includes(id)) found.push(id);
    remaining = next;
  }
  return found;
}

/** Cares named in free text. The longest phrase wins, so "neonatal ICU" is not also "ICU". */
export const matchCares = (text: string) => match(text, CARES);
export const matchUncovered = (text: string) => match(text, RULES.not_covered);
