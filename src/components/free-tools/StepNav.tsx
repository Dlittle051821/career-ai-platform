"use client";

/** Step indicator + navigation for multi-step tools. Steps are buttons (any step can be opened), the current one is marked aria-current="step". */
export function StepNav({ steps, current, onSelect, done }: { steps: readonly string[]; current: number; onSelect: (i: number) => void; done?: readonly boolean[] }) {
  return (
    <nav aria-label="Steps">
      <ol className="ft-steps">
        {steps.map((s, i) => (
          <li key={s}>
            <button type="button" aria-current={i === current ? "step" : undefined} data-done={done?.[i] ? "" : undefined} onClick={() => onSelect(i)}>
              <span className="ft-step-dot" aria-hidden="true" />
              <span>
                {i + 1}. {s}
              </span>
              {done?.[i] ? <span className="sr-only"> (complete)</span> : null}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function StepFooter({ current, total, onPrev, onNext, nextLabel }: { current: number; total: number; onPrev: () => void; onNext: () => void; nextLabel?: string }) {
  return (
    <div className="ft-actions" style={{ marginTop: 20, justifyContent: "space-between" }}>
      <button type="button" className="ft-btn" data-variant="outline" onClick={onPrev} disabled={current === 0}>
        Back
      </button>
      {current < total - 1 ? (
        <button type="button" className="ft-btn" data-variant="navy" onClick={onNext}>
          {nextLabel ?? "Continue"}
        </button>
      ) : null}
    </div>
  );
}
