import type { Metadata } from "next";

import { AboutScreen } from "@/components/site/about-screen";

export const metadata: Metadata = { title: "How Maarg checks a hospital" };

export default function AboutPage() {
  return <AboutScreen />;
}
