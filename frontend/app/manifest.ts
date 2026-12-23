import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Maarg",
    short_name: "Maarg",
    description: "Find the nearest hospital in India whose own record supports the care you need.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1d3fe0",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
