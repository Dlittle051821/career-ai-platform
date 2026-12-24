import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { ToolPage } from "@/components/free-tools/ToolPage";
import { Notice } from "@/components/free-tools/evidence";
import { requireAvailableTool, toolMetadata } from "@/lib/free-tools/route";
import { COUNTRY_NAMES, FUNDING_LABELS, INDIAN_LABELS, STALE_AFTER_DAYS, STATUS_LABELS, filterScholarships, parseFilters } from "@/lib/free-tools/scholarships";
import { loadPublishedScholarships } from "@/lib/free-tools/scholarships-server";

export const metadata = toolMetadata("scholarships");
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const fmt = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const STATUS_CHIP = { open: "open", upcoming: "estimate", closed: "closed", check: "unknown" } as const;

/** Scholarship Explorer (Free Tool 06). Reviewed national and EU programmes; filters run on the server, as a plain GET form. */
export default async function ScholarshipsPage({ searchParams }: Props) {
  const tool = requireAvailableTool("scholarships");
  const f = parseFilters(await searchParams);
  const today = new Date().toISOString().slice(0, 10);
  const load = await loadPublishedScholarships();
  const results = load.ok ? filterScholarships(load.rows, f, today) : [];

  return (
    <ToolPage tool={tool} intro="Government and EU scholarships for studying in Germany, the Netherlands, Ireland, France, Sweden and Denmark — each checked against its official page, with the date we checked it.">
      <div className="ft-section ft-stack">
        <Notice title="Only what the official page says.">
          Amounts and dates are shown only where the programme publishes them. A scholarship is shown as open only while its published closing date has not passed. Always confirm on the official page before you apply. University-specific scholarships are not listed here.
        </Notice>

        <form method="get" action="/tools/scholarships" className="ft-panel" aria-labelledby="sch-filter">
          <h2 id="sch-filter" style={{ fontSize: 18, marginBottom: 12 }}>
            Filter
          </h2>
          <div className="ft-fields" data-cols="3">
            <div className="ft-field">
              <label className="ft-label" htmlFor="sch-country">Destination</label>
              <select id="sch-country" name="country" className="ft-select" defaultValue={f.country}>
                <option value="">All destinations</option>
                {["DE", "NL", "IE", "FR", "SE", "DK"].map((c) => (
                  <option key={c} value={c}>{COUNTRY_NAMES[c]}</option>
                ))}
              </select>
            </div>
            <div className="ft-field">
              <label className="ft-label" htmlFor="sch-degree">Degree</label>
              <select id="sch-degree" name="degree" className="ft-select" defaultValue={f.degree}>
                <option value="">All degrees</option>
                <option value="bachelor">Bachelor&rsquo;s</option>
                <option value="master">Master&rsquo;s</option>
                <option value="phd">PhD</option>
              </select>
            </div>
            <div className="ft-field">
              <label className="ft-label" htmlFor="sch-funding">Funding type</label>
              <select id="sch-funding" name="funding" className="ft-select" defaultValue={f.funding}>
                <option value="">Any</option>
                {Object.entries(FUNDING_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div className="ft-field">
              <label className="ft-label" htmlFor="sch-status">Status</label>
              <select id="sch-status" name="status" className="ft-select" defaultValue={f.status}>
                <option value="">Any</option>
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div className="ft-field">
              <label className="ft-label" htmlFor="sch-field">Field of study <span className="ft-opt">(optional)</span></label>
              <input id="sch-field" name="field" className="ft-input" defaultValue={f.field} maxLength={60} />
            </div>
            <div className="ft-field">
              <label className="ft-label" htmlFor="sch-q">Search <span className="ft-opt">(optional)</span></label>
              <input id="sch-q" name="q" className="ft-input" defaultValue={f.q} maxLength={80} type="search" />
            </div>
          </div>
          <label className="ft-check" style={{ marginTop: 12 }}>
            <input type="checkbox" name="indian" value="1" defaultChecked={f.indian} />
            <span>Hide programmes not open to Indian nationals</span>
          </label>
          <div className="ft-actions" style={{ marginTop: 14 }}>
            <button type="submit" className="ft-btn" data-variant="primary">Show scholarships</button>
            <Link className="ft-btn" data-variant="ghost" href="/tools/scholarships">Clear filters</Link>
          </div>
        </form>

        {!load.ok ? (
          <Notice tone="warning" title={load.reason === "rate_limited" ? "Too many searches in a short time." : "Scholarships could not be loaded."}>
            {load.reason === "rate_limited" ? "Please wait a minute and try again." : "Please try again in a few minutes."}
          </Notice>
        ) : (
          <section aria-labelledby="sch-results">
            <h2 id="sch-results" style={{ fontSize: 18, marginBottom: 12 }} aria-live="polite">
              {results.length} {results.length === 1 ? "scholarship" : "scholarships"}
            </h2>
            {results.length === 0 ? (
              <div className="ft-empty">
                <h3>No scholarships match these filters</h3>
                <p>Try removing a filter.</p>
              </div>
            ) : (
              <ul className="ft-results">
                {results.map((s) => (
                  <li key={s.id} className="ft-result">
                    <div className="ft-result-meta" style={{ marginTop: 0, marginBottom: 6 }}>
                      <span className="ft-chip" data-kind={STATUS_CHIP[s.derived]}>{STATUS_LABELS[s.derived]}</span>
                      <span className="ft-chip" data-kind="input">{COUNTRY_NAMES[s.destination_country] ?? s.destination_country}</span>
                      <span className="ft-chip" data-kind="input">{FUNDING_LABELS[s.funding_type]}</span>
                      <span className="ft-chip" data-kind={s.open_to_indian_nationals === "yes" ? "verified" : s.open_to_indian_nationals === "no" ? "closed" : "unknown"}>{INDIAN_LABELS[s.open_to_indian_nationals]}</span>
                      {s.stale ? <span className="ft-chip" data-kind="stale">Needs re-checking</span> : <span className="ft-chip" data-kind="verified">Checked {fmt(s.last_verified_at)}</span>}
                    </div>
                    <h3>{s.name}</h3>
                    <p className="ft-small ft-muted">{s.provider}</p>
                    <dl>
                      <dt>Funding</dt>
                      <dd>{s.funding_details}</dd>
                      <dt>Who can apply</dt>
                      <dd>{s.nationality_eligibility}</dd>
                      <dt>Degree</dt>
                      <dd>{s.degree_levels.map((d) => ({ bachelor: "Bachelor's", master: "Master's", phd: "PhD" })[d] ?? d).join(", ")}</dd>
                      <dt>Fields</dt>
                      <dd>{s.fields.length ? s.fields.join(", ") : "All fields"}</dd>
                      <dt>Dates</dt>
                      <dd>
                        {s.opens_on ? `Opens ${fmt(s.opens_on)}. ` : ""}
                        {s.closes_on ? `Closes ${fmt(s.closes_on)}. ` : ""}
                        {s.application_period ?? (!s.opens_on && !s.closes_on ? "Not published." : "")}
                      </dd>
                      {s.restrictions ? (
                        <>
                          <dt>Restrictions</dt>
                          <dd>{s.restrictions}</dd>
                        </>
                      ) : null}
                      {s.language_requirements ? (
                        <>
                          <dt>Language</dt>
                          <dd>{s.language_requirements}</dd>
                        </>
                      ) : null}
                      <dt>Currency</dt>
                      <dd>{s.funding_currency ?? "—"}</dd>
                      <dt>Source</dt>
                      <dd>
                        <a href={s.source_url} target="_blank" rel="noopener noreferrer">
                          {new URL(s.source_url).hostname}
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>{" "}
                        · checked {fmt(s.last_verified_at)}
                        {s.stale ? ` — more than ${STALE_AFTER_DAYS} days ago` : ""}
                      </dd>
                    </dl>
                    <div className="ft-actions" style={{ marginTop: 12 }}>
                      <a className="ft-btn" data-variant="outline" data-size="sm" href={s.official_url} target="_blank" rel="noopener noreferrer">
                        Official page
                        <ExternalLink aria-hidden="true" />
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </ToolPage>
  );
}
