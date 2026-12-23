"use client";

import { useEffect, useState } from "react";

import { loadHospitals } from "@/lib/hospitals";
import type { FacilityTrustRecord } from "@/lib/types";

export function useHospitals() {
  const [state, setState] = useState<{ rows: FacilityTrustRecord[] | null; failed: boolean }>({ rows: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    loadHospitals().then(
      (rows) => live && setState({ rows, failed: false }),
      () => live && setState({ rows: null, failed: true }),
    );
    return () => { live = false; };
  }, [attempt]);
  return {
    ...state,
    retry: () => {
      setState({ rows: null, failed: false });
      setAttempt((n) => n + 1);
    },
  };
}
