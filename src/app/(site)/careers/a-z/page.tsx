import type { Metadata } from "next";
import Link from "next/link";
import { publicPageMetadata } from "@/config/seo";
import { getItemListJsonLd, toSafeJsonLdString } from "@/lib/seo/structured-data";
import { getCareerOptionsForComparison } from "@/lib/supabase/careers";
import "@/styles/career-explorer.css";

export const metadata: Metadata = publicPageMetadata(
  "/careers/a-z",
  "All Careers A to Z",
  "An A to Z list of every career profile on Nextwise. Open any career to read about the work, the skills it needs and the education routes into it.",
);

/**
 * SEO & GEO V1 — every career profile as a plain link, in alphabetical order.
 *
 * The Career Explorer catalogue shows 24 careers a page and filters the rest
 * through search. This page is the direct route to all of them, for visitors
 * who want the whole list and for search engines, which follow links and do
 * not use filters. It reuses the Career Explorer's existing page frame and
 * text styles and adds none of its own. Public and free, like the catalogue;
 * nothing here is personalised.
 *
 * The list is the same query the public compare picker uses
 * (getCareerOptionsForComparison): every career anonymous visitors may read.
 */
export default async function CareersAtoZPage() {
  const careers = await getCareerOptionsForComparison();

  const groups = new Map<string, typeof careers>();
  for (const career of careers) {
    const first = career.title.trim().charAt(0).toUpperCase();
    const letter = /[A-Z]/.test(first) ? first : "#";
    groups.set(letter, [...(groups.get(letter) ?? []), career]);
  }
  const letters = [...groups.keys()].sort();

  return (
    <div className="ce">
      {careers.length > 0 ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: toSafeJsonLdString(
              getItemListJsonLd(
                "All careers A to Z",
                careers.map((career) => ({ name: career.title, path: `/careers/${career.slug}` })),
              ),
            ),
          }}
        />
      ) : null}
      <section className="ce-section" aria-labelledby="careers-az-title">
        <div className="ce-wrap">
          <nav aria-label="Breadcrumb">
            <ol className="ce-crumbs">
              <li>
                <Link href="/careers">Career Explorer</Link>
              </li>
              <li aria-current="page">All careers A to Z</li>
            </ol>
          </nav>
          <div className="ce-cat-head">
            <div>
              <h1 id="careers-az-title">All careers A to Z</h1>
              <p className="ce-cat-sub">
                <b>
                  {careers.length} career{careers.length === 1 ? "" : "s"}
                </b>{" "}
                in alphabetical order. Each one opens a free career profile.
              </p>
            </div>
          </div>

          {careers.length === 0 ? (
            <p className="ce-guidance" role="status">
              We couldn&apos;t load the career list right now. Please try again in a moment, or <Link href="/careers">browse the Career Explorer</Link>.
            </p>
          ) : (
            letters.map((letter) => (
              <section key={letter} aria-labelledby={`careers-az-${letter}`} style={{ marginTop: 28 }}>
                <h2 id={`careers-az-${letter}`} style={{ fontSize: 20, fontWeight: 600 }}>
                  {letter}
                </h2>
                <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "grid", gap: "8px 24px", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
                  {(groups.get(letter) ?? []).map((career) => (
                    <li key={career.slug}>
                      <Link href={`/careers/${career.slug}`} style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>
                        {career.title}
                      </Link>
                      {career.familyName ? <span className="ce-note"> · {career.familyName}</span> : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}

          <p className="ce-guidance">
            Career profiles here are general information for exploring. To search, filter, save and compare careers, use the{" "}
            <Link href="/careers">Career Explorer</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
