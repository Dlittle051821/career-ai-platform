"use client";

import { useMemo, useState } from "react";
import { changeKind, checkSop, emptySop, parseSop, sectionTargets, SOP_KIND_LABELS, SOP_SECTION_TEMPLATES, SOP_TOOL_ID, sopModel, wordCount, type SopDraft, type SopKind, type SopSectionKey } from "@/lib/free-tools/sop";
import { useLocalDraft } from "@/lib/free-tools/local-draft";
import { CheckboxField, SelectInput, TextArea, TextInput } from "../fields";
import { ConfirmDialog, ToastProvider } from "../feedback";
import { EvidenceChip, Notice } from "../evidence";
import { DocumentPreview } from "../DocumentPreview";
import { ExportButtons } from "../ExportButtons";
import { SaveToStudio, useStudioDraft } from "../SaveToStudio";

const kindOptions = (Object.keys(SOP_KIND_LABELS) as SopKind[]).map((k) => ({ value: k, label: SOP_KIND_LABELS[k] }));
const destinations = ["Germany", "the Netherlands", "Ireland", "France", "Sweden", "Denmark", "Another country"].map((d) => ({ value: d, label: d.replace(/^the /, "The ") }));
const today = () => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date());

export function SopStudio() {
  return (
    <ToastProvider>
      <Studio />
    </ToastProvider>
  );
}

