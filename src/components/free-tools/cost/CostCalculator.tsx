"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { computeCosts, EMPTY_COST_INPUTS, MONTHLY_LABELS, ONE_TIME_LABELS, parseCostInputs, toInr, validateCostInputs, type CostInputs } from "@/lib/free-tools/cost";
import { costCountryName, costReportModel } from "@/lib/free-tools/cost-report";
import { COST_COUNTRIES, VISA_FUNDS } from "@/lib/free-tools/data/visa-funds";
import { crossRate, formatDisplay, parseCostOrZero, parseRate, percentOf, zero, CURRENCIES, type CurrencyCode, type Money } from "@/lib/free-tools/money";
import { useLocalDraft } from "@/lib/free-tools/local-draft";
import { DestinationCompare } from "./DestinationCompare";
import { CheckboxField, ChoiceGroup, MoneyInput, NumberInput, SelectInput, TextInput } from "../fields";
import { ConfirmDialog, ToastProvider, useToast } from "../feedback";
import { EvidenceChip, Notice, SourceList } from "../evidence";
import { ExportButtons } from "../ExportButtons";
import { SaveToStudio, useStudioDraft } from "../SaveToStudio";

export type ReferenceRatesProp = { label: string; date: string; infoUrl: string; eurTo: Record<string, string> } | null;

const TOOL_ID = "study-cost-calculator";

const PERIODS = [
  { value: "semester", label: "per semester" },
  { value: "year", label: "per year" },
  { value: "programme", label: "for the whole programme" },
] as const;

