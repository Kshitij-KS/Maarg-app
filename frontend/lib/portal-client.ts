"use client";

// TODO: Add Zod schemas for portal JSON responses (parity with lib/api.ts) so backend
// shape changes fail fast instead of surfacing as undefined deep in UI.

import { inTime } from "@/lib/in-time";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
const TOKEN_KEY = "facility_portal_session";

export type RegistrationPayload = {
  facility_name: string;
  facility_type: string;
  official_phone: string;
  official_email: string;
  official_website?: string;
  address_line1: string;
  address_line2?: string;
  address_city: string;
  address_state_or_region: string;
  address_zip_or_postcode: string;
  contact_person_name: string;
  contact_person_role: string;
  contact_person_phone: string;
  contact_person_email: string;
  proof_documents: string[];
  declaration_confirmed: boolean;
};

export type PortalToken = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in_seconds: number;
  refresh_expires_in_seconds: number;
  facility_id: string;
  organization_id: string;
  user_id: string;
  role: string;
  email: string;
};

export type PortalMe = {
  user: {
    user_id: string;
    organization_id?: string | null;
    facility_id: string;
    email: string;
    role: string;
    display_name?: string | null;
  };
  organization?: {
    organization_id: string;
    name: string;
    primary_email: string;
    primary_phone: string;
    status: string;
  } | null;
};

export type Dashboard = {
  facility_id: string;
  facility_name: string;
  pin_code: string;
  state: string;
  district: string;
  facility_type: string;
  last_updated: string;
  trust_score_percent: number;
  capabilities: Array<{
    capability: string;
    label: string;
    trust_score_percent: number;
    claim_present: boolean;
    status_label: string;
    explanation: string;
    citation_sentence?: string | null;
    flags: string[];
    plain_english_flags: string[];
  }>;
  update_requests: UpdateRequest[];
  improvement_suggestions: Array<{
    severity: "high" | "medium" | "low";
    title: string;
    description: string;
    field_name?: string | null;
  }>;
};

export type UpdateRequest = {
  request_id: string;
  facility_id: string;
  field_name: string;
  field_category: string;
  new_value: string;
  justification: string;
  requires_proof: boolean;
  proof_media_ids: string[];
  status: string;
  reviewer_notes?: string | null;
  submitted_at: string;
};

export type ProofMedia = {
  media_id: string;
  storage_path: string;
  original_filename: string;
  location_lat?: number | null;
  location_lon?: number | null;
  location_accuracy_m?: number | null;
};

export type UpdateField = {
  field_name: string;
  category: string;
  requires_proof: boolean;
  value_type: string;
  source_field_name: string;
  description: string;
  examples: string[];
};

type StoredPortalSession = PortalToken & {
  access_expires_at: number;
  refresh_expires_at: number;
};

/** The free server can take a minute to wake up, so wait longer than that. */
const PATIENCE = 90_000;

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let text = `${response.status} ${response.statusText}`;
    try {
      const { detail } = (await response.json()) as { detail?: string | { loc?: unknown[]; msg?: string }[] };
      if (typeof detail === "string") text = detail;
      else if (detail?.[0]) {
        text = `Check “${String(detail[0].loc?.at(-1) ?? "your answers").replace(/_/g, " ")}”. ${detail[0].msg ?? ""}`.trim();
      }
    } catch {
      // Keep the HTTP status when the response is not JSON.
    }
    throw Object.assign(new Error(text), { status: response.status });
  }
  return (await response.json()) as T;
}
export const isSignedOut = (error: unknown) => (error as { status?: number } | null)?.status === 401;

type Request = { method?: "GET" | "POST" | "PATCH"; json?: unknown; form?: FormData; token?: string };
function send(path: string, { method = "GET", json, form, token }: Request = {}) {
  return fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      ...(json === undefined ? {} : { "content-type": "application/json" }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: form ?? (json === undefined ? undefined : JSON.stringify(json)),
    signal: inTime(form ? 2 * PATIENCE : PATIENCE),
  });
}
const ask = async <T>(path: string, request?: Request) => parseJson<T>(await send(path, request));

/** The same, signed in. Renews the sign-in when it runs out, so nobody loses a half-filled form. */
async function askSignedIn<T>(path: string, request?: Request): Promise<T> {
  let session = getStoredPortalSession();
  if (session && session.access_expires_at < Date.now() + 30_000) session = await renew(session);
  const response = await send(path, { ...request, token: session?.access_token });
  if (response.status !== 401 || !session) return parseJson<T>(response);
  session = await renew(session);
  return ask<T>(path, { ...request, token: session.access_token });
}

/** Where a browser blocks storage, the sign-in lasts until the tab closes. */
let memory: string | null = null;

export function getStoredPortalSession(): StoredPortalSession | null {
  if (typeof window === "undefined") return null;
  let raw = memory;
  try {
    raw = window.localStorage.getItem(TOKEN_KEY);
  } catch {
    // Blocked. Use the copy in memory.
  }
  try {
    const session = JSON.parse(raw ?? "null") as StoredPortalSession | null;
    return session?.access_token ? session : null;
  } catch {
    clearPortalSession();
    return null;
  }
}

