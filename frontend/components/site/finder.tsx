"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { CareIcon, PinIcon } from "@/components/site/marks";
import { assess } from "@/lib/assess";
import { CARES, matchCares, matchUncovered, RULES, type CareId, type UncoveredId } from "@/lib/care";
import { careHint, careInline, careName, uncoveredName, type Lang } from "@/lib/copy";
import { META } from "@/lib/hospitals";
import { loadMajor, lookupPin, placePhrase, readPin, resolvePlace, searchPlaces, type Place } from "@/lib/places";
import { useScene, type Pin, type Scene } from "@/lib/stage";
import { locate, tripQuery, useHere, type Where } from "@/lib/trip";
import type { FacilityTrustRecord } from "@/lib/types";
import { useHospitals } from "@/lib/use-hospitals";
import { useLang } from "@/lib/use-lang";

type PlaceState = { for: string; places: Place[]; problem?: "place" | "pin" | "offline" };

/** Places for what was typed. A short pause keeps a slow phone from searching every letter. */
function usePlaces(text: string): PlaceState | null {
  const [state, setState] = useState<PlaceState | null>(null);
  const wanted = text.trim();
  useEffect(() => {
    if (wanted.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      const done = (next: Omit<PlaceState, "for">) => live && setState({ for: wanted, ...next });
      try {
        const pin = readPin(wanted);
        if (pin) {
          const found = await lookupPin(pin);
          return done(found === "unknown" ? { places: [], problem: "pin" } : { places: [found] });
        }
        if (/^[\d०-९\s]+$/.test(wanted)) return done({ places: [] });
        const places = await searchPlaces(wanted);
        done(places.length ? { places } : { places, problem: "place" });
      } catch {
        done({ places: [], problem: "offline" });
      }
    }, 70);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [wanted]);
  return wanted.length < 2 ? null : state;
}

function careOptions(text: string, lang: Lang) {
  const typed = text.trim().toLowerCase();
  if (!typed) return { cares: CARES.map((c) => c.id), uncovered: [] as UncoveredId[] };
  const cares = new Set<CareId>(matchCares(typed));
  const starts = (words: string) => ` ${words.toLowerCase()}`.includes(` ${typed}`);
  if (!cares.size) {
    for (const care of CARES) {
      const names = [careName("en", care.id), careName(lang, care.id), careHint(lang, care.id), ...care.keywords];
      if (names.some(starts)) cares.add(care.id);
    }
  }
  const uncovered = new Set<UncoveredId>(matchUncovered(typed));
  if (typed.length > 2) {
    for (const entry of RULES.not_covered) if (entry.keywords.some(starts)) uncovered.add(entry.id);
  }
  return { cares: [...cares], uncovered: [...uncovered] };
}

export function Uncovered({ what }: { what: string }) {
  const { t } = useLang();
  return (
    <div className="stop" role="status">
      <p><strong>{t("noCare", { x: what })}</strong></p>
      <p>{t("noCareHelp")}</p>
      <a className="btn btn-red" href="tel:112">{t("call112")}</a>
    </div>
  );
}

/** Districts the sample covers, so a first look always finds something. */
function samplePlaces(rows: FacilityTrustRecord[] | null): Place[] {
  const seen = new Map<string, { n: number; row: FacilityTrustRecord }>();
  for (const row of rows ?? []) {
    const known = seen.get(row.district);
    if (known) known.n += 1;
    else seen.set(row.district, { n: 1, row });
  }
  return [...seen.values()].filter((x) => x.n > 1).sort((a, b) => b.n - a.n)
    .map(({ row }) => ({ label: `${row.district}, ${row.state}`, lat: row.lat, lon: row.lon }));
}

