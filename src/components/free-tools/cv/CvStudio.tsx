"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowDownWideNarrow, Plus, Trash2, Ruler } from "lucide-react";
import { CV_CONVENTIONS, CV_CONVENTIONS_CHECKED_ON, CV_COUNTRY_OPTIONS, type CvCountry } from "@/lib/free-tools/data/cv-conventions";
import {
  checkCv,
  CV_PURPOSES,
  CV_TEMPLATES,
  cvToModel,
  defaultCv,
  defaultSectionKinds,
  emptyEntry,
  emptyItem,
  newSection,
  parseCv,
  SECTION_LABELS,
  SECTION_SHAPE,
  sortEntriesNewestFirst,
  type CvData,
  type CvEntry,
  type CvPurpose,
  type CvSection,
  type CvSectionKind,
} from "@/lib/free-tools/cv";
import type { DocumentTemplate } from "@/lib/free-tools/document/model";
import { useLocalDraft } from "@/lib/free-tools/local-draft";
import { ChoiceGroup, SelectInput, TextArea, TextInput } from "../fields";
import { ConfirmDialog, ToastProvider, useToast } from "../feedback";
import { EvidenceChip, Notice, SourceList } from "../evidence";
import { DocumentPreview } from "../DocumentPreview";
import { ExportButtons } from "../ExportButtons";
import { SaveToStudio, useStudioDraft } from "../SaveToStudio";

const TOOL_ID = "country-cv-studio";

export function CvStudio() {
  return (
    <ToastProvider>
      <Studio />
    </ToastProvider>
  );
}

type Pending = { kind: "section"; id: string } | { kind: "entry"; sectionId: string; entryId: string } | { kind: "reset" } | null;

function move<T>(list: T[], index: number, delta: number): T[] {
  const j = index + delta;
  if (j < 0 || j >= list.length) return list;
  const next = list.slice();
  [next[index], next[j]] = [next[j], next[index]];
  return next;
}

