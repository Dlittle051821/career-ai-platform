"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Award, Calculator, ClipboardCheck, FileText, GraduationCap, Landmark, ListChecks, PenLine, Scale, Search, Telescope, type LucideIcon } from "lucide-react";
import { AVAILABLE_TOOL_STATUS_LABEL, FREE_TOOL_CATEGORIES, FREE_TOOL_CATEGORY_LABEL, UPCOMING_TOOL_STATUS_LABEL, type FreeToolCategory, type UpcomingToolIcon } from "@/config/upcoming-tools";

export const TOOL_ICONS: Record<UpcomingToolIcon, LucideIcon> = { cv: FileText, calculator: Calculator, checklist: ListChecks, profile: GraduationCap, letter: PenLine, scholarship: Award, eligibility: ClipboardCheck, reality: Telescope, loan: Landmark, grade: Scale };

export type CatalogueCard = { id: string; name: string; text: string; route: string; category: FreeToolCategory; icon: UpcomingToolIcon; outputs: readonly string[]; available: boolean };

/**
 * Search, category filters and the tool cards. Only links — it imports no tool
 * code, so /tools never loads a tool bundle. A card links to its tool only
 * when the server says the tool is available.
 */
export function ToolCatalogue({ cards }: { cards: CatalogueCard[] }) {
  const [tab, setTab] = useState<"all" | FreeToolCategory>("all");
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const used = FREE_TOOL_CATEGORIES.filter((c) => cards.some((x) => x.category === c));
  const shown = (tab === "all" ? cards : cards.filter((c) => c.category === tab)).filter((c) => !query || [c.name, c.text, FREE_TOOL_CATEGORY_LABEL[c.category], ...c.outputs].some((t) => t.toLowerCase().includes(query)));
  return (
    <>
      <div className="ft-catalogue-bar">
        <div className="ft-search">
          <label className="ft-sr" htmlFor="ft-search">
            Search tools
          </label>
          <Search aria-hidden="true" />
          <input id="ft-search" className="ft-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tools, e.g. loan, CV, grade" maxLength={60} autoComplete="off" />
        </div>
        <div className="ft-tabs" role="group" aria-label="Filter tools by category">
          {(["all", ...used] as const).map((t) => (
            <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t === "all" ? "All" : FREE_TOOL_CATEGORY_LABEL[t]}
            </button>
          ))}
        </div>
      </div>
      <p className="ft-sr" role="status" aria-live="polite">
        {shown.length} {shown.length === 1 ? "tool" : "tools"} shown
      </p>
      {shown.length === 0 ? (
        <div className="ft-empty" style={{ marginTop: 16 }}>
          <p>No tool matches &ldquo;{q.trim()}&rdquo;. Try another word or choose All.</p>
        </div>
      ) : null}
      <ul className="ft-cards" data-layout="catalogue">
        {shown.map((c) => {
          const Icon = TOOL_ICONS[c.icon];
          return (
            <li key={c.id}>
              <article className="ft-card" data-category={c.category} data-available={c.available || undefined} aria-labelledby={`tool-${c.id}`}>
                <div className="ft-card-top">
                  <span className="ft-card-icon" aria-hidden="true">
                    <Icon />
                  </span>
                  <span className="ft-card-cat">{FREE_TOOL_CATEGORY_LABEL[c.category]}</span>
                </div>
                <h2 id={`tool-${c.id}`}>{c.name}</h2>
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
