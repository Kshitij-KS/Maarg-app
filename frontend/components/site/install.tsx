"use client";

import { useState } from "react";

import { install, useInstall } from "@/lib/install";
import { useLang } from "@/lib/use-lang";

const ShareIcon = () => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.500M7.500 7.500 12 3l4.500 4.500M8 11H6v9.500h12V11h-2" /></svg>
);

/** Puts Maarg on the home screen. Shown only where that can work, and never inside the installed app. */
export function Install() {
  const { t } = useLang();
  const state = useInstall();
  const [steps, setSteps] = useState(false);
  if (state === "hidden") return null;
  return (
    <section className="install" aria-labelledby="install">
      <svg viewBox="-32 -32 64 64" aria-hidden="true"><rect x="-32" y="-32" width="64" height="64" rx="15" /><path d="M0 24C-3 19-15 10-15-3a15 15 0 0 1 30 0C15 10 3 19 0 24Z" /><path d="M-7 3V-9L0-1 7-9V3" /></svg>
      <div>
        <h2 id="install">{t("install")}</h2>
        <p className="quiet" role="status">{state === "done" ? t("installDone") : t("installWhy")}</p>
      </div>
      {state === "ready" ? (
        <button type="button" className="btn btn-main" onClick={() => void install()}>{t("installDo")}</button>
      ) : null}
      {state === "ios" || state === "menu" ? (
        <>
          <button type="button" className="btn btn-main" aria-expanded={steps} onClick={() => setSteps(!steps)}>{steps ? t("close") : t("installHow")}</button>
          {steps ? (
            <div className="steps">
              <ol>
                <li><span>{state === "ios" ? <>{t("ios1")} <ShareIcon /><br />{t("ios1b")}</> : t("menu1")}</span></li>
                <li><span>{state === "ios" ? t("ios2") : t("menu2")}</span></li>
              </ol>
              <p className="quiet">{t("installLost")}</p>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