function Studio() {
  const toast = useToast();
  const draft = useLocalDraft<CvData>(TOOL_ID, defaultCv(), parseCv);
  const cv = draft.state;
  const conv = CV_CONVENTIONS[cv.country];
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [pending, setPending] = useState<Pending>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [addKind, setAddKind] = useState<CvSectionKind>("certifications");

  useStudioDraft(TOOL_ID, (payload) => {
    const parsed = parseCv(payload);
    if (parsed) draft.replace(parsed);
    return parsed !== null;
  });

  const update = (fn: (c: CvData) => CvData) => {
    draft.setState(fn);
    setPages(null);
  };
  const setPersonal = (k: keyof CvData["personal"], v: string) => update((c) => ({ ...c, personal: { ...c.personal, [k]: v } }));
  const setSection = (id: string, fn: (s: CvSection) => CvSection) => update((c) => ({ ...c, sections: c.sections.map((s) => (s.id === id ? fn(s) : s)) }));
  const setEntry = (sid: string, eid: string, patch: Partial<CvEntry>) => setSection(sid, (s) => ({ ...s, entries: s.entries.map((e) => (e.id === eid ? { ...e, ...patch } : e)) }));

  const model = useMemo(() => cvToModel(cv), [cv]);
  const issues = useMemo(() => checkCv(cv, pages), [cv, pages]);
  const errors = issues.filter((i) => i.level === "error");
  const fieldError = (field: string) => issues.find((i) => i.level === "error" && i.field === field)?.message ?? null;

  function changeCountry(country: CvCountry) {
    // Only the guidance changes; nothing the student typed is removed.
    update((c) => ({ ...c, country }));
    toast(`Guidance switched to ${CV_CONVENTIONS[country].name}. Your content is unchanged.`);
  }

  function applyRecommendedOrder() {
    const order = defaultSectionKinds(cv.country, cv.purpose);
    update((c) => {
      const byKind = new Map<CvSectionKind, CvSection[]>();
      for (const s of c.sections) byKind.set(s.kind, [...(byKind.get(s.kind) ?? []), s]);
      const ordered: CvSection[] = [];
      for (const k of order) {
        const have = byKind.get(k);
        if (have?.length) ordered.push(...have);
        else ordered.push(newSection(k));
        byKind.delete(k);
      }
      for (const rest of byKind.values()) ordered.push(...rest);
      return { ...c, sections: ordered };
    });
    toast("Sections arranged in the usual order for this country and purpose.");
  }

  async function measure() {
    const { measurePdfPages } = await import("@/lib/free-tools/document/download");
    const n = await measurePdfPages(model);
    setPages(n);
    if (n) toast(`Your CV is ${n} ${n === 1 ? "page" : "pages"} as a PDF.`);
  }

  const name = cv.personal.fullName.trim();

  return (
    <div className="ft-section">
      <section className="ft-panel" aria-labelledby="cv-setup">
        <div className="ft-panel-head">
          <div>
            <h2 id="cv-setup">
              <span className="ft-step-no">1</span>Destination, purpose and layout
            </h2>
            <p>You can change these at any time — your content stays as it is.</p>
          </div>
        </div>
        <div className="ft-fields" data-cols="3">
          <SelectInput label="Destination country" value={cv.country} onChange={(v) => changeCountry(v as CvCountry)} options={CV_COUNTRY_OPTIONS} />
          <SelectInput label="This CV is for" value={cv.purpose} onChange={(v) => update((c) => ({ ...c, purpose: v as CvPurpose }))} options={CV_PURPOSES} />
          <SelectInput label="Template" value={cv.template} onChange={(v) => update((c) => ({ ...c, template: v as DocumentTemplate }))} options={CV_TEMPLATES} hint={CV_TEMPLATES.find((t) => t.value === cv.template)?.hint} />
        </div>
        <details style={{ marginTop: 16 }} open>
          <summary className="ft-label" style={{ cursor: "pointer" }}>
            What is usual in {conv.name}
          </summary>
          <div className="ft-result" style={{ border: 0, padding: "10px 0 0" }}>
            <dl>
              <dt>Length</dt>
              <dd>{conv.length}</dd>
              <dt>Photo</dt>
              <dd>{conv.photo} The Studio does not add photos; you can add one in the Word file if you choose.</dd>
              <dt>Personal details</dt>
              <dd>{conv.personalDetails}</dd>
              <dt>Structure</dt>
              <dd>{conv.structure}</dd>
              <dt>Tips</dt>
              <dd>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {conv.tips.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </dd>
            </dl>
          </div>
          <p className="ft-small ft-muted" style={{ marginTop: 8 }}>
            Common practice, not a rule — always follow the instructions in the job advert or the university&rsquo;s application page. Checked {CV_CONVENTIONS_CHECKED_ON}.
          </p>
          <div style={{ marginTop: 10 }}>
            <SourceList sources={conv.sources.map((s) => ({ ...s, checked: CV_CONVENTIONS_CHECKED_ON }))} />
          </div>
          <div className="ft-actions" style={{ marginTop: 12 }}>
            <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={applyRecommendedOrder}>
              Use the usual section order
            </button>
          </div>
        </details>
      </section>

      <div className="ft-actions ft-noprint" role="group" aria-label="Show" style={{ margin: "18px 0 0" }} data-mobile-only="">
        <ChoiceGroup
          legend={<span className="sr-only">Show</span>}
          name="cv-view"
          value={view}
          onChange={(v) => setView(v as "edit" | "preview")}
          options={[
            { value: "edit", label: "Edit" },
            { value: "preview", label: "Preview" },
          ]}
        />
      </div>

      <div className="ft-grid-2 ft-section" data-cv-view={view}>
        <div className="ft-cv-editor">
          <section className="ft-panel" aria-labelledby="cv-personal">
            <div className="ft-panel-head">
              <div>
                <h2 id="cv-personal">
                  <span className="ft-step-no">2</span>Personal and contact details
                </h2>
                <p>{conv.personalDetails}</p>
              </div>
            </div>
            <div className="ft-fields" data-cols="2">
              <TextInput label="Full name" value={cv.personal.fullName} onChange={(v) => setPersonal("fullName", v)} error={fieldError("fullName")} autoComplete="name" maxLength={120} />
              <TextInput label="Headline" optional value={cv.personal.headline} onChange={(v) => setPersonal("headline", v)} maxLength={160} hint="E.g. 'Mechanical engineering graduate'." />
              <TextInput label="Email" type="email" value={cv.personal.email} onChange={(v) => setPersonal("email", v)} error={fieldError("email")} autoComplete="email" maxLength={160} />
              <TextInput label="Phone" optional type="tel" value={cv.personal.phone} onChange={(v) => setPersonal("phone", v)} autoComplete="tel" maxLength={60} hint="With country code, e.g. +91." />
              <TextInput label="City" optional value={cv.personal.city} onChange={(v) => setPersonal("city", v)} maxLength={80} />
              <TextInput label="Country" optional value={cv.personal.country} onChange={(v) => setPersonal("country", v)} maxLength={80} />
              <TextInput label="LinkedIn" optional value={cv.personal.linkedin} onChange={(v) => setPersonal("linkedin", v)} maxLength={200} error={issues.find((i) => i.field === "linkedin")?.message} />
              <TextInput label="Website or portfolio" optional value={cv.personal.website} onChange={(v) => setPersonal("website", v)} maxLength={200} />
              {conv.offerDateOfBirth || cv.personal.dateOfBirth ? (
                <TextInput label="Date of birth" optional value={cv.personal.dateOfBirth} onChange={(v) => setPersonal("dateOfBirth", v)} maxLength={40} error={issues.find((i) => i.field === "dateOfBirth")?.message} />
              ) : null}
              {conv.offerNationality || cv.personal.nationality ? <TextInput label="Nationality" optional value={cv.personal.nationality} onChange={(v) => setPersonal("nationality", v)} maxLength={80} /> : null}
              <TextInput label="Work permit or visa status" optional value={cv.personal.workPermit} onChange={(v) => setPersonal("workPermit", v)} maxLength={160} hint="Only if relevant, e.g. 'Eligible for a German student residence permit'." />
            </div>
          </section>

          <section className="ft-panel" aria-labelledby="cv-sections">
            <div className="ft-panel-head">
              <div>
                <h2 id="cv-sections">
                  <span className="ft-step-no">3</span>Sections
                </h2>
                <p>Rename, reorder or remove any section. Empty sections are left out of the CV. Write one point per line.</p>
              </div>
            </div>
            {cv.sections.map((s, idx) => (
              <SectionEditor
                key={s.id}
                section={s}
                index={idx}
                count={cv.sections.length}
                onHeading={(heading) => setSection(s.id, (x) => ({ ...x, heading }))}
                onMove={(d) => update((c) => ({ ...c, sections: move(c.sections, idx, d) }))}
                onRemove={() => setPending({ kind: "section", id: s.id })}
                onText={(text) => setSection(s.id, (x) => ({ ...x, text }))}
                onEntry={(eid, patch) => setEntry(s.id, eid, patch)}
                onAddEntry={() => setSection(s.id, (x) => ({ ...x, entries: [...x.entries, emptyEntry()] }))}
                onMoveEntry={(i, d) => setSection(s.id, (x) => ({ ...x, entries: move(x.entries, i, d) }))}
                onRemoveEntry={(eid) => setPending({ kind: "entry", sectionId: s.id, entryId: eid })}
                onSort={() => {
                  setSection(s.id, (x) => ({ ...x, entries: sortEntriesNewestFirst(x.entries) }));
                  toast(`${s.heading}: sorted newest first.`);
                }}
                onItem={(iid, patch) => setSection(s.id, (x) => ({ ...x, items: x.items.map((it) => (it.id === iid ? { ...it, ...patch } : it)) }))}
                onAddItem={() => setSection(s.id, (x) => ({ ...x, items: [...x.items, emptyItem()] }))}
                onRemoveItem={(iid) => setSection(s.id, (x) => ({ ...x, items: x.items.filter((it) => it.id !== iid) }))}
                errorFor={fieldError}
              />
            ))}
            <div className="ft-actions" style={{ marginTop: 16, alignItems: "flex-end" }}>
              <div style={{ flex: "1 1 220px" }}>
                <SelectInput label="Add a section" value={addKind} onChange={(v) => setAddKind(v as CvSectionKind)} options={(Object.keys(SECTION_LABELS) as CvSectionKind[]).map((k) => ({ value: k, label: SECTION_LABELS[k] }))} />
              </div>
              <button
                type="button"
                className="ft-btn"
                data-variant="outline"
                onClick={() => {
                  update((c) => ({ ...c, sections: [...c.sections, newSection(addKind)] }));
                  toast(`${SECTION_LABELS[addKind]} added at the end.`);
                }}
              >
                <Plus aria-hidden="true" />
                Add section
              </button>
            </div>
          </section>
        </div>

        <aside className="ft-sticky ft-cv-preview" aria-label="Preview and download">
          <section className="ft-panel" aria-labelledby="cv-preview-h">
            <div className="ft-panel-head">
              <div>
                <h2 id="cv-preview-h">Preview</h2>
                <p>
                  <EvidenceChip kind="input">Only what you entered</EvidenceChip>
                </p>
              </div>
              <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={measure}>
                <Ruler aria-hidden="true" />
                {pages ? `${pages} ${pages === 1 ? "page" : "pages"}` : "Check length"}
              </button>
            </div>
            <div className="ft-preview-frame">
              <DocumentPreview model={model} label="CV preview" />
            </div>
            <div className="ft-stack" style={{ marginTop: 16 }}>
              {issues.length ? (
                <div role="region" aria-label="Checks">
                  <h3 style={{ fontSize: 15, marginBottom: 8 }}>Checks</h3>
                  <ul className="ft-sources">
                    {issues.map((i, k) => (
                      <li key={k}>
                        <span className="ft-chip" data-kind={i.level === "error" ? "unverified" : i.level === "warning" ? "estimate" : "input"}>
                          {i.level === "error" ? "Fix" : i.level === "warning" ? "Check" : "Tip"}
                        </span>{" "}
                        {i.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <Notice tone="success" title="No problems found.">
                  Read it through once more before you send it.
                </Notice>
              )}
              <ExportButtons
                getModel={() => model}
                fileTitle={name ? `${name} CV` : "CV"}
                disabledReason={errors.length ? `Fix ${errors.length} ${errors.length === 1 ? "item" : "items"} marked "Fix" before downloading.` : null}
              />
              <SaveToStudio toolId={TOOL_ID} defaultTitle={name ? `CV — ${name} (${conv.name})` : `CV (${conv.name})`} getPayload={() => cv as unknown as Record<string, unknown>} />
              <div className="ft-actions">
                <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => setPending({ kind: "reset" })}>
                  Start a new CV
                </button>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.kind === "reset" ? "Start a new CV?" : pending?.kind === "section" ? "Remove this section?" : "Remove this entry?"}
        body={pending?.kind === "reset" ? "This clears the CV on this device. Saved copies in your Studio are not affected." : "Its content will be removed from this CV."}
        confirmLabel={pending?.kind === "reset" ? "Clear and start again" : "Remove"}
        destructive
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending?.kind === "reset") draft.clear();
          else if (pending?.kind === "section") update((c) => ({ ...c, sections: c.sections.filter((s) => s.id !== pending.id) }));
          else if (pending?.kind === "entry") setSection(pending.sectionId, (s) => ({ ...s, entries: s.entries.filter((e) => e.id !== pending.entryId) }));
          setPending(null);
        }}
      />
    </div>
  );
}

