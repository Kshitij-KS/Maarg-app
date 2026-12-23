"use client";

import Link from "next/link";
import { useMemo } from "react";

import { Km, Needs } from "@/components/result-card";
import { BackIcon, Mark } from "@/components/site/marks";
import { assess, findCare, isBoilerplate, type Assessment } from "@/lib/assess";
import { careById, CARES, type CareId } from "@/lib/care";
import { careName, date, needText, reasonText, sureText, tag, verdictText } from "@/lib/copy";
import { haversineKm } from "@/lib/geo";
import { META } from "@/lib/hospitals";
import { useScene, type Pin, type Scene } from "@/lib/stage";
import { tripQuery, useTrip, type Where } from "@/lib/trip";
import type { CapabilityClaim, FacilityTrustRecord } from "@/lib/types";
import { useHospitals } from "@/lib/use-hospitals";
import { useLang } from "@/lib/use-lang";

/** A plain link, so the portal loads afresh with its stricter rules. */
const REGISTER = "/portal/register";

/** Reads the search from the address. Without it, the page lists every kind of care. */
export function EvidenceScreen({ facility }: { facility: FacilityTrustRecord }) {
  const { care, where } = useTrip();
  return <Evidence facility={facility} care={care} where={where} />;
}

export function Evidence({ facility, care, where }: {
  facility: FacilityTrustRecord;
  care: CareId | null;
  where: Where | null;
}) {
  const { lang, t, to } = useLang();
  const { rows } = useHospitals();
  const answer = useMemo(() => (care ? assess(facility, care) : null), [facility, care]);
  const others = CARES.flatMap((c) => {
    const a = c.id === care ? null : assess(facility, c.id);
    return a ? [a] : [];
  });
  const km = where ? haversineKm(where.lat, where.lon, facility.lat, facility.lon) : null;
  const query = tripQuery(care, where);
  const better = useMemo(() => {
    if (!rows || !care || !where || !answer || answer.verdict === "supported") return null;
    const best = findCare(rows, care, where).nearestSupported;
    return best && best.facility.facility_id !== facility.facility_id ? best : null;
  }, [rows, care, where, answer, facility]);

  const scene = useMemo<Scene>(() => {
    const from = where ? { lat: where.lat, lon: where.lon, label: "" } : null;
    const pins: Pin[] = [{
      id: facility.facility_id, name: facility.facility_name, lat: facility.lat, lon: facility.lon,
      verdict: answer?.verdict ?? "plain", ...(km == null ? {} : { km }),
    }];
    if (better) {
      pins.push({
        id: better.facility.facility_id, name: better.facility.facility_name, lat: better.facility.lat, lon: better.facility.lon,
        verdict: "supported", km: better.km, href: to(`/audit/${encodeURIComponent(better.facility.facility_id)}`) + query,
      });
    }
    return {
      key: `one|${facility.facility_id}|${better?.facility.facility_id}|${where?.lat}`,
      from, pins, paths: true, about: facility.facility_id, fit: [...(from ? [from] : []), ...pins], maxZoom: 13.5,
    };
  }, [facility, answer, where, km, better, query, to]);
  useScene(scene);

  return (
    <main id="main" className="panel evidence">
      {care && where ? <Link className="back" href={to("/search") + query}><BackIcon />{t("backResults")}</Link> : null}
      <article>
        <header className="lead-in" data-verdict={answer?.verdict}>
          <h1>
            {answer ? <><span className="tag"><Mark verdict={answer.verdict} />{tag(lang, answer.verdict, answer.care)}</span>{" "}</> : null}
            {facility.facility_name}
          </h1>
          <div className="where">
            <p>{facility.district}, {facility.state}</p>
            {km == null ? null : <Km km={km} />}
          </div>
        </header>
        {answer ? <Why facility={facility} answer={answer} /> : null}
        {better ? (
          <section className="best" data-verdict="supported">
            <h2 className="best-label"><Mark verdict="supported" />{t("goHere")}</h2>
            <div className="best-head"><p className="name">{better.facility.facility_name}</p><Km km={better.km} /></div>
            <Link className="btn btn-main" href={to(`/audit/${encodeURIComponent(better.facility.facility_id)}`) + query}>{t("seeWhy")}</Link>
          </section>
        ) : null}
        {answer ? <Proof facility={facility} answer={answer} /> : null}

        {others.length ? (
          <section>
            <h2>{answer ? t("otherCare") : t("allCare")}</h2>
            <ul className="rows">
              {others.map((a) => (
                <li className="row" key={a.care} data-verdict={a.verdict}>
                  <Mark verdict={a.verdict} />
                  <div>
                    <h3>
                      <Link href={to(`/audit/${encodeURIComponent(facility.facility_id)}`) + tripQuery(a.care, where)}>{careName(lang, a.care)}</Link>
                    </h3>
                    <p className="verdict">{verdictText(lang, a.verdict)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section>
          <p>{t("recordDate", { d: date(lang, facility.last_updated) })}. {t("noPhone")}</p>
          {META.sample ? <p>{t("noDirections")}</p> : (
            <a
              className="btn btn-main"
              href={`https://www.google.com/maps/dir/?api=1&destination=${facility.lat},${facility.lon}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("directions")}
            </a>
          )}
          <p><a className="back" href={REGISTER}>{t("fix")}</a></p>
        </section>
      </article>
    </main>
  );
}

function Why({ facility, answer }: { facility: FacilityTrustRecord; answer: Assessment }) {
  const { lang, t } = useLang();
  return (
    <section>
      <p className="reason">{reasonText(lang, answer)}</p>
      {answer.reason === "missing" && needText(lang, answer.care) ? <p>{needText(lang, answer.care)}</p> : null}
      {answer.reason === "says_no" ? null : (
        <>
          <h2>{t("needs")}</h2>
          <Needs facility={facility} answer={answer} />
        </>
      )}
      <p className="quiet">{sureText(lang, answer.verdict)}</p>
    </section>
  );
}

function claimsFor(facility: FacilityTrustRecord, care: CareId) {
  const rule = careById(care)!;
  const wanted = [...rule.capabilities, ...rule.related, ...Object.keys(rule.companions)];
  return facility.capabilities.filter((c) => wanted.includes(c.capability));
}

/** The record's own sentences, the ones that decided the answer first. Scores sit one tap deeper. */
function Proof({ facility, answer }: { facility: FacilityTrustRecord; answer: Assessment }) {
  const { lang, t } = useLang();
  const claims = claimsFor(facility, answer.care);
  const main = claims.filter((c) => careById(answer.care)!.capabilities.includes(c.capability));
  const against = (c: CapabilityClaim) => !c.claim_present || c.flags?.some((f) => /^missing_/i.test(f));
  const seen = new Set<string>();
  const quotes = [...claims.filter(against), ...claims.filter((c) => !against(c))]
    .flatMap((c) => c.citations)
    .filter((q) => !seen.has(q.sentence) && seen.add(q.sentence))
    .sort((a, b) => Number(isBoilerplate(a.sentence)) - Number(isBoilerplate(b.sentence)));
  return (
    <>
      {quotes.length ? (
        <section>
          <h2>{t("proof")}</h2>
          {quotes.map((quote) => (
            <figure className="quote" key={quote.sentence}>
              <blockquote lang="en">“{quote.sentence}”</blockquote>
              <figcaption>
                {quote.source_field === "description" ? t("fromDesc") : t("fromNotes")}
                {lang === "hi" ? `। ${t("english")}` : ""}
              </figcaption>
            </figure>
          ))}
        </section>
      ) : null}
      <details className="more">
        <summary>{t("scores")}</summary>
        <p className="quiet">{t("scoreNote")}</p>
        {(main.length ? main : claims).map((claim) => <Scores key={claim.capability} claim={claim} />)}
      </details>
    </>
  );
}

function Scores({ claim }: { claim: CapabilityClaim }) {
  const { t } = useLang();
  const flags = (claim.flags ?? []).map((f) => f.toUpperCase());
  const pct = (n: number) => String(Math.round(n * 100));
  const range = `${pct(claim.confidence_interval_low)}–${pct(claim.confidence_interval_high)}`;
  const rows = [
    [t("sOverall"), pct(claim.trust_score)],
    [t("sRange"), flags.includes("PROVISIONAL_INTERVAL") ? `${range} (${t("rough")})` : range],
    [t("sSelf"), pct(claim.self_consistency_score)],
    [t("sCoh"), pct(claim.coherence_score)],
    [t("sInf"), pct(claim.inference_score)],
    [t("sPeer"), flags.includes("PEER_ANOMALY_NOT_COMPUTED") ? t("notDone") : pct(claim.peer_anomaly_score)],
  ];
  return (
    <dl className="scores">
      {rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}
