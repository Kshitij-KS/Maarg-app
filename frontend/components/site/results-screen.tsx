"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { BestCard, ResultRow } from "@/components/result-card";
import { Finder, Uncovered } from "@/components/site/finder";
import { findCare, type Result } from "@/lib/assess";
import { careById, matchCares, matchUncovered, NEAR_KM, type CareId } from "@/lib/care";
import { careName, distance, uncoveredName } from "@/lib/copy";
import { META } from "@/lib/hospitals";
import { realHospitals, type RealHospital } from "@/lib/osm";
import { placePhrase, resolvePlace } from "@/lib/places";
import { useScene, type Pin, type Scene } from "@/lib/stage";
import { tripQuery, useTrip, type Where } from "@/lib/trip";
import { useHospitals } from "@/lib/use-hospitals";
import { useLang } from "@/lib/use-lang";

/** Old links and typed questions (?q=dialysis in Mumbai) still land on an answer. */
function useQuestion(q: string | null, care: CareId | null) {
  const router = useRouter();
  const { to } = useLang();
  useEffect(() => {
    if (!q || care) return;
    const asked = matchCares(q)[0];
    if (!asked) return;
    let live = true;
    void (async () => {
      const phrase = placePhrase(q);
      const place = phrase ? await resolvePlace(phrase) : null;
      if (live) router.replace(to("/search") + tripQuery(asked, place));
    })();
    return () => { live = false; };
  }, [q, care, router, to]);
}

export function ResultsScreen() {
  const { lang } = useLang();
  const { care, where, q } = useTrip();
  useQuestion(q, care);
  const uncovered = q && !care && !matchCares(q).length ? matchUncovered(q)[0] : undefined;
  return (
    <main id="main" className="panel">
      {uncovered ? <Uncovered what={uncoveredName(lang, uncovered)} /> : null}
      {care && where
        ? <Answers key={`${care}|${where.lat}|${where.lon}`} care={care} where={where} />
        : <Finder key={care ?? "what"} care={care} where={where} />}
    </main>
  );
}

/** The search as a sentence. Tap either half to change it. */
function Asked({ care, where }: { care: CareId; where: Where }) {
  const { lang, t, to } = useLang();
  const place = where.here ? t("here") : where.label.split(", ").slice(0, /^\d/.test(where.label) ? 2 : 1).join(", ");
  const what = (
    <Link href={to("/search") + tripQuery(null, where)}>
      {careName(lang, care)}<span className="sr-only">, {t("changeCare")}</span>
    </Link>
  );
  const spot = (
    <Link href={to("/search") + tripQuery(care, null)}>
      {place}<span className="sr-only">, {t("changePlace")}</span>
    </Link>
  );
  return (
    <h1 className="asked">
      {lang === "hi" ? <>{spot}{"\u00a0"}{t("nearWord").replace(" ", "\u00a0")} {what}</> : <>{what} {t("nearWord")} {spot}</>}
    </h1>
  );
}