function today() {
  return new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function CostCalculator({ rates }: { rates: ReferenceRatesProp }) {
  return (
    <ToastProvider>
      <Calculator rates={rates} />
    </ToastProvider>
  );
}

function Calculator({ rates }: { rates: ReferenceRatesProp }) {
  const toast = useToast();
  const draft = useLocalDraft<CostInputs>(TOOL_ID, EMPTY_COST_INPUTS, parseCostInputs);
  const i = draft.state;
  const set = (patch: Partial<CostInputs>) => draft.setState((s) => ({ ...s, ...patch }));
  const setMonthly = (k: keyof CostInputs["monthly"], v: string) => draft.setState((s) => ({ ...s, monthly: { ...s.monthly, [k]: v } }));
  const setOneTime = (k: keyof CostInputs["oneTime"], v: string) => draft.setState((s) => ({ ...s, oneTime: { ...s.oneTime, [k]: v } }));
  const setFunding = (patch: Partial<CostInputs["funding"]>) => draft.setState((s) => ({ ...s, funding: { ...s.funding, ...patch } }));
  const [confirmReset, setConfirmReset] = useState(false);

  useStudioDraft(TOOL_ID, (payload) => {
    const parsed = parseCostInputs(payload);
    if (parsed) draft.replace(parsed);
    return parsed !== null;
  });

  const errors = useMemo(() => validateCostInputs(i), [i]);
  const valid = Object.keys(errors).length === 0;
  const result = useMemo(() => (valid ? computeCosts(i) : null), [i, valid]);
  const c = i.currency;
  const fmt = (m: Money) => formatDisplay(m);
  const inr = (m: Money) => {
    const v = result ? toInr(m, result.inr) : null;
    return v ? formatDisplay(v) : null;
  };
  const rule = i.country !== "OTHER" ? VISA_FUNDS[i.country] : null;

  function chooseCountry(code: string) {
    const entry = COST_COUNTRIES.find((x) => x.code === code);
    if (!entry) return;
    set({ country: entry.code, currency: entry.currency ?? i.currency, inrRate: "", inrRateSource: "", inrRateDate: "" });
  }

  function useReferenceRate() {
    if (!rates) return;
    const eurInr = rates.eurTo.INR;
    if (!eurInr) return;
    let rateText: string | null = null;
    if (c === "EUR") rateText = eurInr;
    else if (rates.eurTo[c]) {
      const a = parseRate(eurInr);
      const b = parseRate(rates.eurTo[c]);
      if (a && b) {
        const r = crossRate(a, b);
        // 6 decimals is enough to state; the exact fraction is recomputed from these digits on every calculation.
        const scaled = (r.num * BigInt(1000000) + r.den / BigInt(2)) / r.den;
        rateText = `${scaled / BigInt(1000000)}.${(scaled % BigInt(1000000)).toString().padStart(6, "0")}`;
      }
    }
    if (!rateText) {
      toast(`The reference rates do not include ${c}. Enter a rate yourself.`, "error");
      return;
    }
    set({ inrRate: rateText, inrRateSource: `${rates.label}${c === "EUR" ? "" : ` (cross rate via EUR)`}`, inrRateDate: rates.date });
    toast(`Using the ${rates.label} of ${rates.date}.`);
  }

  const err = (k: string) => errors[k] ?? null;
  const preparedOn = today();
  const model = () => costReportModel(i, result!, preparedOn);
  const place = [i.city.trim(), costCountryName(i)].filter(Boolean).join(", ");

  const breakdown = result
    ? [
        { label: "Tuition and fees", value: result.lines.filter((l) => l.group === "tuition").reduce((a, l) => ({ ...a, minor: a.minor + l.total.minor }), { currency: c, minor: BigInt(0) } as Money) },
        { label: "Living costs", value: result.livingTotal },
        { label: "One-time costs", value: result.oneTime },
        { label: "Contingency", value: result.contingencyTotal },
      ]
    : [];

  return (
    <div className="ft-section ft-grid-2">
      <div>
        {draft.restored ? (
          <div style={{ marginBottom: 16 }}>
            <Notice tone="success" title="Welcome back.">
              Your last budget on this device has been restored.
            </Notice>
          </div>
        ) : null}

        <section className="ft-panel" aria-labelledby="cost-programme">
          <div className="ft-panel-head">
            <div>
              <h2 id="cost-programme">
                <span className="ft-step-no">1</span>Where and what you will study
              </h2>
              <p>The destination sets the currency and the official visa proof-of-funds check.</p>
            </div>
          </div>
          <div className="ft-fields" data-cols="2">
            <SelectInput label="Destination country" value={i.country} onChange={chooseCountry} options={COST_COUNTRIES.map((x) => ({ value: x.code, label: x.name }))} />
            {i.country === "OTHER" ? (
              <SelectInput label="Currency of your budget" value={c} onChange={(v) => set({ currency: v as CurrencyCode })} options={CURRENCIES.filter((x) => x !== "INR").map((x) => ({ value: x, label: x }))} />
            ) : (
              <TextInput label="City" optional value={i.city} onChange={(v) => set({ city: v })} maxLength={80} error={err("city")} hint="Shown on your budget. Living costs vary a lot between cities." />
            )}
            {i.country === "OTHER" ? <TextInput label="City" optional value={i.city} onChange={(v) => set({ city: v })} maxLength={80} error={err("city")} /> : null}
            <SelectInput
              label="Degree level"
              value={i.degreeLevel}
              onChange={(v) => set({ degreeLevel: v as CostInputs["degreeLevel"] })}
              options={[
                { value: "bachelor", label: "Bachelor's" },
                { value: "master", label: "Master's" },
                { value: "phd", label: "Doctorate" },
                { value: "other", label: "Other" },
              ]}
            />
            <SelectInput
              label="University type"
              value={i.universityType}
              onChange={(v) => set({ universityType: v as CostInputs["universityType"] })}
              options={[
                { value: "public", label: "Public" },
                { value: "private", label: "Private" },
                { value: "unknown", label: "Not sure yet" },
              ]}
            />
            <NumberInput label="Programme length" suffix="months" value={i.durationMonths} onChange={(v) => set({ durationMonths: v.replace(/[^\d]/g, "").slice(0, 2) })} error={err("durationMonths")} hint="A two-year master's is 24 months." />
            {i.country === "DK" ? (
              <CheckboxField checked={i.paysTuition} onChange={(v) => set({ paysTuition: v })} label="I will pay tuition fees" hint="In Denmark, students who pay tuition for a full programme do not have to show proof of funds." />
            ) : null}
          </div>
        </section>

        <section className="ft-panel" aria-labelledby="cost-tuition">
          <div className="ft-panel-head">
            <div>
              <h2 id="cost-tuition">
                <span className="ft-step-no">2</span>Tuition and academic fees
              </h2>
              <p>Copy these from your programme&rsquo;s official fees page. Enter 0 if there is no tuition.</p>
            </div>
          </div>
          <div className="ft-fields" data-cols="2">
            <MoneyInput label="Tuition" currency={c} value={i.tuition} onChange={(v) => set({ tuition: v })} error={err("tuition")} />
            <SelectInput label="Tuition is charged" value={i.tuitionPeriod} onChange={(v) => set({ tuitionPeriod: v as CostInputs["tuitionPeriod"] })} options={PERIODS} />
            <MoneyInput label="Academic or semester fees" currency={c} value={i.fees} onChange={(v) => set({ fees: v })} error={err("fees")} hint="E.g. a German semester contribution or student union fee." />
            <SelectInput label="Fees are charged" value={i.feesPeriod} onChange={(v) => set({ feesPeriod: v as CostInputs["feesPeriod"] })} options={PERIODS} />
          </div>
        </section>

        <section className="ft-panel" aria-labelledby="cost-monthly">
          <div className="ft-panel-head">
            <div>
              <h2 id="cost-monthly">
                <span className="ft-step-no">3</span>Monthly living costs
              </h2>
              <p>
                Use your university&rsquo;s cost-of-living page or real listings for your city. Nextwise does not fill these in for you — there is no reliable figure that fits every city and
                lifestyle.
              </p>
            </div>
          </div>
          <div className="ft-fields" data-cols="2">
            {(Object.keys(MONTHLY_LABELS) as (keyof CostInputs["monthly"])[]).map((k) => (
              <MoneyInput key={k} label={MONTHLY_LABELS[k]} currency={c} value={i.monthly[k]} onChange={(v) => setMonthly(k, v)} error={err(`monthly.${k}`)} optional={k === "other"} />
            ))}
          </div>
        </section>

        <section className="ft-panel" aria-labelledby="cost-onetime">
          <div className="ft-panel-head">
            <div>
              <h2 id="cost-onetime">
                <span className="ft-step-no">4</span>One-time costs
              </h2>
              <p>Paid once, usually before or just after you arrive.</p>
            </div>
          </div>
          <div className="ft-fields" data-cols="2">
            {(Object.keys(ONE_TIME_LABELS) as (keyof CostInputs["oneTime"])[]).map((k) => (
              <MoneyInput key={k} label={ONE_TIME_LABELS[k]} currency={c} value={i.oneTime[k]} onChange={(v) => setOneTime(k, v)} error={err(`oneTime.${k}`)} optional={k === "other"} />
            ))}
          </div>
        </section>

        <section className="ft-panel" aria-labelledby="cost-funding">
          <div className="ft-panel-head">
            <div>
              <h2 id="cost-funding">
                <span className="ft-step-no">5</span>Funding
              </h2>
              <p>Money you have, or have been awarded. Only count a scholarship once you have its award letter.</p>
            </div>
          </div>
          <div className="ft-fields" data-cols="2">
            <MoneyInput label="Scholarship" optional currency={c} value={i.funding.scholarship} onChange={(v) => setFunding({ scholarship: v })} error={err("funding.scholarship")} />
            <SelectInput
              label="Scholarship is paid"
              value={i.funding.scholarshipPeriod}
              onChange={(v) => setFunding({ scholarshipPeriod: v as CostInputs["funding"]["scholarshipPeriod"] })}
              options={[
                { value: "month", label: "per month" },
                { value: "year", label: "per year" },
                { value: "programme", label: "in total for the programme" },
              ]}
            />
            <MoneyInput label="Your own savings" optional currency={c} value={i.funding.savings} onChange={(v) => setFunding({ savings: v })} error={err("funding.savings")} hint="Available to you at the start." />
            <MoneyInput label="Family support" optional currency={c} value={i.funding.family} onChange={(v) => setFunding({ family: v })} error={err("funding.family")} hint="The total your family will provide for the whole programme." />
            <MoneyInput label="Education loan" optional currency={c} value={i.funding.loan} onChange={(v) => setFunding({ loan: v })} error={err("funding.loan")} hint="The amount sanctioned, in this currency." />
            <MoneyInput label="Expected part-time income per month" optional currency={c} value={i.funding.partTimeMonthly} onChange={(v) => setFunding({ partTimeMonthly: v })} error={err("funding.partTimeMonthly")} />
            <CheckboxField
              checked={i.funding.countPartTime}
              onChange={(v) => setFunding({ countPartTime: v })}
              label="Count part-time income as funding"
              hint="Off by default: jobs are not guaranteed and student visas limit working hours."
            />
          </div>
          <div style={{ marginTop: 16 }}>
            <ChoiceGroup
              legend="Contingency for unexpected costs"
              name="contingency"
              value={i.contingencyPct}
              onChange={(v) => set({ contingencyPct: v as CostInputs["contingencyPct"] })}
              options={[
                { value: "0", label: "None" },
                { value: "5", label: "5%" },
                { value: "10", label: "10%" },
                { value: "15", label: "15%" },
              ]}
            />
          </div>
        </section>

        <section className="ft-panel" aria-labelledby="cost-currency">
          <div className="ft-panel-head">
            <div>
              <h2 id="cost-currency">
                <span className="ft-step-no">6</span>Show amounts in Indian rupees
              </h2>
              <p>Optional. Nextwise never invents an exchange rate: enter one and where it comes from{rates ? ", or use the official reference rate" : ""}.</p>
            </div>
          </div>
          {c === "INR" ? (
            <p className="ft-small ft-muted">Your budget is already in INR.</p>
          ) : (
            <div className="ft-fields" data-cols="3">
              <NumberInput label={`1 ${c} =`} suffix="INR" value={i.inrRate} onChange={(v) => set({ inrRate: v })} error={err("inrRate")} />
              <TextInput label="Rate source" value={i.inrRateSource} onChange={(v) => set({ inrRateSource: v })} error={err("inrRateSource")} placeholder="e.g. my bank, RBI reference rate" maxLength={120} />
              <TextInput label="Rate date" optional value={i.inrRateDate} onChange={(v) => set({ inrRateDate: v })} placeholder="e.g. 23 December 2026" maxLength={40} />
            </div>
          )}
          {rates && c !== "INR" ? (
            <div className="ft-actions" style={{ marginTop: 12 }}>
              <button type="button" className="ft-btn" data-variant="outline" data-size="sm" onClick={useReferenceRate}>
                Use the {rates.label} ({rates.date})
              </button>
              <a className="ft-small" href={rates.infoUrl} target="_blank" rel="noopener noreferrer">
                About these rates
              </a>
            </div>
          ) : null}
        </section>
        <DestinationCompare current={i} currentValid={valid} />
      </div>

      <aside className="ft-sticky" aria-label="Your budget">
        <section className="ft-panel" aria-labelledby="cost-result">
          <div className="ft-panel-head">
            <div>
              <h2 id="cost-result">Your budget{place ? ` — ${place}` : ""}</h2>
              <p>
                <EvidenceChip kind="input" /> <EvidenceChip kind="estimate">Calculated from your inputs</EvidenceChip>
              </p>
            </div>
          </div>
          {!result ? (
            <Notice tone="warning" title="Check the highlighted fields.">
              The budget updates as soon as every amount is a valid number.
            </Notice>
          ) : (
            <div className="ft-stack" aria-live="polite">
              <dl className="ft-stats">
                <div className="ft-stat">
                  <dt>Monthly living</dt>
                  <dd>
                    {fmt(result.monthlyLiving)}
                    {inr(result.monthlyLiving) ? <small>{inr(result.monthlyLiving)}</small> : null}
                  </dd>
                </div>
                <div className="ft-stat">
                  <dt>First year</dt>
                  <dd>
                    {fmt(result.plannedFirstYear)}
                    <small>{inr(result.plannedFirstYear) ?? `${result.firstYearMonths} months`}</small>
                  </dd>
                </div>
                <div className="ft-stat">
                  <dt>Whole programme</dt>
                  <dd>
                    {fmt(result.plannedTotal)}
                    <small>{inr(result.plannedTotal) ?? `${result.months} months`}</small>
                  </dd>
                </div>
                <div className="ft-stat" data-tone={result.gapTotal.minor > BigInt(0) ? "gap" : "ok"}>
                  <dt>{result.surplusTotal.minor > BigInt(0) ? "Funding left over" : "Funding gap"}</dt>
                  <dd>
                    {fmt(result.surplusTotal.minor > BigInt(0) ? result.surplusTotal : result.gapTotal)}
                    <small>{inr(result.gapTotal) ? `${inr(result.gapTotal)} gap` : `First year gap ${fmt(result.gapFirstYear)}`}</small>
                  </dd>
                </div>
              </dl>

              {result.plannedTotal.minor > BigInt(0) ? (
                <ul className="ft-bars" aria-label="Whole-programme costs by type">
                  {breakdown.map((b) => (
                    <li key={b.label}>
                      <span className="ft-bar-label">
                        <span>{b.label}</span>
                        <span>
                          {fmt(b.value)} · {Math.round(percentOf(b.value, result.plannedTotal))}%
                        </span>
                      </span>
                      <span className="ft-bar" aria-hidden="true">
                        <span style={{ width: `${percentOf(b.value, result.plannedTotal)}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ft-small ft-muted">Enter your costs to see the breakdown.</p>
              )}

              <details>
                <summary className="ft-label" style={{ cursor: "pointer" }}>
                  Itemised breakdown
                </summary>
                <div className="ft-table-wrap" style={{ marginTop: 10 }} role="region" aria-label="Itemised breakdown table" tabIndex={0}>
                  <table className="ft-table">
                    <thead>
                      <tr>
                        <th scope="col">Item</th>
                        <th scope="col" data-num="">
                          First year
                        </th>
                        <th scope="col" data-num="">
                          Programme
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.lines.map((l) => (
                        <tr key={l.label}>
                          <td>{l.label}</td>
                          <td data-num="">{fmt(l.firstYear)}</td>
                          <td data-num="">{fmt(l.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td>Total planned</td>
                        <td data-num="">{fmt(result.plannedFirstYear)}</td>
                        <td data-num="">{fmt(result.plannedTotal)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </details>

              {rule && result.visa ? (
                <div className="ft-stack">
                  <h3 style={{ fontSize: 16 }}>Visa proof of funds — {rule.country}</h3>
                  {result.visa.applies ? (
                    <>
                      <p className="ft-small">
                        <EvidenceChip kind="verified" /> Amount to show for the first year: <strong>{result.visa.required ? fmt(result.visa.required) : "see the official page"}</strong>.{" "}
                        {rule.basis}
                      </p>
                      <Notice title="Not an extra cost.">
                        This is money you must be able to show for the visa. It pays for your living costs — it is not added to your budget.
                      </Notice>
                      {result.visa.belowAuthorityMonthly ? (
                        <Notice tone="warning" title="Your monthly living budget is below the official assumption.">
                          {rule.monthly ? `The authority assumes at least ${fmt(parseCostOrZero(rule.monthly, c) ?? zero(c))} a month.` : ""} Check that your figures are realistic.
                        </Notice>
                      ) : null}
                      {result.visa.required && !result.visa.fundsCoverRequired ? (
                        <Notice tone="warning" title="Funds at the start may not cover the proof amount.">
                          Your savings, family support, loan and first-year scholarship add up to less than the amount to show. Plan how you will meet it.
                        </Notice>
                      ) : null}
                    </>
                  ) : (
                    <p className="ft-small">{rule.exemption}</p>
                  )}
                  <p className="ft-small ft-muted">
                    {rule.validFor} Confirm with the embassy or immigration service before you apply.
                  </p>
                  <SourceList sources={[{ label: rule.source.label, url: rule.source.url, publisher: rule.source.publisher, checked: rule.checkedOn }]} title="Official source" />
                </div>
              ) : i.country !== "OTHER" ? (
                <p className="ft-small ft-muted">The official {rule?.country} amount is published in {rule?.currency}. Choose that currency to compare your budget with it.</p>
              ) : null}

              {i.inrRate && result.inr ? (
                <p className="ft-small ft-muted">
                  INR figures use 1 {c} = {i.inrRate} INR ({i.inrRateSource}
                  {i.inrRateDate ? `, ${i.inrRateDate}` : ""}). Rates change daily.
                </p>
              ) : null}

              <hr className="ft-divider" />
              <ExportButtons getModel={model} fileTitle={`Study budget ${place || "plan"}`} formats={["pdf", "docx"]} printable />
              <SaveToStudio toolId={TOOL_ID} defaultTitle={`Budget — ${place || "my plan"}`} getPayload={() => i as unknown as Record<string, unknown>} />
              <div className="ft-actions">
                <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => setConfirmReset(true)}>
                  <RotateCcw aria-hidden="true" />
                  Start again
                </button>
              </div>
            </div>
          )}
        </section>
      </aside>

      <ConfirmDialog
        open={confirmReset}
        title="Start a new budget?"
        body="This clears every amount on this device. Saved copies in your Studio are not affected."
        confirmLabel="Clear and start again"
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
