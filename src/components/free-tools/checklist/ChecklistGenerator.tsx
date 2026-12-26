"use client";

import { useMemo, useState } from "react";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { COUNTRY_GUIDANCE, GUIDANCE_CHECKED_ON, STAGE_LABELS, STAGE_ORDER, type ChecklistCountry, type ChecklistStage } from "@/lib/free-tools/data/application-guidance";
import { buildChecklist, CHECKLIST_TOOL_ID, checklistModel, emptyChecklist, formatDue, parseChecklist, progress, validateChecklist, type ChecklistInputs, type ProgrammeItem } from "@/lib/free-tools/checklist";
import { useLocalDraft } from "@/lib/free-tools/local-draft";
import { SelectInput, TextArea, TextInput } from "../fields";
import { ConfirmDialog, ToastProvider } from "../feedback";
import { EvidenceChip, Notice } from "../evidence";
import { ExportButtons } from "../ExportButtons";
import { SaveToStudio, useStudioDraft } from "../SaveToStudio";

const countryOptions = (Object.keys(COUNTRY_GUIDANCE) as ChecklistCountry[]).map((c) => ({ value: c, label: COUNTRY_GUIDANCE[c].name.replace(/^the /, "The ") }));
const stageOptions = STAGE_ORDER.map((s) => ({ value: s, label: STAGE_LABELS[s] }));
const today = () => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
const newItem = (): ProgrammeItem => ({ id: `p${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, stage: "prepare", text: "", requirement: "required", sourceUrl: "", verifiedOn: "", due: "" });

export function ChecklistGenerator() {
  return (
    <ToastProvider>
      <Generator />
    </ToastProvider>
  );
}

function Generator() {
  const draft = useLocalDraft<ChecklistInputs>(CHECKLIST_TOOL_ID, emptyChecklist(), parseChecklist);
  const i = draft.state;
  const set = (patch: Partial<ChecklistInputs>) => draft.setState((x) => ({ ...x, ...patch }));
  const [show, setShow] = useState<"all" | ChecklistStage>("all");
  const [confirmReset, setConfirmReset] = useState(false);

  useStudioDraft(CHECKLIST_TOOL_ID, (payload) => {
    const parsed = parseChecklist(payload);
    if (parsed) draft.replace(parsed);
    return parsed !== null;
  });

  const rows = useMemo(() => buildChecklist(i), [i]);
  const p = progress(rows);
  const issues = validateChecklist(i);
  const err = (f: string) => issues.find((x) => x.field === f)?.message ?? null;
  const visible = show === "all" ? rows : rows.filter((r) => r.stage === show);
  const model = useMemo(() => checklistModel(i, rows, today()), [i, rows]);
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  const toggle = (id: string, on: boolean) => set({ done: on ? [...new Set([...i.done, id])] : i.done.filter((d) => d !== id) });
  const setItem = (id: string, patch: Partial<ProgrammeItem>) => set({ programmeItems: i.programmeItems.map((x) => (x.id === id ? { ...x, ...patch } : x)) });

  return (
    <div className="ft-section ft-grid-2">
      <div className="ft-stack">
        <section className="ft-panel" aria-labelledby="cl-about">
          <div className="ft-panel-head">
            <div>
              <h2 id="cl-about">
                <span className="ft-step-no">1</span>Your application
              </h2>
              <p>The list updates as you answer.</p>
            </div>
          </div>
          <div className="ft-fields" data-cols="2">
            <SelectInput label="Destination" value={i.country} onChange={(v) => set({ country: v as ChecklistCountry })} options={countryOptions} />
            <SelectInput
              label="Degree"
              value={i.degree}
              onChange={(v) => set({ degree: v as ChecklistInputs["degree"] })}
              options={[
                { value: "bachelors", label: "Bachelor's" },
                { value: "masters", label: "Master's" },
                { value: "phd", label: "PhD" },
              ]}
            />
            <SelectInput
              label="You are applying as"
              value={i.category}
              onChange={(v) => set({ category: v as ChecklistInputs["category"], indianQualification: v === "indian" ? true : i.indianQualification })}
              options={[
                { value: "indian", label: "An Indian citizen" },
                { value: "non_eu", label: "Another non-EU citizen" },
                { value: "eu", label: "An EU / EEA / Swiss citizen" },
              ]}
            />
            <SelectInput
              label="Your qualifications are from"
              value={i.indianQualification ? "india" : "other"}
              onChange={(v) => set({ indianQualification: v === "india" })}
              options={[
                { value: "india", label: "India" },
                { value: "other", label: "Another country" },
              ]}
            />
            <TextInput label="University" optional value={i.university} onChange={(v) => set({ university: v })} maxLength={200} />
            <TextInput label="Programme" optional value={i.programme} onChange={(v) => set({ programme: v })} maxLength={200} />
            <TextInput label="Programme page (official link)" optional value={i.programmeUrl} onChange={(v) => set({ programmeUrl: v })} error={err("programmeUrl")} maxLength={500} placeholder="https://" type="url" />
            <TextInput label="Intake starts" optional value={i.intakeStart} onChange={(v) => set({ intakeStart: v })} error={err("intakeStart")} placeholder="2027-10" maxLength={7} />
          </div>
          <div className="ft-fields" data-cols="3" style={{ marginTop: 12 }}>
            <TextInput label="Application deadline" optional value={i.deadline} onChange={(v) => set({ deadline: v })} error={err("deadline")} placeholder="2027-03-15" maxLength={10} hint="From the programme's own page." />
            <TextInput label="Where the deadline is stated" optional={!i.deadline} value={i.deadlineSourceUrl} onChange={(v) => set({ deadlineSourceUrl: v })} error={err("deadlineSourceUrl")} placeholder="https://" maxLength={500} type="url" />
            <TextInput label="Date you checked it" optional={!i.deadline} value={i.deadlineVerifiedOn} onChange={(v) => set({ deadlineVerifiedOn: v })} error={err("deadlineVerifiedOn")} placeholder="2026-12-24" maxLength={10} />
          </div>
        </section>

        <section className="ft-panel" aria-labelledby="cl-list">
          <div className="ft-panel-head">
            <div>
              <h2 id="cl-list">
                <span className="ft-step-no">2</span>Your checklist
              </h2>
              <p>{COUNTRY_GUIDANCE[i.country].overview}</p>
            </div>
          </div>
          <div className="ft-tabs" role="group" aria-label="Show stage">
            {(["all", ...STAGE_ORDER.filter((st) => rows.some((r) => r.stage === st))] as const).map((s) => (
              <button key={s} type="button" className="ft-tab" aria-pressed={show === s} onClick={() => setShow(s)}>
                {s === "all" ? "All" : STAGE_LABELS[s]}
                <span className="ft-muted"> ({(s === "all" ? rows : rows.filter((r) => r.stage === s)).length})</span>
              </button>
            ))}
          </div>
          {visible.length === 0 ? (
            <div className="ft-empty" style={{ marginTop: 12 }}>
              Nothing in this stage for your situation.
            </div>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, margin: "12px 0 0" }}>
              {visible.map((r) => (
                <li key={r.id} className="ft-item" style={{ marginTop: 10 }} data-done={r.done || undefined}>
                  <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <input id={`cl-${r.id}`} type="checkbox" checked={r.done} onChange={(e) => toggle(r.id, e.target.checked)} style={{ marginTop: 3, width: 20, height: 20, flex: "none", accentColor: "var(--brand-navy)" }} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <label htmlFor={`cl-${r.id}`} style={{ fontWeight: 600, textDecoration: r.done ? "line-through" : undefined }}>
                        {r.text}
                      </label>
                      <div className="ft-actions" style={{ gap: 6, marginTop: 6 }}>
                        <EvidenceChip kind={r.requirement === "required" ? "verified" : "estimate"}>{r.requirement === "required" ? "Required" : "Potentially required"}</EvidenceChip>
                        {r.origin === "programme" ? <EvidenceChip kind={r.unverified ? "unverified" : "input"}>{r.unverified ? "Not verified" : "From your programme"}</EvidenceChip> : null}
                        {r.due ? (
                          <span className="ft-chip" data-kind={r.dueKind === "suggested" ? "estimate" : "input"}>
                            {r.dueKind === "suggested" ? "Suggested by " : "Due "}
                            {formatDue(r.due)}
                          </span>
                        ) : null}
                        <span className="ft-chip" data-kind="unknown">
                          {STAGE_LABELS[r.stage]}
                        </span>
                      </div>
                      {r.note ? <p className="ft-small ft-muted" style={{ marginTop: 6 }}>{r.note}</p> : null}
                      {r.source ? (
                        <p className="ft-small" style={{ marginTop: 6 }}>
                          <a href={r.source.url} target="_blank" rel="noopener noreferrer">
                            {r.source.label}
                            <ExternalLink aria-hidden="true" style={{ width: 13, height: 13, marginLeft: 4, verticalAlign: "-2px" }} />
                            <span className="sr-only"> (opens in a new tab)</span>
                          </a>
                          {r.verifiedOn ? <span className="ft-muted"> · checked {/^\d{4}-/.test(r.verifiedOn) ? formatDue(r.verifiedOn) : r.verifiedOn}</span> : null}
                        </p>
                      ) : null}
                      <details style={{ marginTop: 6 }}>
                        <summary className="ft-small" style={{ cursor: "pointer" }}>
                          {i.notes[r.id] || i.dueOverrides[r.id] ? "Edit note or date" : "Add a note or your own date"}
                        </summary>
                        <TextArea label="Note" value={i.notes[r.id] ?? ""} onChange={(v) => set({ notes: { ...i.notes, [r.id]: v } })} rows={2} maxLength={1000} />
                        {r.origin === "official" ? (
                          <TextInput
                            label="My date for this step"
                            optional
                            value={i.dueOverrides[r.id] ?? ""}
                            onChange={(v) => set({ dueOverrides: { ...i.dueOverrides, [r.id]: v } })}
                            error={err(`${r.id}.override`)}
                            placeholder="2027-02-01"
                            maxLength={10}
                            hint="Replaces the suggested date. Leave empty to use the suggestion."
                          />
                        ) : null}
                      </details>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ft-panel" aria-labelledby="cl-own">
          <div className="ft-panel-head">
            <div>
              <h2 id="cl-own">
                <span className="ft-step-no">3</span>Requirements from your programme page
              </h2>
              <p>Add what your programme asks for (e.g. GRE, portfolio, minimum grade) with the link and the date you checked it. Items without both are marked &ldquo;Not verified&rdquo;.</p>
            </div>
          </div>
          <Notice title="No uploads here.">The checklist tracks documents but does not store them. Keep your files on your own device until your university or the Nextwise Document Hub asks for them.</Notice>
          {i.programmeItems.map((x) => (
            <fieldset key={x.id} className="ft-item" style={{ marginTop: 12 }}>
              <legend className="sr-only">Programme requirement</legend>
              <div className="ft-item-head">
                <strong>{x.text || "New requirement"}</strong>
                <button type="button" className="ft-icon-btn" aria-label="Remove requirement" onClick={() => set({ programmeItems: i.programmeItems.filter((y) => y.id !== x.id), done: i.done.filter((d) => d !== x.id) })}>
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
              <div className="ft-fields" data-cols="2">
                <TextInput span="all" label="Requirement" value={x.text} onChange={(v) => setItem(x.id, { text: v })} maxLength={300} />
                <SelectInput label="Stage" value={x.stage} onChange={(v) => setItem(x.id, { stage: v as ChecklistStage })} options={stageOptions} />
                <SelectInput
                  label="The programme page says it is"
                  value={x.requirement}
                  onChange={(v) => setItem(x.id, { requirement: v as ProgrammeItem["requirement"] })}
                  options={[
                    { value: "required", label: "Required" },
                    { value: "potential", label: "Required in some cases" },
                  ]}
                />
                <TextInput label="Link to the page" value={x.sourceUrl} onChange={(v) => setItem(x.id, { sourceUrl: v })} error={err(`${x.id}.sourceUrl`)} placeholder="https://" maxLength={500} type="url" />
                <TextInput label="Date you checked it" value={x.verifiedOn} onChange={(v) => setItem(x.id, { verifiedOn: v })} error={err(`${x.id}.verifiedOn`)} placeholder="2026-12-24" maxLength={10} />
                <TextInput label="Due date" optional value={x.due} onChange={(v) => setItem(x.id, { due: v })} error={err(`${x.id}.due`)} placeholder="2027-02-01" maxLength={10} />
              </div>
            </fieldset>
          ))}
          <div className="ft-actions" style={{ marginTop: 12 }}>
            <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={() => set({ programmeItems: [...i.programmeItems, newItem()] })}>
              <Plus aria-hidden="true" />
              Add a requirement
            </button>
          </div>
        </section>
      </div>

      <aside className="ft-sticky ft-stack" aria-label="Progress and download">
        <section className="ft-panel" aria-labelledby="cl-progress">
          <h2 id="cl-progress" style={{ fontSize: 18 }}>
            {p.done} of {p.total} done
          </h2>
          <div className="ft-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Checklist progress" style={{ margin: "10px 0 8px" }}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="ft-small ft-muted">
            Required items: {p.requiredDone} of {p.requiredTotal}. Official guidance checked {GUIDANCE_CHECKED_ON}. Your programme&rsquo;s own page always takes precedence.
          </p>
          <div className="ft-stack" style={{ marginTop: 14 }}>
            <ExportButtons getModel={() => model} fileTitle={`Application checklist ${COUNTRY_GUIDANCE[i.country].name.replace(/^the /, "")}`} disabledReason={issues.length ? "Fix the fields marked in red first." : null} />
            <SaveToStudio toolId={CHECKLIST_TOOL_ID} defaultTitle={`Checklist — ${[i.programme.trim(), COUNTRY_GUIDANCE[i.country].name.replace(/^the /, "")].filter(Boolean).join(", ")}`} getPayload={() => i as unknown as Record<string, unknown>} />
            <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => setConfirmReset(true)}>
              Start a new checklist
            </button>
          </div>
        </section>
      </aside>

      <ConfirmDialog
        open={confirmReset}
        title="Start a new checklist?"
        body="This clears the checklist, its ticks and notes on this device. Saved copies in your Studio are not affected."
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
