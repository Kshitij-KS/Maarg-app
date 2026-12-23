"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { liteMap } from "@/components/map/lite";
import { Overlay } from "@/components/map/overlay";
import type { MapView } from "@/components/map/view";
import { loadDots, tintDots, type Dot } from "@/lib/dots";
import { frame, type Box, type Camera } from "@/lib/mercator";
import { setActive, useStage, type Pin, type Scene } from "@/lib/stage";
import { useLang } from "@/lib/use-lang";

const INDIA = [{ lat: 35.6, lon: 69 }, { lat: 8, lon: 96.6 }];

/** What the panel hides, so pins land in the part people can see. */
function covered(width: number, height: number): Box {
  if (width >= 900) {
    const panel = document.querySelector(".sheet")?.clientWidth ?? 440;
    return { left: panel + 64, right: 72, top: 96, bottom: 56 };
  }
  const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sky")) || 44;
  return { left: 52, right: 104, top: 122, bottom: height * (1 - top / 100) + 28 };
}
function cameraFor(scene: Scene, size: { width: number; height: number }): Camera {
  const box = covered(size.width, size.height);
  if (scene.fit.length) return frame(scene.fit, size, box, scene.maxZoom ?? 12);
  // The whole country may slide a little under the buttons. Its edges hold no pins.
  return frame(INDIA, size, size.width < 900 ? { left: 8, right: 44, top: 44, bottom: box.bottom - 6 } : box);
}

type Network = Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
const thrifty = () => {
  const c = (navigator as Network).connection;
  return Boolean(c?.saveData || /2g/.test(c?.effectiveType ?? ""));
};
const hasWebGl = () => {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
};

/**
 * The one map behind every public screen. The light map is there at once; the street map
 * replaces it when the phone and the connection allow, without moving anything.
 */
export function Stage() {
  const { t } = useLang();
  const router = useRouter();
  const { scene, active } = useStage();
  const lite = useRef<HTMLCanvasElement>(null);
  const street = useRef<HTMLDivElement>(null);
  const lines = useRef<HTMLCanvasElement>(null);
  const pins = useRef<HTMLDivElement>(null);
  const view = useRef<MapView | null>(null);
  const overlay = useRef<Overlay | null>(null);
  const dots = useRef<Dot[]>([]);
  const latest = useRef(scene);
  const framed = useRef("");
  const push = useRef(router.push);
  const loadStreet = useRef<() => void>(() => undefined);
  const [mode, setMode] = useState<"lite" | "offer" | "loading" | "street" | "failed">("lite");
  useEffect(() => { latest.current = scene; push.current = router.push; });

  useEffect(() => {
    let alive = true;
    let current: MapView | null = null;
    const on = (event: "move" | "end" | "drag") => {
      overlay.current?.draw();
      if (event === "drag") document.documentElement.dataset.peek = "";
    };
    const pick = (pin: Pin, crowd: Pin[]) => {
      const now = view.current;
      if (!now) return;
      const wide = crowd.some((p) => Math.abs(p.lat - pin.lat) + Math.abs(p.lon - pin.lon) > 0.004);
      if (crowd.length > 1 && wide && now.camera().zoom < 14) {
        now.fly(frame(crowd, now.size(), covered(now.size().width, now.size().height), 14.5));
      } else if (pin.href) push.current(pin.href);
    };
    const size = { width: lite.current!.clientWidth, height: lite.current!.clientHeight };
    const begin = (loaded: Dot[]) => {
      if (!alive || !lite.current) return;
      dots.current = loaded;
      current = liteMap(lite.current, loaded, cameraFor(latest.current, size), on);
      view.current = current;
      overlay.current = new Overlay(pins.current!, lines.current!, () => view.current, pick, setActive);
      show(latest.current, true);
      if (!hasWebGl()) return;
      if (thrifty()) return setMode("offer");
      // Let the page, the records and the first answer load before the big download.
      const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 300));
      const wait = () => idle(() => { if (alive) loadStreet.current(); }, { timeout: 2500 });
      if (document.readyState === "complete") wait();
      else window.addEventListener("load", wait, { once: true });
    };
    loadStreet.current = async () => {
      setMode("loading");
      try {
        const { streetMap } = await import("@/components/map/street");
        if (!alive || !street.current) return;
        const next = await streetMap(street.current, dots.current, () => view.current!.camera(), on);
        if (!alive) return next.destroy();
        // The person may have moved the light map meanwhile.
        next.fly(view.current!.camera(), true);
        view.current = next;
        current?.destroy();
        current = next;
        setMode("street");
        show(latest.current, true);
      } catch {
        if (alive) setMode("failed");
      }
    };
    loadDots().then(begin, () => begin([]));
    return () => {
      alive = false;
      overlay.current?.destroy();
      overlay.current = null;
      view.current = null;
      current?.destroy();
    };
  }, []);

  function show(next: Scene, first = false) {
    const now = view.current;
    if (!now) return;
    now.tint(next.tint ? tintDots(dots.current, next.tint) : null);
    overlay.current?.show(next);
    // Recolouring pins shouldn't move the map. A new question should.
    if (!first && framed.current !== next.key) {
      delete document.documentElement.dataset.peek;
      now.fly(cameraFor(next, now.size()));
    }
    framed.current = next.key;
  }
  useEffect(() => { show(scene); }, [scene]);
  useEffect(() => { overlay.current?.highlight(active); }, [active]);

  return (
    <div className="stage" data-mode={mode} role="region" aria-label={t("mapLabel")}>
      <canvas ref={lite} className="stage-lite" aria-hidden="true" />
      <div ref={street} className="stage-street" aria-hidden="true" />
      <canvas ref={lines} className="stage-lines" aria-hidden="true" />
      <div ref={pins} className="stage-pins" />
      <div className="tools">
        <button type="button" onClick={() => view.current?.zoomBy(1)} aria-label={t("zoomIn")}><Plus /></button>
        <button type="button" onClick={() => view.current?.zoomBy(-1)} aria-label={t("zoomOut")}><Plus minus /></button>
        <button
          type="button"
          aria-label={t("recenter")}
          onClick={() => {
            const { from, pins, fit } = latest.current;
            const all = from ? [from, ...pins] : fit;
            view.current?.fly(cameraFor({ ...latest.current, fit: all }, view.current.size()));
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
        </button>
      </div>
      {mode === "offer" || mode === "failed" ? (
        <button type="button" className="offer" onClick={() => loadStreet.current()}>
          {mode === "offer" ? t("loadStreets") : t("streetsFailed")}
        </button>
      ) : null}
      {mode === "street" ? (
        <p className="credit">
          <a href="https://openfreemap.org" rel="noopener noreferrer">OpenFreeMap</a>{" "}
          <a href="https://www.openmaptiles.org/" rel="noopener noreferrer">© OpenMapTiles</a>{" "}
          <a href="https://www.openstreetmap.org/copyright" rel="noopener noreferrer">© OpenStreetMap</a>
        </p>
      ) : null}
    </div>
  );
}

const Plus = ({ minus = false }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={minus ? "M5 12h14" : "M12 5v14M5 12h14"} /></svg>
);
