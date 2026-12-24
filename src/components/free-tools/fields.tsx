"use client";

import { useId, type ReactNode } from "react";

/**
 * Shared, accessible form controls for the Free Tools. Every control has a
 * visible <label>, its hint and error are tied to it with aria-describedby,
 * an error sets aria-invalid, and touch targets are at least 44 px high.
 */

type Base = { label: ReactNode; hint?: ReactNode; error?: string | null; optional?: boolean; span?: "all"; id?: string };

function useIds(id?: string) {
  const auto = useId();
  const base = id ?? `ft${auto.replace(/:/g, "")}`;
  return { input: base, hint: `${base}-hint`, error: `${base}-error` };
}

function describedBy(ids: { hint: string; error: string }, hint: unknown, error: unknown) {
  return [hint ? ids.hint : "", error ? ids.error : ""].filter(Boolean).join(" ") || undefined;
}

export function Field({ label, hint, error, optional, span, htmlFor, children, ids }: Base & { htmlFor: string; children: ReactNode; ids: { hint: string; error: string } }) {
  return (
    <div className="ft-field" data-span={span}>
      <label className="ft-label" htmlFor={htmlFor}>
        {label}
        {optional ? <span className="ft-opt"> (optional)</span> : null}
      </label>
      {children}
      {hint ? (
        <p className="ft-hint" id={ids.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="ft-error" id={ids.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput({
  value,
  onChange,
  type = "text",
  placeholder,
  maxLength = 200,
  autoComplete,
  inputMode,
  ...base
}: Base & { value: string; onChange: (v: string) => void; type?: "text" | "email" | "tel" | "url" | "date" | "month"; placeholder?: string; maxLength?: number; autoComplete?: string; inputMode?: "text" | "decimal" | "numeric" | "email" | "tel" | "url" }) {
  const ids = useIds(base.id);
  return (
    <Field {...base} htmlFor={ids.input} ids={ids}>
      <input
        id={ids.input}
        className="ft-input"
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={autoComplete ?? "off"}
        inputMode={inputMode}
        aria-invalid={base.error ? true : undefined}
        aria-describedby={describedBy(ids, base.hint, base.error)}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

export function TextArea({
  value,
  onChange,
  rows = 4,
  maxLength = 4000,
  counter,
  placeholder,
  ...base
}: Base & { value: string; onChange: (v: string) => void; rows?: number; maxLength?: number; counter?: { text: string; state?: "ok" | "under" | "over" }; placeholder?: string }) {
  const ids = useIds(base.id);
  return (
    <Field {...base} htmlFor={ids.input} ids={ids}>
      <textarea
        id={ids.input}
        className="ft-textarea"
        rows={rows}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={base.error ? true : undefined}
        aria-describedby={[describedBy(ids, base.hint, base.error), counter ? `${ids.input}-count` : ""].filter(Boolean).join(" ") || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {counter ? (
        <p className="ft-counter" id={`${ids.input}-count`} data-state={counter.state} aria-live="polite">
          {counter.text}
        </p>
      ) : null}
    </Field>
  );
}

export type Option = { value: string; label: string };

export function SelectInput({ value, onChange, options, placeholder, ...base }: Base & { value: string; onChange: (v: string) => void; options: readonly Option[]; placeholder?: string }) {
  const ids = useIds(base.id);
  return (
    <Field {...base} htmlFor={ids.input} ids={ids}>
      <select id={ids.input} className="ft-select" value={value} aria-invalid={base.error ? true : undefined} aria-describedby={describedBy(ids, base.hint, base.error)} onChange={(e) => onChange(e.target.value)}>
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** A money amount typed as text (exact parsing in lib/free-tools/money.ts), with the currency shown before it. */
export function MoneyInput({ value, onChange, currency, placeholder = "0.00", ...base }: Base & { value: string; onChange: (v: string) => void; currency: string; placeholder?: string }) {
  const ids = useIds(base.id);
  return (
    <Field {...base} htmlFor={ids.input} ids={ids}>
      <div className="ft-input-affix">
        <span aria-hidden="true">{currency}</span>
        <input
          id={ids.input}
          className="ft-input"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          maxLength={18}
          aria-invalid={base.error ? true : undefined}
          aria-describedby={describedBy(ids, base.hint, base.error)}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </Field>
  );
}

export function NumberInput({ value, onChange, min, max, step, suffix, ...base }: Base & { value: string; onChange: (v: string) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  const ids = useIds(base.id);
  return (
    <Field {...base} htmlFor={ids.input} ids={ids}>
      <div className="ft-input-affix" style={suffix ? undefined : { display: "block" }}>
        {suffix ? <span aria-hidden="true">{suffix}</span> : null}
        <input
          id={ids.input}
          className="ft-input"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          aria-invalid={base.error ? true : undefined}
          aria-describedby={describedBy(ids, base.hint, base.error)}
          data-min={min}
          data-max={max}
          data-step={step}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </Field>
  );
}

export function CheckboxField({ checked, onChange, label, hint, id }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; id?: string }) {
  const ids = useIds(id);
  return (
    <div className="ft-field">
      <label className="ft-check" htmlFor={ids.input}>
        <input id={ids.input} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={hint ? ids.hint : undefined} />
        <span>{label}</span>
      </label>
      {hint ? (
        <p className="ft-hint" id={ids.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function ChoiceGroup({ legend, value, onChange, options, name }: { legend: ReactNode; value: string; onChange: (v: string) => void; options: readonly Option[]; name: string }) {
  return (
    <fieldset className="ft-choice">
      <legend className="ft-label">{legend}</legend>
      {options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
