import type { MetadataRoute } from "next";

import { say, type Lang } from "@/lib/copy";

const icon = (file: string, size: number, purpose: "any" | "maskable" = "any") =>
  ({ src: `/app/${file}.png`, sizes: `${size}x${size}`, type: "image/png", purpose }) as const;

/** What a phone needs to install Maarg. Each language is its own app, so it opens in that language. */
export function manifest(lang: Lang): MetadataRoute.Manifest {
  const home = lang === "hi" ? "/hi" : "/";
  return {
    id: home, start_url: home, scope: "/", lang, dir: "ltr",
    name: say(lang, "brand"), short_name: say(lang, "brand"),
    description: say(lang, "appAbout"),
    display: "standalone",
    background_color: "#eaeff8",
    theme_color: "#eaeff8",
    categories: ["health", "medical"],
    icons: [icon("icon-192", 192), icon("icon-512", 512), icon("icon-maskable", 512, "maskable")],
    screenshots: ["ask", "results"].map((shot) => ({
      src: `/app/${shot}-${lang}.webp`, sizes: "780x1688", type: "image/webp", form_factor: "narrow" as const,
    })),
  };
}
export const manifestFile = (lang: Lang) =>
  Response.json(manifest(lang), { headers: { "content-type": "application/manifest+json" } });
