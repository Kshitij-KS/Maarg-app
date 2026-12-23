import type { Metadata } from "next";

import { QueryProvider } from "@/components/query-provider";

export const metadata: Metadata = { title: "For hospitals", robots: { index: false } };

// Built per request, so each page carries its own one-time script code. See middleware.ts.
export const dynamic = "force-dynamic";

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return <QueryProvider>{children}</QueryProvider>;
}
