import { Fragment } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { ToolPage } from "@/components/free-tools/ToolPage";
import { CareerPicker } from "@/components/free-tools/career/CareerPicker";
import { RealityExport } from "@/components/free-tools/career/RealityExport";
import { Notice } from "@/components/free-tools/evidence";
import { MAX_REALITY_CAREERS, NEXT_STEPS, NOT_RECORDED, OFFICIAL_EARNINGS_CHECKED_ON, OFFICIAL_EARNINGS_SOURCES, OPEN_QUESTIONS, parseSelection, toRealityView, type RealityView } from "@/lib/free-tools/career-reality";
import { requireAvailableTool, toolMetadata } from "@/lib/free-tools/route";
import { getCareerBySlug, getCareerOptionsForComparison, getRelatedCareers } from "@/lib/supabase/careers";
import { createClient } from "@/lib/supabase/server";

export const metadata = toolMetadata("career-reality-check");

type Props = { searchParams: Promise<{ careers?: string | string[] }> };

async function loadViews(slugs: string[]): Promise<{ views: RealityView[]; failed: boolean }> {
  if (!slugs.length) return { views: [], failed: false };
  const supabase = await createClient();
  const [details, dates] = await Promise.all([Promise.all(slugs.map((s) => getCareerBySlug(s))), supabase.from("careers").select("slug, updated_at").in("slug", slugs)]);
  const updated = new Map((dates.data ?? []).map((r) => [r.slug, r.updated_at]));
  const views: RealityView[] = [];
  for (const d of details) {
    if (!d) continue;
    const related = await getRelatedCareers(d.id, 4);
    views.push(toRealityView(d, related, updated.get(d.slug) ?? null));
  }
  return { views, failed: views.length < slugs.length };
}

