import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Evidence, EvidenceScreen } from "@/components/site/evidence-screen";
import rows from "@/public/data/hospitals.json";
import type { FacilityTrustRecord } from "@/lib/types";

const hospitals = rows as unknown as FacilityTrustRecord[];
type Props = { params: Promise<{ facilityId: string }> };

const find = async (params: Props["params"]) => {
  const id = decodeURIComponent((await params).facilityId);
  return hospitals.find((h) => h.facility_id === id);
};

/** Pages are built ahead for a small list, and on first visit for a large one. */
export const generateStaticParams = () =>
  hospitals.length > 500 ? [] : hospitals.map((h) => ({ facilityId: h.facility_id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await find(params))?.facility_name ?? "Not found", robots: { index: false } };
}

export default async function AuditPage({ params }: Props) {
  const facility = await find(params);
  if (!facility) notFound();
  return (
    <Suspense fallback={<Evidence facility={facility} care={null} where={null} />}>
      <EvidenceScreen facility={facility} />
    </Suspense>
  );
}