function Answers({ care, where }: { care: CareId; where: Where }) {
  const { t, to } = useLang();
  const { rows, failed, retry } = useHospitals();
  const [showFar, setShowFar] = useState(false);
  const [real, setReal] = useState<RealHospital[]>([]);
  const query = tripQuery(care, where);
  const found = useMemo(() => rows && findCare(rows, care, where), [rows, care, where]);

  const scene = useMemo<Scene>(() => {
    const from = { lat: where.lat, lon: where.lon, label: "" };
    const pin = (r: Result): Pin => ({
      id: r.facility.facility_id, name: r.facility.facility_name, lat: r.facility.lat, lon: r.facility.lon,
      verdict: r.answer.verdict, km: r.km,
      href: to(`/audit/${encodeURIComponent(r.facility.facility_id)}`) + query,
    });
    const near = found?.near ?? [];
    const good = found?.nearestSupported;
    const all = good && !near.includes(good) ? [...near, good] : near;
    const useful = all.filter((r) => r.answer.verdict !== "avoid");
    // Open on the best option and anything about as close, near enough to see the streets.
    const options = useful.length ? useful : all;
    const reach = Math.max(12, (options[0]?.km ?? 0) * 1.6);
    const goal = options.filter((r, i) => i === 0 || r.km <= reach).slice(0, 6).map((r) => r.facility);
    if (real.length) {
      return {
        key: `real|${query}`, from, paths: true, maxZoom: 14, fit: [from, ...real],
        pins: [...all.map(pin), ...real.map((h): Pin => ({ ...h, verdict: "plain" }))],
      };
    }
    return { key: query + (rows ? "" : "|wait"), from, paths: true, maxZoom: 13.5, fit: [from, ...goal], pins: all.map(pin) };
  }, [found, rows, where, query, real, to]);
  useScene(scene);

  const title = <Asked care={care} where={where} />;
  if (failed) {
    return (
      <>
        {title}
        <div className="stop" role="alert">
          <p><strong>{t("loadFail")}</strong></p>
          <button className="btn btn-main" type="button" onClick={retry}>{t("retry")}</button>
        </div>
      </>
    );
  }
  if (!found) {
    return (
      <>
        {title}
        <p className="sr-only" role="status">{t("loading")}</p>
        <div className="ghosts" aria-hidden="true"><i /><i /><i /></div>
      </>
    );
  }

  const { near, far, nearestSupported } = found;
  const use = near.filter((r) => r.answer.verdict !== "avoid");
  const avoid = near.filter((r) => r.answer.verdict === "avoid");
  const good = use[0]?.answer.verdict === "supported";
  const [best, ...others] = use;
  const farOpen = showFar || near.length === 0;
  return (
    <div aria-live="polite">
      {title}
      {!good ? (
        <div className="stop">
          <p><strong>{near.length || far.length ? t("noneGood", { k: NEAR_KM }) : t("noneAtAll")}</strong></p>
          {careById(care)!.urgent ? <p>{t("noneGoodUrgent")}</p> : null}
          {nearestSupported ? (
            <p>
              <Link href={to(`/audit/${encodeURIComponent(nearestSupported.facility.facility_id)}`) + query}>
                {t("nearestGood", { name: nearestSupported.facility.facility_name, d: distance(nearestSupported.km) })}
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}
      {best ? <BestCard result={best} query={query} label={t(good ? "bestGood" : "bestCheck")} /> : null}
      {others.length ? (
        <>
          <h2>{t("others", { k: NEAR_KM })}</h2>
          <ul className="rows">{others.map((r) => <ResultRow key={r.facility.facility_id} result={r} query={query} />)}</ul>
        </>
      ) : null}
      {avoid.length ? (
        <>
          <h2>{t("avoidThese")}</h2>
          <ul className="rows">{avoid.map((r) => <ResultRow key={r.facility.facility_id} result={r} query={query} />)}</ul>
        </>
      ) : null}
      {far.length && !farOpen ? (
        <button className="btn btn-line" type="button" onClick={() => setShowFar(true)}>{t("showFar", { n: far.length })}</button>
      ) : null}
      {far.length && farOpen ? (
        <>
          <h2>{t("further")}</h2>
          <ul className="rows">{far.map((r) => <ResultRow key={r.facility.facility_id} result={r} query={query} />)}</ul>
        </>
      ) : null}
      <p className="quiet">{t("straight")}</p>
      {META.sample ? <Real where={where} found={real} onFound={setReal} /> : null}
    </div>
  );
}

/** While our records are samples, this is the only way here to find a hospital that exists. */
function Real({ where, found, onFound }: { where: Where; found: RealHospital[]; onFound: (rows: RealHospital[]) => void }) {
  const { t } = useLang();
  const [state, setState] = useState<"idle" | "busy" | "none" | "failed">("idle");
  async function load() {
    setState("busy");
    try {
      const rows = await realHospitals(where);
      onFound(rows);
      setState(rows.length ? "idle" : "none");
    } catch {
      setState("failed");
    }
  }
  return (
    <section className="real">
      <h2>{t("realTitle")}</h2>
      <p>{t("realIntro")}</p>
      {found.length ? (
        <ul className="rows">
          {found.map((h) => (
            <li className="row" key={h.id}>
              <div>
                <h3>{h.name}</h3>
                <p>
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lon}`} target="_blank" rel="noopener noreferrer">
                    {t("directions")}<span className="sr-only">, {h.name}</span>
                  </a>
                </p>
              </div>
              <p className="km"><b>{h.km < 10 ? h.km.toFixed(1) : distance(h.km)}</b> {t("km")}</p>
            </li>
          ))}
        </ul>
      ) : (
        <button className="btn btn-line" type="button" onClick={load} disabled={state === "busy"}>
          {t(state === "busy" ? "realBusy" : "realShow")}
        </button>
      )}
      <p role="status" className={state === "none" || state === "failed" ? "problem" : "sr-only"}>
        {state === "none" ? t("realNone") : state === "failed" ? t("realFail") : ""}
      </p>
    </section>
  );
}
