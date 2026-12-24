import type { FreeToolScholarshipRow } from "@/types/database";

/**
 * Scholarship Explorer — status, filtering and the reviewed seed records.
 *
 * Records live in public.free_tool_scholarships (migration 0028), are seeded
 * by 0029 from SCHOLARSHIP_SEED below, and are added or changed only as
 * drafts that an admin reviews and publishes (free_tool_scholarship_review).
 * Every record holds only what its official page states; where the page
 * publishes no amount or date, the field stays empty and the student is
 * sent to the official page.
 */

export const SCHOLARSHIP_TOOL_ID = "scholarship-explorer";
/** A published record not re-checked for this many days is shown as "needs re-checking". */
export const STALE_AFTER_DAYS = 120;

export type PublicScholarship = Omit<FreeToolScholarshipRow, "verified_by" | "status" | "created_at" | "updated_at">;
export const PUBLIC_COLUMNS = "id, slug, name, provider, destination_country, degree_levels, fields, nationality_eligibility, open_to_indian_nationals, funding_type, funding_details, funding_currency, application_period, opens_on, closes_on, language_requirements, restrictions, official_url, source_url, last_verified_at";

export type DerivedStatus = "open" | "upcoming" | "closed" | "check";
export const STATUS_LABELS: Record<DerivedStatus, string> = { open: "Open", upcoming: "Opens soon", closed: "Closed", check: "Dates not published" };

export const COUNTRY_NAMES: Record<string, string> = { DE: "Germany", NL: "Netherlands", IE: "Ireland", FR: "France", SE: "Sweden", DK: "Denmark", EU: "Several EU countries" };
export const FUNDING_LABELS: Record<FreeToolScholarshipRow["funding_type"], string> = { full: "Full funding", partial: "Partial funding", tuition_waiver: "Tuition waiver", stipend: "Monthly stipend", one_off: "One-off payment" };
export const INDIAN_LABELS: Record<FreeToolScholarshipRow["open_to_indian_nationals"], string> = { yes: "Open to Indian nationals", no: "Not open to Indian nationals", some: "Open to some applicants", check: "Check nationality list" };

const toDay = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

/** Status comes from published dates only. Without a closing date nothing is ever shown as open; a past closing date is always closed. */
export function deriveStatus(s: Pick<PublicScholarship, "opens_on" | "closes_on">, todayIso: string): DerivedStatus {
  const t = toDay(todayIso);
  if (s.closes_on && toDay(s.closes_on) < t) return "closed";
  if (s.opens_on && toDay(s.opens_on) > t) return "upcoming";
  if (s.closes_on) return "open";
  return "check";
}

export function isStale(lastVerified: string, todayIso: string): boolean {
  return (toDay(todayIso) - toDay(lastVerified)) / 86_400_000 > STALE_AFTER_DAYS;
}

export type ScholarshipFilters = { country: string; degree: string; field: string; indian: boolean; funding: string; status: string; q: string };
export const EMPTY_FILTERS: ScholarshipFilters = { country: "", degree: "", field: "", indian: false, funding: "", status: "", q: "" };

