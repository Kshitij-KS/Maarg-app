import "maplibre-gl/dist/maplibre-gl.css";

import { Map as StreetMap, setWorkerUrl, type GeoJSONSource } from "maplibre-gl";

import type { Dot } from "@/lib/dots";
import type { Camera } from "@/lib/mercator";
import { streetStyle } from "@/components/map/style";
import { calm, MAX_ZOOM, MIN_ZOOM, night, type MapView, type MoveEvent } from "@/components/map/view";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

/** The live street map. Loaded after the page is usable, and resolves once it has drawn. */
export function streetMap(
  host: HTMLElement, dots: Dot[], start: () => Camera, on: (event: MoveEvent) => void,
): Promise<MapView> {
  let tints: Uint8Array | null = null;
  const features = (): GeoJSON.FeatureCollection => ({
    type: "FeatureCollection",
    features: dots.map((d, i) => ({
      type: "Feature",
      properties: { n: d.size, t: tints?.[i] ?? 0 },
      geometry: { type: "Point", coordinates: [d.lon, d.lat] },
    })),
  });
  const at = start();
  const map = new StreetMap({
    container: host,
    style: streetStyle(night(), features()),
    center: [at.lon, at.lat], zoom: at.zoom,
    minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM,
    attributionControl: false,
    dragRotate: false, pitchWithRotate: false, touchPitch: false,
    fadeDuration: calm() ? 0 : 200,
    renderWorldCopies: false,
  });
  map.touchZoomRotate.disableRotation();
  map.getCanvas().tabIndex = -1;
  map.on("move", () => on("move"));
  map.on("dragstart", () => on("drag"));
  map.on("moveend", () => on("end"));
  map.on("resize", () => on("end"));
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  const restyle = () => map.setStyle(streetStyle(night(), features()));
  dark.addEventListener("change", restyle);

  const view: MapView = {
    project(lon, lat) {
      const p = map.project([lon, lat]);
      return [p.x, p.y];
    },
    camera: () => ({ lat: map.getCenter().lat, lon: map.getCenter().lng, zoom: map.getZoom() }),
    size: () => ({ width: host.clientWidth, height: host.clientHeight }),
    fly(to, instant) {
      const camera = { center: [to.lon, to.lat] as [number, number], zoom: to.zoom };
      if (instant || calm()) map.jumpTo(camera);
      else map.flyTo({ ...camera, duration: 1000, curve: 1.3 });
    },
    zoomBy: (step) => { map.zoomTo(map.getZoom() + step, { duration: calm() ? 0 : 250 }); },
    tint(values) {
      if (values === tints) return;
      tints = values;
      (map.getSource("dots") as GeoJSONSource | undefined)?.setData(features());
    },
    destroy() {
      dark.removeEventListener("change", restyle);
      map.remove();
    },
  };
  return new Promise((resolve, reject) => {
    const give = setTimeout(() => { view.destroy(); reject(new Error("street map timed out")); }, 25_000);
    map.once("load", () => { clearTimeout(give); resolve(view); });
  });
}
