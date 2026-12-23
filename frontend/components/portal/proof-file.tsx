"use client";

import { useState } from "react";

import { problemText } from "@/components/portal/parts";
import { adminProofFile } from "@/lib/portal-client";

/**
 * One file a hospital sent as proof. Photos show here. A PDF can hold code, so it is
 * never opened inside the portal: the reviewer saves it and opens it in their own reader.
 */
export function ProofFile({ id, adminKey, onSeen }: { id: string; adminKey: string; onSeen: () => void }) {
  const [file, setFile] = useState<{ url: string; pdf: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  if (file?.pdf) {
    return (
      <div>
        <a className="btn btn-line" href={file.url} download={`proof-${id}.pdf`} onClick={() => { setSaved(true); onSeen(); }}>
          Save the PDF
        </a>
        <p className="quiet" role="status">{saved ? "Open the saved file and read it before you confirm." : "PDFs open in your own reader, not here."}</p>
      </div>
    );
  }
  return (
    <>
      {file && !error ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private photo held in memory
        <img className="proof" src={file.url} alt="Sent by the hospital as proof" onLoad={onSeen} onError={() => setError("This photo can't be shown. Ask the hospital for a new one.")} />
      ) : (
        <button type="button" className="btn btn-line" onClick={() => { setError(null); adminProofFile(adminKey, id).then(setFile, (err) => setError(problemText(err))); }}>
          Show the proof
        </button>
      )}
      {error ? <p className="problem" role="alert">{error}</p> : null}
    </>
  );
}
