"use client";

import { useEffect } from "react";

/** Saves the site on the phone once the page is up, so it opens without a connection next time. */
export function SaveForOffline() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const timer = setTimeout(() => { navigator.serviceWorker.register("/sw.js").catch(() => undefined); }, 4000);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
