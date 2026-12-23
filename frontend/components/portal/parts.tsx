"use client";

import { useEffect, useId, useState, type InputHTMLAttributes, type ReactNode } from "react";

/** A label, its input, and what's wrong with it, tied together for screen readers. */
export function Field({ label, hint, error, children, ...input }: {
  label: string;
  hint?: string;
  error?: string;
  children?: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "children">) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const props = { id, "aria-describedby": described, "aria-invalid": error ? true : undefined };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint ? <p className="quiet" id={`${id}-hint`}>{hint}</p> : null}
      {children ? children(props) : <input type="text" {...input} {...props} />}
      {error ? <p className="problem" id={`${id}-error`}>{error}</p> : null}
    </div>
  );
}

/** The free server sleeps when unused. Say so, rather than leave someone waiting. */
export function Waiting({ children }: { children: ReactNode }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <p role="status" className="quiet">
      {children}
      {slow ? " The server is waking up. This can take a minute." : ""}
    </p>
  );
}

/** Turn a failed request into something a person can act on. */
export function problemText(error: unknown) {
  if (error instanceof DOMException && /Timeout|Abort/.test(error.name)) return "The server took too long to answer. Try again in a moment.";
  const text = error instanceof Error ? error.message : String(error);
  if (/failed to fetch|networkerror|load failed/i.test(text)) {
    return "We couldn't reach the server. Check your connection and try again.";
  }
  return text;
}

const STATUS: Record<string, string> = {
  pending: "Waiting for review",
  under_review: "Being reviewed",
  needs_more_info: "We need more from you",
  approved: "Approved",
  rejected: "Not approved",
};
export const statusText = (status: string) => STATUS[status.toLowerCase()] ?? status.replace(/_/g, " ");

export const when = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : new Intl.DateTimeFormat("en-IN", { dateStyle: "long" }).format(date);
};
