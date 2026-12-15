import { ListChecks, Upload } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import { Ring } from "./ui";

/**
 * "Complete your documents" prompt on the Studio hub (approved prototype, 00:00–00:05). The numbers are the
 * database checklist's first-review lines (document_hub_checklist) — nothing is hard-coded.
 */
export function StudioDocumentPrompt({ done, total, attention }: { done: number; total: number; attention: number }) {
  const complete = total > 0 && done === total;
  return (
    <section aria-labelledby="doc-prompt" data-testid="doc-prompt" className="relative overflow-hidden rounded-[var(--radius-card)] border border-primary/10 bg-surface p-5 sm:p-7">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-[var(--brand-ocean)] to-[var(--brand-action)]" />
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4 sm:flex-1">
          <div className="relative">
            <Ring done={done} total={total} />
            <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-primary">
              {done}/{total}
            </span>
          </div>
          <div className="min-w-0">
            <h2 id="doc-prompt" className="text-lg font-semibold text-primary">
              {complete ? "Your first-review documents are in" : "Complete your documents"}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {complete
                ? "Your counsellor will review them before your first guidance session."
                : "Upload the academic documents needed for your Nextwise counselling and application journey."}
            </p>
            <p className="mt-2 text-sm font-semibold text-text">
              {done} of {total} required documents submitted
              {attention ? <span className="font-medium text-warning"> · {attention} needs a new version</span> : null}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:w-56">
          <LinkButton href="/studio/documents" data-testid="prompt-upload" icon={<Upload aria-hidden="true" className="h-4 w-4" />}>
            Upload Documents
          </LinkButton>
          <LinkButton href="/studio/documents#checklist" variant="outline" icon={<ListChecks aria-hidden="true" className="h-4 w-4" />}>
            View Checklist
          </LinkButton>
        </div>
      </div>
      <p className="mt-4 text-xs text-muted">You can keep using every free Nextwise feature while your checklist is incomplete.</p>
    </section>
  );
}
