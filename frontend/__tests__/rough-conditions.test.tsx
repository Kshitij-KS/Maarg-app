import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const search = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(search.value) }));

import { inTime } from "@/lib/in-time";
import { getCurrentPortalUser, getDashboard, getStoredPortalSession, isSignedOut, savePortalToken, submitRegistration, type PortalToken } from "@/lib/portal-client";
import { useTrip } from "@/lib/trip";

const trip = (query: string) => {
  search.value = query;
  return renderHook(() => useTrip()).result.current;
};

describe("damaged links and saved places", () => {
  afterEach(() => sessionStorage.clear());

  it.each(["9999,-9999", "1e999,1", "abc,1", "25", ""])("asks again instead of using %j", (at) => {
    expect(trip(`care=dialysis&place=X&at=${at}`).where).toBeNull();
  });
  it.each(["{bad", '{"lat":"x"}', "null", '{"lat":95,"lon":1}'])("ignores the saved position %j", (raw) => {
    sessionStorage.setItem("maarg-here", raw);
    expect(trip("care=dialysis&near=me").where).toBeNull();
  });
  it("still reads a good link, and shortens an endless name", () => {
    expect(trip(`care=dialysis&place=${"क".repeat(700)}&at=25.9,86.8`).where).toMatchObject({ label: "क".repeat(90), lat: 25.9 });
  });
});

describe("a stalled download", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it("is given up on, also on phones without AbortSignal.timeout", () => {
    vi.useFakeTimers();
    vi.stubGlobal("AbortSignal", {});
    const signal = inTime(1000);
    expect(signal.aborted).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(signal.aborted).toBe(true);
  });
});

describe("staying signed in", () => {
  const token = (n: number, seconds = 3600) => ({
    access_token: `access-${n}`, refresh_token: `refresh-${n}`, expires_in_seconds: seconds, refresh_expires_in_seconds: 99999,
  }) as PortalToken;
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  let calls: string[] = [];
  /** A server that knows one good sign-in and, like the real one, takes each renewal token once. */
  const server = (good: { access: string; refresh: string }) => vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    calls.push(path);
    if (path === "/portal/token/refresh") {
      const { refresh_token } = JSON.parse(String(init.body)) as { refresh_token: string };
      if (refresh_token !== good.refresh) return reply(401, { detail: "Portal session is not active." });
      good.access = "access-2"; good.refresh = "refresh-2";
      return reply(200, token(2));
    }
    const sent = (init.headers as Record<string, string>).authorization;
    return sent === `Bearer ${good.access}` ? reply(200, { ok: path }) : reply(401, { detail: "Token has expired." });
  }));
  beforeEach(() => { calls = []; localStorage.clear(); });
  afterEach(() => vi.unstubAllGlobals());

  it("renews once when several requests find the sign-in has run out", async () => {
    savePortalToken(token(1));
    server({ access: "nobody", refresh: "refresh-1" });
    await expect(Promise.all([getDashboard(), getCurrentPortalUser(), getDashboard()])).resolves.toHaveLength(3);
    expect(calls.filter((c) => c === "/portal/token/refresh")).toHaveLength(1);
    expect(getStoredPortalSession()?.access_token).toBe("access-2");
  });
  it("renews before asking when it knows the time is up", async () => {
    savePortalToken(token(1, 10));
    server({ access: "access-1", refresh: "refresh-1" });
    await getDashboard();
    expect(calls).toEqual(["/portal/token/refresh", "/portal/facility/me"]);
  });
  it("signs out when the renewal is refused, and never loops", async () => {
    savePortalToken(token(1));
    server({ access: "nobody", refresh: "nobody" });
    const error = await getDashboard().catch((e: unknown) => e);
    expect(isSignedOut(error)).toBe(true);
    expect(getStoredPortalSession()).toBeNull();
    expect(calls).toHaveLength(2);
  });
  it("says which answer was refused", async () => {
    vi.stubGlobal("fetch", async () => reply(422, { detail: [{ loc: ["body", "official_email"], msg: "String should match pattern" }] }));
    await expect(submitRegistration({} as never)).rejects.toThrow("Check “official email”.");
  });
});
