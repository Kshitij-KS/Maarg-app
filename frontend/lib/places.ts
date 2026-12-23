import type { Point } from "@/lib/assess";
import { haversineKm } from "@/lib/geo";
import { inTime } from "@/lib/in-time";

/** Offline Indian place and PIN lookup. Files are small and fetched only when needed. */
/** `exact`: a well-known place with just this name, so safe to pick without asking. */
export type Place = Point & { label: string; exact?: boolean };
type Row = [name: string, state: string, lat: number, lon: number, district?: string];
type Major = { aliases: Record<string, string>; places: Row[] };
type PinFile = { labels: string[]; pins: Record<string, [number, number, number]> };

const cache = new Map<string, Promise<unknown>>();
function load<T>(url: string): Promise<T> {
  let hit = cache.get(url) as Promise<T> | undefined;
  if (!hit) {
    hit = fetch(url, { signal: inTime(20_000) }).then((r) => {
      if (r.ok) return r.json() as Promise<T>;
      throw Object.assign(new Error(`${url} ${r.status}`), { status: r.status });
    });
    cache.set(url, hit);
    // A dropped connection must not stick: let the next try fetch again.
    hit.catch(() => cache.delete(url));
  }
  return hit;
}
export const loadMajor = () => load<Major>("/places/major.json");

const DEVANAGARI: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", ळ: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h", "\u0902": "n", "\u0901": "n",
  अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऋ: "ri",
  "\u093e": "a", "\u093f": "i", "\u0940": "i", "\u0941": "u", "\u0942": "u", "\u0943": "ri",
  "\u0947": "e", "\u0948": "ai", "\u094b": "o", "\u094c": "au", "\u0949": "o",
};
export const isHindi = (text: string) => /[\u0900-\u097f]/.test(text);
/** ड़ and ढ़ sound like r. Other dotted letters read well enough without the dot. */
const letters = (text: string) => text.normalize("NFKD").replace(/[डढ]\u093c/g, "र").replace(/\u093c/g, "");
const toLatin = (text: string) =>
  [...letters(text)].map((c) => DEVANAGARI[c] ?? (/[a-z ]/i.test(c) ? c : "")).join("");

const plain = (text: string) => text.toLowerCase().replace(/[^a-z]/g, "");
/** Consonants only, so मधेपुरा, "madhepura" and "madhipura" all meet. */
export const soundKey = (text: string) =>
  plain(isHindi(text) ? toLatin(text) : text)
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/ph/g, "f")
    .replace(/m(?=[bp])/g, "n")
    .replace(/(?<=.)[aeiouyh]/g, "")
    .replace(/(.)\1+/g, "$1");

const VOWEL: Record<string, string> = {
  "\u093e": "a+", "\u093f": "[ie]+", "\u0940": "[iey]+", "\u0941": "[uo]+", "\u0942": "[uo]+", "\u0947": "[ea]i?",
  "\u0948": "[aeiy]+", "\u094b": "[ou]+", "\u094c": "[aou]+", "\u0949": "[oa]+", "\u0943": "ri?",
  अ: "a", आ: "a+", इ: "[ie]", ई: "[iey]+", उ: "[uo]", ऊ: "[uo]+", ए: "[ea]", ऐ: "[aei]+", ओ: "o", औ: "[aou]+",
};
/** Hindi writes most vowels, which tells पटना (Patna) apart from Patan. */
const spelling = (text: string) => {
  const parts: string[] = [];
  for (const c of letters(text)) {
    // A vowel sign replaces the "a" that a bare consonant carries. A full vowel follows it.
    if (/[\u093e-\u094d]/.test(c)) parts.push((parts.pop() ?? "").replace(/a\?$/, "") + (VOWEL[c] ?? ""));
    else parts.push(VOWEL[c] ?? sound(c));
  }
  return new RegExp(`^${parts.join("")}$`);
};
const sound = (c: string) => {
    if (c === "\u0902" || c === "\u0901") return "[nm]?";
    const letter = DEVANAGARI[c];
    if (!letter) return "";
    return (letter === "v" ? "[vwb]" : letter === "ph" ? "(?:ph|f)" : letter === "k" ? "[kc]h?" : letter === "sh" ? "sh?" : letter) + "a?";
};

/** Hindi names whose English spelling follows no rule. */
const HINDI_NAMES: Record<string, string> = {
  लखनऊ: "Lucknow", बनारस: "Varanasi", काशी: "Varanasi", इंदौर: "Indore", मैसूर: "Mysuru", पुणे: "Pune", मेरठ: "Meerut",
  कोच्चि: "Kochi", कटक: "Cuttack", दिल्ली: "Delhi", पूर्णिया: "Purnia", छपरा: "Chapra", शिमला: "Shimla", बैंगलोर: "Bengaluru", बंगलौर: "Bengaluru", कलकत्ता: "Kolkata", बंबई: "Mumbai",
  इलाहाबाद: "Prayagraj", मद्रास: "Chennai", गुड़गांव: "Gurugram", गुड़गाँव: "Gurugram", जालंधर: "Jalandhar", लुधियाना: "Ludhiana",
};

