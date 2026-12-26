"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, AlertTriangle, HelpCircle, Plus, Scale, Trash2, UserRound } from "lucide-react";
import { ELIGIBILITY_HANDOFF_KEY, parseHandoff } from "@/lib/free-tools/grades";
import { ACADEMIC_TOOL_ID, LEVEL_LABELS, parseAcademicProfile, SCALE_LABELS, sharedProfile, TEST_LABELS, type GradeScale, type QualificationLevel, type TestKind } from "@/lib/free-tools/academic";
import {
  DISCLAIMER,
  ELIGIBILITY_TOOL_ID,
  emptyEligibility,
  evidenceFromProfile,
  newRequirement,
  parseEligibility,
  precheckModel,
  REQ_SCALE_LABELS,
  REQUIREMENT_LABELS,
  runPrecheck,
  summarise,
  summaryLine,
  VERDICT_LABELS,
  type EligibilityDraft,
  type Evidence,
  type ReqGradeScale,
  type Requirement,
  type RequirementType,
} from "@/lib/free-tools/eligibility";
import { readLocalDraft, useLocalDraft } from "@/lib/free-tools/local-draft";
import { CheckboxField, SelectInput, TextArea, TextInput } from "../fields";
import { ConfirmDialog, ToastProvider, useToast } from "../feedback";
import { Notice } from "../evidence";
import { ExportButtons } from "../ExportButtons";
import { SaveToStudio, useStudioDraft } from "../SaveToStudio";

const opts = <K extends string>(m: Record<K, string>) => (Object.keys(m) as K[]).map((value) => ({ value, label: m[value] }));
const today = () => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
const VERDICT_ICON = { meets: CheckCircle2, not_met: AlertTriangle, unknown: HelpCircle, manual: Scale } as const;

export function EligibilityPrecheck() {
  return (
    <ToastProvider>
      <Precheck />
    </ToastProvider>
  );
}

