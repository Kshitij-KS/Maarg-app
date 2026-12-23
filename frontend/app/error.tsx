"use client";

import { useEffect } from "react";

import { Lost } from "@/components/site/lost";

export default function RouteError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error("[app] route error", error);
  }, [error]);
  return <Lost title="errTitle" onRetry={reset} />;
}
