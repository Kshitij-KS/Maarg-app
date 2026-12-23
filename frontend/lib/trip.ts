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

/** What is saved or in a link may be damaged. A wrong spot is worse than asking again. */
const onEarth = (lat: unknown, lon: unknown) =>
  typeof lat === "number" && typeof lon === "number" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

function saved(raw: string | null): Here | null {
  try {
    const here = JSON.parse(raw ?? "null") as Here | null;
    return here && onEarth(here.lat, here.lon) ? here : null;
  } catch {
    return null;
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
  return useMemo(() => saved(raw), [raw]);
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
    const label = params.get("place")?.slice(0, 90);
    const [lat, lon] = (params.get("at") ?? "").split(",").map(Number);
    if (params.get("near") === "me") where = here ? { ...here, here: true } : null;
    else if (label && params.get("at") && onEarth(lat, lon)) {
      where = { label, lat: lat!, lon: lon! };
    }
    return { care, where, q: params.get("q")?.slice(0, 200) ?? null };
  }, [params, here]);
}
