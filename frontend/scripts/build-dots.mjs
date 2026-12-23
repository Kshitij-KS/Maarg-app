/**
 * Draw India from its own PIN codes: public/places/dots.bin.
 * Two bits for each 0.1° square, saying how many PIN codes are in it (0, 1, 2-3, 4+).
 *   node scripts/build-dots.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

// Keep in step with lib/dots.ts.
const LAT0 = 6, LON0 = 68, ROWS = 320, COLS = 300, STEP = 0.1;
const counts = new Uint16Array(ROWS * COLS);
const dir = new URL("../public/places/pins/", import.meta.url);
for (const file of readdirSync(dir)) {
  for (const [lat, lon] of Object.values(JSON.parse(readFileSync(new URL(file, dir), "utf8")).pins)) {
    const row = Math.floor((lat - LAT0) / STEP), col = Math.floor((lon - LON0) / STEP);
    if (row >= 0 && row < ROWS && col >= 0 && col < COLS) counts[row * COLS + col] += 1;
  }
}
const out = new Uint8Array((ROWS * COLS) / 4);
let squares = 0;
counts.forEach((n, i) => {
  if (n) squares += 1;
  out[i >> 2] |= (n === 0 ? 0 : n === 1 ? 1 : n < 4 ? 2 : 3) << ((i & 3) * 2);
});
writeFileSync(new URL("../public/places/dots.bin", import.meta.url), out);
console.log(`${squares} squares, ${out.length} bytes`);
