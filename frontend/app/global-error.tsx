"use client";

import { useEffect } from "react";

/** Last resort: no styles or data may be available, so everything is inline. */
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error("[app] global error", error);
  }, [error]);
  const button = { display: "block", width: "100%", boxSizing: "border-box", padding: 18, marginTop: 16, border: 0, borderRadius: 14, fontSize: 20, fontWeight: 600, textAlign: "center", textDecoration: "none" } as const;
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: 24, background: "#fff", color: "#0b1533", font: "18px/1.5 system-ui, sans-serif" }}>
        <main style={{ maxWidth: 520, margin: "10vh auto" }}>
          <h1>Maarg stopped working</h1>
          <p>If someone is in danger, call 112 now.</p>
          <p lang="hi">किसी की जान ख़तरे में हो तो अभी 112 पर कॉल करें।</p>
          <a href="tel:112" style={{ ...button, background: "#cf1020", color: "#fff" }}>Call 112</a>
          <button type="button" onClick={reset} style={{ ...button, background: "#1d3fe0", color: "#fff" }}>Try again</button>
        </main>
      </body>
    </html>
  );
}
