import type { Camera } from "@/lib/mercator";

/** What the overlay needs from a map, whichever one is drawing underneath. */
export interface MapView {
  project(lon: number, lat: number): [x: number, y: number];
  camera(): Camera;
  size(): { width: number; height: number };
  fly(to: Camera, instant?: boolean): void;
  zoomBy(step: number): void;
  tint(values: Uint8Array | null): void;
  destroy(): void;
}
export type MoveEvent = "move" | "end" | "drag";
export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const night = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
export const MIN_ZOOM = 2;
export const MAX_ZOOM = 17;
