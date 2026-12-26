"use client";

import { useMemo, useState } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import {
  ACADEMIC_TOOL_ID,
  academicModel,
  completeness,
  DOCUMENT_LABELS,
  emptyProfile,
  fromNextwiseEducation,
  LEVEL_LABELS,
  newAchievement,
  newSkill,
  newSubject,
  newExperience,
  newQualification,
  newTest,
  overallPercent,
  parseAcademicProfile,
  SCALE_LABELS,
  TEST_LABELS,
  validateProfile,
  type AcademicProfile,
  type DocumentHeld,
  type GradeScale,
  type Qualification,
  type QualificationLevel,
  type TestKind,
  type TestRecord,
} from "@/lib/free-tools/academic";
import { useLocalDraft } from "@/lib/free-tools/local-draft";
import { useAuthUser } from "@/lib/supabase/use-auth-user";
import { useLaunchMode } from "@/components/launch/LaunchModeContext";
import { readMyNextwiseEducation } from "@/app/(site)/tools/actions";
import { CheckboxField, SelectInput, TextArea, TextInput } from "../fields";
import { ConfirmDialog, ToastProvider, useToast } from "../feedback";
import { Notice } from "../evidence";
import { DocumentPreview } from "../DocumentPreview";
import { ExportButtons } from "../ExportButtons";
import { SaveToStudio, useStudioDraft } from "../SaveToStudio";

const levelOptions = (Object.keys(LEVEL_LABELS) as QualificationLevel[]).map((v) => ({ value: v, label: LEVEL_LABELS[v] }));
const scaleOptions = (Object.keys(SCALE_LABELS) as GradeScale[]).map((v) => ({ value: v, label: SCALE_LABELS[v] }));
const testOptions = (Object.keys(TEST_LABELS) as TestKind[]).map((v) => ({ value: v, label: TEST_LABELS[v] }));
const today = () => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date());

export function AcademicProfileBuilder() {
  return (
    <ToastProvider>
      <Builder />
    </ToastProvider>
  );
}

type Pending = { kind: "remove"; list: "qualifications" | "tests" | "experience" | "achievements"; id: string } | { kind: "reset" } | null;

