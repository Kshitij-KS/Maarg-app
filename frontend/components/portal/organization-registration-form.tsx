"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

import { Field, problemText, Waiting } from "@/components/portal/parts";
import {
  assertProofFiles,
  FACILITY_TYPES,
  fingerprintFiles,
  PROOF_MAX_FILES,
  registrationFormSchema,
  type RegistrationFormValues,
} from "@/lib/portal-registration-schema";
import { submitRegistration } from "@/lib/portal-client";

const EMPTY: RegistrationFormValues = {
  facility_name: "", facility_type: "", official_phone: "", official_email: "", official_website: "",
  address_line1: "", address_line2: "", address_city: "", address_state_or_region: "",
  address_zip_or_postcode: "", contact_person_name: "", contact_person_role: "",
  contact_person_phone: "", contact_person_email: "", declaration_confirmed: false,
};
type Name = keyof RegistrationFormValues;
type TextName = Exclude<Name, "declaration_confirmed">;
type Errors = Partial<Record<Name | "proof", string>>;

export function OrganizationRegistrationForm() {
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(EMPTY);
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const clear = (name: Name | "proof") => setErrors((prev) => ({ ...prev, [name]: undefined }));
  const set = <K extends Name>(name: K, value: RegistrationFormValues[K]) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    clear(name);
  };
  const text = (name: TextName) => ({
    value: values[name],
    error: errors[name],
    onChange: (e: { target: { value: string } }) => set(name, e.target.value),
  });

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = registrationFormSchema.safeParse(values);
    const found: Errors = {};
    if (!parsed.success) for (const issue of parsed.error.issues) found[issue.path[0] as Name] ??= issue.message;
    const proof = assertProofFiles(files);
    if (proof) found.proof = proof;
    setErrors(found);
    if (!parsed.success || proof) {
      // Take them to the first thing to fix, not back to the top.
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus());
      return;
    }
    setLoading(true);
    try {
      const reply = await submitRegistration({
        ...parsed.data,
        official_website: parsed.data.official_website?.trim() || undefined,
        address_line2: parsed.data.address_line2?.trim() || undefined,
        proof_documents: await fingerprintFiles(files),
      });
      setSent(reply.registration_id);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(problemText(err));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="stop" role="status">
        <p><strong>Application sent</strong></p>
        <p>Your reference is {sent}. Keep it: it&apos;s how you check progress.</p>
        <Link className="btn btn-main" href={`/portal/register/status/${sent}`}>Check progress</Link>
      </div>
    );
  }

  return (
    <form ref={form} className="form" onSubmit={onSubmit} noValidate>
      <fieldset>
        <legend>The hospital</legend>
        <Field label="Name" autoComplete="organization" maxLength={200} {...text("facility_name")} />
        <Field label="Type" error={errors.facility_type}>
          {(props) => (
            <select {...props} value={values.facility_type} onChange={(e) => set("facility_type", e.target.value)}>
              <option value="" disabled>Choose</option>
              {FACILITY_TYPES.map((type) => <option key={type}>{type}</option>)}
            </select>
          )}
        </Field>
        <Field label="Main phone" type="tel" autoComplete="tel" {...text("official_phone")} />
        <Field label="Official email" type="email" autoComplete="email" {...text("official_email")} />
        <Field label="Website (optional)" type="url" hint="Starts with https://" {...text("official_website")} />
      </fieldset>
      <fieldset>
        <legend>Where it is</legend>
        <Field label="Address" autoComplete="address-line1" {...text("address_line1")} />
        <Field label="Address, second line (optional)" autoComplete="address-line2" {...text("address_line2")} />
        <Field label="City or district" autoComplete="address-level2" {...text("address_city")} />
        <Field label="State or union territory" autoComplete="address-level1" {...text("address_state_or_region")} />
        <Field
          label="PIN code"
          inputMode="numeric"
          autoComplete="postal-code"
          {...text("address_zip_or_postcode")}
          onChange={(e) => set("address_zip_or_postcode", e.target.value.replace(/\D/g, "").slice(0, 6))}
        />
      </fieldset>
      <fieldset>
        <legend>You</legend>
        <Field label="Full name" autoComplete="name" {...text("contact_person_name")} />
        <Field label="Job" hint="For example, medical superintendent" {...text("contact_person_role")} />
        <Field label="Mobile" type="tel" autoComplete="tel" {...text("contact_person_phone")} />
        <Field label="Work email" type="email" autoComplete="email" {...text("contact_person_email")} />
      </fieldset>
      <fieldset>
        <legend>Proof</legend>
        <Field
          label="Registration certificate, NABH or state licence"
          hint={`PDF or photo, up to ${PROOF_MAX_FILES} files of 5 MB. The files stay on your device: we record only their names and a fingerprint, so keep the originals for the reviewer.`}
          error={errors.proof}
        >
          {(props) => (
            <input
              {...props}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={(e) => {
                const picked = [...(e.target.files ?? [])];
                setFiles((prev) => [...prev, ...picked].slice(0, PROOF_MAX_FILES));
                clear("proof");
                e.target.value = "";
              }}
            />
          )}
        </Field>
        <ul className="files">
          {files.map((file, i) => (
            <li key={`${file.name}-${i}`}>
              <span>{file.name}</span>
              <button type="button" className="link" onClick={() => setFiles((prev) => prev.filter((_, at) => at !== i))}>
                Remove<span className="sr-only"> {file.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </fieldset>
      <label className="check">
        <input
          type="checkbox"
          checked={values.declaration_confirmed}
          aria-invalid={errors.declaration_confirmed ? true : undefined}
          aria-describedby={errors.declaration_confirmed ? "declaration-error" : undefined}
          onChange={(e) => set("declaration_confirmed", e.target.checked)}
        />
        <span>I&apos;m allowed to represent this hospital, and what I&apos;ve written is true.</span>
      </label>
      {errors.declaration_confirmed ? <p className="problem" id="declaration-error">{errors.declaration_confirmed}</p> : null}
      {error ? <p className="problem" role="alert">{error}</p> : null}
      <button className="btn btn-main" type="submit" disabled={loading}>{loading ? "Sending…" : "Send application"}</button>
      {loading ? <Waiting>Sending your application.</Waiting> : null}
    </form>
  );
}