const clean = (v: unknown, max = 80) => (typeof v === "string" ? v.replace(/[^\p{L}\p{N} _.,'-]/gu, "").trim().slice(0, max) : "");

export function parseFilters(p: Record<string, string | string[] | undefined>): ScholarshipFilters {
  const one = (k: string) => (Array.isArray(p[k]) ? (p[k] as string[])[0] : (p[k] as string | undefined));
  const country = clean(one("country"), 2).toUpperCase();
  const degree = clean(one("degree"), 10);
  const funding = clean(one("funding"), 20);
  const status = clean(one("status"), 10);
  return {
    country: country in COUNTRY_NAMES ? country : "",
    degree: ["bachelor", "master", "phd"].includes(degree) ? degree : "",
    field: clean(one("field"), 60),
    indian: one("indian") === "1",
    funding: funding in FUNDING_LABELS ? funding : "",
    status: status in STATUS_LABELS ? status : "",
    q: clean(one("q"), 80),
  };
}

export function filterScholarships(rows: PublicScholarship[], f: ScholarshipFilters, todayIso: string): (PublicScholarship & { derived: DerivedStatus; stale: boolean })[] {
  const q = f.q.toLowerCase();
  const field = f.field.toLowerCase();
  return rows
    .map((r) => ({ ...r, derived: deriveStatus(r, todayIso), stale: isStale(r.last_verified_at, todayIso) }))
    .filter((r) => !f.country || r.destination_country === f.country || (r.destination_country === "EU" && f.country !== ""))
    .filter((r) => !f.degree || r.degree_levels.includes(f.degree))
    .filter((r) => !field || r.fields.length === 0 || r.fields.some((x) => x.toLowerCase().includes(field)))
    .filter((r) => !f.indian || r.open_to_indian_nationals !== "no")
    .filter((r) => !f.funding || r.funding_type === f.funding)
    .filter((r) => !f.status || r.derived === f.status)
    .filter((r) => !q || [r.name, r.provider, r.funding_details, r.nationality_eligibility].some((x) => x.toLowerCase().includes(q)))
    .sort((a, b) => ["open", "upcoming", "check", "closed"].indexOf(a.derived) - ["open", "upcoming", "check", "closed"].indexOf(b.derived) || a.name.localeCompare(b.name));
}

/** Small in-memory fixed-window limiter for the public search (per server instance). */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (key: string, now = Date.now()): boolean => {
    const h = hits.get(key);
    if (!h || h.reset <= now) {
      hits.set(key, { n: 1, reset: now + windowMs });
      if (hits.size > 5000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
      return true;
    }
    h.n += 1;
    return h.n <= limit;
  };
}

// ---------------------------------------------------------------- seed
type Seed = Omit<FreeToolScholarshipRow, "id" | "created_at" | "updated_at">;
const CHECKED = "2026-12-24";
const BY = "Nextwise content review";

/** Reviewed 24 December 2026 against each programme's official page (source_url). */
export const SCHOLARSHIP_SEED: Seed[] = [
  {
    slug: "deutschlandstipendium", name: "Deutschlandstipendium", provider: "Federal Government of Germany and private sponsors, through each university", destination_country: "DE",
    degree_levels: ["bachelor", "master"], fields: [], nationality_eligibility: "Students of all nationalities at participating German universities. Doctoral candidates and students at federal universities cannot apply.", open_to_indian_nationals: "yes",
    funding_type: "stipend", funding_details: "€300 per month, for at least two semesters and at most until the end of the standard period of study.", funding_currency: "EUR",
    application_period: "Set by each university — check your university's Deutschlandstipendium page.", opens_on: null, closes_on: null, language_requirements: null,
    restrictions: "Not combinable with other merit-based funding of €30 or more per month.", official_url: "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?detail=10000207", source_url: "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/?detail=10000207", last_verified_at: CHECKED, verified_by: BY, status: "published",
  },
  {
    slug: "nl-scholarship", name: "NL Scholarship (formerly Holland Scholarship)", provider: "Dutch Ministry of Education, Culture and Science and participating Dutch institutions", destination_country: "NL",
    degree_levels: ["bachelor", "master"], fields: [], nationality_eligibility: "Non-EEA nationals applying to a full-time bachelor's or master's at a participating Dutch institution.", open_to_indian_nationals: "yes",
    funding_type: "one_off", funding_details: "€5,000, paid in the first year of study. Not a full-tuition scholarship.", funding_currency: "EUR",
    application_period: "The 2027–2028 application period is open; each participating institution sets its own deadline.", opens_on: null, closes_on: null, language_requirements: null,
    restrictions: "Awarded once. Participating institutions change each year.", official_url: "https://studyinnl.org/finances/nl-scholarship", source_url: "https://studyinnl.org/finances/nl-scholarship", last_verified_at: CHECKED, verified_by: BY, status: "published",
  },
  {
    slug: "government-of-ireland-ies", name: "Government of Ireland International Education Scholarships (GOI-IES)", provider: "Higher Education Authority (HEA), Ireland", destination_country: "IE",
    degree_levels: ["master", "phd"], fields: [], nationality_eligibility: "Applicants whose domicile of origin is outside the EU/EEA, Switzerland and the United Kingdom, with an offer from an eligible Irish institution.", open_to_indian_nationals: "yes",
    funding_type: "stipend", funding_details: "A €10,000 stipend for one year of full-time study at NFQ level 9 or 10. Participating institutions state that a full tuition fee waiver is included.", funding_currency: "EUR",
    application_period: "The HEA has not yet published the 2027 call.", opens_on: null, closes_on: null, language_requirements: null,
    restrictions: "One year only. Around 60 awards a year.", official_url: "https://hea.ie/goi-ies/", source_url: "https://hea.ie/policy/internationalisation/goi-ies/", last_verified_at: CHECKED, verified_by: BY, status: "published",
  },
  {
    slug: "france-excellence-eiffel", name: "France Excellence Eiffel Scholarship Programme", provider: "French Ministry for Europe and Foreign Affairs, managed by Campus France", destination_country: "FR",
    degree_levels: ["master", "phd"], fields: [], nationality_eligibility: "International students; applications are submitted only by French higher education institutions. Dual French citizens are not eligible.", open_to_indian_nationals: "yes",
    funding_type: "stipend", funding_details: "Monthly allowance plus direct services (international travel, insurance, accommodation search). Campus France pages state €1,200 a month at master's level and €2,100 at doctoral level. Tuition is not covered.", funding_currency: "EUR",
    application_period: "Institutions submit applications to Campus France by 6 January 2027. Your institution's own deadline is earlier.", opens_on: null, closes_on: "2027-01-06", language_requirements: null,
    restrictions: "Apply through a French institution, not to Campus France directly. Students already studying in France are not eligible.", official_url: "https://www.campusfrance.org/en/the-france-excellence-eiffel-scholarship-program", source_url: "https://www.philippines.campusfrance.org/node/240", last_verified_at: CHECKED, verified_by: BY, status: "published",
  },
  {
    slug: "charpak-masters", name: "France Excellence Charpak Master Scholarship", provider: "Embassy of France in India / Campus France India", destination_country: "FR",
    degree_levels: ["master"], fields: [], nationality_eligibility: "Indian citizens or OCI card holders, aged 30 or under, studying or graduated at an Indian institution, for a full-time master's in France.", open_to_indian_nationals: "yes",
    funding_type: "stipend", funding_details: "€860 monthly living allowance, visa and Campus France fee waiver, student social security and health insurance, priority access to CROUS residences. Travel is not covered.", funding_currency: "EUR",
    application_period: "The next call has not been published on the Campus France India page.", opens_on: null, closes_on: null, language_requirements: null,
    restrictions: "Not for PhD students or research stays.", official_url: "https://inde.campusfrance.org/node/88", source_url: "https://inde.campusfrance.org/node/88", last_verified_at: CHECKED, verified_by: BY, status: "published",
  },
  {
    slug: "si-scholarship-global-professionals", name: "SI Scholarship for Global Professionals", provider: "Swedish Institute", destination_country: "SE",
    degree_levels: ["master"], fields: [], nationality_eligibility: "Citizens of the countries on the Swedish Institute's list (34 countries for 2027/2028), with work and leadership experience, applying to an eligible master's programme.", open_to_indian_nationals: "check",
    funding_type: "full", funding_details: "Fully funded master's studies, as described by the Swedish Institute. See the official page for the current amounts.", funding_currency: "SEK",
    application_period: "Apply to an eligible programme at universityadmissions.se first, then to the Swedish Institute. See si.se for the 2027/2028 dates.", opens_on: null, closes_on: null, language_requirements: null,
    restrictions: "Only programmes on the Swedish Institute's list qualify. You must be liable to pay tuition fees.", official_url: "https://si.se/en/apply/scholarships/swedish-institute-scholarships-for-global-professionals/", source_url: "https://si.se/en/apply/scholarships/swedish-institute-scholarships-for-global-professionals/", last_verified_at: CHECKED, verified_by: BY, status: "published",
  },
  {
    slug: "danish-government-scholarships", name: "Danish Government Scholarships for non-EU/EEA students", provider: "Danish state, awarded by each Danish university", destination_country: "DK",
    degree_levels: ["master"], fields: [], nationality_eligibility: "Highly qualified full-degree students from outside the EU/EEA and Switzerland who pay tuition fees.", open_to_indian_nationals: "yes",
    funding_type: "tuition_waiver", funding_details: "A full or partial tuition fee waiver, sometimes with a grant towards living costs. The amount and number of awards are set by each university.", funding_currency: "DKK",
    application_period: "Set by each university, usually with the programme application.", opens_on: null, closes_on: null, language_requirements: null,
    restrictions: "Only some programmes offer them; each university decides.", official_url: "https://studyindenmark.dk/study-options/scholarships", source_url: "https://studyindenmark.dk/study-options/scholarships", last_verified_at: CHECKED, verified_by: BY, status: "published",
  },
  {
    slug: "erasmus-mundus-joint-masters", name: "Erasmus Mundus Joint Masters scholarships", provider: "European Union (Erasmus+), awarded by each programme consortium", destination_country: "EU",
    degree_levels: ["master"], fields: [], nationality_eligibility: "Students of any nationality admitted to an Erasmus Mundus Joint Master's; each consortium selects its scholarship holders.", open_to_indian_nationals: "yes",
    funding_type: "full", funding_details: "EU scholarship of €1,400 per month for a maximum of 24 months; consortia also cover participation costs.", funding_currency: "EUR",
    application_period: "Each programme sets its own deadline — see the Erasmus Mundus catalogue.", opens_on: null, closes_on: null, language_requirements: null,
    restrictions: "You cannot hold an Erasmus Mundus scholarship twice.", official_url: "https://erasmus-plus.ec.europa.eu/node/503", source_url: "https://erasmus-plus.ec.europa.eu/node/503", last_verified_at: CHECKED, verified_by: BY, status: "published",
  },
];

/** SQL literal for the seed migration (only ever fed constant, reviewed data from this file). */
export function seedSql(rows: Seed[] = SCHOLARSHIP_SEED): string {
  const lit = (v: string | null) => (v === null ? "null" : `'${v.replace(/'/g, "''")}'`);
  const arr = (a: string[]) => `array[${a.map((x) => lit(x)).join(", ")}]::text[]`;
  const values = rows.map(
    (r) =>
      `  (${[lit(r.slug), lit(r.name), lit(r.provider), lit(r.destination_country), arr(r.degree_levels), r.fields.length ? arr(r.fields) : "'{}'::text[]", lit(r.nationality_eligibility), lit(r.open_to_indian_nationals), lit(r.funding_type), lit(r.funding_details), lit(r.funding_currency), lit(r.application_period), r.opens_on ? `${lit(r.opens_on)}::date` : "null", r.closes_on ? `${lit(r.closes_on)}::date` : "null", lit(r.language_requirements), lit(r.restrictions), lit(r.official_url), lit(r.source_url), `${lit(r.last_verified_at)}::date`, lit(r.verified_by), lit(r.status)].join(", ")})`,
  );
  return `insert into public.free_tool_scholarships (slug, name, provider, destination_country, degree_levels, fields, nationality_eligibility, open_to_indian_nationals, funding_type, funding_details, funding_currency, application_period, opens_on, closes_on, language_requirements, restrictions, official_url, source_url, last_verified_at, verified_by, status)\nvalues\n${values.join(",\n")}\non conflict (slug) do nothing;\n`;
}
