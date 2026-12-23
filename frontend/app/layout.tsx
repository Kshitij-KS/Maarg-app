import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

import { PrivateAnalytics } from "@/components/site/analytics";
import { SaveForOffline } from "@/components/site/offline";
import { Shell } from "@/components/site/shell";
import { DOTS_URL } from "@/lib/dots";
import "./globals.css";

const text = localFont({ src: "./fonts/figtree.woff2", weight: "400 700", variable: "--font-text", display: "swap" });
const head = localFont({ src: "./fonts/anek-head.woff2", weight: "660", variable: "--font-head", display: "swap" });
/** Fetched only by a page that has Hindi in a title. */
const headHindi = localFont({
  src: "./fonts/anek-head-hi.woff2", weight: "660", variable: "--font-head-hi", display: "swap", preload: false,
  adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0900-097F, U+200C-200D" }],
});

export const metadata: Metadata = {
  title: { default: "Maarg: find a hospital that can treat you", template: "%s | Maarg" },
  description:
    "Say what care you need and where you are. Maarg shows the nearest hospitals on a map, whether each one's record supports the care, and what's missing.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Maarg", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eaeff8" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1226" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${text.variable} ${head.variable} ${headHindi.variable}`}>
      <head><link rel="preload" href={DOTS_URL} as="fetch" crossOrigin="anonymous" /></head>
      <body>
        <Shell>{children}</Shell>
        <SaveForOffline />
        <PrivateAnalytics />
      </body>
    </html>
  );
}
