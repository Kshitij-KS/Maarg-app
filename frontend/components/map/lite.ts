import type { Dot } from "@/lib/dots";
import { TILE, toLat, toLon, toX, toY, type Camera } from "@/lib/mercator";
import { calm, MAX_ZOOM, MIN_ZOOM, type MapView, type MoveEvent } from "@/components/map/view";

/**
 * A small canvas map: India as dots. It is on screen at once, works offline and on phones
 * without WebGL, and stays if the street map can't load.
 */
export function liteMap(
  canvas: HTMLCanvasElement, dots: Dot[], start: Camera, on: (event: MoveEvent) => void,
): MapView {
  const ctx = canvas.getContext("2d")!;
  const world = dots.map((d) => [toX(d.lon), toY(d.lat), d.size] as const);
  let cam = { x: toX(start.lon), y: toY(start.lat), z: start.zoom };
  let size = { width: 1, height: 1 };
  let tints: Uint8Array | null = null;
  let colours: string[] = [];
  let queued = 0, flight = 0, alive = true;

  const scale = () => TILE * 2 ** cam.z;
  const readColours = () => {
    const css = getComputedStyle(canvas);
    colours = ["--dot", "--dot-near", "--dot-far", "--dot-none"].map((name) => css.getPropertyValue(name).trim());
  };
  function paint() {
    queued = 0;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    const s = scale();
    const ox = size.width / 2 - cam.x * s, oy = size.height / 2 - cam.y * s;
    const gap = (s * 0.1) / 360;
    // Past this zoom the squares mean nothing, so they fade into the background.
    ctx.globalAlpha = Math.max(0.25, Math.min(1, 1.6 - gap / 40));
    const sizes = [0, 0.42, 0.62, 0.84].map((k) => Math.max(0.9, Math.min(9, gap * k)));
    for (let tone = 0; tone < (tints ? 4 : 1); tone += 1) {
      ctx.fillStyle = colours[tone]!;
      for (let i = 0; i < world.length; i += 1) {
        if (tints && tints[i] !== tone) continue;
        const [wx, wy, n] = world[i]!;
        const x = wx * s + ox, y = wy * s + oy;
        if (x < -9 || y < -9 || x > size.width + 9 || y > size.height + 9) continue;
        const d = sizes[n]!;
        ctx.fillRect(x - d / 2, y - d / 2, d, d);
      }
    }
    ctx.globalAlpha = 1;
  }
  const draw = () => { if (!queued && alive) queued = requestAnimationFrame(paint); };
  const moved = (event: MoveEvent) => { draw(); on(event); };

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    size = { width: canvas.clientWidth, height: canvas.clientHeight };
    canvas.width = size.width * ratio;
    canvas.height = size.height * ratio;
    paint();
    on("end");
  }
  const zoomAt = (step: number, px = size.width / 2, py = size.height / 2) => {
    const before = scale();
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.z + step));
    const after = TILE * 2 ** z;
    cam = {
      x: cam.x + (px - size.width / 2) * (1 / before - 1 / after),
      y: cam.y + (py - size.height / 2) * (1 / before - 1 / after),
      z,
    };
  };

  const fingers = new Map<number, { x: number; y: number }>();
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const down = (e: PointerEvent) => {
    cancelAnimationFrame(flight);
    fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    const wide = spread();
    fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    const s = scale() * fingers.size;
    cam = { ...cam, x: cam.x - (e.offsetX - last.x) / s, y: cam.y - (e.offsetY - last.y) / s };
    if (wide > 20) {
      const [a, b] = [...fingers.values()];
      zoomAt(Math.log2(spread() / wide), (a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
    }
    moved("drag");
  };
  const up = (e: PointerEvent) => { if (fingers.delete(e.pointerId)) moved("end"); };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    cancelAnimationFrame(flight);
    zoomAt(-e.deltaY / 400, e.offsetX, e.offsetY);
    moved("end");
  };
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  const repaint = () => { readColours(); draw(); };
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  dark.addEventListener("change", repaint);
  readColours();

  function fly(to: Camera, instant = false) {
    cancelAnimationFrame(flight);
    const from = { ...cam };
    const goal = { x: toX(to.lon), y: toY(to.lat), z: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, to.zoom)) };
    if (instant || calm()) {
      cam = goal;
      return moved("end");
    }
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / 700);
      const ease = 1 - (1 - t) ** 3;
      const z = from.z + (goal.z - from.z) * ease;
      // Move in step with the zoom, so the target grows from its place instead of sliding in.
      const k = Math.abs(goal.z - from.z) < 0.01 ? ease
        : (2 ** -from.z - 2 ** -z) / (2 ** -from.z - 2 ** -goal.z);
      cam = { x: from.x + (goal.x - from.x) * k, y: from.y + (goal.y - from.y) * k, z };
      moved(t < 1 ? "move" : "end");
      if (t < 1) flight = requestAnimationFrame(step);
    };
    flight = requestAnimationFrame(step);
  }

  return {
    project(lon, lat) {
      const s = scale();
      return [(toX(lon) - cam.x) * s + size.width / 2, (toY(lat) - cam.y) * s + size.height / 2];
    },
    camera: () => ({ lat: toLat(cam.y), lon: toLon(cam.x), zoom: cam.z }),
    size: () => size,
    fly,
    zoomBy: (step) => fly({ lat: toLat(cam.y), lon: toLon(cam.x), zoom: cam.z + step }),
    tint: (values) => { tints = values; draw(); },
    destroy() {
      alive = false;
      cancelAnimationFrame(flight);
      cancelAnimationFrame(queued);
      watch.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("wheel", wheel);
      dark.removeEventListener("change", repaint);
    },
  };
}
