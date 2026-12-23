import { useSyncExternalStore } from "react";

/** Chrome, Edge and Samsung hand the page this, to show their own install window. */
type InstallPrompt = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };
/** `ready`: one tap installs it. `ios` and `menu`: only the person can, so show the steps. */
export type InstallState = "hidden" | "ready" | "ios" | "menu" | "done";

let offered: InstallPrompt | null = null;
let done = false;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((run) => run());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offered = event as InstallPrompt;
    tell();
  });
  window.addEventListener("appinstalled", () => { offered = null; done = true; tell(); });
}

export function installState(): InstallState {
  if (done) return "done";
  const opened = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
  if (opened) return "hidden";
  if (offered) return "ready";
  // An iPad calls itself a Mac, but a Mac has no touch screen.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/.test(navigator.userAgent) ? "menu" : "hidden";
}
const subscribe = (run: () => void) => { watchers.add(run); return () => { watchers.delete(run); }; };
export const useInstall = () => useSyncExternalStore(subscribe, installState, () => "hidden" as const);

/** The browser allows one try. After a no, the steps are still there. */
export async function install() {
  const prompt = offered;
  if (!prompt) return;
  const { outcome } = await prompt.prompt();
  offered = null;
  if (outcome === "accepted") done = true;
  tell();
}
