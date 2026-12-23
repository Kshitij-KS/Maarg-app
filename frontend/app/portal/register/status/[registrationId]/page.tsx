"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { use } from "react";

import { problemText, statusText, Waiting } from "@/components/portal/parts";
import { getRegistration } from "@/lib/portal-client";

const NEXT: Record<string, string> = {
  pending: "A reviewer hasn't opened it yet. Come back to this page to check.",
  under_review: "A reviewer is checking your details.",
  approved: "The reviewer will give you a temporary password. Change it when you sign in.",
};

export default function RegistrationStatusPage({ params }: { params: Promise<{ registrationId: string }> }) {
  const { registrationId } = use(params);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["portal-registration", registrationId],
    queryFn: () => getRegistration(registrationId),
  });
  const status = String(data?.status ?? "");
  return (
    <main id="main" className="page form-page">
      <p className="quiet">Application {registrationId}</p>
      <h1>{data ? statusText(status) : "Your application"}</h1>
      {isLoading ? <Waiting>Checking.</Waiting> : null}
      {error ? (
        <div className="stop" role="alert">
          <p>{problemText(error)}</p>
          <button type="button" className="btn btn-line" onClick={() => void refetch()}>Try again</button>
        </div>
      ) : null}
      {NEXT[status] ? <p>{NEXT[status]}</p> : null}
      {data?.reviewer_notes ? (
        <figure className="quote">
          <blockquote>{String(data.reviewer_notes)}</blockquote>
          <figcaption>From the reviewer</figcaption>
        </figure>
      ) : null}
      {status === "approved" ? <Link className="btn btn-main" href="/portal/login">Sign in</Link> : null}
    </main>
  );
}
