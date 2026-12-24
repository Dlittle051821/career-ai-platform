import type { ReactNode } from "react";
import { AlertTriangle, BadgeCheck, CircleHelp, Info, PencilLine, Sigma, CheckCircle2 } from "lucide-react";

/**
 * Evidence labels and source lists — the Free Tools always say which kind of
 * information the student is looking at (brief §8): a verified fact from an
 * official source, the student's own input, a calculated estimate, an
 * unverified or outdated record, or something unknown. One kind is never
 * shown as another.
 */

export type EvidenceKind = "verified" | "input" | "estimate" | "unverified" | "stale" | "unknown";

const LABEL: Record<EvidenceKind, string> = {
  verified: "Official source",
  input: "Your input",
  estimate: "Calculated estimate",
  unverified: "Not verified",
  stale: "Check again — may be outdated",
  unknown: "Not known",
};

const ICON = { verified: BadgeCheck, input: PencilLine, estimate: Sigma, unverified: AlertTriangle, stale: AlertTriangle, unknown: CircleHelp } as const;

export function EvidenceChip({ kind, children }: { kind: EvidenceKind; children?: ReactNode }) {
  const Icon = ICON[kind];
  return (
    <span className="ft-chip" data-kind={kind}>
      <Icon aria-hidden="true" />
      {children ?? LABEL[kind]}
    </span>
  );
}

export type Source = { label: string; url: string; publisher?: string; checked?: string; note?: string };

export function SourceList({ sources, title = "Sources" }: { sources: readonly Source[]; title?: string }) {
  if (!sources.length) return null;
  return (
    <section aria-label={title}>
      <h3 style={{ fontSize: 15, marginBottom: 10 }}>{title}</h3>
      <ul className="ft-sources">
        {sources.map((s) => (
          <li key={s.url + s.label}>
            <a href={s.url} target="_blank" rel="noopener noreferrer">
              {s.label}
            </a>
            <span className="ft-src-meta">
              {[s.publisher, s.checked ? `checked ${s.checked}` : "", s.note].filter(Boolean).join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warning" | "danger" | "success"; title?: ReactNode; children: ReactNode }) {
  const Icon = tone === "success" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return (
    <div className="ft-notice" data-tone={tone === "info" ? undefined : tone}>
      <Icon aria-hidden="true" />
      <div>
        {title ? <strong>{title} </strong> : null}
        {children}
      </div>
    </div>
  );
}
