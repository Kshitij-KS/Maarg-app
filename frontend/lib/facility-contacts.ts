/**
 * Verified hospital phone numbers. There are none yet, so the site offers only 112.
 *
 * Never add a number that a person hasn't confirmed by calling it. The earlier entries
 * were invented for a demo and have been removed.
 */
export type VerifiedContact = { phone: string; confirmedOn: string; confirmedBy: string };

export const VERIFIED_CONTACTS: Record<string, VerifiedContact> = {};

/** Null until someone has confirmed the number, and then callers must fall back to 112. */
export function getContact(facilityId: string): VerifiedContact | null {
  return VERIFIED_CONTACTS[facilityId] ?? null;
}
