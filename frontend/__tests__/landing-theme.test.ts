import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");
const block = (from: string) => {
  const start = css.indexOf(from);
  const vars = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...vars.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]));
};
const day = block("\n:root {");
const night = { ...day, ...block("@media (prefers-color-scheme: dark)") };

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe.each([["day", day], ["night", night]])("contrast by %s", (_, colour) => {
  // The warning that a hospital has no anaesthetist was once pale yellow on cream.
  it.each([
    ["ink", "paper"], ["ink", "wash"], ["quiet", "paper"], ["quiet", "wash"],
    ["go-text", "paper"], ["go-text", "go-wash"], ["ink", "go-wash"], ["quiet", "go-wash"],
    ["check-text", "paper"], ["check-text", "check-wash"], ["ink", "check-wash"], ["quiet", "check-wash"],
    ["avoid-text", "paper"], ["avoid-text", "avoid-wash"], ["ink", "avoid-wash"], ["quiet", "avoid-wash"],
    ["path-text", "paper"], ["path-text", "wash"], ["on-path", "path"], ["on-red", "red"],
  ])("%s on %s is readable", (text, background) => {
    expect(contrast(colour[text]!, colour[background]!)).toBeGreaterThanOrEqual(4.5);
  });
  it.each([["go-sign", "go-fill"], ["check-sign", "check-fill"], ["avoid-sign", "avoid-fill"], ["edge", "paper"]])(
    "the sign %s on %s can be made out", (a, b) => {
      expect(contrast(colour[a]!, colour[b]!)).toBeGreaterThanOrEqual(3);
    });
});
