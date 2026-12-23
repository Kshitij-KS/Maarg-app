import { NextResponse, type NextRequest } from "next/server";

import { contentPolicy } from "@/lib/csp";

export async function middleware(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith("/portal")) {
    const { updateSession } = await import("@/utils/supabase/middleware");
    return updateSession(request);
  }
  // Only scripts carrying this page's one-time code may run where hospitals sign in.
  const policy = contentPolicy(btoa(crypto.randomUUID()));
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", policy);
  return response;
}

/** Never on public pages: the whole site, emergency screen included, used to wait for this. */
export const config = { matcher: ["/portal/:path*", "/api/health/supabase"] };
