import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { studentDocumentHubEnabled } from "@/lib/document-hub/feature";
import { getMyDocumentHub } from "@/lib/supabase/document-hub";
import { DocumentHub } from "@/components/document-hub/DocumentHub";
import { ErrorNote } from "@/components/document-hub/ui";

export const metadata: Metadata = {
  title: "Your Document Hub",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * Document Hub V1.0 — Student Studio → Documents. Signed-out visitors are redirected by the existing middleware
 * (PROTECTED_PATHS covers /studio). Everything shown comes from document_hub_get_mine() for the signed-in student.
 */
export default async function DocumentHubPage({ searchParams }: { searchParams: Promise<{ tab?: string; doc?: string }> }) {
  if (!studentDocumentHubEnabled()) notFound();
  const sp = await searchParams;
  const hub = await getMyDocumentHub();
  if (!hub.ok) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-semibold text-primary sm:text-3xl">Your Document Hub</h1>
        <div className="mt-6">
          <ErrorNote title="Your documents could not be loaded">{hub.error} Please refresh the page in a moment.</ErrorNote>
        </div>
      </div>
    );
  }
  const doc = typeof sp.doc === "string" && /^[0-9a-f-]{36}$/i.test(sp.doc) ? sp.doc : null;
  return <DocumentHub snapshot={hub.data} initialTab={sp.tab === "shared" ? "shared" : "yours"} focusId={doc} />;
}
