"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { Stage } from "@/components/map/stage";
import { Install } from "@/components/site/install";
import { META } from "@/lib/hospitals";
import { useLang } from "@/lib/use-lang";

const online = (run: () => void) => {
  window.addEventListener("online", run);
  window.addEventListener("offline", run);
  return () => { window.removeEventListener("online", run); window.removeEventListener("offline", run); };
};

/** One map, one panel, and 112. The hospital portal is ordinary pages without the map. */
export function Shell({ children }: { children: ReactNode }) {
  const { lang, t } = useLang();
  const pathname = usePathname();
  const portal = pathname.startsWith("/portal");
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return (
    <>
      <a className="skip" href="#main">{t("skip")}</a>
      <TopBar portal={portal} />
      {portal ? <>{children}<Footer /></> : <><Stage /><Sheet>{children}</Sheet></>}
    </>
  );
}

function Sheet({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  const [peek, setPeek] = useState(false);
  const isOnline = useSyncExternalStore(online, () => navigator.onLine, () => true);

  // The map lowers the sheet when dragged, so the root element holds the state.
  useEffect(() => {
    const root = document.documentElement;
    const watch = new MutationObserver(() => setPeek("peek" in root.dataset));
    watch.observe(root, { attributeFilter: ["data-peek"] });
    const lift = () => {
      if (window.scrollY > 24) delete root.dataset.peek;
      // Once the panel reaches the top, the buttons need something solid behind them.
      root.toggleAttribute("data-full", window.innerWidth < 900 && (ref.current?.getBoundingClientRect().top ?? 99) < 40);
    };
    window.addEventListener("scroll", lift, { passive: true });
    return () => { watch.disconnect(); window.removeEventListener("scroll", lift); root.removeAttribute("data-full"); };
  }, []);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
    delete document.documentElement.dataset.peek;
  }, [pathname]);

  return (
    <div className="sheet" ref={ref}>
      <button
        type="button"
        className="grip"
        onClick={() => {
          const root = document.documentElement;
          if (peek) delete root.dataset.peek;
          else { window.scrollTo(0, 0); root.dataset.peek = ""; }
        }}
      >
        <span className="sr-only">{peek ? t("unpeek") : t("peek")}</span>
      </button>
      {META.sample ? <aside className="sample" aria-label={t("aboutData")}>{t("sample")}</aside> : null}
      {isOnline ? null : <p className="sample" role="status">{t("offline")}</p>}
      {children}
      <Footer />
      {/* Last, so it never pushes anything aside when it appears. Not in the middle of a search. */}
      {["/", "/hi", "/about", "/hi/about"].includes(pathname) ? <Install /> : null}
    </div>
  );
}

/** A plain link, so the page loads afresh with the stricter rules in middleware.ts. */
const PORTAL = "/portal/login";

function TopBar({ portal }: { portal: boolean }) {
  const { t, to, lang, other } = useLang();
  const pathname = usePathname();
  const router = useRouter();
  const links = [["/map", t("navCoverage")], ["/about", t("navAbout")]] as const;
  return (
    <header className="top" data-portal={portal || undefined}>
      <Link className="brand" href={to("/")}>
        <svg viewBox="-16 -22 32 48" aria-hidden="true"><path d="M0 24C-3 19-15 10-15-3a15 15 0 0 1 30 0C15 10 3 19 0 24Z" /><path d="M-7 3V-9L0-1 7-9V3" /></svg>
        {t("brand")}
      </Link>
      <nav aria-label={t("brand")}>
        {links.map(([href, label]) => (
          <Link key={href} href={to(href)} prefetch={false} aria-current={pathname === to(href) ? "page" : undefined}>{label}</Link>
        ))}
        {portal ? null : <a href={PORTAL}>{t("navPortal")}</a>}
      </nav>
      {portal ? null : (
        <a
          className="lang"
          href={other}
          lang={lang === "hi" ? "en" : "hi"}
          onClick={(event) => {
            // Keep the current search when switching.
            event.preventDefault();
            router.replace(other + window.location.search);
          }}
        >
          {lang === "hi" ? "English" : "हिन्दी"}
        </a>
      )}
      <a className="sos" href="tel:112">{t("call112")}</a>
    </header>
  );
}

/** On to the script that says what to tell the operator, with the search carried over. */
export function HelpLink() {
  const { t, to } = useLang();
  const router = useRouter();
  const pathname = usePathname();
  if (pathname.endsWith("/emergency")) return null;
  return (
    <Link
      className="help"
      href={to("/emergency")}
      onClick={(event) => {
        event.preventDefault();
        router.push(to("/emergency") + window.location.search);
      }}
    >
      <strong>{t("sosAsk")}</strong> <span>{t("sosHelp")}</span>
    </Link>
  );
}

function Footer() {
  const { t, to } = useLang();
  const portal = usePathname().startsWith("/portal");
  return (
    <footer className="foot">
      {portal ? null : <HelpLink />}
      <Link href={to("/map")} prefetch={false}>{t("navCoverage")}</Link>
      <Link href={to("/about")} prefetch={false}>{t("navAbout")}</Link>
      <a href={PORTAL}>{t("navPortal")}</a>
    </footer>
  );
}
