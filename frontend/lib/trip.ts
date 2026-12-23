"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useSyncExternalStore } from "react";

import { careById, type CareId } from "@/lib/care";
import type { Place } from "@/lib/places";

export type Here = { lat: number; lon: number; accuracy: number };
export type Where = (Place & { here?: false }) | (Here & { here: true });

const KEY = "maarg-here";
const listeners = new Set<() => void>();
let memory: string | null = null;

function read() {
  try {
    return sessionStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

/** Exact position is kept in this tab only. It never goes in the address or to a server. */
export function saveHere(here: Here) {
  memory = JSON.stringify(here);
  try {
    sessionStorage.setItem(KEY, memory);
  } catch {
    // Private mode: memory is enough until the tab closes.
  }
  listeners.forEach((run) => run());
}
export function useHere(): Here | null {
  const raw = useSyncExternalStore(
    (run) => (listeners.add(run), () => listeners.delete(run)),
    read,
    () => null,
  );
  return useMemo(() => (raw ? (JSON.parse(raw) as Here) : null), [raw]);
}

export function locate(): Promise<Here> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("unsupported"));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here = { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy };
        saveHere(here);
        resolve(here);
      },
      reject,
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  });
}

export function tripQuery(care: CareId | null, where: Where | null) {
  const query = new URLSearchParams();
  if (care) query.set("care", care);
  if (where?.here) query.set("near", "me");
  else if (where) {
    query.set("place", where.label);
    query.set("at", `${where.lat},${where.lon}`);
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}

export function useTrip(): { care: CareId | null; where: Where | null; q: string | null } {
  const params = useSearchParams();
  const here = useHere();
  return useMemo(() => {
    const care = careById(params.get("care"))?.id ?? null;
    let where: Where | null = null;
    const label = params.get("place");
    const [lat, lon] = (params.get("at") ?? "").split(",").map(Number);
    if (params.get("near") === "me") where = here ? { ...here, here: true } : null;
    else if (label && Number.isFinite(lat) && Number.isFinite(lon) && params.get("at")) {
      where = { label, lat: lat!, lon: lon! };
    }
    return { care, where, q: params.get("q") };
  }, [params, here]);
}