function Builder() {
  const toast = useToast();
  const draft = useLocalDraft<AcademicProfile>(ACADEMIC_TOOL_ID, emptyProfile(), parseAcademicProfile);
  const p = draft.state;
  const set = (patch: Partial<AcademicProfile>) => draft.setState((x) => ({ ...x, ...patch }));
  const [pending, setPending] = useState<Pending>(null);
  const [imported, setImported] = useState<Qualification[] | null>(null);
  const [importing, setImporting] = useState(false);
  const { user } = useAuthUser();
  const mode = useLaunchMode();

  useStudioDraft(ACADEMIC_TOOL_ID, (payload) => {
    const parsed = parseAcademicProfile(payload);
    if (parsed) draft.replace(parsed);
    return parsed !== null;
  });

  const issues = useMemo(() => validateProfile(p), [p]);
  const err = (f: string) => issues.find((i) => i.field === f)?.message ?? null;
  const sections = useMemo(() => completeness(p), [p]);
  const percent = overallPercent(sections);
  const model = useMemo(() => academicModel(p, today()), [p]);

  const setQ = (id: string, patch: Partial<Qualification>) => set({ qualifications: p.qualifications.map((q) => (q.id === id ? { ...q, ...patch } : q)) });
  const setT = (id: string, patch: Partial<TestRecord>) => set({ tests: p.tests.map((t) => (t.id === id ? { ...t, ...patch } : t)) });

  async function loadFromNextwise() {
    setImporting(true);
    const res = await readMyNextwiseEducation();
    setImporting(false);
    if (!res.ok) return toast(res.message, "error");
    if (!res.value.length) return toast("Your Nextwise profile has no education records yet.");
    setImported(fromNextwiseEducation(res.value));
  }

  return (
    <div className="ft-section ft-grid-2">
      <div className="ft-stack">
        <section className="ft-panel" aria-labelledby="ap-about">
          <div className="ft-panel-head">
            <div>
              <h2 id="ap-about">
                <span className="ft-step-no">1</span>About you
              </h2>
              <p>Only what you need for applications. Everything stays on this device unless you save it to your Studio.</p>
            </div>
          </div>
          <div className="ft-fields" data-cols="3">
            <TextInput label="Full name (as in passport)" value={p.fullName} onChange={(v) => set({ fullName: v })} maxLength={120} autoComplete="name" />
            <SelectInput
              label="You want to study"
              value={p.targetLevel}
              onChange={(v) => set({ targetLevel: v as AcademicProfile["targetLevel"] })}
              options={[
                { value: "", label: "Choose…" },
                { value: "bachelors", label: "Bachelor's" },
                { value: "masters", label: "Master's" },
                { value: "phd", label: "PhD" },
              ]}
            />
            <TextInput label="Field you want to study" value={p.targetField} onChange={(v) => set({ targetField: v })} maxLength={160} placeholder="e.g. Data Science" />
          </div>
        </section>

        <section className="ft-panel" aria-labelledby="ap-quals">
          <div className="ft-panel-head">
            <div>
              <h2 id="ap-quals">
                <span className="ft-step-no">2</span>Qualifications
              </h2>
              <p>Enter each grade exactly as it is printed on your marksheet or transcript.</p>
            </div>
          </div>
          <Notice title="No grade conversion.">
            Nextwise keeps your grade on its original scale. It does not convert a CGPA or percentage into a German grade, ECTS grade or GPA — each university does that with its own rules, and its result is the one that counts.
          </Notice>
          {user && mode !== "public-marketing" ? (
            <div className="ft-actions" style={{ marginTop: 12 }}>
              <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={loadFromNextwise} disabled={importing} aria-busy={importing}>
                <Download aria-hidden="true" />
                {importing ? "Reading your profile…" : "Bring in my Nextwise education details"}
              </button>
            </div>
          ) : null}
          {imported ? (
            <div className="ft-item" style={{ marginTop: 12 }} role="region" aria-label="Details from your Nextwise profile">
              <p className="ft-small">
                Found {imported.length} {imported.length === 1 ? "record" : "records"} in your Nextwise profile. Adding them copies them into this tool — your Nextwise profile is not changed.
              </p>
              <ul className="ft-sources">
                {imported.map((q) => (
                  <li key={q.id}>
                    {LEVEL_LABELS[q.level]}
                    {q.title ? ` — ${q.title}` : ""}
                    {q.institution ? `, ${q.institution}` : ""}
                    {q.grade ? ` · ${q.grade} (${SCALE_LABELS[q.scale]})` : ""}
                  </li>
                ))}
              </ul>
              <div className="ft-actions">
                <button
                  type="button"
                  className="ft-btn"
                  data-variant="primary"
                  data-size="sm"
                  onClick={() => {
                    set({ qualifications: [...p.qualifications.filter((q) => q.institution.trim() || q.grade.trim() || q.title.trim()), ...imported] });
                    setImported(null);
                    toast("Added. Check each grade against your marksheet.");
                  }}
                >
                  Add these
                </button>
                <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => setImported(null)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : null}
          {p.qualifications.map((q, i) => (
            <fieldset key={q.id} className="ft-item" style={{ marginTop: 12 }}>
              <legend className="sr-only">Qualification {i + 1}</legend>
              <div className="ft-item-head">
                <strong>{q.title || LEVEL_LABELS[q.level]}</strong>
                <button type="button" className="ft-icon-btn" onClick={() => setPending({ kind: "remove", list: "qualifications", id: q.id })} aria-label={`Remove ${q.title || LEVEL_LABELS[q.level]}`}>
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
              <div className="ft-fields" data-cols="2">
                <SelectInput label="Level" value={q.level} onChange={(v) => setQ(q.id, { level: v as QualificationLevel })} options={levelOptions} />
                <TextInput label="Degree or certificate name" optional={q.level === "class_10" || q.level === "class_12"} value={q.title} onChange={(v) => setQ(q.id, { title: v })} maxLength={200} placeholder="e.g. B.Tech Mechanical Engineering" />
                <TextInput label="School, college or university" value={q.institution} onChange={(v) => setQ(q.id, { institution: v })} maxLength={200} />
                <TextInput label="Board or awarding university" optional value={q.awardingBody} onChange={(v) => setQ(q.id, { awardingBody: v })} maxLength={200} placeholder="e.g. CBSE, Savitribai Phule Pune University" />
                <TextInput label="Country" optional value={q.country} onChange={(v) => setQ(q.id, { country: v })} maxLength={80} />
                <SelectInput
                  label="Status"
                  value={q.status}
                  onChange={(v) => setQ(q.id, { status: v as Qualification["status"] })}
                  options={[
                    { value: "completed", label: "Completed" },
                    { value: "ongoing", label: "In progress" },
                    { value: "expected", label: "Starting later" },
                  ]}
                />
                <TextInput label="From" optional value={q.start} onChange={(v) => setQ(q.id, { start: v })} error={err(`${q.id}.start`)} placeholder="2021 or 2021-08" maxLength={10} />
                <TextInput label={q.status === "completed" ? "Completed" : "Expected to finish"} optional value={q.end} onChange={(v) => setQ(q.id, { end: v })} error={err(`${q.id}.end`)} placeholder="2025 or 2025-06" maxLength={10} />
                <SelectInput label="Grading scale" value={q.scale} onChange={(v) => setQ(q.id, { scale: v as GradeScale })} options={scaleOptions} />
                {q.scale === "cgpa_other" ? <TextInput label="Maximum of the scale" value={q.scaleMax} onChange={(v) => setQ(q.id, { scaleMax: v })} error={err(`${q.id}.scaleMax`)} maxLength={10} placeholder="e.g. 7" /> : null}
                <TextInput label={q.status === "completed" ? "Grade as awarded" : "Grade so far"} optional value={q.grade} onChange={(v) => setQ(q.id, { grade: v })} error={err(`${q.id}.grade`)} maxLength={60} hint="As printed — no rounding." />
                <TextInput label="Classification or division" optional value={q.gradeNote} onChange={(v) => setQ(q.id, { gradeNote: v })} maxLength={200} placeholder="e.g. First Class with Distinction" />
                {q.level !== "class_10" && q.level !== "class_12" ? <TextInput label="Backlogs" optional value={q.backlogs} onChange={(v) => setQ(q.id, { backlogs: v })} error={err(`${q.id}.backlogs`)} maxLength={5} inputMode="numeric" /> : null}
                <TextInput label="Medium of instruction" optional value={q.medium} onChange={(v) => setQ(q.id, { medium: v })} maxLength={80} placeholder="e.g. English" />
              </div>
              <details style={{ marginTop: 12 }} open={q.subjects.length > 0}>
                <summary className="ft-label" style={{ cursor: "pointer" }}>
                  Subject results ({q.subjects.length}) <span className="ft-opt">(optional)</span>
                </summary>
                <p className="ft-small ft-muted" style={{ margin: "6px 0 8px" }}>
                  Add subjects a programme may ask about (e.g. Mathematics). Enter each result exactly as printed.
                </p>
                {q.subjects.map((x) => (
                  <div key={x.id} className="ft-fields" data-cols="3" style={{ alignItems: "end", marginBottom: 8 }}>
                    <TextInput label="Subject" value={x.name} onChange={(v) => setQ(q.id, { subjects: q.subjects.map((y) => (y.id === x.id ? { ...y, name: v } : y)) })} maxLength={120} />
                    <TextInput label="Result" value={x.result} onChange={(v) => setQ(q.id, { subjects: q.subjects.map((y) => (y.id === x.id ? { ...y, result: v } : y)) })} maxLength={20} placeholder="e.g. 91 or A1" />
                    <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                      <div style={{ flex: 1 }}>
                        <TextInput label="Out of" optional value={x.outOf} onChange={(v) => setQ(q.id, { subjects: q.subjects.map((y) => (y.id === x.id ? { ...y, outOf: v } : y)) })} maxLength={10} placeholder="100" />
                      </div>
                      <button type="button" className="ft-icon-btn" aria-label={`Remove ${x.name || "subject"}`} onClick={() => setQ(q.id, { subjects: q.subjects.filter((y) => y.id !== x.id) })}>
                        <Trash2 aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
                <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => setQ(q.id, { subjects: [...q.subjects, newSubject()] })}>
                  <Plus aria-hidden="true" />
                  Add subject
                </button>
              </details>
            </fieldset>
          ))}
          <div className="ft-actions" style={{ marginTop: 12 }}>
            <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => set({ qualifications: [...p.qualifications, newQualification("other")] })}>
              <Plus aria-hidden="true" />
              Add qualification
            </button>
          </div>
        </section>

        <section className="ft-panel" aria-labelledby="ap-tests">
          <div className="ft-panel-head">
            <div>
              <h2 id="ap-tests">
                <span className="ft-step-no">3</span>Language and aptitude tests
              </h2>
              <p>Add tests you have taken, booked or are planning. Scores are checked only against each test&rsquo;s published range.</p>
            </div>
          </div>
          {p.tests.map((t, i) => (
            <fieldset key={t.id} className="ft-item" style={{ marginTop: 12 }}>
              <legend className="sr-only">Test {i + 1}</legend>
              <div className="ft-item-head">
                <strong>{t.kind === "other" ? t.name || "Other test" : TEST_LABELS[t.kind]}</strong>
                <button type="button" className="ft-icon-btn" onClick={() => setPending({ kind: "remove", list: "tests", id: t.id })} aria-label="Remove test">
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
              <div className="ft-fields" data-cols="2">
                <SelectInput label="Test" value={t.kind} onChange={(v) => setT(t.id, { kind: v as TestKind })} options={testOptions} />
                {t.kind === "other" ? <TextInput label="Test name" value={t.name} onChange={(v) => setT(t.id, { name: v })} maxLength={120} /> : null}
                <SelectInput
                  label="Status"
                  value={t.status}
                  onChange={(v) => setT(t.id, { status: v as TestRecord["status"] })}
                  options={[
                    { value: "taken", label: "Taken" },
                    { value: "booked", label: "Booked" },
                    { value: "planned", label: "Planned" },
                  ]}
                />
                <TextInput label={t.status === "taken" ? "Test date" : "Planned date"} optional value={t.date} onChange={(v) => setT(t.id, { date: v })} error={err(`${t.id}.date`)} placeholder="2026-03-14" maxLength={10} />
                {t.status === "taken" ? (
                  <>
                    <TextInput label="Overall score" value={t.overall} onChange={(v) => setT(t.id, { overall: v })} error={err(`${t.id}.overall`)} maxLength={20} />
                    <TextInput label="Section scores" optional value={t.parts} onChange={(v) => setT(t.id, { parts: v })} maxLength={200} placeholder="e.g. L 8.0, R 7.5, W 7.0, S 7.0" />
                  </>
                ) : null}
              </div>
            </fieldset>
          ))}
          <div className="ft-actions" style={{ marginTop: 12 }}>
            <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => set({ tests: [...p.tests, newTest()] })}>
              <Plus aria-hidden="true" />
              Add test
            </button>
          </div>
        </section>

        <section className="ft-panel" aria-labelledby="ap-exp">
          <div className="ft-panel-head">
            <div>
              <h2 id="ap-exp">
                <span className="ft-step-no">4</span>Experience, achievements and skills
              </h2>
              <p>Optional. Internships, research, work, awards, publications.</p>
            </div>
          </div>
          {p.experience.map((e) => (
            <div key={e.id} className="ft-item" style={{ marginTop: 12 }}>
              <div className="ft-item-head">
                <strong>{e.role || "Experience"}</strong>
                <button type="button" className="ft-icon-btn" onClick={() => setPending({ kind: "remove", list: "experience", id: e.id })} aria-label="Remove experience">
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
              <div className="ft-fields" data-cols="2">
                <TextInput label="Role" value={e.role} onChange={(v) => set({ experience: p.experience.map((x) => (x.id === e.id ? { ...x, role: v } : x)) })} maxLength={200} />
                <TextInput label="Organisation" optional value={e.organisation} onChange={(v) => set({ experience: p.experience.map((x) => (x.id === e.id ? { ...x, organisation: v } : x)) })} maxLength={200} />
                <TextInput label="From" optional value={e.start} onChange={(v) => set({ experience: p.experience.map((x) => (x.id === e.id ? { ...x, start: v } : x)) })} maxLength={10} placeholder="2024-06" />
                <TextInput label="To" optional value={e.end} onChange={(v) => set({ experience: p.experience.map((x) => (x.id === e.id ? { ...x, end: v } : x)) })} maxLength={10} placeholder="2024-08" />
                <TextArea span="all" label="What you did" optional value={e.summary} onChange={(v) => set({ experience: p.experience.map((x) => (x.id === e.id ? { ...x, summary: v } : x)) })} rows={3} maxLength={2000} />
              </div>
            </div>
          ))}
          {p.achievements.map((a) => (
            <div key={a.id} className="ft-item" style={{ marginTop: 12 }}>
              <div className="ft-item-head">
                <strong>{a.title || "Achievement"}</strong>
                <button type="button" className="ft-icon-btn" onClick={() => setPending({ kind: "remove", list: "achievements", id: a.id })} aria-label="Remove achievement">
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
              <div className="ft-fields" data-cols="3">
                <TextInput label="Achievement" value={a.title} onChange={(v) => set({ achievements: p.achievements.map((x) => (x.id === a.id ? { ...x, title: v } : x)) })} maxLength={200} />
                <TextInput label="Year" optional value={a.year} onChange={(v) => set({ achievements: p.achievements.map((x) => (x.id === a.id ? { ...x, year: v } : x)) })} maxLength={10} />
                <TextInput label="Detail" optional value={a.detail} onChange={(v) => set({ achievements: p.achievements.map((x) => (x.id === a.id ? { ...x, detail: v } : x)) })} maxLength={400} />
              </div>
            </div>
          ))}
          <div className="ft-actions" style={{ marginTop: 12 }}>
            <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => set({ experience: [...p.experience, newExperience()] })}>
              <Plus aria-hidden="true" />
              Add experience
            </button>
            <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => set({ achievements: [...p.achievements, newAchievement()] })}>
              <Plus aria-hidden="true" />
              Add achievement
            </button>
          </div>
          <h3 style={{ fontSize: 15, margin: "18px 0 6px" }}>Technical skills</h3>
          {p.skills.map((k) => (
            <div key={k.id} className="ft-fields" data-cols="2" style={{ alignItems: "end", marginBottom: 8 }}>
              <TextInput label="Skill or tool" value={k.name} onChange={(v) => set({ skills: p.skills.map((x) => (x.id === k.id ? { ...x, name: v } : x)) })} maxLength={120} placeholder="e.g. Python, SolidWorks" />
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                <div style={{ flex: 1 }}>
                  <TextInput label="How you have used it" optional value={k.level} onChange={(v) => set({ skills: p.skills.map((x) => (x.id === k.id ? { ...x, level: v } : x)) })} maxLength={120} placeholder="e.g. final-year project" />
                </div>
                <button type="button" className="ft-icon-btn" aria-label={`Remove ${k.name || "skill"}`} onClick={() => set({ skills: p.skills.filter((x) => x.id !== k.id) })}>
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => set({ skills: [...p.skills, newSkill()] })}>
            <Plus aria-hidden="true" />
            Add skill
          </button>
        </section>

        <section className="ft-panel" aria-labelledby="ap-docs">
          <div className="ft-panel-head">
            <div>
              <h2 id="ap-docs">
                <span className="ft-step-no">5</span>Documents you already have
              </h2>
              <p>A checklist only — nothing is uploaded.</p>
            </div>
          </div>
          <div className="ft-fields" data-cols="2">
            {(Object.keys(DOCUMENT_LABELS) as DocumentHeld[]).map((d) => (
              <CheckboxField key={d} id={`doc-${d}`} label={DOCUMENT_LABELS[d]} checked={p.documents.includes(d)} onChange={(on) => set({ documents: on ? [...p.documents, d] : p.documents.filter((x) => x !== d) })} />
            ))}
          </div>
        </section>
      </div>

      <aside className="ft-sticky ft-stack" aria-label="Profile summary">
        <section className="ft-panel" aria-labelledby="ap-summary">
          <h2 id="ap-summary" style={{ fontSize: 18 }}>
            Profile {percent}% complete
          </h2>
          <div className="ft-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Profile completeness" style={{ margin: "10px 0 14px" }}>
            <span style={{ width: `${percent}%` }} />
          </div>
          <ul className="ft-sources">
            {sections.map((s) => (
              <li key={s.key}>
                <strong>{s.label}</strong> — {Math.min(s.done, s.total)} of {s.total}
                {s.missing.length ? <span className="ft-small ft-muted"> · Missing: {s.missing.slice(0, 3).join("; ")}{s.missing.length > 3 ? "…" : ""}</span> : null}
              </li>
            ))}
          </ul>
          {issues.length ? (
            <div style={{ marginTop: 12 }}>
              <Notice tone="warning" title={`${issues.length} ${issues.length === 1 ? "value needs" : "values need"} checking.`}>
                Fix the fields marked in red before downloading.
              </Notice>
            </div>
          ) : null}
          <div className="ft-stack" style={{ marginTop: 14 }}>
            <ExportButtons getModel={() => model} fileTitle={p.fullName.trim() ? `Academic profile ${p.fullName.trim()}` : "Academic profile"} disabledReason={issues.length ? "Fix the values marked in red first." : null} />
            <CheckboxField
              id="ap-share"
              checked={p.shareWithTools}
              onChange={(v) => {
                set({ shareWithTools: v });
                toast(v ? "Other free tools on this device can now offer to use this profile." : "Other tools can no longer read this profile.");
              }}
              label="Let other Nextwise free tools on this device use this profile"
              hint="E.g. to pre-fill the Eligibility Pre-Check. Off by default. You can switch it off at any time."
            />
            <SaveToStudio toolId={ACADEMIC_TOOL_ID} defaultTitle={p.fullName.trim() ? `Academic profile — ${p.fullName.trim()}` : "Academic profile"} getPayload={() => p as unknown as Record<string, unknown>} />
            <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => setPending({ kind: "reset" })}>
              Clear this profile
            </button>
          </div>
        </section>
        <section className="ft-panel" aria-labelledby="ap-preview">
          <h2 id="ap-preview" style={{ fontSize: 18, marginBottom: 10 }}>
            Preview
          </h2>
          <div className="ft-preview-frame">
            <DocumentPreview model={model} label="Academic profile preview" />
          </div>
        </section>
      </aside>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.kind === "reset" ? "Clear this profile?" : "Remove this item?"}
        body={pending?.kind === "reset" ? "This clears the profile on this device. Saved copies in your Studio and your Nextwise profile are not affected." : "It will be removed from this profile."}
        confirmLabel={pending?.kind === "reset" ? "Clear" : "Remove"}
        destructive
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending?.kind === "reset") draft.clear();
          else if (pending?.kind === "remove") draft.setState((x) => ({ ...x, [pending.list]: (x[pending.list] as { id: string }[]).filter((i) => i.id !== pending.id) }));
          setPending(null);
        }}
      />
    </div>
  );
}
