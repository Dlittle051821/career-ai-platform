import Link from "next/link";
import type { OccupationProfile } from "@/lib/careers/occupation-profile";

/**
 * NW-GCKB-V1 — the sections of an imported, source-backed occupation profile,
 * in the Career Explorer V5 layout (same ids and order as a curated profile, so
 * the tabs, save, compare and salary research work unchanged). Each block says
 * where its content comes from; a field the sources do not cover is stated as
 * not recorded instead of being filled in.
 */
export function OccupationProfileSections({ p }: { p: OccupationProfile }) {
  const onet = p.sources.find((s) => s.id === "onet");
  return (
    <>
      <section id="what-they-do" className="ce-block" aria-labelledby="what-they-do-h">
        <h2 id="what-they-do-h">What they do</h2>
        <div className="ce-cols">
          <div className="ce-panel">
            <p>{p.description}</p>
            {p.tasks.length > 0 ? (
              <>
                <p className="ce-label" style={{ marginTop: 16 }}>
                  Typical tasks
                </p>
                <ul className="ce-list">
                  {p.tasks.map((t) => (
                    <li key={t.text}>{t.text}</li>
                  ))}
                </ul>
                <p className="ce-note">From the U.S. O*NET profile of a matching occupation; tasks can differ by country and employer.</p>
              </>
            ) : null}
          </div>
          <div className="ce-panel">
            {p.activities.length > 0 ? (
              <>
                <p className="ce-label">Main activities</p>
                <ul className="ce-list">
                  {p.activities.slice(0, 10).map((a) => (
                    <li key={a.label}>{a.label}</li>
                  ))}
                </ul>
                <p className="ce-note">Essential skills of this occupation in ESCO, the European classification.</p>
              </>
            ) : null}
            <p className="ce-label" style={{ marginTop: 16 }}>
              What they deliver
            </p>
            <p className="ce-missing" style={{ marginTop: 4 }}>
              Typical outputs and deliverables are not recorded in the source classifications for this occupation.
            </p>
            {p.altTitles.length > 0 ? (
              <>
                <p className="ce-label" style={{ marginTop: 16 }}>
                  Other titles
                </p>
                <p className="ce-note" style={{ marginTop: 4 }}>
                  {p.altTitles.join(" · ")}
                </p>
              </>
            ) : null}
          </div>
        </div>
      </section>

      <section id="skills" className="ce-block" aria-labelledby="skills-h">
        <h2 id="skills-h">Skills and knowledge</h2>
        <div className="ce-cols">
          <div className="ce-panel">
            <p className="ce-label">Essential knowledge</p>
            {p.knowledge.length > 0 ? (
              <ul className="ce-chipset" style={{ listStyle: "none", padding: 0 }}>
                {p.knowledge.map((k) => (
                  <li key={k.label} className="ce-chip">
                    {k.label}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ce-note">No essential knowledge areas are recorded in ESCO for this occupation.</p>
            )}
            {p.optionalSkills.length > 0 ? (
              <>
                <p className="ce-label" style={{ marginTop: 16 }}>
                  Useful additional skills
                </p>
                <ul className="ce-chipset" style={{ listStyle: "none", padding: 0 }}>
                  {p.optionalSkills.slice(0, 12).map((k) => (
                    <li key={k.label} className="ce-chip">
                      {k.label}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
          <div className="ce-panel">
            <p className="ce-label">Tools and technologies</p>
            {p.technology.length > 0 ? (
              <>
                <ul className="ce-chipset" style={{ listStyle: "none", padding: 0 }}>
                  {p.technology.map((t) => (
                    <li key={t.name} className="ce-chip" title={t.category}>
                      {t.name}
                    </li>
                  ))}
                </ul>
                <p className="ce-note">Frequently listed software for the matching U.S. occupation (O*NET).</p>
              </>
            ) : (
              <p className="ce-note">Specific tools are not recorded in the source classifications for this occupation.</p>
            )}
          </div>
        </div>
      </section>

      <section id="education" className="ce-block" aria-labelledby="education-h">
        <h2 id="education-h">Education pathway</h2>
        <div className="ce-cols">
          <div className="ce-panel">
            {p.education ? (
              <>
                <p className="ce-label">Typical skill level</p>
                <p>{p.education.text}</p>
                <p className="ce-note">
                  ISCO-08 skill level {p.education.iscoSkillLevel} of 4 (International Labour Organization). This is the usual level for the occupation group, not an entry requirement. Many
                  occupations can also be entered through vocational education, apprenticeships or experience.
                </p>
                {p.education.onetJobZone ? (
                  <>
                    <p className="ce-label" style={{ marginTop: 16 }}>
                      Preparation in the United States
                    </p>
                    <p>{p.education.onetJobZone.name}</p>
                    <p className="ce-note">{p.education.onetJobZone.education}</p>
                  </>
                ) : null}
              </>
            ) : (
              <p className="ce-missing">The usual education level is not recorded for this occupation.</p>
            )}
          </div>
          <div className="ce-panel">
            <p className="ce-label">Mandatory qualifications and licences</p>
            {p.regulated === "regulated" ? (
              <p>
                This occupation is regulated in at least one EU or EEA country: a specific qualification or registration may be required there. Check the{" "}
                <a href="https://ec.europa.eu/growth/tools-databases/regprof/" target="_blank" rel="noopener noreferrer">
                  EU Regulated Professions Database
                </a>{" "}
                and the authority in the country where you want to work.
              </p>
            ) : (
              <p>
                No mandatory qualification is recorded in the source classifications. Requirements still differ by country and employer — check with the professional body or authority
                where you want to work.
              </p>
            )}
            <p className="ce-note" style={{ marginTop: 12 }}>
              Find study options on <Link href="/courses">official course portals</Link>.
            </p>
          </div>
        </div>
      </section>

      <section id="progression" className="ce-block" aria-labelledby="progression-h">
        <h2 id="progression-h">Career progression</h2>
        <div className="ce-cols">
          <div className="ce-panel">
            {p.parent || p.related.some((r) => r.reason === "specialisation") ? (
              <>
                <p className="ce-label">Within the classification</p>
                <ul className="ce-list">
                  {p.parent ? (
                    <li>
                      A specialisation of{" "}
                      {p.parent.slug ? <Link href={`/careers/${p.parent.slug}`}>{p.parent.title.toLowerCase()}</Link> : p.parent.title.toLowerCase()}.
                    </li>
                  ) : null}
                  {p.related
                    .filter((r) => r.reason === "specialisation")
                    .map((r) => (
                      <li key={r.key}>Specialisation: {r.slug ? <Link href={`/careers/${r.slug}`}>{r.title}</Link> : r.title}</li>
                    ))}
                </ul>
              </>
            ) : null}
          </div>
          <p className="ce-missing">
            A progression path is not recorded in the source classifications. Routes and titles vary by employer and country, so Nextwise does not show a guessed ladder.
          </p>
        </div>
      </section>
    </>
  );
}

/** Sources and classification codes, with the attribution the licences ask for. */
export function OccupationSources({ p }: { p: OccupationProfile }) {
  return (
    <section id="sources" className="ce-block" aria-labelledby="sources-h">
      <h2 id="sources-h">Sources and classifications</h2>
      <div className="ce-panel">
        <ul className="ce-list">
          {p.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.title}
              </a>
              {s.licence ? <span className="ce-note"> — {s.licence}</span> : null}
            </li>
          ))}
        </ul>
        <p className="ce-note" style={{ marginTop: 10 }}>
          {p.isco ? `ISCO-08 unit group ${p.isco.code}. ` : ""}
          {p.escoCode ? `ESCO code ${p.escoCode}. ` : ""}Data checked {p.verified}. Contains information from ESCO v1.2.1, © European Union, reused under Commission Decision 2011/833/EU.
          {p.sources.some((s) => s.id === "onet") ? " Includes information from the O*NET 31.1 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA), used under the CC BY 4.0 license; O*NET® is a trademark of USDOL/ETA. Nextwise has edited the presentation." : ""}
        </p>
      </div>
    </section>
  );
}
