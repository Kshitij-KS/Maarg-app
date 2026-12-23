"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { Field, problemText, statusText, Waiting } from "@/components/portal/parts";
import { ProofFile } from "@/components/portal/proof-file";
import {
  adminListRegistrations,
  adminListUpdates,
  adminReviewRegistration,
  adminReviewUpdate,
  type UpdateRequest,
} from "@/lib/portal-client";

type Row = Record<string, unknown>;

/** The key is kept in memory only, so closing the tab signs the reviewer out. */
export default function AdminReviewPage() {
  const [typed, setTyped] = useState("");
  const [key, setKey] = useState("");
  const registrations = useQuery({
    queryKey: ["portal-admin-registrations", key], queryFn: () => adminListRegistrations(key), enabled: Boolean(key), retry: false,
  });
  const updates = useQuery({
    queryKey: ["portal-admin-updates", key], queryFn: () => adminListUpdates(key), enabled: Boolean(key), retry: false,
  });
  const error = registrations.error ?? updates.error;

  return (
    <main id="main" className="page portal">
      <h1>Review</h1>
      {!registrations.data ? (
        <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); setKey(typed.trim()); if (key === typed.trim()) void registrations.refetch(); }}>
          <Field label="Reviewer key" type="password" autoComplete="off" required value={typed} onChange={(e) => setTyped(e.target.value)} />
          {error ? <p className="problem" role="alert">{problemText(error)}</p> : null}
          <button className="btn btn-main" type="submit" disabled={registrations.isFetching}>Open</button>
          {registrations.isFetching ? <Waiting>Checking the key.</Waiting> : null}
        </form>
      ) : (
        <>
          <h2>New hospitals</h2>
          {registrations.data.length ? (
            <ul className="rows">
              {registrations.data.map((row) => <Registration key={String(row.registration_id)} row={row} adminKey={key} />)}
            </ul>
          ) : <p>None waiting.</p>}
          <h2>Corrections</h2>
          {updates.data?.length ? (
            <ul className="rows">{updates.data.map((row) => <Correction key={row.request_id} row={row} adminKey={key} />)}</ul>
          ) : <p>None waiting.</p>}
        </>
      )}
    </main>
  );
}

function useReview(queryKey: string) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return {
    busy,
    error,
    run: async (work: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      try {
        await work();
        await client.invalidateQueries({ queryKey: [queryKey] });
      } catch (err) {
        setError(problemText(err));
      } finally {
        setBusy(false);
      }
    },
  };
}
const isOpen = (status: string) => !["approved", "rejected"].includes(status);

function Registration({ row, adminKey }: { row: Row; adminKey: string }) {
  const { busy, error, run } = useReview("portal-admin-registrations");
  const [match, setMatch] = useState(String(row.matched_facility_id ?? ""));
  const [notes, setNotes] = useState("");
  const [password, setPassword] = useState<string | null>(null);
  const status = String(row.status);
  const review = (next: string) => run(async () => {
    const reply = await adminReviewRegistration(adminKey, String(row.registration_id), {
      status: next, matched_facility_id: match.trim() || undefined, reviewer_notes: notes.trim() || undefined,
    });
    if (reply.temporary_password) setPassword(String(reply.temporary_password));
  });
  return (
    <li className="row">
      <div className="review">
        <h3>{String(row.facility_name)}</h3>
        <p className="verdict">{statusText(status)}</p>
        <p>{[row.contact_person_name, row.contact_person_role, row.contact_person_email, row.contact_person_phone].filter(Boolean).map(String).join(", ")}</p>
        {password ? (
          <div className="stop" role="status">
            <p><strong>Temporary password: <code>{password}</code></strong></p>
            <p>This is shown once. Give it to the hospital yourself, on a number you have checked.</p>
          </div>
        ) : null}
        {isOpen(status) ? (
          <>
            <Field label="Matching record ID" hint="Check that it's the same hospital." value={match} onChange={(e) => setMatch(e.target.value)} />
            <Field label="Note to the hospital (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <div className="pair">
              <button type="button" className="btn btn-main" disabled={busy || !match.trim()} onClick={() => void review("approved")}>Approve</button>
              <button type="button" className="btn btn-line" disabled={busy} onClick={() => void review("rejected")}>Don&apos;t approve</button>
            </div>
          </>
        ) : null}
        {error ? <p className="problem" role="alert">{error}</p> : null}
      </div>
    </li>
  );
}

function Correction({ row, adminKey }: { row: UpdateRequest; adminKey: string }) {
  const { busy, error, run } = useReview("portal-admin-updates");
  const [checked, setChecked] = useState(false);
  const [notes, setNotes] = useState("");
  const files = row.proof_media_ids.length;
  const [seen, setSeen] = useState<string[]>([]);
  const allSeen = files > 0 && row.proof_media_ids.every((id) => seen.includes(id));
  const review = (status: string) => run(() =>
    adminReviewUpdate(adminKey, row.request_id, { status, reviewer_notes: notes.trim() || undefined, proof_verified: checked }),
  );
  return (
    <li className="row">
      <div className="review">
        <h3>{row.field_name.replace(/_/g, " ")}: {row.new_value}</h3>
        <p className="verdict">{statusText(row.status)}</p>
        <p>{row.justification}</p>
        <p className="quiet">{row.facility_id}, {files === 1 ? "1 proof file" : `${files} proof files`}</p>
        {row.proof_media_ids.map((id) => (
          <ProofFile key={id} id={id} adminKey={adminKey} onSeen={() => setSeen((all) => [...all, id])} />
        ))}
        {isOpen(row.status) ? (
          <>
            {row.requires_proof ? (
              <label className="check">
                <input type="checkbox" checked={checked} disabled={!allSeen} onChange={(e) => setChecked(e.target.checked)} />
                <span>I&apos;ve looked at the proof and it shows this.</span>
              </label>
            ) : null}
            <Field label="Note to the hospital (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <div className="pair">
              <button type="button" className="btn btn-main" disabled={busy || (row.requires_proof && !checked)} onClick={() => void review("approved")}>Approve</button>
              <button type="button" className="btn btn-line" disabled={busy} onClick={() => void review("rejected")}>Don&apos;t approve</button>
            </div>
          </>
        ) : null}
        {error ? <p className="problem" role="alert">{error}</p> : null}
      </div>
    </li>
  );
}
