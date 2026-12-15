import { CATEGORY_ORDER, type Category, type ChecklistItem, type DisplayStatus, type HubNotification, type HubSnapshot, type SharedDocument, type SharedFilter, type Stage, type StudentDocument } from "./types";

/**
 * Turns the database snapshot into the cards the approved design shows. Pure functions (unit-tested): no data is
 * invented here — every card is either a checklist line from the database or a document the student already has.
 */
export interface RequirementCardModel {
  key: string;
  documentType: string;
  label: string;
  category: Category;
  stage: Stage;
  applicationId: string | null;
  slot: number;
  help: string | null;
  note: string | null;
  variants: string[];
  allowedMime: ChecklistItem["allowed_mime_types"];
  maxBytes: number;
  document: StudentDocument | null;
  status: DisplayStatus;
  canUpload: boolean;
  scanning: boolean;
  /** A document the student has whose checklist line no longer applies (kept visible, never dropped). */
  orphan: boolean;
}

export function displayStatus(doc: StudentDocument | null): DisplayStatus {
  if (!doc || !doc.current_file_id) return "not_uploaded";
  return doc.status;
}

const keyOf = (type: string, app: string | null, slot: number) => `${type}|${app ?? ""}|${slot}`;

export function buildRequirementCards(snapshot: Pick<HubSnapshot, "checklist" | "documents" | "max_file_bytes">): RequirementCardModel[] {
  const docs = new Map(snapshot.documents.map((d) => [keyOf(d.document_type, d.application_id, d.slot), d]));
  const used = new Set<string>();
  const cards: RequirementCardModel[] = [];
  const make = (item: ChecklistItem | null, doc: StudentDocument | null, slot: number, total: number): RequirementCardModel => {
    const status = displayStatus(doc);
    const current = doc?.files.find((f) => f.id === doc.current_file_id) ?? null;
    const base = item ? item.label : doc!.label;
    const label = `${base}${total > 1 ? ` ${slot}` : ""}${item?.university_name ? ` — ${item.university_name}` : ""}`;
    const type = item ? item.document_type : doc!.document_type;
    const applicationId = item ? item.application_id : doc!.application_id;
    return {
      key: keyOf(type, applicationId, slot),
      documentType: type,
      label,
      category: item ? item.category : doc!.category,
      stage: item ? item.stage : "optional",
      applicationId,
      slot,
      help: item?.help ?? null,
      note: item?.note ?? null,
      variants: item?.variants ?? [],
      allowedMime: item?.allowed_mime_types ?? ["application/pdf", "image/jpeg", "image/png"],
      maxBytes: item?.max_bytes ?? snapshot.max_file_bytes,
      document: doc,
      status,
      canUpload: !!item && status !== "accepted_for_counselling" && current?.scan_status !== "pending",
      scanning: current?.scan_status === "pending",
      orphan: !item,
    };
  };
  for (const item of snapshot.checklist) {
    let filled = 0;
    for (let slot = 1; slot <= item.max_slots; slot++) {
      const k = keyOf(item.document_type, item.application_id, slot);
      const doc = docs.get(k) ?? null;
      if (doc) {
        used.add(k);
        filled++;
        cards.push(make(item, doc, slot, item.max_slots));
      }
    }
    // one empty slot to add the next file (multi-slot types), or the single empty card
    if (filled < item.max_slots) {
      const slot = (() => {
        for (let s = 1; s <= item.max_slots; s++) if (!docs.has(keyOf(item.document_type, item.application_id, s))) return s;
        return item.max_slots;
      })();
      cards.push(make(item, null, slot, item.max_slots));
    }
  }
  for (const [k, doc] of docs) if (!used.has(k) && doc.current_file_id) cards.push(make(null, doc, doc.slot, 1));
  return cards;
}

export function groupByCategory(cards: RequirementCardModel[]) {
  return CATEGORY_ORDER.map((category) => ({ category, cards: cards.filter((c) => c.category === category) })).filter((g) => g.cards.length > 0);
}

const SUBMITTED: DisplayStatus[] = ["submitted", "under_review", "accepted_for_counselling"];

/** "N of M required documents submitted" for the first counselling review (one count per checklist line). */
export function stageProgress(snapshot: Pick<HubSnapshot, "checklist" | "documents">, stage: Stage = "first_review") {
  const items = snapshot.checklist.filter((c) => c.stage === stage);
  const done = items.filter((item) =>
    snapshot.documents.some((d) => d.document_type === item.document_type && d.application_id === item.application_id && SUBMITTED.includes(displayStatus(d))),
  ).length;
  return { done, total: items.length, complete: items.length > 0 && done === items.length };
}

export const needsAttention = (snapshot: Pick<HubSnapshot, "documents">) =>
  snapshot.documents.filter((d) => d.current_file_id && d.status === "replacement_required").length;

export const filterShared = (shared: SharedDocument[], filter: SharedFilter) => (filter === "all" ? shared : shared.filter((s) => s.category === filter));

export const unreadCount = (snapshot: { notifications: Pick<HubNotification, "read">[] }) => snapshot.notifications.filter((n) => !n.read).length;

/** Dates in the student's Indian locale (the platform's audience); stable on server and client. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}
