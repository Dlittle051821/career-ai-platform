"use client";

import { useMemo, useState } from "react";
import { Copy, Download, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  annualCsv,
  compute,
  currentMonth,
  EMPTY_LOAN_INPUTS,
  FREQUENCY_LABEL,
  LOAN_SCHEMA_VERSION,
  LOAN_TOOL_ID,
  MAX_LOAN_SCENARIOS,
  monthLabel,
  parseLoanScenarios,
  PHASE_LABEL,
  scheduleCsv,
  toMoney,
  type LoanInputs,
  type LoanScenarios,
} from "@/lib/free-tools/loan";
import { loanAssumptions, loanReportModel } from "@/lib/free-tools/loan-report";
import { CURRENCIES, formatDisplay } from "@/lib/free-tools/money";
import { useLocalDraft } from "@/lib/free-tools/local-draft";
import { CheckboxField, ChoiceGroup, MoneyInput, NumberInput, SelectInput, TextInput } from "../fields";
import { ConfirmDialog, ToastProvider, useToast } from "../feedback";
import { EvidenceChip, Notice } from "../evidence";
import { ExportButtons } from "../ExportButtons";
import { SaveToStudio, useStudioDraft } from "../SaveToStudio";

const LETTERS = ["A", "B", "C"];
const fresh = (k: number): LoanInputs => ({ ...EMPTY_LOAN_INPUTS, label: `Loan ${LETTERS[k]}` });
const INITIAL: LoanScenarios = { active: 0, scenarios: [fresh(0)] };

