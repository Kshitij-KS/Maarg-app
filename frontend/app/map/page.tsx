import { Suspense } from "react";

import Loading from "@/app/search/loading";
import { CoverageScreen } from "@/components/site/coverage-screen";

export default function MapPage() {
  return <Suspense fallback={<Loading />}><CoverageScreen /></Suspense>;
}
