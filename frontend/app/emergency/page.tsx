import type { Metadata } from "next";
import { Suspense } from "react";

import { EmergencyScreen } from "@/components/site/emergency-screen";

export const metadata: Metadata = { title: "Emergency: call 112" };

export default function EmergencyPage() {
  return (
    <Suspense
      fallback={
        <main id="main" className="panel emergency">
          <a className="dial" href="tel:112"><b>112</b></a>
        </main>
      }
    >
      <EmergencyScreen />
    </Suspense>
  );
}
