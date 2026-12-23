/** Web Mercator, the projection every street map uses. x and y run from 0 to 1. */
export type Camera = { lat: number; lon: number; zoom: number };
export type Box = { left: number; right: number; top: number; bottom: number };

export const TILE = 512;
export const toX = (lon: number) => (lon + 180) / 360;
export const toY = (lat: number) => {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
export const toLon = (x: number) => x * 360 - 180;
export const toLat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** How many pixels one kilometre covers at this place and zoom. */
export const pxPerKm = (lat: number, zoom: number) =>
  (TILE * 2 ** zoom) / (40075.017 * Math.cos((lat * Math.PI) / 180));

/** The camera that fits these points into the part of the screen nothing covers. */
export function frame(
  points: { lat: number; lon: number }[],
  size: { width: number; height: number },
  covered: Box,
  maxZoom = 12,
): Camera {
  const xs = points.map((p) => toX(p.lon)), ys = points.map((p) => toY(p.lat));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const w = Math.max(80, size.width - covered.left - covered.right);
  const h = Math.max(80, size.height - covered.top - covered.bottom);
  const zoom = Math.min(
    maxZoom,
    Math.log2(Math.min(w / Math.max(x1 - x0, 1e-9), h / Math.max(y1 - y0, 1e-9)) / TILE),
  );
  const world = TILE * 2 ** zoom;
  // The free area is off-centre, so shift the camera the other way.
  return {
    lon: toLon((x0 + x1) / 2 - (covered.left - covered.right) / 2 / world),
    lat: toLat((y0 + y1) / 2 - (covered.top - covered.bottom) / 2 / world),
    zoom,
  };
}
