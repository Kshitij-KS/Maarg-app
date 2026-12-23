/** Gives up on a download that has stalled, so a person can try again. Older phones lack AbortSignal.timeout. */
export function inTime(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const stop = new AbortController();
  setTimeout(() => stop.abort(), ms);
  return stop.signal;
}
