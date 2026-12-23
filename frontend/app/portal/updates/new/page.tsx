"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

import { CameraCapture } from "@/components/portal/camera-capture";
import { Field, problemText, Waiting } from "@/components/portal/parts";
import { getUpdateFields, submitUpdate, type ProofMedia } from "@/lib/portal-client";

function CorrectionForm() {
  const asked = useSearchParams().get("field");
  const fields = useQuery({ queryKey: ["portal-update-fields"], queryFn: getUpdateFields });
  const [chosen, setChosen] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [why, setWhy] = useState("");
  const [proof, setProof] = useState<ProofMedia[]>([]);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (fields.isLoading) return <Waiting>Loading the form.</Waiting>;
  if (fields.error || !fields.data?.length) {
    return (
      <div className="stop" role="alert">
        <p>{fields.error ? problemText(fields.error) : "The form didn't load."}</p>
        <button type="button" className="btn btn-line" onClick={() => void fields.refetch()}>Try again</button>
        <Link href="/portal/login">Sign in again</Link>
      </div>
    );
  }
  const all = fields.data;
  const field = all.find((f) => f.field_name === (chosen ?? asked)) ?? all[0]!;
  const list = field.value_type === "list[str]";
  const example = field.examples[0];

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed: unknown = list
      ? value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean)
      : field.value_type === "int" ? Number.parseInt(value, 10) : value.trim();
    if (Number.isNaN(parsed)) return setError("Write this as a number.");
    setBusy(true);
    try {
      await submitUpdate({
        field_name: field.field_name,
        new_value: parsed,
        justification: why,
        proof_media_ids: proof.map((p) => p.media_id),
      });
      setSent(true);
    } catch (err) {
      setError(problemText(err));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="stop" role="status">
        <p><strong>Correction sent</strong></p>
        <p>A reviewer will check it. Patients see the old record until then.</p>
        <Link className="btn btn-main" href="/portal/dashboard">Back to your record</Link>
      </div>
    );
  }
  return (
    <form className="form" onSubmit={onSubmit}>
      <Field label="What's wrong?">
        {(props) => (
          <select
            {...props}
            value={field.field_name}
            onChange={(e) => {
              setChosen(e.target.value);
              setValue("");
              setProof([]);
            }}
          >
            {all.map((f) => <option key={f.field_name} value={f.field_name}>{f.description}</option>)}
          </select>
        )}
      </Field>
      <Field label="What should it say?" hint={[list ? "One per line." : "", example ? `For example: ${example}` : ""].filter(Boolean).join(" ") || undefined}>
        {(props) => list
          ? <textarea {...props} required rows={4} value={value} onChange={(e) => setValue(e.target.value)} />
          : <input {...props} required inputMode={field.value_type === "int" ? "numeric" : "text"} value={value} onChange={(e) => setValue(e.target.value)} />}
      </Field>
      <Field label="How do you know?" hint="A sentence is enough.">
        {(props) => <textarea {...props} required minLength={10} rows={3} value={why} onChange={(e) => setWhy(e.target.value)} />}
      </Field>
      {field.requires_proof ? <CameraCapture onUploaded={(media) => setProof((all) => [...all, media])} /> : null}
      {proof.length ? <p>{proof.length === 1 ? "1 photo" : `${proof.length} photos`} added.</p> : null}
      {error ? <p className="problem" role="alert">{error}</p> : null}
      <button className="btn btn-main" type="submit" disabled={busy || (field.requires_proof && !proof.length)}>
        {busy ? "Sending…" : field.requires_proof && !proof.length ? "Add a photo to send" : "Send correction"}
      </button>
    </form>
  );
}

export default function NewUpdateRequestPage() {
  return (
    <main id="main" className="page form-page">
      <Link className="back" href="/portal/dashboard">Your record</Link>
      <h1>Correct this record</h1>
      <Suspense fallback={<p className="quiet">Loading the form.</p>}><CorrectionForm /></Suspense>
    </main>
  );
}
