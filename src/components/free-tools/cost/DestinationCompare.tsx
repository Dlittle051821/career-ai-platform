"use client";

import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import { compareScenarios, MAX_SCENARIOS, parseScenarios, scenarioLabel, type Scenario } from "@/lib/free-tools/cost-compare";
import type { CostInputs } from "@/lib/free-tools/cost";
import { formatDisplay, type Money } from "@/lib/free-tools/money";
import { useLocalDraft } from "@/lib/free-tools/local-draft";
import { useToast } from "../feedback";

const KEY = "study-cost-calculator.compare";
const f = (m: Money | null) => (m ? formatDisplay(m) : "—");

/** Compare up to three destinations the student has costed, each in its own currency. */
export function DestinationCompare({ current, currentValid }: { current: CostInputs; currentValid: boolean }) {
  const toast = useToast();
  const store = useLocalDraft<Scenario[]>(KEY, [], parseScenarios);
  const list = store.state;
  const rows = useMemo(() => compareScenarios(list), [list]);

  function addCurrent() {
    if (!currentValid) return toast("Fix the highlighted fields first.", "error");
    if (list.length >= MAX_SCENARIOS) return toast(`You can compare up to ${MAX_SCENARIOS} destinations. Remove one first.`, "error");
    const label = scenarioLabel(current) || `Destination ${list.length + 1}`;
    store.setState((l) => [...l, { id: `s${Date.now().toString(36)}`, label, inputs: structuredClone(current) }]);
    toast(`${label} added to the comparison. Change the form above to cost another destination.`);
  }

  return (
    <section className="ft-panel" aria-labelledby="cc-compare" style={{ marginTop: 20 }}>
      <div className="ft-panel-head">
        <div>
          <h2 id="cc-compare">
            <span className="ft-step-no">7</span>Compare destinations
          </h2>
          <p>Add this budget, change the destination and amounts above, then add the next. Each stays in its own currency; amounts in INR appear only where you entered a rate.</p>
        </div>
      </div>
      <div className="ft-actions">
        <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={addCurrent} disabled={list.length >= MAX_SCENARIOS}>
          <Plus aria-hidden="true" />
          Add this budget to the comparison
        </button>
      </div>
      {rows.length === 0 ? (
        <div className="ft-empty" style={{ marginTop: 12 }}>
          <p>No destinations added yet.</p>
        </div>
      ) : (
        <div className="ft-table-wrap" style={{ marginTop: 12 }} role="region" aria-label="Destination comparison" tabIndex={0}>
          <table className="ft-table">
            <caption className="sr-only">Your destinations compared</caption>
            <thead>
              <tr>
                <th scope="col">Destination</th>
                <th scope="col">Duration</th>
                <th scope="col" data-num="">Monthly living</th>
                <th scope="col" data-num="">First year</th>
                <th scope="col" data-num="">Whole programme</th>
                <th scope="col" data-num="">Funding gap</th>
                <th scope="col" data-num="">Total in INR</th>
                <th scope="col">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row">{r.label}</th>
                  <td>{r.months} months</td>
                  <td data-num="">{f(r.monthlyLiving)}</td>
                  <td data-num="">{f(r.firstYear)}</td>
                  <td data-num="">{f(r.total)}</td>
                  <td data-num="">{f(r.gapTotal)}</td>
                  <td data-num="">{r.totalInInr ? f(r.totalInInr) : <span className="ft-muted">No rate entered</span>}</td>
                  <td>
                    <button type="button" className="ft-icon-btn" aria-label={`Remove ${r.label}`} onClick={() => store.setState((l) => l.filter((x) => x.id !== r.id))}>
                      <Trash2 aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.some((r) => r.totalInInr) ? (
        <p className="ft-small ft-muted" style={{ marginTop: 8 }}>
          INR uses the rate you entered for each destination: {rows.filter((r) => r.totalInInr).map((r) => `${r.label} — ${r.inrRateSource || "your rate"}`).join("; ")}.
        </p>
      ) : null}
    </section>
  );
}
