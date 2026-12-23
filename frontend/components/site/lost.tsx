"use client";

import Link from "next/link";

import type { CopyKey } from "@/lib/copy";
import { useLang } from "@/lib/use-lang";

export function Lost({ title, onRetry }: { title: CopyKey; onRetry?: () => void }) {
  const { t, to } = useLang();
  return (
    <main id="main" className="panel">
      <h1>{t(title)}</h1>
      <p>{t("noCareHelp")}</p>
      <div className="pair">
        {onRetry ? <button type="button" className="btn btn-line" onClick={onRetry}>{t("retry")}</button> : null}
        <Link className="btn btn-main" href={to("/")}>{t("startOver")}</Link>
      </div>
    </main>
  );
}
