"use client";

import { useEffect, useSyncExternalStore } from "react";

import type { Verdict } from "@/lib/assess";

/** What the map should show. Each screen describes it; the one map in the layout draws it. */
export type Pin = {
  id: string;
  lat: number;
  lon: number;
  name: string;
  verdict: Verdict | "plain";
  km?: number;
  /** Where a tap goes. */
  href?: string;
};
export type Scene = {
  /** Changes when the camera should move. */
  key: string;
  from: { lat: number; lon: number; label: string } | null;
  pins: Pin[];
  /** Fit these. Empty means all of India. */
  fit: { lat: number; lon: number }[];
  maxZoom?: number;
  /** Colour the whole country by distance from these points. */
  tint?: { lat: number; lon: number }[];
  /** Draw lines from the person to each pin, and distance rings. */
  paths?: boolean;
  /** The hospital this screen is about, if it is about one. */
  about?: string;
};

const EMPTY: Scene = { key: "india", from: null, pins: [], fit: [] };
type State = { scene: Scene; active: string | null };
let state: State = { scene: EMPTY, active: null };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((run) => run());
};

/** A screen calls this with its scene. Pass a memoised object. */
export function useScene(scene: Scene) {
  useEffect(() => set({ scene, active: null }), [scene]);
}
/** The hospital being pointed at, in the list or on the map. */
export const setActive = (active: string | null) => {
  if (active !== state.active) set({ active });
};
const subscribe = (run: () => void) => (listeners.add(run), () => { listeners.delete(run); });
const START = state;
export const useStage = () => useSyncExternalStore(subscribe, () => state, () => START);
export const useActive = (id: string) =>
  useSyncExternalStore(subscribe, () => state.active === id, () => false);
