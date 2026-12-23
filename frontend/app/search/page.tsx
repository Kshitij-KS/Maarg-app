import type { Metadata } from "next";
import { Suspense } from "react";

import Loading from "@/app/search/loading";
import { ResultsScreen } from "@/components/site/results-screen";
import { HOSPITALS_URL } from "@/lib/hospitals";

export const metadata: Metadata = { title: "Hospitals", robots: { index: false } };

export default function SearchPage() {
  return (
    <>
      <link rel="preload" href={HOSPITALS_URL} as="fetch" crossOrigin="anonymous" />
      <Suspense fallback={<Loading />}>
        <ResultsScreen />
      </Suspense>
    </>
  );
}
