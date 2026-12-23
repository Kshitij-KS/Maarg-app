import { act, fireEvent, render, screen } from "@testing-library/react";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { manifest } from "@/lib/manifest";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const ANDROID = "Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1";
const DESKTOP = "Mozilla/5.0 (X11; Linux x86_64) Firefox/140";
async function show(agent: string, opened = false) {
  vi.resetModules();
  vi.stubGlobal("navigator", { userAgent: agent, maxTouchPoints: 0 });
  window.matchMedia = (() => ({ matches: opened })) as unknown as typeof window.matchMedia;
  const { Install } = await import("@/components/site/install");
  render(<Install />);
}
const offer = (outcome: string) => {
  const event = Object.assign(new Event("beforeinstallprompt"), { prompt: vi.fn(async () => ({ outcome })) });
  act(() => { window.dispatchEvent(event); });
  return event;
};
beforeEach(() => { pathname = "/"; vi.unstubAllGlobals(); });

describe("Install Maarg", () => {
  it("installs with one tap where the browser can", async () => {
    await show(ANDROID);
    const event = offer("accepted");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Install" })); });
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent("Installed");
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("still shows the steps after a no", async () => {
    await show(ANDROID);
    offer("dismissed");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Install" })); });
    fireEvent.click(screen.getByRole("button", { name: "Show me how" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
  it("shows the Share steps on an iPhone, in Hindi too", async () => {
    pathname = "/hi";
    await show(IPHONE);
    fireEvent.click(screen.getByRole("button", { name: "तरीका देखें" }));
    expect(screen.getAllByRole("listitem")[1]).toHaveTextContent("होम स्क्रीन में जोड़ें");
  });
  it("stays away inside the installed app, and where it can't work", async () => {
    await show(IPHONE, true);
    expect(screen.queryByRole("heading")).toBeNull();
    await show(DESKTOP);
    expect(screen.queryByRole("heading")).toBeNull();
  });
});

describe("App details", () => {
  it.each([["en", "/", "Maarg"], ["hi", "/hi", "मार्ग"]] as const)("opens in its own language: %s", (lang, start, name) => {
    const app = manifest(lang);
    expect(app).toMatchObject({ start_url: start, name, display: "standalone" });
    for (const { src } of [...app.icons!, ...app.screenshots!]) expect(existsSync(join(process.cwd(), "public", src)), src).toBe(true);
  });
});
