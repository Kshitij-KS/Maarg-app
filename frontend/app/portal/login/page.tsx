"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Field, problemText, Waiting } from "@/components/portal/parts";
import { login } from "@/lib/portal-client";

export default function PortalLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(email.trim(), password);
      router.push("/portal/dashboard");
    } catch (err) {
      setError(problemText(err));
      setLoading(false);
    }
  }

  return (
    <main id="main" className="page form-page">
      <h1>Keep your hospital&apos;s record right</h1>
      <p>Sign in to see what patients see, and send corrections.</p>
      <form className="form" onSubmit={onSubmit}>
        <Field label="Email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error ? <p className="problem" role="alert">{error}</p> : null}
        <button className="btn btn-main" type="submit" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
        {loading ? <Waiting>Checking your details.</Waiting> : null}
      </form>
      <h2>New to Maarg?</h2>
      <p>Register your hospital first. A person reviews each application.</p>
      <Link className="btn btn-line" href="/portal/register">Register a hospital</Link>
    </main>
  );
}
