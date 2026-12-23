"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { CareIcon, Mark } from "@/components/site/marks";
import { Km } from "@/components/result-card";
import { assess } from "@/lib/assess";
import { careById, NEAR_KM, type CareId } from "@/lib/care";
import { careName, number } from "@/lib/copy";
import { caresWithCoverage, coverage, type Area } from "@/lib/coverage";
import { loadCoverage, META } from "@/lib/hospitals";
import { useScene, type Pin, type Scene } from "@/lib/stage";
import type { PinCodeDesert } from "@/lib/types";
import { useHospitals } from "@/lib/use-hospitals";
import { useLang } from "@/lib/use-lang";

/** The whole country coloured by how far it is from care that a record supports. */
export function CoverageScreen() {
  const { lang, t, to } = useLang();
  const asked = careById(useSearchParams().get("care"))?.id;
  const [care, setCare] = useState<CareId>(asked ?? "birth");
  const [area, setArea] = useState<Area | null>(null);
  const { rows: hospitals, failed, retry } = useHospitals();
  const [rows, setRows] = useState<PinCodeDesert[] | null>(null);
  const [rowsFailed, setRowsFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    loadCoverage().then((r) => live && setRows(r), () => live && setRowsFailed(true));
    return () => { live = false; };
  }, [attempt]);

  const areas = useMemo(() => (rows && hospitals ? coverage(rows, hospitals, care) : null), [rows, hospitals, care]);
  const good = useMemo(
    () => hospitals?.filter((h) => assess(h, care)?.verdict === "supported"), [hospitals, care],
  );
  const scene = useMemo<Scene>(() => ({
    key: area ? `area|${area.pin}` : "india",
    from: area ? { lat: area.lat, lon: area.lon, label: area.pin } : null,
    paths: Boolean(area),
    fit: area ? [area, ...(area.nearest ? [area.nearest.facility] : [])] : [],
    ...(good ? { tint: good } : {}),
    pins: (good ?? []).map((h): Pin => ({
      id: h.facility_id, name: h.facility_name, lat: h.lat, lon: h.lon, verdict: "supported",
      href: to(`/audit/${encodeURIComponent(h.facility_id)}?care=${care}`),
    })).filter((p) => !area || p.id === area.nearest?.facility.facility_id),
  }), [good, care, area, to]);
  useScene(scene);

  const tooFar = areas?.filter((a) => a.verdict === "avoid") ?? [];
  const districts = new Set(hospitals?.map((h) => h.district)).size;
  const word = { avoid: "covBlack", check: "covYellow", supported: "covGreen" } as const;
  return (
    <main id="main" className="panel">
      <h1>{t("covTitle")}</h1>
      <p>{t("covIntro")}</p>
      {failed || rowsFailed ? (
        <div className="stop" role="alert">
          <p><strong>{t("loadFail")}</strong></p>
          <button className="btn btn-main" type="button" onClick={() => { setRowsFailed(false); setAttempt((n) => n + 1); retry(); }}>
            {t("retry")}
          </button>
        </div>
      ) : null}
      {rows ? (
        <fieldset className="picks">
          <legend className="sr-only">{t("care")}</legend>
          {caresWithCoverage(rows).map((id) => (
            <label key={id}>
              <input type="radio" name="care" checked={care === id} onChange={() => { setCare(id); setArea(null); }} />
              <span><CareIcon id={id} />{careName(lang, id)}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      <h2>{t("covKey")}</h2>
      <ul className="key">
        <li data-tone="near">{t("covNearKey")}</li>
        <li data-tone="far">{t("covFarKey")}</li>
        <li data-tone="none">{t("covNoneKey")}</li>
      </ul>
      {META.sample && districts ? <p className="quiet">{t("covSample", { n: districts })}</p> : null}
      {areas ? (
        <>
          <div className="stat" aria-live="polite">
            {tooFar.length ? (
              <p>
                <b>{t("covPeopleBig", { p: number(lang, tooFar.reduce((sum, a) => sum + a.people, 0)) })}</b>{" "}
                {t("covHead", { n: tooFar.length, k: NEAR_KM })}
              </p>
            ) : <p>{t("covAll", { k: NEAR_KM })}</p>}
            <p className="quiet">{t("covScope", { n: areas.length })}</p>
          </div>
          <ul className="rows">
            {areas.map((a) => (
              <li className="row" key={a.pin} data-verdict={a.verdict} data-active={a.pin === area?.pin || undefined}>
                <Mark verdict={a.verdict} />
                <div>
                  <h3>
                    <button type="button" aria-pressed={a.pin === area?.pin} onClick={() => { setArea(a.pin === area?.pin ? null : a); window.scrollTo(0, 0); }}>
                      {a.district}, {a.pin}
                    </button>
                  </h3>
                  <p className="verdict">{t(word[a.verdict])}</p>
                  <p className="quiet">{a.nearest ? t("covNear", { x: a.nearest.facility.facility_name }) : t("covNone")}</p>
                  <p className="quiet">{t("covPeople", { n: number(lang, a.people) })}</p>
                </div>
                {a.nearest ? <Km km={a.nearest.km} /> : null}
              </li>
            ))}
          </ul>
          <p className="quiet">{t("straight")}</p>
        </>
      ) : failed || rowsFailed ? null : <div className="ghosts" aria-hidden="true"><i /><i /></div>}
    </main>
  );
}
