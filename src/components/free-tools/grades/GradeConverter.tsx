"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardCopy, Plus, RotateCcw, Trash2, UserRound } from "lucide-react";
import { ACADEMIC_TOOL_ID, parseAcademicProfile, type AcademicProfile } from "@/lib/free-tools/academic";
import {
  convertAll,
  DESTINATIONS,
  ELIGIBILITY_HANDOFF_KEY,
  EMPTY_GRADE_INPUTS,
  findDestination,
  fromAcademicQualification,
  GRADE_SCHEMA_VERSION,
  GRADE_TOOL_ID,
  GRADING_SYSTEM_LABEL,
  handoffFrom,
  LEVEL_LABEL,
  normalise,
  parseGradeInputs,
  RESULT_STATUS_LABEL,
  resultText,
  SOURCE_COUNTRIES,
  type CustomConversion,
  type GradeInputs,
  type GradingSystem,
} from "@/lib/free-tools/grades";
import { gradeReportModel } from "@/lib/free-tools/grade-report";
import { readLocalDraft, useLocalDraft } from "@/lib/free-tools/local-draft";
import { ChoiceGroup, NumberInput, SelectInput, TextInput } from "../fields";
import { ConfirmDialog, ToastProvider, useToast } from "../feedback";
import { Notice } from "../evidence";
import { ExportButtons } from "../ExportButtons";
import { SaveToStudio, useStudioDraft } from "../SaveToStudio";

const uid = (p: string) => `${p}${Math.random().toString(36).slice(2, 9)}`;
const MAX_DEST = 6;