function Studio() {
  const draft = useLocalDraft<SopDraft>(SOP_TOOL_ID, emptySop(), parseSop);
  const d = draft.state;
  const set = (patch: Partial<SopDraft>) => draft.setState((x) => ({ ...x, ...patch }));
  const setSection = (key: SopSectionKey, patch: { text?: string; enabled?: boolean }) => draft.setState((x) => ({ ...x, sections: x.sections.map((s) => (s.key === key ? { ...s, ...patch } : s)) }));
  const [confirmReset, setConfirmReset] = useState(false);
  const [view, setView] = useState<"edit" | "preview">("edit");

  useStudioDraft(SOP_TOOL_ID, (payload) => {
    const parsed = parseSop(payload);
    if (parsed) draft.replace(parsed);
    return parsed !== null;
  });

  const checks = useMemo(() => checkSop(d), [d]);
  const errors = checks.filter((c) => c.level === "error");
  const total = d.sections.filter((s) => s.enabled).reduce((a, s) => a + wordCount(s.text), 0);
  const target = Number(d.targetWords) || 0;
  const targets = sectionTargets(d);
  const model = useMemo(() => sopModel(d, today()), [d]);
  const pct = target ? Math.min(100, Math.round((total / target) * 100)) : 0;

  return (
    <div className="ft-section">
      <section className="ft-panel" aria-labelledby="sop-setup">
        <div className="ft-panel-head">
          <div>
            <h2 id="sop-setup">
              <span className="ft-step-no">1</span>What you are writing
            </h2>
            <p>You write every word. The Studio gives you structure, prompts, word counts and checks — it does not generate text.</p>
          </div>
        </div>
        <div className="ft-fields" data-cols="3">
          <SelectInput label="Document" value={d.kind} onChange={(v) => draft.setState((x) => changeKind(x, v as SopKind))} options={kindOptions} />
          <SelectInput label="Destination" value={d.destination} onChange={(v) => set({ destination: v })} options={destinations} />
          <TextInput label="Your name" optional value={d.applicantName} onChange={(v) => set({ applicantName: v })} maxLength={120} autoComplete="name" />
          <TextInput label="University" value={d.institution} onChange={(v) => set({ institution: v })} maxLength={200} hint="Used to check the right name appears in your text." />
          <TextInput label="Programme" value={d.programme} onChange={(v) => set({ programme: v })} maxLength={200} />
          <TextInput label="Word limit" value={d.targetWords} onChange={(v) => set({ targetWords: v.replace(/[^\d]/g, ""), limitSource: "programme" })} inputMode="numeric" maxLength={5} hint={d.limitSource === "default" ? "A starting point — replace it with your programme's limit." : "From your programme."} />
        </div>
        <div className="ft-fields" data-cols="2" style={{ marginTop: 12 }}>
          <CheckboxField id="sop-letter" checked={d.letterFormat} onChange={(v) => set({ letterFormat: v })} label="Format as a letter (date, recipient, subject line, your name)" />
          <CheckboxField id="sop-headings" checked={d.showHeadings} onChange={(v) => set({ showHeadings: v })} label="Show section headings in the download" hint="Most statements are written as continuous prose — leave this off unless your programme asks for headings." />
          {d.letterFormat ? <TextArea label="Recipient" optional value={d.recipient} onChange={(v) => set({ recipient: v })} rows={3} maxLength={400} placeholder={"Admissions Committee\nMSc Data Science\nUniversity name"} /> : null}
        </div>
      </section>

      <div className="ft-actions ft-noprint" style={{ margin: "18px 0 0" }} data-mobile-only="">
        <div className="ft-tabs" role="group" aria-label="Show" style={{ margin: 0 }}>
          <button type="button" aria-pressed={view === "edit"} onClick={() => setView("edit")}>
            Write
          </button>
          <button type="button" aria-pressed={view === "preview"} onClick={() => setView("preview")}>
            Preview
          </button>
        </div>
      </div>

      <div className="ft-grid-2 ft-section" data-cv-view={view}>
        <div className="ft-cv-editor ft-stack">
          <section className="ft-panel" aria-labelledby="sop-write">
            <div className="ft-panel-head">
              <div>
                <h2 id="sop-write">
                  <span className="ft-step-no">2</span>Write it section by section
                </h2>
                <p>Separate paragraphs with a blank line. Suggested lengths share out your word limit; they are a guide, not a rule.</p>
              </div>
            </div>
            {d.sections.map((s) => {
              const t = SOP_SECTION_TEMPLATES[s.key];
              const words = wordCount(s.text);
              const goal = targets[s.key];
              return (
                <div key={s.key} className="ft-item" style={{ marginTop: 12, opacity: s.enabled ? 1 : 0.7 }}>
                  <div className="ft-item-head">
                    <strong>{t.title}</strong>
                    <span className="ft-small ft-muted" aria-live="polite">
                      {words} {goal ? `/ ~${goal}` : ""} words
                    </span>
                  </div>
                  <CheckboxField id={`sop-on-${s.key}`} checked={s.enabled} onChange={(v) => setSection(s.key, { enabled: v })} label="Include this section" />
                  {s.enabled ? (
                    <>
                      <p className="ft-small" style={{ margin: "8px 0 4px" }}>
                        {t.prompt}
                      </p>
                      <ul className="ft-small ft-muted" style={{ margin: "0 0 8px", paddingLeft: 18 }}>
                        {t.questions.map((q) => (
                          <li key={q}>{q}</li>
                        ))}
                      </ul>
                      <TextArea label={`${t.title} — your text`} value={s.text} onChange={(v) => setSection(s.key, { text: v })} rows={6} maxLength={20000} />
                    </>
                  ) : null}
                </div>
              );
            })}
          </section>
        </div>

        <aside className="ft-sticky ft-cv-preview ft-stack" aria-label="Checks, preview and download">
          <section className="ft-panel" aria-labelledby="sop-count">
            <h2 id="sop-count" style={{ fontSize: 18 }}>
              {total.toLocaleString("en-GB")} {target ? `of ${target.toLocaleString("en-GB")}` : ""} words
            </h2>
            <div className="ft-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Words used of the limit" style={{ margin: "10px 0 14px" }}>
              <span style={{ width: `${pct}%`, background: total > target ? "var(--ft-danger, #B42318)" : undefined }} />
            </div>
            {checks.length ? (
              <ul className="ft-sources" aria-label="Checks">
                {checks.map((c, k) => (
                  <li key={k}>
                    <span className="ft-chip" data-kind={c.level === "error" ? "unverified" : c.level === "warning" ? "estimate" : "input"}>
                      {c.level === "error" ? "Fix" : c.level === "warning" ? "Check" : "Tip"}
                    </span>{" "}
                    {c.message}
                  </li>
                ))}
              </ul>
            ) : (
              <Notice tone="success" title="No problems found.">
                Ask someone you trust to read it before you submit.
              </Notice>
            )}
            <div className="ft-stack" style={{ marginTop: 14 }}>
              <ExportButtons getModel={() => model} fileTitle={`${SOP_KIND_LABELS[d.kind]}${d.programme.trim() ? ` ${d.programme.trim()}` : ""}`} disabledReason={errors.length ? `Fix ${errors.length} ${errors.length === 1 ? "item" : "items"} marked "Fix" first.` : null} />
              <SaveToStudio toolId={SOP_TOOL_ID} defaultTitle={`${SOP_KIND_LABELS[d.kind]}${d.programme.trim() ? ` — ${d.programme.trim()}` : ""}`} getPayload={() => d as unknown as Record<string, unknown>} />
              <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => setConfirmReset(true)}>
                Start again
              </button>
            </div>
          </section>
          <section className="ft-panel" aria-labelledby="sop-prev">
            <div className="ft-panel-head">
              <h2 id="sop-prev" style={{ fontSize: 18 }}>
                Preview
              </h2>
              <EvidenceChip kind="input">Your words only</EvidenceChip>
            </div>
            <div className="ft-preview-frame">
              <DocumentPreview model={model} label="Statement preview" />
            </div>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Start again?"
        body="This clears your text on this device. Saved copies in your Studio are not affected."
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
