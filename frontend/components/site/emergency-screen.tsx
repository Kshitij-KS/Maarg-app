"use client";

import { useEffect, useMemo, useState } from "react";

import { careName } from "@/lib/copy";
import { nearestTown } from "@/lib/places";
import { useScene, type Scene } from "@/lib/stage";
import { locate, useHere, useTrip } from "@/lib/trip";
import { useLang } from "@/lib/use-lang";

export function EmergencyScreen() {
  const { lang, t } = useLang();
  const { care, where } = useTrip();
  const saved = useHere();
  // Only a real position counts as "my location". A typed town is said as a town.
  const here = where && !where.here ? null : saved;
  const [asked, setAsked] = useState(false);
  const exact = here ?? (asked ? saved : null);
  const [town, setTown] = useState<{ label: string; km: number } | null>(null);
  const [locating, setLocating] = useState<"idle" | "busy" | "failed">("idle");
  const [note, setNote] = useState<"copied" | "copyFail" | null>(null);

  useEffect(() => {
    if (!exact) return;
    let live = true;
    nearestTown(exact).then((found) => live && setTown(found), () => undefined);
    return () => { live = false; };
  }, [exact]);

  // Close in on the exact spot, so nearby streets and landmarks can be read out.
  const spot = exact ?? (where && !where.here ? where : null);
  useScene(useMemo<Scene>(() => ({
    key: `sos|${spot?.lat}`, pins: [], maxZoom: exact ? 16 : 12.5,
    from: spot ? { lat: spot.lat, lon: spot.lon, label: "" } : null,
    fit: spot ? [spot] : [],
  }), [spot, exact]));

  const point = exact ? `${exact.lat.toFixed(5)}, ${exact.lon.toFixed(5)}` : null;
  const typed = where && !where.here && !asked ? where.label : null;

  async function getExact() {
    setLocating("busy");
    try {
      await locate();
      setAsked(true);
      setLocating("idle");
    } catch {
      setLocating("failed");
    }
  }

  async function send() {
    const text = `${point}\nhttps://maps.google.com/?q=${exact!.lat},${exact!.lon}`;
    if (navigator.share) {
      await navigator.share({ text }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(text).then(() => setNote("copied"), () => setNote("copyFail"));
  }

  return (
    <main id="main" className="panel emergency">
      <h1 className="sr-only">{t("emTitle")}</h1>
      <a className="dial" href="tel:112" aria-label={t("call112")}>
        <span>{t("callWord")}</span><b>112</b>
      </a>
      <p>{t("emNote")}</p>
      <h2>{t("readOut")}</h2>
      <div className="script" aria-live="polite">
        <p>{t("l1")}</p>
        {care ? <p>{t("l2", { x: careName(lang, care) })}</p> : null}
        {typed ? <p>{t("l3", { x: typed })}</p> : null}
        {exact && town ? (
          <p>{town.km < 2 ? t("l3", { x: town.label }) : t("l3km", { x: town.label, n: Math.round(town.km) })}</p>
        ) : null}
        {point ? <p>{t("l4", { x: point })}</p> : null}
      </div>
      <p>{t("l5")}</p>
      {point ? (
        <>
          <button className="btn btn-main" type="button" onClick={send}>{t("share")}</button>
          <p className="quiet" role="status">
            {note ? t(note) : t("accurate", { n: Math.max(5, Math.round(exact!.accuracy)) })}
          </p>
        </>
      ) : (
        <>
          <button className="btn btn-main" type="button" onClick={getExact} disabled={locating === "busy"}>
            {locating === "busy" ? t("finding") : t("getExact")}
          </button>
          {locating === "failed" ? <p className="problem" role="alert">{t("hereFail")}</p> : null}
        </>
      )}
    </main>
  );
}