function today() {
  return new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function GradeConverter() {
  return (
    <ToastProvider>
      <Converter />
    </ToastProvider>
  );
}

function Converter() {
  const toast = useToast();
  const draft = useLocalDraft<GradeInputs>(GRADE_TOOL_ID, EMPTY_GRADE_INPUTS, parseGradeInputs);
  const i = draft.state;
  const set = (patch: Partial<GradeInputs>) => draft.setState((s) => ({ ...s, ...patch }));
  const [confirmReset, setConfirmReset] = useState(false);
  const [profile, setProfile] = useState<AcademicProfile | null>(null);

  useStudioDraft(GRADE_TOOL_ID, (payload) => {
    const parsed = parseGradeInputs(payload);
    if (parsed) draft.replace(parsed);
    return parsed !== null;
  });

  const n = useMemo(() => normalise(i), [i]);
  const results = useMemo(() => convertAll(i), [i]);
  const preparedOn = today();
  const numericSystem = i.system !== "classification";
  const standardBest: Partial<Record<GradingSystem, string>> = { cgpa_10: "10", gpa_4: "4", percentage: "100", sgpa: "10" };

  function readProfile() {
    const p = readLocalDraft(ACADEMIC_TOOL_ID, parseAcademicProfile);
    const quals = p?.qualifications.filter((q) => q.grade.trim()) ?? [];
    if (!p || !quals.length) {
      toast("No Academic Profile with a grade was found on this device. Open the Academic Profile Builder first, or enter your grade here.", "error");
      return;
    }
    setProfile(p);
  }

  function useQualification(id: string) {
    const q = profile?.qualifications.find((x) => x.id === id);
    if (!q) return;
    set(fromAcademicQualification(q, i));
    setProfile(null);
    toast("Copied from your Academic Profile. Your profile is unchanged. Enter your institution's lowest passing grade.");
  }

  function toggleDest(code: string) {
    const has = i.destinations.includes(code);
    if (!has && i.destinations.length >= MAX_DEST) {
      toast(`Compare up to ${MAX_DEST} destinations at a time.`, "error");
      return;
    }
    set({ destinations: has ? i.destinations.filter((d) => d !== code) : [...i.destinations, code] });
  }

  const setCustom = (id: string, patch: Partial<CustomConversion>) => set({ custom: i.custom.map((c) => (c.id === id ? { ...c, ...patch } : c)) });

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(resultText(results));
      toast("Result copied.");
    } catch {
      toast("Your browser did not allow copying. Download the PDF instead.", "error");
    }
  }

  function sendToEligibility(c: (typeof results)[number]) {
    const h = handoffFrom(c, preparedOn);
    if (!h) return;
    try {
      window.localStorage.setItem(ELIGIBILITY_HANDOFF_KEY, JSON.stringify(h));
      toast("Saved for the Eligibility Pre-Check on this device. Open it and choose “Use this estimate”.");
    } catch {
      toast("This browser did not allow saving it.", "error");
    }
  }

  const original = n.ok ? n.grade.original : n.original;

  return (
    <div className="ft-section ft-grid-2">
      <div>
        {draft.restored ? (
          <div style={{ marginBottom: 16 }}>
            <Notice tone="success" title="Welcome back.">
              Your last conversion on this device has been restored.
            </Notice>
          </div>
        ) : null}

        <section className="ft-panel" aria-labelledby="gc-source">
          <div className="ft-panel-head">
            <div>
              <h2 id="gc-source">
                <span className="ft-step-no">1</span>Your qualification
              </h2>
              <p>Enter the grade exactly as on your marksheet, and your institution&rsquo;s own grading scale.</p>
            </div>
            <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={readProfile}>
              <UserRound aria-hidden="true" />
              From my Academic Profile
            </button>
          </div>
          {profile ? (
            <div className="ft-field" style={{ marginBottom: 12 }}>
              <SelectInput
                label="Which qualification?"
                value=""
                placeholder="Choose…"
                onChange={useQualification}
                options={profile.qualifications.filter((q) => q.grade.trim()).map((q) => ({ value: q.id, label: `${q.title || q.level} — ${q.grade}${q.institution ? ` (${q.institution})` : ""}` }))}
                hint="Only the selected qualification is copied into this tool. Your profile is not changed."
              />
            </div>
          ) : null}
          <div className="ft-fields" data-cols="2">
            <SelectInput label="Country where you studied" value={i.country} onChange={(v) => set({ country: v })} options={SOURCE_COUNTRIES.map((c) => ({ value: c.code, label: c.name }))} />
            <TextInput label="Institution or board" optional value={i.institution} onChange={(v) => set({ institution: v })} maxLength={120} />
            <SelectInput label="Qualification level" value={i.level} onChange={(v) => set({ level: v as GradeInputs["level"] })} options={Object.entries(LEVEL_LABEL).map(([value, label]) => ({ value, label }))} />
            {i.country === "IN" && i.level === "secondary" ? (
              <SelectInput
                label="Board"
                value={i.board}
                onChange={(v) => set({ board: v as GradeInputs["board"] })}
                options={[
                  { value: "", label: "Choose…" },
                  { value: "cbse", label: "CBSE" },
                  { value: "other", label: "Another board" },
                ]}
              />
            ) : null}
            <SelectInput label="Grading system" value={i.system} onChange={(v) => set({ system: v as GradingSystem })} options={Object.entries(GRADING_SYSTEM_LABEL).map(([value, label]) => ({ value, label }))} />
          </div>

          {i.system === "classification" ? (
            <div className="ft-fields" style={{ marginTop: 12 }}>
              <TextInput label="Your classification" value={i.classification} onChange={(v) => set({ classification: v })} maxLength={80} placeholder="e.g. First Class with Distinction" hint="A class is not a number on a scale. To convert, enter the CGPA, percentage or marks behind it instead." />
            </div>
          ) : null}

          {numericSystem ? (
            <>
              {i.system !== "sgpa" && i.system !== "letter" ? (
                <div style={{ marginTop: 12 }}>
                  <ChoiceGroup
                    legend="Convert"
                    name="gc-basis"
                    value={i.basis}
                    onChange={(v) => set({ basis: v as GradeInputs["basis"] })}
                    options={[
                      { value: "overall", label: "My overall grade" },
                      { value: "subjects", label: "Subject grades with credits" },
                    ]}
                  />
                </div>
              ) : null}
              <div className="ft-fields" data-cols="3" style={{ marginTop: 12 }}>
                {i.system === "marks" ? (
                  <>
                    <NumberInput label="Marks obtained" value={i.achieved} onChange={(v) => set({ achieved: v })} />
                    <NumberInput label="Maximum marks" value={i.maxMarks} onChange={(v) => set({ maxMarks: v })} />
                    <NumberInput label="Passing marks" value={i.passMarks} onChange={(v) => set({ passMarks: v })} hint="From your marksheet or regulations." />
                  </>
                ) : (
                  <>
                    {i.basis === "overall" && i.system !== "sgpa" && i.system !== "letter" ? <NumberInput label="Your grade" value={i.achieved} onChange={(v) => set({ achieved: v })} hint="Exactly as printed." /> : null}
                    <NumberInput
                      label="Best achievable grade"
                      value={i.best}
                      onChange={(v) => set({ best: v })}
                      hint={standardBest[i.system] ? `Leave empty for ${standardBest[i.system]}.` : "The top of your scale (or the best letter's number)."}
                    />
                    <NumberInput label="Lowest passing grade" value={i.lowestPass} onChange={(v) => set({ lowestPass: v })} hint="From your institution's grading scale. It differs between institutions, so Nextwise never assumes it." />
                  </>
                )}
              </div>
              {i.system === "gpa_other" || i.system === "custom_scale" || i.system === "letter" ? (
                <div style={{ marginTop: 12 }}>
                  <ChoiceGroup
                    legend="On your scale"
                    name="gc-direction"
                    value={i.direction}
                    onChange={(v) => set({ direction: v as GradeInputs["direction"] })}
                    options={[
                      { value: "higher_better", label: "A higher number is better" },
                      { value: "lower_better", label: "A lower number is better (e.g. 1 is best)" },
                    ]}
                  />
                </div>
              ) : null}

              {i.system === "letter" ? (
                <fieldset className="ft-item" style={{ marginTop: 12 }}>
                  <legend className="ft-label">Your institution&rsquo;s letter scale</legend>
                  <p className="ft-hint">Each letter and the number your institution gives it (for example A = 10, B = 8 … or A = 1, B = 2 …).</p>
                  {i.letterScale.map((r) => (
                    <div key={r.id} className="ft-fields" data-cols="3">
                      <TextInput label="Letter" value={r.letter} onChange={(v) => set({ letterScale: i.letterScale.map((x) => (x.id === r.id ? { ...x, letter: v } : x)) })} maxLength={6} />
                      <NumberInput label="Number" value={r.value} onChange={(v) => set({ letterScale: i.letterScale.map((x) => (x.id === r.id ? { ...x, value: v } : x)) })} />
                      <div className="ft-field" style={{ alignSelf: "end" }}>
                        <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => set({ letterScale: i.letterScale.filter((x) => x.id !== r.id) })} aria-label={`Remove letter ${r.letter}`}>
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="ft-actions">
                    <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => set({ letterScale: [...i.letterScale, { id: uid("l"), letter: "", value: "" }] })}>
                      <Plus aria-hidden="true" /> Add letter
                    </button>
                  </div>
                  <TextInput label="The letter you achieved" value={i.letterAchieved} onChange={(v) => set({ letterAchieved: v })} maxLength={6} />
                </fieldset>
              ) : null}

              {i.system === "sgpa" ? (
                <fieldset className="ft-item" style={{ marginTop: 12 }}>
                  <legend className="ft-label">Semesters</legend>
                  <p className="ft-hint">One SGPA is converted as that semester&rsquo;s result. For a cumulative grade, add every semester with its credits — the semesters are combined by credits, never by a plain average.</p>
                  {i.semesters.map((r, k) => (
                    <div key={r.id} className="ft-fields" data-cols="3">
                      <NumberInput label={`Semester ${k + 1} SGPA`} value={r.sgpa} onChange={(v) => set({ semesters: i.semesters.map((x) => (x.id === r.id ? { ...x, sgpa: v } : x)) })} />
                      <NumberInput label="Credits" value={r.credits} onChange={(v) => set({ semesters: i.semesters.map((x) => (x.id === r.id ? { ...x, credits: v } : x)) })} />
                      <div className="ft-field" style={{ alignSelf: "end" }}>
                        <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => set({ semesters: i.semesters.filter((x) => x.id !== r.id) })} aria-label={`Remove semester ${k + 1}`}>
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => set({ semesters: [...i.semesters, { id: uid("s"), label: "", sgpa: "", credits: "" }] })}>
                    <Plus aria-hidden="true" /> Add semester
                  </button>
                </fieldset>
              ) : null}

              {i.basis === "subjects" && i.system !== "sgpa" && i.system !== "letter" ? (
                <fieldset className="ft-item" style={{ marginTop: 12 }}>
                  <legend className="ft-label">Subject grades</legend>
                  <p className="ft-hint">The grades are combined by their credits. Use the same scale for every subject.</p>
                  {i.subjects.map((r) => (
                    <div key={r.id} className="ft-fields" data-cols="3">
                      <TextInput label="Subject" optional value={r.name} onChange={(v) => set({ subjects: i.subjects.map((x) => (x.id === r.id ? { ...x, name: v } : x)) })} maxLength={80} />
                      <NumberInput label="Grade" value={r.grade} onChange={(v) => set({ subjects: i.subjects.map((x) => (x.id === r.id ? { ...x, grade: v } : x)) })} />
                      <NumberInput label="Credits" value={r.credits} onChange={(v) => set({ subjects: i.subjects.map((x) => (x.id === r.id ? { ...x, credits: v } : x)) })} />
                    </div>
                  ))}
                  <div className="ft-actions">
                    <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => set({ subjects: [...i.subjects, { id: uid("u"), name: "", grade: "", credits: "" }] })}>
                      <Plus aria-hidden="true" /> Add subject
                    </button>
                    {i.subjects.length ? (
                      <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => set({ subjects: i.subjects.slice(0, -1) })}>
                        Remove last
                      </button>
                    ) : null}
                  </div>
                </fieldset>
              ) : null}
            </>
          ) : null}
        </section>

        <section className="ft-panel" aria-labelledby="gc-dest">
          <div className="ft-panel-head">
            <div>
              <h2 id="gc-dest">
                <span className="ft-step-no">2</span>Where you want to apply
              </h2>
              <p>Choose up to {MAX_DEST}. A conversion is shown only where a published method exists.</p>
            </div>
          </div>
          <div className="ft-dest-picker" role="group" aria-label="Destinations">
            {DESTINATIONS.map((d) => (
              <label key={d.code}>
                <input type="checkbox" checked={i.destinations.includes(d.code)} onChange={() => toggleDest(d.code)} />
                {d.name}
              </label>
            ))}
          </div>
        </section>

        <details className="ft-panel ft-more">
          <summary>
            <h2>
              <span className="ft-step-no">3</span>A conversion published by your institution
            </h2>
            <span className="ft-small ft-muted">Optional</span>
          </summary>
          <p className="ft-hint" style={{ marginTop: 10 }}>
            If a receiving university (or your own institution, for a CGPA → percentage rule) publishes a formula or table, enter it with its link. It is shown as institution-specific — Nextwise does not check it.
          </p>
          {i.country === "IN" ? (
            <div className="ft-fields" data-cols="3" style={{ marginTop: 8 }}>
              <NumberInput label="Your institution's percentage formula: multiply by" value={i.institutionFormula.a} onChange={(v) => set({ institutionFormula: { ...i.institutionFormula, a: v } })} hint="e.g. 10 for (CGPA − 0.75) × 10" />
              <TextInput label="then add" optional value={i.institutionFormula.b} onChange={(v) => set({ institutionFormula: { ...i.institutionFormula, b: v } })} maxLength={12} hint="e.g. -7.5" />
              <TextInput label="Link to the rule" optional type="url" value={i.institutionFormula.sourceUrl} onChange={(v) => set({ institutionFormula: { ...i.institutionFormula, sourceUrl: v } })} maxLength={300} placeholder="https://" />
            </div>
          ) : null}
          {i.custom.map((c) => (
            <fieldset key={c.id} className="ft-item" style={{ marginTop: 12 }}>
              <legend className="ft-label">{findDestination(c.destination)?.name ?? c.destination} — published conversion</legend>
              <div className="ft-fields" data-cols="2">
                <SelectInput label="Destination" value={c.destination} onChange={(v) => setCustom(c.id, { destination: v })} options={DESTINATIONS.map((d) => ({ value: d.code, label: d.name }))} />
                <TextInput label="Institution" value={c.institution} onChange={(v) => setCustom(c.id, { institution: v })} maxLength={120} />
                <TextInput label="Link to its published rule" type="url" value={c.sourceUrl} onChange={(v) => setCustom(c.id, { sourceUrl: v })} maxLength={300} placeholder="https://" />
                <TextInput label="Target scale" value={c.targetScale} onChange={(v) => setCustom(c.id, { targetScale: v })} maxLength={60} placeholder="e.g. UK degree class, US GPA (4.0)" />
                <SelectInput
                  label="The rule is"
                  value={c.kind}
                  onChange={(v) => setCustom(c.id, { kind: v as CustomConversion["kind"] })}
                  options={[
                    { value: "table", label: "A table (grade from … → equivalent)" },
                    { value: "linear", label: "A formula (a × grade + b)" },
                  ]}
                />
              </div>
              {c.kind === "linear" ? (
                <div className="ft-fields" data-cols="2">
                  <TextInput label="a (multiply by)" value={c.a} onChange={(v) => setCustom(c.id, { a: v })} maxLength={12} />
                  <TextInput label="b (then add)" value={c.b} onChange={(v) => setCustom(c.id, { b: v })} maxLength={12} />
                </div>
              ) : (
                <>
                  {c.table.map((t) => (
                    <div key={t.id} className="ft-fields" data-cols="2">
                      <TextInput label="Your grade from" value={t.from} onChange={(v) => setCustom(c.id, { table: c.table.map((x) => (x.id === t.id ? { ...x, from: v } : x)) })} maxLength={12} />
                      <TextInput label="Equivalent" value={t.to} onChange={(v) => setCustom(c.id, { table: c.table.map((x) => (x.id === t.id ? { ...x, to: v } : x)) })} maxLength={20} />
                    </div>
                  ))}
                  <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => setCustom(c.id, { table: [...c.table, { id: uid("t"), from: "", to: "" }] })}>
                    <Plus aria-hidden="true" /> Add row
                  </button>
                </>
              )}
              <div className="ft-actions">
                <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => set({ custom: i.custom.filter((x) => x.id !== c.id) })}>
                  <Trash2 aria-hidden="true" /> Remove this rule
                </button>
              </div>
            </fieldset>
          ))}
          <div className="ft-actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="ft-btn"
              data-variant="outline"
              data-size="sm"
              onClick={() => set({ custom: [...i.custom, { id: uid("c"), destination: i.destinations[0] ?? "GB", kind: "table", a: "", b: "", table: [{ id: uid("t"), from: "", to: "" }], targetScale: "", institution: "", sourceUrl: "" }] })}
            >
              <Plus aria-hidden="true" /> Add an institution&rsquo;s rule
            </button>
          </div>
        </details>
      </div>

      <aside className="ft-sticky" aria-label="Conversion results">
        <section className="ft-panel" aria-labelledby="gc-result">
          <div className="ft-panel-head">
            <div>
              <h2 id="gc-result">Results</h2>
              <p className="ft-small">Original: {original}</p>
            </div>
          </div>
          {i.destinations.length === 0 ? (
            <Notice tone="info" title="Choose a destination.">
              Pick at least one country above.
            </Notice>
          ) : (
            <div className="ft-stack" aria-live="polite">
              {results.length > 1 ? (
                <div className="ft-table-wrap" role="region" aria-label="Comparison" tabIndex={0}>
                  <table className="ft-table">
                    <thead>
                      <tr>
                        <th scope="col">Destination</th>
                        <th scope="col">Result</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.map((c, k) => (
                        <tr key={k}>
                          <th scope="row">{findDestination(c.destination)?.name}</th>
                          <td>{c.value ?? "—"}</td>
                          <td>{RESULT_STATUS_LABEL[c.status]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {results.map((c, k) => (
                <article key={k} className="ft-result-card" aria-label={`${findDestination(c.destination)?.name}: ${c.methodName}`}>
                  <p className="ft-small ft-muted" style={{ margin: 0 }}>
                    {findDestination(c.destination)?.name} · {c.methodName}
                  </p>
                  {c.value ? (
                    <p className="ft-result-value" style={{ margin: "4px 0" }}>
                      {c.value}
                      {c.exact && c.exact !== c.value ? <span className="ft-small ft-muted"> (unrounded {c.exact})</span> : null}
                    </p>
                  ) : null}
                  {c.targetScale ? <p className="ft-small" style={{ margin: 0 }}>{c.targetScale}</p> : null}
                  <p style={{ margin: "8px 0" }}>
                    <span className="ft-status-pill" data-s={c.status}>
                      {RESULT_STATUS_LABEL[c.status]}
                    </span>
                  </p>
                  {c.needed.length ? (
                    <ul className="ft-small" style={{ paddingLeft: 18 }}>
                      {c.needed.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  ) : null}
                  {c.steps.length ? (
                    <details>
                      <summary className="ft-small" style={{ cursor: "pointer", fontWeight: 600 }}>
                        Conversion steps
                      </summary>
                      <ol className="ft-steps">
                        {c.steps.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ol>
                    </details>
                  ) : null}
                  {c.limitations.length ? (
                    <details>
                      <summary className="ft-small" style={{ cursor: "pointer", fontWeight: 600 }}>
                        Limitations
                      </summary>
                      <ul className="ft-small" style={{ paddingLeft: 18 }}>
                        {c.limitations.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  {c.sources.length ? (
                    <ul className="ft-small" style={{ paddingLeft: 18, marginTop: 8 }}>
                      {c.sources.map((s) => (
                        <li key={s.url}>
                          <a href={s.url} target="_blank" rel="noopener noreferrer">
                            {s.organisation}
                          </a>{" "}
                          — {s.title}. Checked {s.verified}.
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {handoffFrom(c, preparedOn) ? (
                    <div className="ft-actions">
                      <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => sendToEligibility(c)}>
                        Use in the Eligibility Pre-Check
                      </button>
                      <Link className="ft-small" href="/tools/eligibility-precheck">
                        Open the Pre-Check
                      </Link>
                    </div>
                  ) : null}
                </article>
              ))}
              <div className="ft-actions ft-noprint">
                <button type="button" className="ft-btn" data-variant="outline" onClick={copyResult}>
                  <ClipboardCopy aria-hidden="true" /> Copy result
                </button>
                <button type="button" className="ft-btn" data-variant="ghost" onClick={() => setConfirmReset(true)}>
                  <RotateCcw aria-hidden="true" /> Reset
                </button>
              </div>
              <ExportButtons getModel={() => gradeReportModel(results, original, preparedOn)} fileTitle="Grade conversion" formats={["pdf"]} />
              <p className="ft-small ft-muted">Estimates only — not an admission decision. The receiving institution or an official assessment decides. No admission chances are implied.</p>
            </div>
          )}
        </section>
        <section className="ft-panel">
          <SaveToStudio toolId={GRADE_TOOL_ID} getPayload={() => i as unknown as Record<string, unknown>} defaultTitle={`Grade conversion — ${original}`.slice(0, 120)} schemaVersion={GRADE_SCHEMA_VERSION} />
        </section>
      </aside>
      <ConfirmDialog
        open={confirmReset}
        title="Reset the converter?"
        confirmLabel="Reset"
        destructive
        body="This clears your grade and destinations on this device. Your Academic Profile is not affected."
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          draft.replace(EMPTY_GRADE_INPUTS);
          setConfirmReset(false);
          toast("Reset.");
        }}
      />
    </div>
  );
}
