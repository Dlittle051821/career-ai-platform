"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MAX_REALITY_CAREERS } from "@/lib/free-tools/career-reality";
import type { CareerOption } from "@/types/career";

/** Choose up to three careers. Works without JavaScript as a plain GET form. */
export function CareerPicker({ options, selected }: { options: CareerOption[]; selected: string[] }) {
  const router = useRouter();
  const [picks, setPicks] = useState<string[]>(() => [...selected, "", "", ""].slice(0, MAX_REALITY_CAREERS));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const list = [...new Set(picks.filter(Boolean))];
    router.push(list.length ? `/tools/career-reality-check?careers=${encodeURIComponent(list.join(","))}` : "/tools/career-reality-check", { scroll: false });
  };
  return (
    <form action="/tools/career-reality-check" method="get" onSubmit={submit} className="ft-panel" aria-labelledby="cr-pick">
      <div className="ft-panel-head">
        <div>
          <h2 id="cr-pick">
            <span className="ft-step-no">1</span>Choose careers
          </h2>
          <p>Pick one career, or up to three to compare side by side.</p>
        </div>
      </div>
      <div className="ft-fields" data-cols="3">
        {picks.map((p, i) => (
          <div key={i} className="ft-field">
            <label className="ft-label" htmlFor={`cr-${i}`}>
              {i === 0 ? "Career" : `Compare with${i === 1 ? "" : " another"}`}
              {i > 0 ? <span className="ft-opt"> (optional)</span> : null}
            </label>
            <select id={`cr-${i}`} className="ft-select" name="careers" value={p} onChange={(e) => setPicks(picks.map((x, j) => (j === i ? e.target.value : x)))}>
              <option value="">{i === 0 ? "Choose a career…" : "None"}</option>
              {options.map((o) => (
                <option key={o.slug} value={o.slug}>
                  {o.title}
                  {o.familyName ? ` — ${o.familyName}` : ""}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <div className="ft-actions" style={{ marginTop: 14 }}>
        <button type="submit" className="ft-btn" data-variant="primary">
          Show reality check
        </button>
      </div>
    </form>
  );
}
