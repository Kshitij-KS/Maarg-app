"use client";

import { useRef, useState } from "react";

import { problemText } from "@/components/portal/parts";
import { uploadProof, type ProofMedia } from "@/lib/portal-client";

type Spot = { lat: number; lon: number; accuracyM: number; capturedAt: string };

/** Two taps on purpose: phones block a camera that opens long after the tap that asked for it. */
export function CameraCapture({ onUploaded }: { onUploaded: (media: ProofMedia) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function getSpot() {
    setBusy(true);
    setMessage(null);
    try {
      const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15_000 }),
      );
      setSpot({ lat: coords.latitude, lon: coords.longitude, accuracyM: coords.accuracy, capturedAt: new Date().toISOString() });
    } catch {
      setMessage("We couldn't get your location. Allow location for this site, then try again.");
    } finally {
      setBusy(false);
    }
  }

  async function send(file: File | undefined) {
    if (!file || !spot) return;
    setBusy(true);
    setMessage(null);
    try {
      onUploaded(
        await uploadProof({
          file,
          location_lat: spot.lat,
          location_lon: spot.lon,
          location_accuracy_m: spot.accuracyM,
          location_captured_at: spot.capturedAt,
        }),
      );
      setSpot(null);
      setMessage("Photo added.");
    } catch (err) {
      setMessage(problemText(err));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="stop">
      <p><strong>This change needs a photo taken at the hospital</strong></p>
      <p>We store the photo with your location, so a reviewer can see it was taken there.</p>
      <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(e) => void send(e.target.files?.[0])} />
      {spot ? (
        <button type="button" className="btn btn-line" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Sending…" : "Take the photo"}
        </button>
      ) : (
        <button type="button" className="btn btn-line" disabled={busy} onClick={() => void getSpot()}>
          {busy ? "Finding you…" : "Share my location"}
        </button>
      )}
      <p role="status">{message ?? (spot ? `Location found, accurate to about ${Math.round(spot.accuracyM)} m.` : "")}</p>
    </div>
  );
}
