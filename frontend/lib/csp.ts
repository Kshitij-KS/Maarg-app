/** What a page may load. Anything else, injected or not, is blocked by the browser. */
const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
const PREVIEW = process.env.VERCEL_ENV === "preview" ? " https://vercel.live" : "";

/**
 * Public pages are built ahead of time, so their inline scripts can't carry a one-time code.
 * They hold no accounts and no secrets. The hospital portal does, so it gets a `nonce`.
 */
export function contentPolicy(nonce?: string) {
  const script = nonce ? `'nonce-${nonce}' 'strict-dynamic'` : `'self' 'unsafe-inline'${PREVIEW}`;
  return [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self' https://tiles.openfreemap.org ${API}${PREVIEW}`,
    "worker-src 'self' blob:",
    `frame-src ${PREVIEW ? PREVIEW.trim() : "'none'"}`,
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join("; ");
}