function Precheck() {
  const toast = useToast();
  const draft = useLocalDraft<EligibilityDraft>(ELIGIBILITY_TOOL_ID, emptyEligibility(), parseEligibility);
  const d = draft.state;
  const set = (patch: Partial<EligibilityDraft>) => draft.setState((x) => ({ ...x, ...patch }));
  const setEv = (patch: Partial<Evidence>) => draft.setState((x) => ({ ...x, evidence: { ...x.evidence, ...patch } }));
  const setReq = (id: string, patch: Record<string, string>) => draft.setState((x) => ({ ...x, requirements: x.requirements.map((r) => (r.id === id ? ({ ...r, ...patch } as Requirement) : r)) }));
  const [addType, setAddType] = useState<RequirementType>("test");
  const [confirmReset, setConfirmReset] = useState(false);

  useStudioDraft(ELIGIBILITY_TOOL_ID, (payload) => {
    const parsed = parseEligibility(payload);
    if (parsed) draft.replace(parsed);
    return parsed !== null;
  });

  const results = useMemo(() => runPrecheck(d), [d]);
  const s = summarise(results);
  const model = useMemo(() => precheckModel(d, results, today()), [d, results]);
  const e = d.evidence;

  // NW-FT03: a German-scale reference estimate handed over by the International Grade Converter. Read only
  // when the student asks for it (explicit opt-in); the original grade above is never replaced.
  const hasGermanReq = d.requirements.some((r) => r.type === "grade" && r.scale === "german");
  function applyConvertedGrade() {
    let handoff = null;
    try {
      const raw = window.localStorage.getItem(ELIGIBILITY_HANDOFF_KEY);
      handoff = raw ? parseHandoff(JSON.parse(raw)) : null;
    } catch {
      handoff = null;
    }
    if (!handoff) {
      toast("No converted grade was found on this device. Open the International Grade Converter and choose “Use in the Eligibility Pre-Check”.", "error");
      return;
    }
    setEv({ convertedGerman: { value: handoff.value, original: handoff.original, method: handoff.methodName, version: handoff.methodVersion } });
    toast(`Using the reference estimate ${handoff.value} (from ${handoff.original}).`);
  }

  function loadProfile() {
    const shared = sharedProfile(readLocalDraft(ACADEMIC_TOOL_ID, parseAcademicProfile));
    if (!shared) {
      toast("No shared Academic Profile on this device. Open the Academic Profile Builder and switch on sharing, or fill in your details here.", "error");
      return;
    }
    setEv(evidenceFromProfile(shared));
    toast("Your details were copied from your Academic Profile. Check them below.");
  }

  return (
    <div className="ft-section ft-grid-2">
      <div className="ft-stack">
        <Notice tone="warning" title="Not an admission decision.">
          {DISCLAIMER}
        </Notice>

        <section className="ft-panel" aria-labelledby="el-prog">
          <div className="ft-panel-head">
            <div>
              <h2 id="el-prog">
                <span className="ft-step-no">1</span>The programme&rsquo;s requirements
              </h2>
              <p>Copy each requirement from the programme&rsquo;s official page, with its link and the date you checked it.</p>
            </div>
          </div>
          <div className="ft-fields" data-cols="3">
            <TextInput label="University" optional value={d.university} onChange={(v) => set({ university: v })} maxLength={200} />
            <TextInput label="Programme" optional value={d.programme} onChange={(v) => set({ programme: v })} maxLength={200} />
            <TextInput label="Programme page" optional type="url" value={d.programmeUrl} onChange={(v) => set({ programmeUrl: v })} maxLength={500} placeholder="https://" />
          </div>
          {d.requirements.length === 0 ? (
            <div className="ft-empty" style={{ marginTop: 14 }}>
              <h3>No requirements yet</h3>
              <p>Add the first one below — for example the minimum IELTS score.</p>
            </div>
          ) : null}
          {d.requirements.map((r) => (
            <fieldset key={r.id} className="ft-item" style={{ marginTop: 12 }}>
              <legend className="sr-only">{REQUIREMENT_LABELS[r.type]}</legend>
              <div className="ft-item-head">
                <strong>{REQUIREMENT_LABELS[r.type]}</strong>
                <button type="button" className="ft-icon-btn" aria-label={`Remove ${REQUIREMENT_LABELS[r.type]}`} onClick={() => set({ requirements: d.requirements.filter((x) => x.id !== r.id) })}>
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
              <div className="ft-fields" data-cols="2">
                {r.type === "degree" ? (
                  <>
                    <SelectInput label="Level required" value={r.level} onChange={(v) => setReq(r.id, { level: v })} options={opts(LEVEL_LABELS)} />
                    <TextInput label="In the field of" optional value={r.field} onChange={(v) => setReq(r.id, { field: v })} maxLength={200} placeholder="e.g. Computer Science or related" />
                  </>
                ) : null}
                {r.type === "grade" ? (
                  <>
                    <SelectInput label="Scale used on the page" value={r.scale} onChange={(v) => setReq(r.id, { scale: v as ReqGradeScale })} options={opts(REQ_SCALE_LABELS)} />
                    <TextInput label="Minimum" value={r.minimum} onChange={(v) => setReq(r.id, { minimum: v })} maxLength={10} inputMode="decimal" />
                    {r.scale === "cgpa_other" ? <TextInput label="Maximum of the scale" value={r.scaleMax} onChange={(v) => setReq(r.id, { scaleMax: v })} maxLength={10} /> : null}
                  </>
                ) : null}
                {r.type === "test" ? (
                  <>
                    <SelectInput label="Test" value={r.test} onChange={(v) => setReq(r.id, { test: v as TestKind })} options={opts(TEST_LABELS)} />
                    <TextInput label="Minimum overall" value={r.minimum} onChange={(v) => setReq(r.id, { minimum: v })} maxLength={10} inputMode="decimal" />
                    <TextInput label="Minimum in each section" optional value={r.sectionMinimum} onChange={(v) => setReq(r.id, { sectionMinimum: v })} maxLength={10} inputMode="decimal" />
                  </>
                ) : null}
                {r.type === "experience" ? <TextInput label="Months required" value={r.months} onChange={(v) => setReq(r.id, { months: v })} maxLength={4} inputMode="numeric" /> : null}
                {r.type === "backlogs" ? <TextInput label="Maximum backlogs" value={r.maximum} onChange={(v) => setReq(r.id, { maximum: v })} maxLength={3} inputMode="numeric" /> : null}
                {r.type === "other" ? <TextInput span="all" label="Requirement" value={r.text} onChange={(v) => setReq(r.id, { text: v })} maxLength={300} /> : null}
                {r.type === "subject" ? (
                  <>
                    <TextInput label="Subject" value={r.subject} onChange={(v) => setReq(r.id, { subject: v })} maxLength={120} placeholder="e.g. Mathematics" />
                    <TextInput label="Minimum result" optional value={r.minimum} onChange={(v) => setReq(r.id, { minimum: v })} maxLength={10} inputMode="decimal" hint="Leave empty if the page only says the subject must have been studied." />
                    <TextInput label="Out of" optional value={r.outOf} onChange={(v) => setReq(r.id, { outOf: v })} maxLength={10} inputMode="decimal" />
                  </>
                ) : null}
                {r.type === "document" ? <TextInput span="all" label="Document" value={r.document} onChange={(v) => setReq(r.id, { document: v })} maxLength={200} placeholder="e.g. Letter of recommendation" /> : null}
                <TextInput label="Link to the page" type="url" value={r.sourceUrl} onChange={(v) => setReq(r.id, { sourceUrl: v })} maxLength={500} placeholder="https://" />
                <TextInput label="Date you checked it" value={r.verifiedOn} onChange={(v) => setReq(r.id, { verifiedOn: v })} maxLength={10} placeholder="2026-12-24" />
              </div>
            </fieldset>
          ))}
          <div className="ft-actions" style={{ marginTop: 12, alignItems: "flex-end" }}>
            <div style={{ flex: "1 1 240px" }}>
              <SelectInput label="Add a requirement" value={addType} onChange={(v) => setAddType(v as RequirementType)} options={opts(REQUIREMENT_LABELS)} />
            </div>
            <button type="button" className="ft-btn" data-variant="outline" onClick={() => set({ requirements: [...d.requirements, newRequirement(addType)] })}>
              <Plus aria-hidden="true" />
              Add
            </button>
          </div>
        </section>

        <section className="ft-panel" aria-labelledby="el-ev">
          <div className="ft-panel-head">
            <div>
              <h2 id="el-ev">
                <span className="ft-step-no">2</span>Your details
              </h2>
              <p>Enter them as they appear on your documents — grades on their original scale.</p>
            </div>
            <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={loadProfile}>
              <UserRound aria-hidden="true" />
              Use my Academic Profile
            </button>
          </div>
          <div className="ft-fields" data-cols="2">
            <SelectInput label="Highest qualification" value={e.qualificationLevel} onChange={(v) => setEv({ qualificationLevel: v as QualificationLevel | "" })} options={[{ value: "", label: "Choose…" }, ...opts(LEVEL_LABELS)]} />
            <TextInput label="Degree name" optional value={e.qualificationTitle} onChange={(v) => setEv({ qualificationTitle: v })} maxLength={200} />
            <SelectInput label="Your grading scale" value={e.gradeScale} onChange={(v) => setEv({ gradeScale: v as GradeScale | "" })} options={[{ value: "", label: "Choose…" }, ...opts(SCALE_LABELS)]} />
            <TextInput label="Your grade" optional value={e.grade} onChange={(v) => setEv({ grade: v })} maxLength={20} />
            {e.gradeScale === "cgpa_other" ? <TextInput label="Maximum of your scale" value={e.gradeScaleMax} onChange={(v) => setEv({ gradeScaleMax: v })} maxLength={10} /> : null}
            {e.convertedGerman ? (
              <div className="ft-field" data-span="all">
                <Notice tone="info" title={`Using a reference estimate: ${e.convertedGerman.value} on the German scale`}>
                  From your original grade {e.convertedGerman.original}, by the {e.convertedGerman.method}. It is used only for German-scale requirements and never replaces your grade.{" "}
                  <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => setEv({ convertedGerman: null })}>
                    Stop using it
                  </button>
                </Notice>
              </div>
            ) : hasGermanReq ? (
              <div className="ft-field" data-span="all">
                <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={applyConvertedGrade}>
                  Use this estimate from the Grade Converter
                </button>
                <p className="ft-hint">For German-scale requirements only. Your original grade stays as entered.</p>
              </div>
            ) : null}
            <TextInput label="Backlogs" optional value={e.backlogs} onChange={(v) => setEv({ backlogs: v })} maxLength={3} inputMode="numeric" />
            <TextInput label="Months of relevant work experience" optional value={e.experienceMonths} onChange={(v) => setEv({ experienceMonths: v })} maxLength={4} inputMode="numeric" />
            <SelectInput
              label="APS certificate"
              value={e.hasAps === null ? "" : e.hasAps ? "yes" : "no"}
              onChange={(v) => setEv({ hasAps: v === "" ? null : v === "yes" })}
              options={[
                { value: "", label: "Not relevant / not sure" },
                { value: "yes", label: "I have it" },
                { value: "no", label: "Not yet" },
              ]}
            />
          </div>
          {d.requirements.some((r) => r.type === "degree" && r.field.trim()) ? (
            <div style={{ marginTop: 12 }}>
              <CheckboxField id="el-field" checked={e.fieldConfirmed} onChange={(v) => setEv({ fieldConfirmed: v })} label="I have checked that my degree subject is in the required field" hint="Your own judgement — the university makes the final call." />
            </div>
          ) : null}
          <h3 style={{ fontSize: 15, margin: "16px 0 6px" }}>Subject results</h3>
          <p className="ft-small ft-muted" style={{ marginBottom: 8 }}>
            Only if the programme names subjects. Enter results exactly as printed.
          </p>
          {e.subjects.map((x, idx) => (
            <div key={idx} className="ft-fields" data-cols="3" style={{ alignItems: "end", marginBottom: 10 }}>
              <TextInput label="Subject" value={x.name} onChange={(v) => setEv({ subjects: e.subjects.map((y, j) => (j === idx ? { ...y, name: v } : y)) })} maxLength={120} />
              <TextInput label="Result" value={x.result} onChange={(v) => setEv({ subjects: e.subjects.map((y, j) => (j === idx ? { ...y, result: v } : y)) })} maxLength={20} />
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                <div style={{ flex: 1 }}>
                  <TextInput label="Out of" optional value={x.outOf} onChange={(v) => setEv({ subjects: e.subjects.map((y, j) => (j === idx ? { ...y, outOf: v } : y)) })} maxLength={10} />
                </div>
                <button type="button" className="ft-icon-btn" aria-label={`Remove ${x.name || "subject"}`} onClick={() => setEv({ subjects: e.subjects.filter((_, j) => j !== idx) })}>
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => setEv({ subjects: [...e.subjects, { name: "", result: "", outOf: "100" }] })}>
            <Plus aria-hidden="true" />
            Add a subject result
          </button>
          <h3 style={{ fontSize: 15, margin: "16px 0 6px" }}>Documents you already have</h3>
          <TextArea label="One document per line" optional value={e.documents.join("\n")} onChange={(v) => setEv({ documents: v.split("\n").map((d) => d.slice(0, 200)).slice(0, 40) })} rows={3} maxLength={4000} hint="E.g. Degree certificate, Passport, Letter of recommendation." />
          <h3 style={{ fontSize: 15, margin: "16px 0 6px" }}>Test results</h3>
          {e.tests.map((t, idx) => (
            <div key={idx} className="ft-fields" data-cols="3" style={{ alignItems: "end", marginBottom: 10 }}>
              <SelectInput label="Test" value={t.kind} onChange={(v) => setEv({ tests: e.tests.map((x, j) => (j === idx ? { ...x, kind: v as TestKind } : x)) })} options={opts(TEST_LABELS)} />
              <TextInput label="Overall" optional value={t.overall} onChange={(v) => setEv({ tests: e.tests.map((x, j) => (j === idx ? { ...x, overall: v, status: "taken" } : x)) })} maxLength={10} inputMode="decimal" />
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                <div style={{ flex: 1 }}>
                  <TextInput label="Lowest section" optional value={t.lowestSection} onChange={(v) => setEv({ tests: e.tests.map((x, j) => (j === idx ? { ...x, lowestSection: v } : x)) })} maxLength={10} inputMode="decimal" />
                </div>
                <button type="button" className="ft-icon-btn" aria-label="Remove test result" onClick={() => setEv({ tests: e.tests.filter((_, j) => j !== idx) })}>
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => setEv({ tests: [...e.tests, { kind: "ielts_academic", overall: "", lowestSection: "", status: "taken" }] })}>
            <Plus aria-hidden="true" />
            Add a test result
          </button>
        </section>
      </div>

      <aside className="ft-sticky ft-stack" aria-label="Results">
        <section className="ft-panel" aria-labelledby="el-res" aria-live="polite">
          <h2 id="el-res" style={{ fontSize: 18 }}>
            Results
          </h2>
          <p className="ft-small ft-muted" style={{ margin: "4px 0 12px" }}>
            {summaryLine(s)}
          </p>
          {results.length === 0 ? (
            <div className="ft-empty">
              <p>Results appear here once you add a requirement.</p>
            </div>
          ) : (
            <ul className="ft-results">
              {results.map((r) => {
                const Icon = VERDICT_ICON[r.verdict];
                return (
                  <li key={r.requirementId} className="ft-result">
                    <span className="ft-verdict" data-v={r.verdict}>
                      <Icon aria-hidden="true" />
                      {VERDICT_LABELS[r.verdict]}
                    </span>
                    <h3 style={{ marginTop: 6 }}>{r.requirement}</h3>
                    <dl>
                      <dt>Your evidence</dt>
                      <dd>{r.evidence}</dd>
                      <dt>Why</dt>
                      <dd>{r.reason}</dd>
                      {r.missing.length ? (
                        <>
                          <dt>Missing</dt>
                          <dd>{r.missing.join("; ")}</dd>
                        </>
                      ) : null}
                      <dt>Next step</dt>
                      <dd>{r.nextAction}</dd>
                      <dt>Source</dt>
                      <dd>
                        {r.sourceUrl ? (
                          <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">
                            Programme page<span className="sr-only"> (opens in a new tab)</span>
                          </a>
                        ) : (
                          "No link given"
                        )}
                        {r.verifiedOn ? ` · checked ${r.verifiedOn}` : ""}
                        {r.unsourced ? (
                          <>
                            {" "}
                            <span className="ft-chip" data-kind="unverified">
                              Not verified
                            </span>
                          </>
                        ) : null}
                      </dd>
                    </dl>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="ft-stack" style={{ marginTop: 14 }}>
            <ExportButtons getModel={() => model} fileTitle={`Eligibility pre-check${d.programme.trim() ? ` ${d.programme.trim()}` : ""}`} disabledReason={results.length ? null : "Add at least one requirement first."} />
            <SaveToStudio toolId={ELIGIBILITY_TOOL_ID} defaultTitle={`Pre-check${d.programme.trim() ? ` — ${d.programme.trim()}` : ""}`} getPayload={() => d as unknown as Record<string, unknown>} />
            <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => setConfirmReset(true)}>
              Start again
            </button>
          </div>
        </section>
      </aside>

      <ConfirmDialog
        open={confirmReset}
        title="Start again?"
        body="This clears the requirements and your details on this device."
        confirmLabel="Clear"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          draft.clear();
          setConfirmReset(false);
        }}
      />
    </div>
  );
}