function today() {
  return new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function downloadText(name: string, text: string) {
  const blob = new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fileSafe = (s: string) => s.replace(/[^A-Za-z0-9 _.-]/g, "").trim().replace(/\s+/g, " ") || "loan";

export function LoanCalculator() {
  return (
    <ToastProvider>
      <Calculator />
    </ToastProvider>
  );
}

function Calculator() {
  const toast = useToast();
  const draft = useLocalDraft<LoanScenarios>(LOAN_TOOL_ID, INITIAL, parseLoanScenarios);
  const { active, scenarios } = draft.state;
  const i = scenarios[active] ?? scenarios[0];
  const [confirmReset, setConfirmReset] = useState(false);

  useStudioDraft(LOAN_TOOL_ID, (payload) => {
    const parsed = parseLoanScenarios(payload);
    if (parsed) draft.replace(parsed);
    return parsed !== null;
  });

  const set = (patch: Partial<LoanInputs>) => draft.setState((s) => ({ ...s, scenarios: s.scenarios.map((x, k) => (k === s.active ? { ...x, ...patch } : x)) }));
  const out = useMemo(() => compute(i), [i]);
  const all = useMemo(() => scenarios.map((s) => ({ s, out: compute(s) })), [scenarios]);
  const err = (k: string) => out.errors[k] ?? null;
  const r = out.result;
  const p = out.plan;
  const c = i.currency;
  const fmt = (minor: bigint) => formatDisplay(toMoney(c, minor));
  const education = i.mode === "education";
  const periodName = education || i.frequency === "monthly" ? "Monthly" : FREQUENCY_LABEL[i.frequency];
  const preparedOn = today();
  const title = i.label.trim() || "Study loan plan";

  function addScenario(copy: boolean) {
    if (scenarios.length >= MAX_LOAN_SCENARIOS) return;
    draft.setState((s) => {
      const k = s.scenarios.length;
      const next = copy ? { ...s.scenarios[s.active], label: `${s.scenarios[s.active].label || "Loan"} (copy)`.slice(0, 40) } : fresh(k);
      return { active: k, scenarios: [...s.scenarios, next] };
    });
  }
  function removeScenario(k: number) {
    if (scenarios.length <= 1) return;
    draft.setState((s) => {
      const list = s.scenarios.filter((_, j) => j !== k);
      return { active: Math.min(s.active, list.length - 1), scenarios: list };
    });
  }

  const principalShare = r && r.totalRepayment > BigInt(0) ? Number((r.borrowed * BigInt(1000)) / (r.borrowed + r.totalInterest)) / 10 : 0;

  return (
    <div className="ft-section ft-grid-2">
      <div>
        {draft.restored ? (
          <div style={{ marginBottom: 16 }}>
            <Notice tone="success" title="Welcome back.">
              Your last loan plan on this device has been restored.
            </Notice>
          </div>
        ) : null}

        <div className="ft-scenarios" role="group" aria-label="Loan scenarios">
          {scenarios.map((s, k) => (
            <button key={k} type="button" aria-pressed={k === active} onClick={() => draft.setState((st) => ({ ...st, active: k }))}>
              {s.label.trim() || `Loan ${LETTERS[k]}`}
            </button>
          ))}
          {scenarios.length < MAX_LOAN_SCENARIOS ? (
            <>
              <button type="button" className="ft-scenario-add" onClick={() => addScenario(false)}>
                <Plus aria-hidden="true" /> New scenario
              </button>
              <button type="button" className="ft-scenario-add" onClick={() => addScenario(true)}>
                <Copy aria-hidden="true" /> Duplicate
              </button>
            </>
          ) : null}
        </div>

        <section className="ft-panel" aria-labelledby="loan-basics">
          <div className="ft-panel-head">
            <div>
              <h2 id="loan-basics">
                <span className="ft-step-no">1</span>Loan
              </h2>
            </div>
          </div>
          <ChoiceGroup
            legend="Type of calculation"
            name="loan-mode"
            value={i.mode}
            onChange={(v) => set({ mode: v as LoanInputs["mode"] })}
            options={[
              { value: "simple", label: "Simple loan (EMI)" },
              { value: "education", label: "Education loan (study period and moratorium)" },
            ]}
          />
          <div className="ft-fields" data-cols="2" style={{ marginTop: 12 }}>
            <TextInput label="Name of this scenario" value={i.label} onChange={(v) => set({ label: v })} maxLength={40} error={err("label")} />
            <SelectInput label="Currency" value={c} onChange={(v) => set({ currency: v as LoanInputs["currency"] })} options={CURRENCIES.map((x) => ({ value: x, label: x }))} />
            {!education ? <MoneyInput label="Loan amount" currency={c} value={i.amount} onChange={(v) => set({ amount: v })} error={err("amount")} placeholder="e.g. 2000000" /> : null}
            <NumberInput label="Annual interest rate" suffix="%" value={i.annualRate} onChange={(v) => set({ annualRate: v })} error={err("annualRate")} hint="From your lender's offer or sanction letter. Nextwise does not suggest rates." />
            <SelectInput
              label="The rate is quoted as"
              value={i.convention}
              onChange={(v) => set({ convention: v as LoanInputs["convention"] })}
              options={[
                { value: "nominal", label: "Nominal annual rate (most loan offers)" },
                { value: "effective", label: "Effective annual rate (APR/AER)" },
              ]}
              hint={i.convention === "nominal" ? "Divided equally across the year's payment periods." : "Converted to the equivalent rate per period, so a year's interest compounds to exactly this rate."}
            />
            <TextInput label={education ? "First disbursement" : "Loan paid out in"} type="month" value={i.startMonth || currentMonth()} onChange={(v) => set({ startMonth: v })} error={err("startMonth")} />
            <NumberInput label={education ? "Repayment period after the moratorium — years" : "Repayment duration — years"} value={i.termYears} onChange={(v) => set({ termYears: v })} error={err("termYears")} />
            <NumberInput label="and months" value={i.termMonths} onChange={(v) => set({ termMonths: v })} error={err("termMonths")} />
            {!education ? (
              <SelectInput
                label="Repayment frequency"
                value={i.frequency}
                onChange={(v) => set({ frequency: v as LoanInputs["frequency"] })}
                options={(["monthly", "quarterly", "annual"] as const).map((f) => ({ value: f, label: FREQUENCY_LABEL[f] }))}
              />
            ) : null}
          </div>
        </section>

        {education ? (
          <section className="ft-panel" aria-labelledby="loan-edu">
            <div className="ft-panel-head">
              <div>
                <h2 id="loan-edu">
                  <span className="ft-step-no">2</span>Course, funding and moratorium
                </h2>
              </div>
            </div>
            <div className="ft-fields" data-cols="2">
              <MoneyInput label="Total education cost" currency={c} value={i.totalCost} onChange={(v) => set({ totalCost: v })} error={err("totalCost")} hint="Tuition, living and other costs for the whole course." />
              <MoneyInput label="Your or your family's contribution" optional currency={c} value={i.contribution} onChange={(v) => set({ contribution: v })} error={err("contribution")} />
              <MoneyInput label="Scholarships and grants" optional currency={c} value={i.scholarships} onChange={(v) => set({ scholarships: v })} error={err("scholarships")} />
              <MoneyInput
                label="Loan amount"
                optional
                currency={c}
                value={i.requested}
                onChange={(v) => set({ requested: v })}
                error={err("requested")}
                hint={p?.need !== null && p?.need !== undefined ? `Leave empty to borrow your funding gap: ${fmt(p.need)}.` : "Leave empty to borrow exactly your funding gap."}
              />
              <NumberInput label="Study period" suffix="months" value={i.studyMonths} onChange={(v) => set({ studyMonths: v })} error={err("studyMonths")} />
              <NumberInput label="Grace period after the course (moratorium)" suffix="months" value={i.graceMonths} onChange={(v) => set({ graceMonths: v })} error={err("graceMonths")} hint="The months after the course before repayment starts. Check your lender's terms." />
              <SelectInput
                label="Disbursement"
                value={i.disbursement}
                onChange={(v) => set({ disbursement: v as LoanInputs["disbursement"] })}
                options={[
                  { value: "one_time", label: "One-time, at the start" },
                  { value: "semester", label: "Per semester (every 6 months)" },
                  { value: "monthly", label: "Monthly during the course" },
                ]}
              />
              <SelectInput
                label="Unpaid interest is added to the balance"
                value={i.capitalisation}
                onChange={(v) => set({ capitalisation: v as LoanInputs["capitalisation"] })}
                options={[
                  { value: "at_repayment", label: "Once, when repayment starts (simple interest)" },
                  { value: "monthly", label: "Every month (compound)" },
                  { value: "annually", label: "Every year" },
                ]}
              />
              <SelectInput
                label="During the course you pay"
                value={i.studyInterest}
                onChange={(v) => set({ studyInterest: v as LoanInputs["studyInterest"] })}
                options={[
                  { value: "accrue", label: "Nothing (interest accrues)" },
                  { value: "pay_interest", label: "The interest each month" },
                  { value: "pay_fixed", label: "A fixed amount each month" },
                ]}
              />
              {i.studyInterest === "pay_fixed" ? <MoneyInput label="Monthly payment during the course" currency={c} value={i.studyFixed} onChange={(v) => set({ studyFixed: v })} error={err("studyFixed")} /> : null}
              <SelectInput
                label="During the grace period you pay"
                value={i.graceInterest}
                onChange={(v) => set({ graceInterest: v as LoanInputs["graceInterest"] })}
                options={[
                  { value: "accrue", label: "Nothing (interest accrues)" },
                  { value: "pay_interest", label: "The interest each month" },
                  { value: "pay_fixed", label: "A fixed amount each month" },
                ]}
              />
              {i.graceInterest === "pay_fixed" ? <MoneyInput label="Monthly payment during the grace period" currency={c} value={i.graceFixed} onChange={(v) => set({ graceFixed: v })} error={err("graceFixed")} /> : null}
            </div>
          </section>
        ) : null}

        <details className="ft-panel ft-more">
          <summary>
            <h2>
              <span className="ft-step-no">{education ? 3 : 2}</span>Fees, rate changes and extra repayments
            </h2>
            <span className="ft-small ft-muted">Optional</span>
          </summary>
          <div className="ft-fields" data-cols="2" style={{ marginTop: 12 }}>
            <SelectInput
              label="Processing fee"
              value={i.feeType}
              onChange={(v) => set({ feeType: v as LoanInputs["feeType"] })}
              options={[
                { value: "none", label: "None" },
                { value: "percent", label: "Percentage of the loan" },
                { value: "fixed", label: "Fixed amount" },
              ]}
            />
            {i.feeType === "percent" ? <NumberInput label="Fee" suffix="%" value={i.feeValue} onChange={(v) => set({ feeValue: v })} error={err("feeValue")} /> : null}
            {i.feeType === "fixed" ? <MoneyInput label="Fee" currency={c} value={i.feeValue} onChange={(v) => set({ feeValue: v })} error={err("feeValue")} /> : null}
            {i.feeType !== "none" ? (
              <SelectInput
                label="The fee is"
                value={i.feeTreatment}
                onChange={(v) => set({ feeTreatment: v as LoanInputs["feeTreatment"] })}
                options={[
                  { value: "upfront", label: "Paid separately, up front" },
                  { value: "financed", label: "Added to the loan" },
                ]}
              />
            ) : null}
            <div className="ft-field" data-span="all">
              <CheckboxField checked={i.rateChange} onChange={(v) => set({ rateChange: v })} label="Test a variable rate: the rate changes once" hint="For a floating-rate loan. The instalment is recalculated over the remaining term." />
            </div>
            {i.rateChange ? (
              <>
                <NumberInput label={education ? "Change after month" : "Change after payment period"} value={i.rateChangeAfter} onChange={(v) => set({ rateChangeAfter: v })} error={err("rateChangeAfter")} hint={education ? "Counted from the first disbursement." : undefined} />
                <NumberInput label="New annual rate" suffix="%" value={i.rateChangeTo} onChange={(v) => set({ rateChangeTo: v })} error={err("rateChangeTo")} />
              </>
            ) : null}
            <MoneyInput label={`Extra payment every ${education || i.frequency === "monthly" ? "month" : "period"} during repayment`} optional currency={c} value={i.extraPerPeriod} onChange={(v) => set({ extraPerPeriod: v })} error={err("extraPerPeriod")} />
            <MoneyInput label="One-off extra payment" optional currency={c} value={i.lumpSum} onChange={(v) => set({ lumpSum: v })} error={err("lumpSum")} />
            {i.lumpSum.trim() ? <NumberInput label="Made with repayment number" value={i.lumpSumPeriod} onChange={(v) => set({ lumpSumPeriod: v })} error={err("lumpSumPeriod")} hint="1 = the first repayment." /> : null}
          </div>
        </details>

        {scenarios.length > 1 ? (
          <section className="ft-panel" aria-labelledby="loan-compare">
            <div className="ft-panel-head">
              <div>
                <h2 id="loan-compare">Compare scenarios</h2>
                <p>Each scenario is calculated with the same rules. Amounts stay in each scenario&rsquo;s own currency.</p>
              </div>
            </div>
            <div className="ft-table-wrap" role="region" aria-label="Scenario comparison" tabIndex={0}>
              <table className="ft-table">
                <thead>
                  <tr>
                    <th scope="col">Scenario</th>
                    <th scope="col" data-num="">
                      Instalment
                    </th>
                    <th scope="col" data-num="">
                      Total interest
                    </th>
                    <th scope="col" data-num="">
                      Total repaid
                    </th>
                    <th scope="col">Ends</th>
                    <th scope="col">
                      <span className="ft-sr">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {all.map(({ s, out: o }, k) => (
                    <tr key={k}>
                      <th scope="row">{s.label.trim() || `Loan ${LETTERS[k]}`}</th>
                      {o.result ? (
                        <>
                          <td data-num="">{formatDisplay(toMoney(s.currency, o.result.instalment))}</td>
                          <td data-num="">{formatDisplay(toMoney(s.currency, o.result.totalInterest))}</td>
                          <td data-num="">{formatDisplay(toMoney(s.currency, o.result.totalRepayment))}</td>
                          <td>{monthLabel(o.result.lastPaymentMonth)}</td>
                        </>
                      ) : (
                        <td colSpan={4} className="ft-muted">
                          Incomplete — open this scenario to finish it.
                        </td>
                      )}
                      <td>
                        <button type="button" className="ft-btn" data-variant="ghost" data-size="sm" onClick={() => removeScenario(k)} aria-label={`Remove ${s.label || `Loan ${LETTERS[k]}`}`}>
                          <Trash2 aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <div className="ft-actions" style={{ marginTop: 16 }}>
          <button type="button" className="ft-btn" data-variant="ghost" onClick={() => setConfirmReset(true)}>
            <RotateCcw aria-hidden="true" />
            Start again
          </button>
        </div>
        <ConfirmDialog
          open={confirmReset}
          title="Start again?"
          confirmLabel="Clear all scenarios"
          destructive
          body="This clears every scenario on this device."
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            draft.replace(INITIAL);
            setConfirmReset(false);
            toast("Cleared. Your saved Studio copies are not affected.");
          }}
        />
      </div>

      <aside className="ft-sticky" aria-label="Loan results">
        <section className="ft-panel" aria-labelledby="loan-result">
          <div className="ft-panel-head">
            <div>
              <h2 id="loan-result">{title}</h2>
              <p>
                <EvidenceChip kind="input" /> <EvidenceChip kind="estimate">Calculated from your inputs</EvidenceChip>
              </p>
            </div>
          </div>
          {!r || !p ? (
            <Notice tone="info" title={Object.keys(out.errors).length ? "Check the highlighted fields." : "Enter your loan details."}>
              The results update as you type.
            </Notice>
          ) : (
            <div className="ft-stack" aria-live="polite">
              <dl className="ft-stats">
                <div className="ft-stat" data-tone="ok">
                  <dt>{periodName} instalment</dt>
                  <dd>
                    {fmt(r.instalment)}
                    <small>
                      from {monthLabel(r.firstPaymentMonth)}
                      {r.instalmentAfterChange !== null ? ` · then ${fmt(r.instalmentAfterChange)}` : ""}
                    </small>
                  </dd>
                </div>
                <div className="ft-stat">
                  <dt>Total interest</dt>
                  <dd>
                    {fmt(r.totalInterest)}
                    <small>effective {r.effectiveAnnualPct}% a year</small>
                  </dd>
                </div>
                <div className="ft-stat">
                  <dt>Total repaid</dt>
                  <dd>
                    {fmt(r.totalRepayment)}
                    <small>borrowed {fmt(r.borrowed)}</small>
                  </dd>
                </div>
                <div className="ft-stat">
                  <dt>Loan repaid by</dt>
                  <dd>
                    {monthLabel(r.lastPaymentMonth)}
                    <small>
                      {r.repaymentPeriodsUsed} {r.repaymentPeriodsUsed === 1 ? "payment" : "payments"}
                    </small>
                  </dd>
                </div>
              </dl>

              {education ? (
                <dl className="ft-kv">
                  <div>
                    <dt>Balance at the end of the course</dt>
                    <dd>{fmt(r.balanceAtGraduation)}</dd>
                  </div>
                  <div>
                    <dt>Interest during the course</dt>
                    <dd>
                      {fmt(r.interestStudy)}
                      {r.paidStudy > BigInt(0) ? ` (you pay ${fmt(r.paidStudy)})` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt>Interest during the grace period</dt>
                    <dd>
                      {fmt(r.interestGrace)}
                      {r.paidGrace > BigInt(0) ? ` (you pay ${fmt(r.paidGrace)})` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt>Balance when repayment starts</dt>
                    <dd>{fmt(r.balanceAtRepaymentStart)}</dd>
                  </div>
                </dl>
              ) : null}
              {p.fee > BigInt(0) ? (
                <p className="ft-small">
                  Processing fee {fmt(p.fee)} ({p.feeTreatment === "financed" ? "added to the loan" : "paid up front"}). Cost of borrowing, interest plus fee: <b>{fmt(r.costOfBorrowing)}</b>.
                </p>
              ) : null}
              {out.extra ? (
                <Notice tone="success" title="Effect of your extra repayments">
                  You save {fmt(out.extra.interestSaved)} in interest and finish {out.extra.periodsSaved} {out.extra.periodsSaved === 1 ? "payment" : "payments"} earlier (without them: {fmt(out.extra.withoutExtras.totalInterest)} interest, last payment{" "}
                  {monthLabel(out.extra.withoutExtras.lastPaymentMonth)}).
                </Notice>
              ) : null}
              {p.notes.map((n) => (
                <Notice key={n} tone="warning">
                  {n}
                </Notice>
              ))}

              <div>
                <p className="ft-label">Principal and interest</p>
                <div className="ft-split" aria-hidden="true">
                  <span style={{ width: `${principalShare}%` }} />
                </div>
                <p className="ft-small ft-muted">
                  Principal {fmt(r.borrowed)} ({principalShare.toFixed(1)}%) · Interest {fmt(r.totalInterest)} ({(100 - principalShare).toFixed(1)}%)
                </p>
              </div>

              <div className="ft-table-wrap" role="region" aria-label="Annual cash flow" tabIndex={0}>
                <table className="ft-table">
                  <caption className="ft-sr">Annual cash flow</caption>
                  <thead>
                    <tr>
                      <th scope="col">Year</th>
                      <th scope="col" data-num="">
                        Interest
                      </th>
                      <th scope="col" data-num="">
                        Payments
                      </th>
                      <th scope="col" data-num="">
                        Balance
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.annual.map((a) => (
                      <tr key={a.year}>
                        <th scope="row">{a.year}</th>
                        <td data-num="">{fmt(a.interest)}</td>
                        <td data-num="">{fmt(a.payments)}</td>
                        <td data-num="">{fmt(a.closing)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <details>
                <summary className="ft-label" style={{ cursor: "pointer" }}>
                  Full schedule ({r.rows.length} {r.rows.length === 1 ? "period" : "periods"})
                </summary>
                <div className="ft-table-wrap ft-schedule" role="region" aria-label="Full repayment schedule" tabIndex={0}>
                  <table className="ft-table">
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">Month</th>
                        <th scope="col">Phase</th>
                        <th scope="col" data-num="">
                          Interest
                        </th>
                        <th scope="col" data-num="">
                          Payment
                        </th>
                        <th scope="col" data-num="">
                          Balance
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.rows.map((x) => (
                        <tr key={x.period}>
                          <td>{x.period}</td>
                          <td>{monthLabel(x.month)}</td>
                          <td>{PHASE_LABEL[x.phase]}</td>
                          <td data-num="">{fmt(x.interest)}</td>
                          <td data-num="">{fmt(x.payment)}</td>
                          <td data-num="">{fmt(x.closing)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>

              <details>
                <summary className="ft-label" style={{ cursor: "pointer" }}>
                  How this is calculated
                </summary>
                <ul className="ft-small" style={{ marginTop: 8, paddingLeft: 18 }}>
                  {loanAssumptions(p).map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </details>

              <ExportButtons getModel={() => loanReportModel(p, r, out.extra, title, preparedOn)} fileTitle={`${fileSafe(title)} loan plan`} formats={["pdf"]} />
              <div className="ft-actions ft-noprint">
                <button type="button" className="ft-btn" data-variant="outline" onClick={() => downloadText(`${fileSafe(title)} schedule.csv`, scheduleCsv(r))}>
                  <Download aria-hidden="true" />
                  Schedule (CSV)
                </button>
                <button type="button" className="ft-btn" data-variant="outline" onClick={() => downloadText(`${fileSafe(title)} annual.csv`, annualCsv(r))}>
                  <Download aria-hidden="true" />
                  Annual (CSV)
                </button>
              </div>
              <p className="ft-small ft-muted">A planning calculation, not a loan offer, an eligibility check or a lender recommendation. Confirm every figure with your lender.</p>
            </div>
          )}
        </section>
        <section className="ft-panel">
          <SaveToStudio toolId={LOAN_TOOL_ID} getPayload={() => draft.state as unknown as Record<string, unknown>} defaultTitle={title} schemaVersion={LOAN_SCHEMA_VERSION} />
        </section>
      </aside>
    </div>
  );
}
