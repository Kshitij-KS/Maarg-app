"use client";

import { usePathname } from "next/navigation";
import { useMemo } from "react";

import { say, type CopyKey, type Lang } from "@/lib/copy";

export const langOf = (pathname: string | null): Lang =>
  pathname === "/hi" || pathname?.startsWith("/hi/") ? "hi" : "en";
/** The hospital portal is in English only, so links to it never change language. */
export const localPath = (lang: Lang, path: string) =>
  lang === "hi" && !path.startsWith("/portal") ? `/hi${path === "/" ? "" : path}` : path;

/** The language lives in the address, so pages are static and links can be shared. */
export function useLang() {
  const pathname = usePathname();
  const lang = langOf(pathname);
  return useMemo(() => ({
    lang,
    t: (key: CopyKey, values?: Record<string, string | number>) => say(lang, key, values),
    to: (path: string) => localPath(lang, path),
    /** This same page in the other language. */
    other: lang === "hi" ? pathname.replace(/^\/hi/, "") || "/" : localPath("hi", pathname ?? "/"),
  }), [lang, pathname]);
}
