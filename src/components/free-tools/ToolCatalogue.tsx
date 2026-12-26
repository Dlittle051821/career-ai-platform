"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Award, Calculator, ClipboardCheck, FileText, GraduationCap, ListChecks, PenLine, Telescope, type LucideIcon } from "lucide-react";
import { AVAILABLE_TOOL_STATUS_LABEL, FREE_TOOL_CATEGORY_LABEL, UPCOMING_TOOL_STATUS_LABEL, type FreeToolCategory, type UpcomingToolIcon } from "@/config/upcoming-tools";

export const TOOL_ICONS: Record<UpcomingToolIcon, LucideIcon> = { cv: FileText, calculator: Calculator, checklist: ListChecks, profile: GraduationCap, letter: PenLine, scholarship: Award, eligibility: ClipboardCheck, reality: Telescope };

export type CatalogueCard = { id: string; name: string; text: string; route: string; category: FreeToolCategory; icon: UpcomingToolIcon; outputs: readonly string[]; available: boolean };

/**
 * The eight cards with the All / Career / Study Abroad / Applications tabs.
 * Only links — it imports no tool code, so /tools never loads a tool bundle.
 * A card links to its tool only when the server says the tool is available.
 */
export function ToolCatalogue({ cards }: { cards: CatalogueCard[] }) {
  const [tab, setTab] = useState<"all" | FreeToolCategory>("all");
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const shown = (tab === "all" ? cards : cards.filter((c) => c.category === tab)).filter((c) => !query || [c.name, c.text, ...c.outputs].some((t) => t.toLowerCase().includes(query)));
  return (
    <>
      <div className="ft-field" style={{ maxWidth: 420, marginTop: 14 }}>
        <label className="ft-label" htmlFor="ft-search">
          Search tools
        </label>
        <input id="ft-search" className="ft-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. CV, budget, scholarship" maxLength={60} autoComplete="off" />
      </div>
      <div className="ft-tabs" role="group" aria-label="Filter tools by category">
        {(["all", "career", "study_abroad", "applications"] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t === "all" ? "All Tools" : FREE_TOOL_CATEGORY_LABEL[t]}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="ft-empty" style={{ marginTop: 16 }} role="status">
          <p>No tool matches &ldquo;{q.trim()}&rdquo;. Try another word or choose All Tools.</p>
        </div>
      ) : null}
      <ul className="ft-cards" aria-live="polite">
        {shown.map((c) => {
          const Icon = TOOL_ICONS[c.icon];
          return (
            <li key={c.id}>
              <article className="ft-card" data-category={c.category} data-available={c.available || undefined} aria-labelledby={`tool-${c.id}`}>
                <span className="ft-card-icon" aria-hidden="true">
                  <Icon />
                </span>
                <h3 id={`tool-${c.id}`}>{c.name}</h3>
                <p>{c.text}</p>
                {c.available ? (
                  <ul aria-label="You get">
                    {c.outputs.map((o) => (
                      <li key={o}>{o}</li>
                    ))}
                  </ul>
                ) : null}
                <div className="ft-card-foot">
                  <span className="ft-status" data-available={c.available || undefined}>
                    {c.available ? AVAILABLE_TOOL_STATUS_LABEL : UPCOMING_TOOL_STATUS_LABEL}
                  </span>
                  {c.available ? (
                    <Link className="ft-btn" data-variant="primary" data-size="sm" href={c.route} aria-label={`Open ${c.name}`}>
                      Open Tool
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </>
  );
}