const toPlace = ([name, state, lat, lon, district]: Row): Place => ({
  label:
    name === state ? name : district && plain(district) !== plain(name) && !state.includes(district)
      ? `${name}, ${district}, ${state}` : `${name}, ${state}`,
  lat,
  lon,
});

export type PinResult = Place | "unknown";
export async function lookupPin(pin: string): Promise<PinResult> {
  try {
    const file = await load<PinFile>(`/places/pins/${pin.slice(0, 2)}.json`);
    const row = file.pins[pin.slice(2)];
    return row ? { label: `${pin}, ${file.labels[row[2]]}`, lat: row[0], lon: row[1] } : "unknown";
  } catch (error) {
    if ((error as { status?: number }).status === 404) return "unknown";
    throw error;
  }
}

export const readPin = (text: string) => {
  const ascii = text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));
  return ascii.match(/(?<!\d)([1-9]\d{2})\s?(\d{3})(?!\d)/)?.slice(1).join("") ?? null;
};

/** Best matches first: exact, then starts-with, then sounds-like; big places before small. */
export async function searchPlaces(query: string, limit = 7): Promise<Place[]> {
  const [first = "", ...restParts] = query.split(",");
  const hindi = isHindi(first);
  const wanted = plain(hindi ? toLatin(first) : first);
  const region = plain(restParts.join(""));
  if (wanted.length < 2) return [];
  const { aliases, places } = await loadMajor();
  const alias = Object.entries(aliases).find(([a]) => plain(a).startsWith(wanted));
  const known = HINDI_NAMES[first.trim().normalize("NFC")] ?? HINDI_NAMES[first.trim()];
  const spelt = hindi ? spelling(first.trim()) : null;
  const target = known ? plain(known) : !hindi && alias && wanted.length > 2 ? plain(alias[1]) : wanted;
  const sound = soundKey(first);

  const score = (row: Row, small: number) => {
    const name = plain(row[0]);
    let s = -1;
    if (name === target || name === wanted) s = 0;
    else if (!hindi && name.startsWith(wanted)) s = 2;
    else if (spelt?.test(name)) s = 0.5;
    else if (sound.length > 1 && soundKey(row[0]) === sound) s = hindi ? 2 : 4;
    else if (sound.length > 2 && soundKey(row[0]).startsWith(sound)) s = 6;
    if (s < 0) return -1;
    if (region && !plain(row.slice(1).join("")).includes(region)) s += 10;
    return s + small;
  };
  const rank = (rows: Row[], small: number) =>
    rows.map((row) => ({ row, s: score(row, small) })).filter((x) => x.s >= 0);

  let hits = rank(places, 0);
  try {
    // On a slow connection, show the big places rather than wait for the small ones.
    const towns = load<Row[]>(`/places/towns/${wanted[0]}.json`);
    const late = new Promise<Row[]>((done) => { if (hits.length) setTimeout(done, 1000, []); });
    hits = hits.concat(rank(await Promise.race([towns, late]), 1));
  } catch {
    // Small towns are a bonus. Districts and cities still work.
  }
  // Sounds-alike guesses only help when nothing matches properly.
  const best = Math.min(...hits.map((x) => x.s));
  if (best < (hindi ? 2 : 4)) hits = hits.filter((x) => x.s % 10 < (hindi ? 2 : 4));
  return hits
    .sort((a, b) => a.s - b.s || a.row[0].length - b.row[0].length || a.row[0].localeCompare(b.row[0]))
    .slice(0, limit)
    .map((x) => ({ ...toPlace(x.row), exact: x.s < 1 }));
}

/** "Dialysis in Mumbai" -> "Mumbai". Hindi puts the place before में / के पास. */
export function placePhrase(text: string): string | null {
  const english = text.match(/\b(?:in|near|at|around)\s+([a-z][a-z .,'-]*|\d{3}\s?\d{3})/i)?.[1];
  const hindi = text.match(/([\u0900-\u097f]+)\s+(?:में|के पास)/)?.[1];
  const phrase = english?.replace(/\b(?:within|with|for|please|now)\b.*$/i, "") ?? hindi;
  return phrase?.trim() || readPin(text);
}

/** The one place a phrase means, or null when a person has to choose. */
export async function resolvePlace(phrase: string): Promise<Place | null> {
  try {
    const pin = readPin(phrase);
    if (pin) {
      const found = await lookupPin(pin);
      return found === "unknown" ? null : found;
    }
    const exact = (await searchPlaces(phrase)).filter((p) => p.exact);
    return exact.length === 1 ? { label: exact[0]!.label, lat: exact[0]!.lat, lon: exact[0]!.lon } : null;
  } catch {
    return null;
  }
}

/** For the emergency script: a town the operator will know, and how far from it. */
export async function nearestTown(point: Point): Promise<{ label: string; km: number } | null> {
  const { places } = await loadMajor();
  let best: { label: string; km: number } | null = null;
  for (const row of places) {
    const km = haversineKm(point.lat, point.lon, row[2], row[3]);
    if (!best || km < best.km) best = { label: `${row[0]}, ${row[1]}`, km };
  }
  return best && best.km < 80 ? best : null;
}
