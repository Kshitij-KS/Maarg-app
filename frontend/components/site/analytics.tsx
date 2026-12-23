"use client";

import { Analytics } from "@vercel/analytics/next";

/** What someone searched for, and where, is private. Only the page name is counted. */
export function PrivateAnalytics() {
  return <Analytics beforeSend={(event) => ({ ...event, url: event.url.split("?")[0]! })} />;
}