function SectionEditor(props: {
  section: CvSection;
  index: number;
  count: number;
  onHeading: (v: string) => void;
  onMove: (d: number) => void;
  onRemove: () => void;
  onText: (v: string) => void;
  onEntry: (id: string, patch: Partial<CvEntry>) => void;
  onAddEntry: () => void;
  onMoveEntry: (i: number, d: number) => void;
  onRemoveEntry: (id: string) => void;
  onSort: () => void;
  onItem: (id: string, patch: { label?: string; level?: string }) => void;
  onAddItem: () => void;
  onRemoveItem: (id: string) => void;
  errorFor: (field: string) => string | null;
}) {
  const s = props.section;
  const shape = SECTION_SHAPE[s.kind];
  const levelLabel = s.kind === "languages" ? "Level" : "Detail";
  return (
    <div className="ft-item" style={{ marginTop: 12 }}>
      <div className="ft-item-head">
        <strong>{s.heading || SECTION_LABELS[s.kind]}</strong>
        <div className="ft-item-tools">
          <button type="button" className="ft-icon-btn" onClick={() => props.onMove(-1)} disabled={props.index === 0} aria-label={`Move ${s.heading} up`}>
            <ArrowUp aria-hidden="true" />
          </button>
          <button type="button" className="ft-icon-btn" onClick={() => props.onMove(1)} disabled={props.index === props.count - 1} aria-label={`Move ${s.heading} down`}>
            <ArrowDown aria-hidden="true" />
          </button>
          <button type="button" className="ft-icon-btn" onClick={props.onRemove} aria-label={`Remove ${s.heading}`}>
            <Trash2 aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="ft-fields">
        <TextInput label="Section heading" value={s.heading} onChange={props.onHeading} maxLength={80} />
        {shape === "text" ? (
          <TextArea
            label={s.kind === "profile" ? "Profile" : SECTION_LABELS[s.kind]}
            value={s.text}
            onChange={props.onText}
            rows={4}
            maxLength={3000}
            hint={s.kind === "profile" ? "Four to six lines about what you offer for this application. Write it yourself — the Studio never adds claims." : s.kind === "references" ? "E.g. names and contacts of referees, or 'Available on request'." : undefined}
          />
        ) : null}
        {shape === "list" ? (
          <div>
            {s.items.map((it) => (
              <div key={it.id} className="ft-fields" data-cols="2" style={{ alignItems: "end", marginBottom: 10 }}>
                <TextInput label={s.kind === "languages" ? "Language" : "Skill"} value={it.label} onChange={(v) => props.onItem(it.id, { label: v })} maxLength={120} />
                <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                  <div style={{ flex: 1 }}>
                    <TextInput label={levelLabel} optional value={it.level} onChange={(v) => props.onItem(it.id, { level: v })} maxLength={120} hint={s.kind === "languages" ? "E.g. C1 (IELTS 7.5), native, B2." : "E.g. tools you used it with."} />
                  </div>
                  <button type="button" className="ft-icon-btn" onClick={() => props.onRemoveItem(it.id)} aria-label={`Remove ${it.label || "this item"}`}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
            <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={props.onAddItem}>
              <Plus aria-hidden="true" />
              Add {s.kind === "languages" ? "language" : "skill"}
            </button>
          </div>
        ) : null}
        {shape === "entries" ? (
          <div>
            {s.entries.map((e, i) => (
              <fieldset key={e.id} className="ft-item" style={{ marginTop: 10 }}>
                <legend className="sr-only">
                  {s.heading} entry {i + 1}
                </legend>
                <div className="ft-item-head">
                  <strong>{e.title || `Entry ${i + 1}`}</strong>
                  <div className="ft-item-tools">
                    <button type="button" className="ft-icon-btn" onClick={() => props.onMoveEntry(i, -1)} disabled={i === 0} aria-label="Move entry up">
                      <ArrowUp aria-hidden="true" />
                    </button>
                    <button type="button" className="ft-icon-btn" onClick={() => props.onMoveEntry(i, 1)} disabled={i === s.entries.length - 1} aria-label="Move entry down">
                      <ArrowDown aria-hidden="true" />
                    </button>
                    <button type="button" className="ft-icon-btn" onClick={() => props.onRemoveEntry(e.id)} aria-label="Remove entry">
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="ft-fields" data-cols="2">
                  <TextInput label={s.kind === "education" ? "Degree or qualification" : s.kind === "experience" || s.kind === "volunteering" ? "Role" : "Title"} value={e.title} onChange={(v) => props.onEntry(e.id, { title: v })} error={props.errorFor(`${e.id}.title`)} maxLength={200} />
                  <TextInput label={s.kind === "education" ? "Institution" : s.kind === "publications" ? "Journal, conference or publisher" : "Organisation"} optional value={e.organisation} onChange={(v) => props.onEntry(e.id, { organisation: v })} maxLength={200} />
                  <TextInput label="Location" optional value={e.location} onChange={(v) => props.onEntry(e.id, { location: v })} maxLength={120} />
                  <div className="ft-fields" data-cols="2">
                    <TextInput label="From" optional value={e.start} onChange={(v) => props.onEntry(e.id, { start: v })} error={props.errorFor(`${e.id}.start`)} placeholder="2024-09" maxLength={20} />
                    <TextInput label="To" optional value={e.end} onChange={(v) => props.onEntry(e.id, { end: v })} error={props.errorFor(`${e.id}.end`)} placeholder="present" maxLength={20} />
                  </div>
                  <TextArea
                    span="all"
                    label="Details"
                    optional
                    value={e.details}
                    onChange={(v) => props.onEntry(e.id, { details: v })}
                    rows={3}
                    maxLength={3000}
                    hint={s.kind === "education" ? "One point per line, e.g. your grade on its original scale (CGPA 8.4 / 10), thesis, relevant modules." : "One point per line. Start with what you did and what came of it."}
                  />
                </div>
              </fieldset>
            ))}
            <div className="ft-actions" style={{ marginTop: 10 }}>
              <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={props.onAddEntry}>
                <Plus aria-hidden="true" />
                Add entry
              </button>
              {s.entries.length > 1 ? (
                <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={props.onSort}>
                  <ArrowDownWideNarrow aria-hidden="true" />
                  Sort newest first
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
