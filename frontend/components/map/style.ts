import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";

export const TILES = "https://tiles.openfreemap.org";
const DAY = {
  land: "#eaeff8", town: "#e0e7f4", water: "#c3d4ef", building: "#d5deee",
  road: "#ffffff", main: "#ffffff", rail: "#b4c0d8",
  text: "#33405f", soft: "#5c6a8c", halo: "#f6f8fd",
  dots: ["#7f95c6", "#0f9a5b", "#eda100", "#5b6da6"],
  near: { land: "#f4f6fb", green: "#cfebd3", town: "#e9eef7", water: "#b0d0f6", edge: "#c6d1e6" },
};
const NIGHT: typeof DAY = {
  land: "#0b1226", town: "#111b38", water: "#060a17", building: "#17224a",
  road: "#25325c", main: "#34447a", rail: "#222d52",
  text: "#c3cfef", soft: "#8b99c4", halo: "#0b1226",
  dots: ["#5068ae", "#2fc587", "#ffbf3d", "#6a79ab"],
  near: { land: "#0f172e", green: "#14332d", town: "#15203f", water: "#0c2a52", edge: "#0b1226" },
};

const by = (...stops: number[]): ExpressionSpecification =>
  ["interpolate", ["exponential", 1.5], ["zoom"], ...stops] as unknown as ExpressionSpecification;
/** One tint for the whole country, fresher ones once streets and parks show. */
const closer = (far: string, near: string) =>
  ["interpolate", ["linear"], ["zoom"], 6, far, 9, near] as unknown as ExpressionSpecification;
const oneOf = (...classes: string[]) => ["match", ["get", "class"], classes, true, false] as ExpressionSpecification;

/**
 * Our own street map, so hospitals stay the loudest thing on it.
 * It draws no country or state lines: the outline comes from India's own PIN codes.
 */
export function streetStyle(night: boolean, dots: GeoJSON.FeatureCollection): StyleSpecification {
  const c = night ? NIGHT : DAY;
  const name = ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]] as ExpressionSpecification;
  const from = (id: string, type: string, layer: string, rest: object) =>
    ({ id, type, source: "streets", "source-layer": layer, ...rest }) as LayerSpecification;
  const label = (id: string, layer: string, min: number, filter: ExpressionSpecification, size: ExpressionSpecification | number, bold = false, extra: object = {}) =>
    from(id, "symbol", layer, {
      minzoom: min, filter,
      layout: { "text-field": name, "text-font": [bold ? "Noto Sans Bold" : "Noto Sans Regular"], "text-size": size, "text-max-width": 8, ...extra },
      paint: { "text-color": bold ? c.text : c.soft, "text-halo-color": c.halo, "text-halo-width": 1.6 },
    });
  const road = (id: string, min: number, classes: string[], color: string, width: ExpressionSpecification) =>
    from(id, "line", "transportation", {
      minzoom: min, filter: oneOf(...classes),
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": color, "line-width": width },
    });
  const tone = ["match", ["get", "t"], 1, c.dots[1]!, 2, c.dots[2]!, 3, c.dots[3]!, c.dots[0]!] as unknown as ExpressionSpecification;
  const share = ["match", ["get", "n"], 1, 0.42, 2, 0.52, 0.62] as unknown as ExpressionSpecification;
  return {
    version: 8,
    glyphs: `${TILES}/fonts/{fontstack}/{range}.pbf`,
    sources: {
      streets: { type: "vector", url: `${TILES}/planet` },
      dots: { type: "geojson", data: dots },
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": closer(c.land, c.near.land) } },
      from("green", "fill", "landcover", { filter: oneOf("wood", "grass"), paint: { "fill-color": c.near.green, "fill-opacity": by(6, 0, 9, 0.8) } }),
      from("town", "fill", "landuse", { filter: oneOf("residential", "suburb", "neighbourhood"), paint: { "fill-color": closer(c.town, c.near.town) } }),
      from("park", "fill", "park", { minzoom: 9, paint: { "fill-color": c.near.green } }),
      from("hospital-ground", "fill", "landuse", { minzoom: 12, filter: oneOf("hospital"), paint: { "fill-color": c.building } }),
      from("river", "line", "waterway", { minzoom: 7, paint: { "line-color": c.near.water, "line-width": by(7, 0.6, 14, 3) } }),
      from("water", "fill", "water", { paint: { "fill-color": closer(c.water, c.near.water) } }),
      {
        id: "dots", type: "circle", source: "dots", maxzoom: 9,
        paint: {
          "circle-color": tone,
          // The squares are 0.1° apart, which doubles in pixels with each zoom step.
          "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 3, ["*", 1.7, share], 5, ["*", 4.9, share], 9, ["*", 73, share]] as unknown as ExpressionSpecification,
          "circle-opacity": ["interpolate", ["linear"], ["zoom"], 5.5, 1, 7.5, 0.3, 9, 0],
        },
      },
      from("building", "fill", "building", { minzoom: 14, paint: { "fill-color": c.building, "fill-opacity": by(14, 0, 15, 0.9) } }),
      road("rail", 11, ["rail"], c.rail, by(11, 0.6, 16, 2)),
      road("lane", 13, ["minor", "service", "track", "path"], c.road, by(13, 0.6, 17, 9)),
      road("street-edge", 11, ["primary", "secondary", "tertiary", "trunk", "motorway"], c.near.edge, by(11, 1.8, 17, 19)),
      road("street", 9, ["secondary", "tertiary"], c.road, by(9, 0.5, 17, 14)),
      road("main", 6, ["motorway", "trunk", "primary"], c.main, by(6, 0.7, 10, 1.8, 17, 17)),
      from("street-name", "symbol", "transportation_name", {
        minzoom: 13,
        layout: { "symbol-placement": "line", "text-field": name, "text-font": ["Noto Sans Regular"], "text-size": 12 },
        paint: { "text-color": c.soft, "text-halo-color": c.halo, "text-halo-width": 1.4 },
      }),
      label("landmark", "poi", 15, ["all", ["<=", ["get", "rank"], 12], ["!", oneOf("hospital")]] as ExpressionSpecification, 12),
      // Real hospitals from the open street map. Named small and grey: Maarg hasn't checked them.
      from("other-hospital", "symbol", "poi", {
        minzoom: 13, filter: ["==", ["get", "subclass"], "hospital"],
        layout: { "text-field": ["concat", "H  ", name], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-max-width": 9 },
        paint: { "text-color": c.text, "text-halo-color": c.halo, "text-halo-width": 1.8 },
      }),
      label("village", "place", 11, oneOf("village", "suburb", "hamlet", "neighbourhood"), 12),
      label("town-name", "place", 7.5, oneOf("town"), by(7.5, 12, 13, 17)),
      label("city", "place", 4.2, oneOf("city"), by(4, 12, 10, 21), true, { "symbol-sort-key": ["get", "rank"] }),
    ],
  };
}
