"use client";

import Link from "next/link";

import { Mark } from "@/components/site/marks";
import { checklist, type Assessment, type Result } from "@/lib/assess";
import { distance, itemName, reasonText, sureText, verdictText } from "@/lib/copy";
import { setActive, useActive } from "@/lib/stage";
import type { FacilityTrustRecord } from "@/lib/types";
import { useLang } from "@/lib/use-lang";

const point = (id: string) => ({
  onPointerEnter: () => setActive(id), onPointerLeave: () => setActive(null),
  onFocus: () => setActive(id), onBlur: () => setActive(null),
});

export function Km({ km }: { km: number }) {
  const { t } = useLang();
  if (km < 1) return <p className="km" data-close>{t("underOne")}</p>;
  return <p className="km"><b>{distance(km)}</b> {t("km")}</p>;
}

/** What the care needs, each with its own sign and word. */
export function Needs({ facility, answer }: { facility: FacilityTrustRecord; answer: Assessment }) {
  const { lang, t } = useLang();
  const word = { yes: "itemYes", no: "itemNo", ask: "itemAsk" } as const;
  const verdict = { yes: "supported", no: "avoid", ask: "check" } as const;
  return (
    <ul className="needs">
      {checklist(facility, answer).map(({ item, state }) => (
        <li key={item} data-state={state}>
          <Mark verdict={verdict[state]} />
          <span><strong>{itemName(lang, item)}</strong> <span>{t(word[state])}</span></span>
        </li>
      ))}
    </ul>
  );
}

/** The one to look at first. */
export function BestCard({ result, query, label }: { result: Result; query: string; label: string }) {
  const { lang, t, to } = useLang();
  const { facility, answer, km } = result;
  return (
    <article className="best" data-verdict={answer.verdict} {...point(facility.facility_id)}>
      <p className="best-label"><Mark verdict={answer.verdict} />{label}</p>
      <div className="best-head">
        <h2 className="name">{facility.facility_name}</h2>
        <Km km={km} />
      </div>
      {/* When the record supports it, the list below is the reason. */}
      {answer.verdict === "supported" ? null : <p>{reasonText(lang, answer)}</p>}
      <Needs facility={facility} answer={answer} />
      <p className="quiet">{sureText(lang, answer.verdict)}</p>
      <Link className="btn btn-main" href={to(`/audit/${encodeURIComponent(facility.facility_id)}`) + query}>{t("seeWhy")}</Link>
    </article>
  );
}

/** Can they treat this, how sure are we, why, and how far. Nothing else. */
export function ResultRow({ result, query = "" }: { result: Result; query?: string }) {
  const { lang, to } = useLang();
  const { facility, answer, km } = result;
  const active = useActive(facility.facility_id);
  return (
    <li className="row" data-verdict={answer.verdict} data-active={active || undefined} {...point(facility.facility_id)}>
      <Mark verdict={answer.verdict} />
      <div>
        <h3>
          <Link href={to(`/audit/${encodeURIComponent(facility.facility_id)}`) + query}>{facility.facility_name}</Link>
        </h3>
        <p className="verdict">{verdictText(lang, answer.verdict)}</p>
        <p className="quiet">{reasonText(lang, answer)}</p>
      </div>
      <Km km={km} />
    </li>
  );
}
