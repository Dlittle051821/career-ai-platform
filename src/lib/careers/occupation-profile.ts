/**
 * NW-GCKB-V1 — the source-backed profile of an imported occupation, as stored
 * in careers.profile by publish_occupations() (built by
 * scripts/occupations/build-registry.mjs). Every field is copied from a named
 * source (ESCO, ISCO-08 via ESCO, O*NET through the official crosswalk); the
 * parser accepts only that shape, so nothing malformed reaches a page.
 */

export type ProfileLink = { label: string; uri?: string };
export type ProfileSource = { id: string; title: string; url: string; licence?: string };
export type ProfileRelated = { key: string; slug?: string; title: string; reason: string };
export type OccupationProfile = {
  version: 1;
  summary: string;
  description: string;
  altTitles: string[];
  isco: { code: string; label: string | null } | null;
  escoCode: string | null;
  kind: "occupation" | "specialisation";
  parent: { key: string; slug?: string; title: string } | null;
  regulated: "regulated" | "unregulated" | "unknown";
  activities: ProfileLink[];
  knowledge: ProfileLink[];
  optionalSkills: (ProfileLink & { type?: string })[];
  tasks: { text: string }[];
  technology: { name: string; category: string }[];
  education: { iscoSkillLevel: number; summary: string; text: string; onetJobZone?: { zone: number; name: string; education: string; country: string } } | null;
  related: ProfileRelated[];
  sources: ProfileSource[];
  missing: string[];
  verified: string;
};

const str = (v: unknown, max = 4000): string | null => (typeof v === "string" && v.trim() ? v.slice(0, max) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const httpsUrl = (v: unknown): string | null => (typeof v === "string" && /^https:\/\/[^\s"<>]+$/.test(v) ? v : null);
const escoUri = (v: unknown): string | undefined => (typeof v === "string" && /^http:\/\/data\.europa\.eu\/esco\/[a-z-]+\/[0-9a-f-]+$/.test(v) ? v : undefined);

function links(v: unknown, max: number): ProfileLink[] {
  return arr(v)
    .slice(0, max)
    .flatMap((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      const label = str(o.label, 200);
      return label ? [{ label, uri: escoUri(o.uri), ...(typeof o.type === "string" ? { type: o.type } : {}) }] : [];
    });
}

export function parseOccupationProfile(raw: unknown): OccupationProfile | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1) return null;
  const description = str(r.description);
  const summary = str(r.summary, 400);
  if (!description || !summary) return null;
  const isco = (r.isco ?? null) as Record<string, unknown> | null;
  const edu = (r.education ?? null) as Record<string, unknown> | null;
  const jz = (edu?.onetJobZone ?? null) as Record<string, unknown> | null;
  const parent = (r.parent ?? null) as Record<string, unknown> | null;
  return {
    version: 1,
    summary,
    description,
    altTitles: arr(r.altTitles).flatMap((t) => (str(t, 160) ? [str(t, 160)!] : [])).slice(0, 15),
    isco: isco && str(isco.code, 4) && /^\d{1,4}$/.test(String(isco.code)) ? { code: String(isco.code), label: str(isco.label, 200) } : null,
    escoCode: str(r.escoCode, 40),
    kind: r.kind === "specialisation" ? "specialisation" : "occupation",
    parent: parent && str(parent.title, 160) && str(parent.key, 90) ? { key: String(parent.key), slug: str(parent.slug, 100) ?? undefined, title: String(parent.title) } : null,
    regulated: r.regulated === "regulated" || r.regulated === "unregulated" ? r.regulated : "unknown",
    activities: links(r.activities, 15),
    knowledge: links(r.knowledge, 12),
    optionalSkills: links(r.optionalSkills, 15),
    tasks: arr(r.tasks)
      .slice(0, 12)
      .flatMap((t) => (str((t as Record<string, unknown>)?.text, 500) ? [{ text: String((t as Record<string, unknown>).text) }] : [])),
    technology: arr(r.technology)
      .slice(0, 12)
      .flatMap((t) => {
        const o = (t ?? {}) as Record<string, unknown>;
        return str(o.name, 120) ? [{ name: String(o.name), category: str(o.category, 120) ?? "" }] : [];
      }),
    education:
      edu && typeof edu.iscoSkillLevel === "number" && str(edu.summary, 400)
        ? {
            iscoSkillLevel: edu.iscoSkillLevel,
            summary: String(edu.summary),
            text: str(edu.text, 400) ?? "",
            ...(jz && typeof jz.zone === "number" && str(jz.name, 200) ? { onetJobZone: { zone: jz.zone, name: String(jz.name), education: str(jz.education, 1000) ?? "", country: str(jz.country, 60) ?? "United States" } } : {}),
          }
        : null,
    related: arr(r.related)
      .slice(0, 8)
      .flatMap((x) => {
        const o = (x ?? {}) as Record<string, unknown>;
        return str(o.title, 160) && str(o.key, 90) ? [{ key: String(o.key), slug: str(o.slug, 100) ?? undefined, title: String(o.title), reason: str(o.reason, 80) ?? "" }] : [];
      }),
    sources: arr(r.sources).flatMap((x) => {
      const o = (x ?? {}) as Record<string, unknown>;
      const url = httpsUrl(o.url);
      return url && str(o.title, 300) ? [{ id: str(o.id, 20) ?? "source", title: String(o.title), url, licence: str(o.licence, 200) ?? undefined }] : [];
    }),
    missing: arr(r.missing).flatMap((m) => (typeof m === "string" ? [m] : [])),
    verified: str(r.verified, 20) ?? "",
  };
}

/** schema.org Occupation for an imported profile (only fields the sources support). */
export function occupationJsonLd(p: OccupationProfile, title: string, url: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Occupation",
    name: title,
    description: p.summary,
    url,
    ...(p.altTitles.length ? { alternateName: p.altTitles.slice(0, 10) } : {}),
    ...(p.isco ? { occupationalCategory: { "@type": "CategoryCode", codeValue: p.isco.code, inCodeSet: "ISCO-08", ...(p.isco.label ? { name: p.isco.label } : {}) } } : {}),
    ...(p.activities.length || p.knowledge.length ? { skills: [...p.activities, ...p.knowledge].slice(0, 15).map((s) => s.label).join(", ") } : {}),
  };
}
