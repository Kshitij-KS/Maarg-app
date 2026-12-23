"use client";

import { useMemo } from "react";

import { Mark } from "@/components/site/marks";
import type { Verdict } from "@/lib/assess";
import { verdictText, type CopyKey } from "@/lib/copy";
import { META } from "@/lib/hospitals";
import { useScene, type Pin, type Scene } from "@/lib/stage";
import { useHospitals } from "@/lib/use-hospitals";
import { useLang } from "@/lib/use-lang";

const PEOPLE = [
  { name: "Kshitij Singh", linkedin: "https://www.linkedin.com/in/kshitij-singh-ks/", github: "https://github.com/Kshitij-KS" },
];
const SIGNS: [Verdict, CopyKey][] = [["supported", "aboutGood"], ["check", "aboutCheck"], ["avoid", "aboutAvoid"]];

export function AboutScreen() {
  const { lang, t, to } = useLang();
  const { rows } = useHospitals();
  useScene(useMemo<Scene>(() => ({
    key: "india", from: null, fit: [],
    pins: (rows ?? []).map((h): Pin => ({
      id: h.facility_id, name: h.facility_name, lat: h.lat, lon: h.lon, verdict: "plain",
      href: to(`/audit/${encodeURIComponent(h.facility_id)}`),
    })),
  }), [rows, to]));
  return (
    <main id="main" className="panel">
      <h1>{t("aboutTitle")}</h1>
      <p className="reason">{t("about1")}</p>
      <ul className="rows">
        {SIGNS.map(([verdict, key]) => (
          <li className="row" key={verdict}>
            <Mark verdict={verdict} />
            <div><h2>{verdictText(lang, verdict)}</h2><p>{t(key)}</p></div>
          </li>
        ))}
      </ul>
      <h2>{t("aboutLimits")}</h2>
      <ul className="plain"><li>{t("limit1")}</li><li>{t("limit2")}</li><li>{t("limit3")}</li></ul>
      <h2>{t("aboutPrivacy")}</h2>
      <p>{t("privacy")}</p>
      <p>{t("privacyMap")}</p>
      <h2>{t("aboutData")}</h2>
      <p>{META.sample ? t("dataSample", { n: META.hospitals }) : t("dataReal", { n: META.hospitals, s: META.source ?? "" })}</p>
      <p>{t("dataPins")}</p>
      <p>{t("dataTowns")}</p>
      <p>{t("dataMap")}</p>
      <h2>{t("madeBy")}</h2>
      <ul className="people">
        {PEOPLE.map((p) => (
          <li key={p.name}>
            <strong>{p.name}</strong>
            <a href={p.linkedin} rel="noopener noreferrer">LinkedIn<span className="sr-only">, {p.name}</span></a>
            <a href={p.github} rel="noopener noreferrer">GitHub<span className="sr-only">, {p.name}</span></a>
          </li>
        ))}
      </ul>
    </main>
  );
}
