// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { contentPolicy } from "@/lib/csp";
import { middleware } from "@/middleware";

describe("Content policy", () => {
  it("can't be framed, and sends data only to places we name", () => {
    const policy = contentPolicy();
    for (const rule of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'self'"]) expect(policy).toContain(rule);
    expect(policy).toMatch(/connect-src 'self' https:\/\/tiles\.openfreemap\.org \S+(;|$)/);
    expect(policy).not.toContain("unsafe-eval");
  });
  it("runs only its own scripts where hospitals sign in, with a new code each time", async () => {
    const visit = async () => (await middleware(new NextRequest("https://maarg.example/portal/login"))).headers.get("content-security-policy")!;
    const [one, two] = [await visit(), await visit()];
    const script = one.split("; ").find((r) => r.startsWith("script-src"))!;
    expect(script).toMatch(/^script-src 'nonce-[\w+/=]{20,}' 'strict-dynamic'$/);
    expect(one).not.toBe(two);
  });
});

describe("Offline copy", () => {
  const worker = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");
  it("never keeps portal pages, or what someone searched for", () => {
    expect(worker).toContain("/^\\/(portal|api|_vercel)(\\/|$)/");
    expect(worker).toContain("networkFirst(event, url.pathname)");
  });
});
