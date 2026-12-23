import type { Verdict } from "@/lib/assess";

/** Tick, question mark, bar. Shape and symbol both change, so colour is never the only clue. */
export const SYMBOL: Record<Verdict | "plain", string> = {
  supported: "M-6 .5l4 4 8-9",
  check: "M-3.6-3.4a3.7 3.7 0 1 1 5.4 3.3C.4.7 0 1.4 0 2.6M0 6.4v.1",
  avoid: "M-5-5l10 10M5-5l-10 10",
  plain: "M0-6v12M-6 0h12",
};
const DROP = "M0 24C-3 19-15 10-15-3a15 15 0 0 1 30 0C15 10 3 19 0 24Z";
const PLATE: Record<Verdict, string> = {
  supported: "M0-13a13 13 0 1 1 0 26a13 13 0 1 1 0-26Z",
  check: "M0-14.5L14.5 0 0 14.5-14.5 0Z",
  avoid: "M-5-12.5H5L12.5-5V5L5 12.5H-5L-12.5 5V-5Z",
};
export const PLATES = PLATE;

/** A map pin whose tip is the exact spot. */
export const pinSvg = (verdict: Verdict | "plain") =>
  `<svg viewBox="-18 -21 36 47" aria-hidden="true"><path class="body" d="${DROP}"/><path class="sign" transform="translate(0 -3)" d="${SYMBOL[verdict]}"/></svg>`;