export function savePortalToken(token: PortalToken): StoredPortalSession {
  const now = Date.now();
  const stored: StoredPortalSession = {
    ...token,
    access_expires_at: now + token.expires_in_seconds * 1000,
    refresh_expires_at: now + token.refresh_expires_in_seconds * 1000,
  };
  memory = JSON.stringify(stored);
  try {
    window.localStorage.setItem(TOKEN_KEY, memory);
  } catch {
    // Blocked or full. The copy in memory is enough.
  }
  return stored;
}

export function clearPortalSession() {
  memory = null;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Nothing was stored.
  }
}

export function submitRegistration(payload: RegistrationPayload) {
  return ask<{
    registration_id: string;
    status: string;
    matched_facility_id?: string | null;
    match_confidence?: number | null;
  }>("/portal/register", { method: "POST", json: payload });
}

export const getRegistration = (registrationId: string) =>
  ask<Record<string, unknown>>(`/portal/register/${encodeURIComponent(registrationId)}`);

export async function login(email: string, password: string) {
  return savePortalToken(await ask<PortalToken>("/portal/login", { method: "POST", json: { email, password } }));
}

/**
 * A renewal token works once, and the server treats a second use as theft and signs everyone out.
 * So one request at a time renews, across every open tab, and the rest pick up its result.
 */
let renewing: Promise<StoredPortalSession> | null = null;
function renew(old: StoredPortalSession) {
  const run = async () => {
    const now = getStoredPortalSession();
    if (now && now.access_token !== old.access_token) return now;
    try {
      return savePortalToken(
        await ask<PortalToken>("/portal/token/refresh", { method: "POST", json: { refresh_token: old.refresh_token } }),
      );
    } catch (error) {
      if (isSignedOut(error)) clearPortalSession();
      throw error;
    }
  };
  renewing ??= (async () => (navigator.locks ? await navigator.locks.request("maarg-portal-renew", run) : await run()))()
    .finally(() => { renewing = null; });
  return renewing;
}

export async function logout() {
  const session = getStoredPortalSession();
  if (session) {
    await send("/portal/logout", { method: "POST", json: { refresh_token: session.refresh_token } }).catch(() => undefined);
  }
  clearPortalSession();
}

export const getCurrentPortalUser = () => askSignedIn<PortalMe>("/portal/me");

export async function changePassword(currentPassword: string, newPassword: string) {
  const done = await askSignedIn<{ ok: boolean }>("/portal/password/change", {
    method: "POST", json: { current_password: currentPassword, new_password: newPassword },
  });
  // The server signs out every device when a password changes. Sign this one back in.
  const email = getStoredPortalSession()?.email;
  if (email) await login(email, newPassword);
  return done;
}

export const getDashboard = () => askSignedIn<Dashboard>("/portal/facility/me");
export const getUpdateFields = () => askSignedIn<UpdateField[]>("/portal/updates/fields");

export const submitUpdate = (payload: {
  field_name: string;
  new_value: unknown;
  justification: string;
  proof_media_ids: string[];
  old_value?: unknown;
}) => askSignedIn<UpdateRequest>("/portal/updates", { method: "POST", json: payload });

export function uploadProof(payload: {
  file: File;
  location_lat: number;
  location_lon: number;
  location_accuracy_m: number;
  location_captured_at: string;
}) {
  const form = new FormData();
  for (const [name, value] of Object.entries(payload)) form.set(name, value instanceof File ? value : String(value));
  return askSignedIn<ProofMedia>("/portal/proof/upload", { method: "POST", form });
}

export const adminListRegistrations = (adminToken: string) =>
  ask<Array<Record<string, unknown>>>("/portal/admin/registrations", { token: adminToken });
export const adminListUpdates = (adminToken: string) =>
  ask<UpdateRequest[]>("/portal/admin/updates", { token: adminToken });

export const adminReviewRegistration = (
  adminToken: string,
  registrationId: string,
  payload: { status: string; matched_facility_id?: string; reviewer_notes?: string },
) => ask<Record<string, unknown>>(`/portal/admin/registrations/${encodeURIComponent(registrationId)}`, {
  method: "PATCH", json: payload, token: adminToken,
});

export const adminReviewUpdate = (
  adminToken: string,
  requestId: string,
  payload: { status: string; reviewer_notes?: string; proof_verified: boolean },
) => ask<UpdateRequest>(`/portal/admin/updates/${encodeURIComponent(requestId)}`, {
  method: "PATCH", json: payload, token: adminToken,
});

/** A proof file as an object URL. Show it only in an <img> or save it: elsewhere a file could run code. */
export async function adminProofFile(adminToken: string, mediaId: string) {
  const response = await send(`/portal/admin/proof/${encodeURIComponent(mediaId)}/file`, { token: adminToken });
  if (!response.ok) await parseJson(response);
  const blob = await response.blob();
  return { url: URL.createObjectURL(blob), pdf: blob.type === "application/pdf" };
}