/** Two questions, one at a time: what care, then where. Typing "dialysis in Mumbai" answers both. */
export function Finder({ care = null, where = null }: { care?: CareId | null; where?: Where | null }) {
  const { lang, t, to } = useLang();
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const here = useHere();
  const { rows } = useHospitals();
  const [text, setText] = useState("");
  const [locating, setLocating] = useState<"idle" | "busy" | "failed">("idle");
  const [hint, setHint] = useState<CareId | null>(null);

  const step = care ? "where" : "what";
  const typed = text.trim();
  const { cares, uncovered } = careOptions(text, lang);
  const phrase = placePhrase(text);
  const asked = typed && matchCares(typed)[0];
  const placeText = step === "where" ? phrase ?? text
    : phrase ?? (cares.length || uncovered.length ? "" : text);
  const found = usePlaces(placeText);
  const places = typed && found?.for === placeText.trim() ? found.places : [];
  const problem = typed && found?.for === placeText.trim() ? found.problem : undefined;
  // Coming to this step again, the last known position still counts.
  const known = where ?? (here ? { ...here, here: true as const } : null);

  // Colour the pins for the care being pointed at, so choosing already teaches the map.
  const shown = care ?? hint;
  const scene = useMemo<Scene>(() => ({
    key: "india",
    from: here ? { ...here, label: "" } : null,
    fit: [],
    pins: (rows ?? []).flatMap((h): Pin[] => {
      const a = shown ? assess(h, shown) : null;
      if (shown && !a) return [];
      return [{
        id: h.facility_id, name: h.facility_name, lat: h.lat, lon: h.lon, verdict: a?.verdict ?? "plain",
        href: to(`/audit/${encodeURIComponent(h.facility_id)}`) + (shown ? `?care=${shown}` : ""),
      }];
    }),
  }), [rows, shown, here, to]);
  useScene(scene);

  // Fetch what the next step needs while the person is still reading.
  useEffect(() => {
    loadMajor().catch(() => undefined);
    router.prefetch(to("/search"));
  }, [router, to]);

  const go = (c: CareId | null, w: Where | null) => router.push(to("/search") + tripQuery(c, w));

  async function pickCare(next: CareId) {
    if (!phrase) return go(next, known);
    const place = await resolvePlace(phrase);
    go(next, place ?? null);
  }
  async function useMine() {
    setLocating("busy");
    try {
      const at = await locate();
      go(care, { ...at, here: true });
    } catch {
      setLocating("failed");
      input.current?.focus();
    }
  }
  function onEnter() {
    if (uncovered.length && !cares.length) return;
    if (asked && places[0]) return go(asked, places[0]);
    if (step === "what" && typed && cares[0]) return void pickCare(cares[0]);
    if (places[0]) go(care, places[0]);
  }
  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = [...(list.current?.querySelectorAll<HTMLElement>("[data-option]") ?? [])];
    if (!items.length) return;
    event.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowUp" && at <= 0) input.current?.focus();
    else items[Math.min(items.length - 1, at + (event.key === "ArrowDown" ? 1 : -1))]?.focus();
  }

  const showTiles = step === "what" && !typed;
  const target = asked || care;
  return (
    <div className="finder" onKeyDown={onKeyDown}>
      <h1>{step === "what" ? t("askTitle") : t("placePick")}</h1>
      {care ? (
        <p className="step">
          {t("forCare", { c: careInline(lang, care) })}{" "}
          <button type="button" className="link" onClick={() => go(null, known)}>{t("changeCare")}</button>
        </p>
      ) : null}
      {step === "where" ? (
        <>
          <button type="button" className="btn btn-main btn-big" onClick={useMine} disabled={locating === "busy"}>
            <PinIcon />{locating === "busy" ? t("finding") : t("useHere")}
          </button>
          {locating === "failed"
            ? <p className="problem" role="alert">{t("hereFail")}</p>
            : <p className="quiet">{t("hereNote")}</p>}
        </>
      ) : null}

      <div className="type">
        <label className="sr-only" htmlFor={id}>{step === "what" ? t("careType") : t("placeType")}</label>
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>
        <input
          id={id}
          ref={input}
          value={text}
          placeholder={step === "what" ? t("careType") : t("placeType")}
          onChange={(event) => setText(event.target.value)}
          onFocus={(event) => {
            // On a phone the keyboard needs the lower half, so bring the box to the top.
            if (window.innerWidth >= 900) return;
            const top = event.target.getBoundingClientRect().top + window.scrollY - 90;
            window.scrollTo({ top });
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) onEnter();
            if (event.key === "Escape") setText("");
          }}
          type="text" maxLength={200} enterKeyHint="go" autoComplete="off" autoCorrect="off" spellCheck={false}
        />
        {text ? (
          <button type="button" className="clear" aria-label={t("close")} onClick={() => { setText(""); input.current?.focus(); }}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        ) : null}
      </div>

      <div ref={list}>
        <p className="sr-only" role="status">{places.length ? t("matches", { n: places.length }) : ""}</p>
        {typed ? uncovered.map((u) => <Uncovered key={u} what={uncoveredName(lang, u)} />) : null}
        {typed && step === "what" && !cares.length && !uncovered.length && problem === "place" ? <Uncovered what={typed} /> : null}
        {problem && !(step === "what" && problem === "place" && !phrase) ? (
          <p className="problem" role="alert">
            {problem === "offline" ? t("placeOffline")
              : problem === "pin" ? t("noPin", { x: readPin(found!.for) ?? "" })
              : t("noPlace", { x: found!.for })}
          </p>
        ) : null}

        {places.length ? (
          <ul className="options">
            {places.map((place) => {
              const [name, ...rest] = place.label.split(", ");
              return (
                <li key={place.label}>
                  <button type="button" data-option onClick={() => go(target || null, place)}>
                    <PinIcon />
                    <span><strong>{name}</strong> {rest.join(", ")}{asked ? <em>{careName(lang, asked)}</em> : null}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {step === "what" && cares.length && !(asked && places.length) ? (
          <ul className={showTiles ? "tiles" : "options"}>
            {cares.map((c) => (
              <li key={c}>
                <button
                  type="button" data-option onClick={() => pickCare(c)}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setHint(c)} onPointerLeave={() => setHint(null)}
                  onFocus={() => setHint(c)} onBlur={() => setHint(null)}
                >
                  <CareIcon id={c} />
                  <span><strong>{careName(lang, c)}</strong> <small>{careHint(lang, c)}</small></span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {step === "where" && !typed && META.sample ? (
          <div className="samples">
            <h2>{t("samplePlaces")}</h2>
            <ul>
              {samplePlaces(rows).map((place) => (
                <li key={place.label}>
                  <button type="button" data-option onClick={() => go(care, place)}>{place.label.split(", ")[0]}</button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
