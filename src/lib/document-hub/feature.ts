/**
 * Document Hub release switch. NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB:
 *   unset / anything else → "off": no navigation entry, /studio/documents is a 404, staff panels hidden.
 *   "staff" → staff panels only (for staff rehearsal on QA/production before students see anything).
 *   "on"    → students and staff.
 * The switch only controls what is shown. Security does not depend on it: the database functions, storage policies
 * and the upload gate (admin setting + live scanner heartbeat, 0027) apply whatever the switch says.
 */
export type DocumentHubMode = "off" | "staff" | "on";

export function documentHubMode(value: string | undefined = process.env.NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB): DocumentHubMode {
  return value === "on" || value === "staff" ? value : "off";
}
export const studentDocumentHubEnabled = (value?: string) => documentHubMode(value ?? process.env.NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB) === "on";
export const staffDocumentHubEnabled = (value?: string) => documentHubMode(value ?? process.env.NEXT_PUBLIC_NEXTWISE_DOCUMENT_HUB) !== "off";