/** Career Reality Check (Free Tool 08). Reads the public, approved career directory; no salary figures of its own. */
export default async function CareerRealityCheckPage({ searchParams }: Props) {
  const tool = requireAvailableTool("career-reality-check");
  const params = await searchParams;
  const options = await getCareerOptionsForComparison();
  const selected = parseSelection(params.careers, new Set(options.map((o) => o.slug)));
  const { views, failed } = await loadViews(selected);

  return (
    <ToolPage tool={tool} intro="See what a career involves day to day — responsibilities, environment, skills and pathways — and compare up to three side by side, with honest notes on what our directory cannot tell you.">
      <div className="ft-section ft-stack">
        {options.length === 0 ? (
          <Notice tone="warning" title="The career directory is not available right now.">
            Please try again in a few minutes.
          </Notice>
        ) : (
          <CareerPicker options={options} selected={selected} />
        )}
        {failed ? (
          <Notice tone="warning" title="Some careers could not be loaded.">
            Try choosing them again.
          </Notice>
        ) : null}

        {views.length === 0 ? (
          <div className="ft-empty">
            <h3>Choose a career to begin</h3>
            <p>Not sure where to start? Browse the <Link href="/careers">Career Explorer</Link>.</p>
          </div>
        ) : (
          <>
            <div className="ft-reality" data-count={views.length}>
              {views.map((v) => (
                <article key={v.slug} className="ft-panel" aria-labelledby={`cr-${v.slug}`}>
                  <p className="ft-small ft-muted">{v.family}</p>
                  <h2 id={`cr-${v.slug}`} style={{ fontSize: 22, marginTop: 2 }}>
                    {v.title}
                  </h2>
                  <p style={{ marginTop: 8 }}>{v.summary}</p>
                  <div className="ft-result" style={{ border: 0, padding: 0, marginTop: 8 }}>
                    <dl>
                      <dt>What you do</dt>
                      <dd>{v.responsibilities}</dd>
                      <dt>Where you work</dt>
                      <dd>{v.environment}</dd>
                      <dt>Typical entry level</dt>
                      <dd>{v.entryLevel}</dd>
                      {v.outlook ? (
                        <>
                          <dt>Outlook</dt>
                          <dd>
                            {v.outlook} <span className="ft-chip" data-kind="estimate">Nextwise summary</span>
                          </dd>
                        </>
                      ) : null}
                      <dt>Education pathways</dt>
                      <dd>
                        {v.education.length ? (
                          <ul style={{ margin: 0, paddingLeft: 18 }}>
                            {v.education.map((e) => (
                              <li key={e.label}>
                                {e.label} <span className="ft-muted">· {e.relevance}</span>
                                {e.notes ? <span className="ft-muted"> — {e.notes}</span> : null}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="ft-chip" data-kind="unknown">Not recorded</span>
                        )}
                      </dd>
                      <dt>Key skills</dt>
                      <dd>{v.skills.length ? v.skills.map((s) => `${s.label} (${s.level})`).join(", ") : <span className="ft-chip" data-kind="unknown">Not recorded</span>}</dd>
                      {v.subjects.length ? (
                        <>
                          <dt>Helpful subjects</dt>
                          <dd>{v.subjects.join(", ")}</dd>
                        </>
                      ) : null}
                      {v.industries.length ? (
                        <>
                          <dt>Industries</dt>
                          <dd>{v.industries.join(", ")}</dd>
                        </>
                      ) : null}
                      {NOT_RECORDED.map((t) => (
                        <Fragment key={t}>
                          <dt>{t}</dt>
                          <dd>
                            <span className="ft-chip" data-kind="unknown">
                              Not recorded
                            </span>
                          </dd>
                        </Fragment>
                      ))}
                      <dt>Salary</dt>
                      <dd>
                        <span className="ft-chip" data-kind="unknown">No Nextwise figure</span> See the official statistics below.
                      </dd>
                      <dt>Source</dt>
                      <dd>
                        Nextwise career directory · {v.reviewStatus}
                        {v.updatedOn ? ` · updated ${v.updatedOn}` : ""}
                      </dd>
                    </dl>
                  </div>
                  <div className="ft-actions" style={{ marginTop: 12 }}>
                    <Link className="ft-btn" data-variant="outline" data-size="sm" href={`/careers/${v.slug}`}>
                      Full profile in Career Explorer
                    </Link>
                  </div>
                  {v.related.length ? (
                    <p className="ft-small" style={{ marginTop: 10 }}>
                      Related:{" "}
                      {v.related.map((r, i) => (
                        <span key={r.slug}>
                          {i ? ", " : ""}
                          <Link href={`/tools/career-reality-check?careers=${encodeURIComponent([...selected.filter((s) => s !== r.slug), r.slug].slice(-MAX_REALITY_CAREERS).join(","))}`}>{r.title}</Link>
                        </span>
                      ))}
                    </p>
                  ) : null}
                </article>
              ))}
            </div>

            <section className="ft-panel" aria-labelledby="cr-salary">
              <h2 id="cr-salary" style={{ fontSize: 20 }}>
                Salary: read it at the official source
              </h2>
              <p className="ft-small ft-muted" style={{ margin: "6px 0 12px" }}>
                Nextwise does not publish salary figures. These national statistics offices publish earnings data with their own year, definitions and coverage. Links checked {OFFICIAL_EARNINGS_CHECKED_ON}.
              </p>
              <ul className="ft-sources">
                {OFFICIAL_EARNINGS_SOURCES.map((s) => (
                  <li key={s.country}>
                    <strong>{s.country}</strong> —{" "}
                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                      {s.publisher}: {s.label}
                      <ExternalLink aria-hidden="true" style={{ width: 13, height: 13, marginLeft: 4, verticalAlign: "-2px" }} />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>{" "}
                    <span className="ft-muted">· {s.covers}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="ft-panel" aria-labelledby="cr-next">
              <h2 id="cr-next" style={{ fontSize: 20 }}>
                Next steps
              </h2>
              <ol style={{ margin: "8px 0 0", paddingLeft: 20 }}>
                {NEXT_STEPS.map((n) => (
                  <li key={n.href} style={{ marginTop: 4 }}>
                    <Link href={n.href}>{n.label}</Link>
                  </li>
                ))}
              </ol>
            </section>

            <section className="ft-panel" aria-labelledby="cr-unknown">
              <h2 id="cr-unknown" style={{ fontSize: 20 }}>
                What this check cannot tell you
              </h2>
              <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                {OPEN_QUESTIONS.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
              <div style={{ marginTop: 14 }}>
                <RealityExport views={views} />
              </div>
            </section>
          </>
        )}
      </div>
    </ToolPage>
  );
}
