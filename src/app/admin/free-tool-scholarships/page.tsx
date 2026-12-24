import type { Metadata } from "next";
import { Card } from "@/components/ui/Card";
import { AdminTable, Td } from "@/components/admin/AdminTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ConfirmSubmitButton } from "@/components/admin/ConfirmSubmitButton";
import { EmptyState } from "@/components/admin/EmptyState";
import { requireAdminRole } from "@/lib/supabase/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { deriveStatus, isStale, STALE_AFTER_DAYS, STATUS_LABELS } from "@/lib/free-tools/scholarships";
import { reviewScholarshipAction } from "./actions";

export const metadata: Metadata = { title: "Free Tools scholarships" };
export const dynamic = "force-dynamic";

/**
 * Review queue for the free Scholarship Explorer (public.free_tool_scholarships).
 * New or changed records arrive as drafts (see scripts/free-tools/scholarship-import.mjs);
 * an admin checks each against its official page, then publishes, re-checks or archives it.
 */
export default async function FreeToolScholarshipsAdminPage() {
  await requireAdminRole(["super_admin", "admin"]);
  const supabase = await createClient();
  const { data, error } = await supabase.from("free_tool_scholarships").select("id, slug, name, destination_country, status, closes_on, opens_on, last_verified_at, verified_by, source_url").order("status").order("last_verified_at");
  const today = new Date().toISOString().slice(0, 10);
  const rows = data ?? [];

  return (
    <div className="max-w-6xl">
      <p className="text-sm font-semibold uppercase tracking-wide text-secondary">Free Tools</p>
      <h1 className="mt-2 text-2xl font-semibold text-primary sm:text-3xl">Scholarship Explorer records</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted">
        Open each record&rsquo;s source page and check every field before publishing or marking it re-checked. Published records not re-checked for {STALE_AFTER_DAYS} days are shown to students as &ldquo;Needs re-checking&rdquo;. Every action is written to the audit log.
      </p>
      <Card className="mt-6">
        {error ? (
          <p className="text-sm text-danger">Records could not be loaded.</p>
        ) : rows.length === 0 ? (
          <EmptyState title="No records" description="Apply migration 0029 or import drafts." />
        ) : (
          <AdminTable headers={["Record", "Status", "Dates", "Last checked", "Actions"]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td>
                  <div className="font-medium text-primary">{r.name}</div>
                  <div className="text-xs text-muted">
                    {r.destination_country} ·{" "}
                    <a className="underline" href={r.source_url} target="_blank" rel="noopener noreferrer">
                      source
                    </a>
                  </div>
                </Td>
                <Td>
                  <StatusBadge status={r.status} />
                </Td>
                <Td>{STATUS_LABELS[deriveStatus(r, today)]}</Td>
                <Td>
                  {r.last_verified_at}
                  {isStale(r.last_verified_at, today) ? <span className="ml-1 text-xs font-semibold text-danger">stale</span> : null}
                  <div className="text-xs text-muted">{r.verified_by}</div>
                </Td>
                <Td>
                  <div className="flex flex-wrap gap-2">
                    <form action={reviewScholarshipAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="action" value="rechecked" />
                      <ConfirmSubmitButton confirmLabel="Confirm re-check">Mark re-checked</ConfirmSubmitButton>
                    </form>
                    {r.status !== "published" ? (
                      <form action={reviewScholarshipAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="action" value="publish" />
                        <ConfirmSubmitButton confirmLabel="Confirm publish">Publish</ConfirmSubmitButton>
                      </form>
                    ) : null}
                    {r.status !== "archived" ? (
                      <form action={reviewScholarshipAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="action" value="archive" />
                        <ConfirmSubmitButton confirmLabel="Confirm archive">Archive</ConfirmSubmitButton>
                      </form>
                    ) : null}
                  </div>
                </Td>
              </tr>
            ))}
          </AdminTable>
        )}
      </Card>
    </div>
  );
}
