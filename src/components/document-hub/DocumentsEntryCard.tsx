import Link from "next/link";
import { ArrowRight, FolderLock } from "lucide-react";

/**
 * UX V2.0 — a direct, always-present way into the Document Hub from the student Studio and Dashboard.
 *
 * It depends only on the Hub being switched on (the caller checks studentDocumentHubEnabled()): not on profile
 * progress, checklist lines, earlier uploads or a successful document query, so a brand-new student can find it.
 * It states nothing about the student's documents; the Hub page itself shows the real state (including an empty
 * state and, while uploads are closed, an honest message).
 */
export function DocumentsEntryCard() {
  return (
    <Link href="/studio/documents" data-testid="documents-entry" className="group block rounded-[var(--radius-card)] focus-visible:outline-2 focus-visible:outline-offset-2">
      <section
        aria-labelledby="documents-entry-title"
        className="flex min-h-[64px] items-center gap-4 rounded-[var(--radius-card)] border border-primary/10 bg-surface px-5 py-4 transition-shadow group-hover:shadow-soft"
      >
        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary-light text-secondary-dark">
          <FolderLock className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="documents-entry-title" className="text-base font-semibold text-primary">
            Documents
          </h2>
          <p className="mt-0.5 text-sm leading-relaxed text-muted">Your private document store: upload, check status and see what your counsellor shared.</p>
        </div>
        <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
      </section>
    </Link>
  );
}
