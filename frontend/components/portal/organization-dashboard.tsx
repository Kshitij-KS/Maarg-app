"use client";

import Link from "next/link";
import { useState } from "react";

import { Field, problemText, statusText, Waiting, when } from "@/components/portal/parts";
import { changePassword, type Dashboard, type PortalMe } from "@/lib/portal-client";

const URGENCY = { high: 0, medium: 1, low: 2 } as const;
const VERDICT: Record<string, string> = {
  "Record supports it": "supported",
  "Check first": "check",
  "Don't rely on it": "avoid",
};
const words = (text: string) => text.replace(/_/g, " ");

/** What patients see about this hospital, and what would improve it. */
export function OrganizationDashboard({ data, me, onSignOut }: {
  data: Dashboard;
  me: PortalMe | null | undefined;
  onSignOut: () => void;
}) {
  const suggestions = data.improvement_suggestions.filter((s) => s.field_name).sort((a, b) => URGENCY[a.severity] - URGENCY[b.severity]);
  const rank = (label: string) => ({ avoid: 0, check: 1 })[VERDICT[label] ?? ""] ?? 2;
  const cares = [...data.capabilities].sort((a, b) => rank(a.status_label) - rank(b.status_label));
  return (
    <main id="main" className="page portal">
      <header>
        <h1>{data.facility_name}</h1>
        <p>{data.district}, {data.state} {data.pin_code}</p>
        <p className="quiet">Record dated {when(data.last_updated)}</p>
      </header>
      <div className="pair">
        <Link className="btn btn-main" href="/portal/updates/new">Correct this record</Link>
        <Link className="btn btn-line" href={`/audit/${data.facility_id}`}>See it as a patient</Link>
      </div>

      <h2>What patients are told</h2>
      {cares.length ? (
        <ul className="rows">
          {cares.map((care) => (
            <li className="row" key={care.capability}>
              <span className={`dot dot-${VERDICT[care.status_label] ?? "check"}`} aria-hidden="true" />
              <div>
                <h3>{care.label}</h3>
                <p className="verdict">{care.status_label}</p>
                <p>{care.explanation}</p>
                {care.citation_sentence ? <p className="quiet">“{care.citation_sentence}”</p> : null}
                {care.plain_english_flags.map((flag) => <p className="quiet" key={flag}>{flag}</p>)}
              </div>
            </li>
          ))}
        </ul>
      ) : <p>Your record doesn&apos;t list any care yet.</p>}

      {suggestions.length ? (
        <>
          <h2>What would improve it</h2>
          <ul className="rows">
            {suggestions.map((s) => (
              <li className="row" key={s.title}>
                <div>
                  <h3>
                    <Link href={`/portal/updates/new${s.field_name ? `?field=${encodeURIComponent(s.field_name)}` : ""}`}>
                      {s.title}
                    </Link>
                  </h3>
                  <p>{s.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h2>Your corrections</h2>
      {data.update_requests.length ? (
        <ul className="rows">
          {data.update_requests.map((r) => (
            <li className="row" key={r.request_id}>
              <div>
                <h3>{words(r.field_name)}</h3>
                <p className="verdict">{statusText(r.status)}</p>
                {r.new_value ? <p>You asked for: {r.new_value}</p> : null}
                {r.reviewer_notes ? <p>Reviewer: {r.reviewer_notes}</p> : null}
                <p className="quiet">Sent {when(r.submitted_at)}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : <p>You haven&apos;t sent any.</p>}

      <details className="more">
        <summary>Change your password</summary>
        <PasswordForm />
      </details>

      <p className="signed">
        {me?.user ? <span>Signed in as {me.user.display_name?.trim() || me.user.email}</span> : null}
        <button type="button" className="link" onClick={onSignOut}>Sign out</button>
      </p>
    </main>
  );
}

function PasswordForm() {
  const [now, setNow] = useState("");
  const [next, setNext] = useState("");
  const [state, setState] = useState<{ busy?: boolean; done?: boolean; error?: string }>({});
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        setState({ busy: true });
        changePassword(now, next).then(
          () => { setNow(""); setNext(""); setState({ done: true }); },
          (error) => setState({ error: problemText(error) }),
        );
      }}
    >
      <Field label="Password now" type="password" autoComplete="current-password" required value={now} onChange={(e) => setNow(e.target.value)} />
      <Field label="New password" hint="At least 12 characters, mixing letters, numbers and symbols." type="password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
      {state.error ? <p className="problem" role="alert">{state.error}</p> : null}
      <button type="submit" className="btn btn-line" disabled={state.busy}>{state.busy ? "Saving…" : "Change password"}</button>
      <p role="status">{state.done ? "Password changed." : ""}</p>
    </form>
  );
}

export function OrganizationDashboardSkeleton() {
  return (
    <main id="main" className="page portal">
      <h1>Your record</h1>
      <Waiting>Loading.</Waiting>
      <div className="ghosts" aria-hidden="true"><i /><i /><i /></div>
    </main>
  );
}

export function OrganizationDashboardError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main id="main" className="page portal">
      <h1>Your record didn&apos;t load</h1>
      <p role="alert">{problemText(new Error(message.replace(/^Error: /, "")))}</p>
      <div className="pair">
        <button type="button" className="btn btn-main" onClick={onRetry}>Try again</button>
        <Link className="btn btn-line" href="/portal/login">Sign in again</Link>
      </div>
    </main>
  );
}
