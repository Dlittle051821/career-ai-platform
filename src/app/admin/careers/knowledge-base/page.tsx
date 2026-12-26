import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { AdminTable, Td } from "@/components/admin/AdminTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ConfirmSubmitButton } from "@/components/admin/ConfirmSubmitButton";
import { EmptyState } from "@/components/admin/EmptyState";
import { requireAdminRole } from "@/lib/supabase/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { applyAcceptedMatchesAction, hideImportedCareersAction, publishReadyOccupationsAction, reviewMatchAction } from "./actions";

export const metadata: Metadata = { title: "Career knowledge base" };
export const dynamic = "force-dynamic";

const STATUSES = ["staged", "review", "ready", "published", "linked", "held_duplicate", "rejected"] as const;

/**
 * NW-GCKB-V1 — the Global Career Knowledge Base workspace: dataset versions,
 * counts per status, field-level quality issues, possible matches with curated
 * careers (held for review), import history and controlled batch publication.
 * Every read is limited by RLS to super_admin and admin.
 */
export default async function CareerKnowledgeBasePage() {
  const admin = await requireAdminRole(["super_admin", "admin"]);
  const supabase = await createClient();

  const counts = await Promise.all(STATUSES.map((s) => supabase.from("occupations").select("id", { count: "exact", head: true }).eq("status", s)));
  const missingSchema = counts.some((c) => c.error?.code === "PGRST205" || c.error?.code === "42P01");
  if (missingSchema) {
    return (
      <div className="max-w-6xl">
        <h1 className="text-2xl font-semibold text-primary">Career knowledge base</h1>
        <Card className="mt-6">
          <EmptyState title="Not set up" description="Apply migration 0031 (supabase/migrations-proposed/nw-gckb-v1) and import the occupation batches first." />
        </Card>
      </div>
    );
  }
  const byStatus = Object.fromEntries(STATUSES.map((s, i) => [s, counts[i].count ?? 0])) as Record<(typeof STATUSES)[number], number>;
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

  const [datasets, runs, review, candidates, imported, curated] = await Promise.all([
    supabase.from("occupation_datasets").select("id, title, version, licence, record_count, retrieved_at, source_url").order("id"),
    supabase.from("occupation_import_runs").select("id, dataset_id, started_at, finished_at, status, counts").order("started_at", { ascending: false }).limit(10),
    supabase.from("occupations").select("id, title, slug, family_key, isco_code, quality, enrichment_status, verified_at").eq("status", "review").order("title").limit(60),
    supabase.from("occupation_match_candidates").select("occupation_id, career_id, score, reason, status").eq("status", "pending").order("score", { ascending: false }).limit(60),
    supabase.from("careers").select("id", { count: "exact", head: true }).eq("origin", "imported").eq("is_active", true),
    supabase.from("careers").select("id", { count: "exact", head: true }).eq("origin", "curated"),
  ]);

  // field-level issues across the review queue
  const issueCounts = new Map<string, number>();
  for (const r of review.data ?? []) for (const reason of ((r.quality as { reasons?: string[] } | null)?.reasons ?? [])) issueCounts.set(reason, (issueCounts.get(reason) ?? 0) + 1);

  // names for pending match candidates
  const occIds = [...new Set((candidates.data ?? []).map((c) => c.occupation_id))];
  const carIds = [...new Set((candidates.data ?? []).map((c) => c.career_id))];
  const [occNames, carNames] = await Promise.all([
    occIds.length ? supabase.from("occupations").select("id, title").in("id", occIds) : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    carIds.length ? supabase.from("careers").select("id, title, slug").in("id", carIds) : Promise.resolve({ data: [] as { id: string; title: string; slug: string }[] }),
  ]);
  const occName = new Map((occNames.data ?? []).map((o) => [o.id, o.title]));
  const car = new Map((carNames.data ?? []).map((c) => [c.id, c]));

  return (
    <div className="max-w-6xl">
      <p className="text-sm font-semibold uppercase tracking-wide text-secondary">Catalogue</p>
      <h1 className="mt-2 text-2xl font-semibold text-primary sm:text-3xl">Career knowledge base</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted">
        Source-backed occupations from ESCO, ISCO-08 and O*NET. Only records that pass the quality gate can be published; possible matches with curated careers are held until reviewed. Publishing never changes a curated career. Imported careers are not used for personalised recommendations.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Canonical occupations", total],
          ["Published (imported careers live)", imported.count ?? 0],
          ["Curated careers (protected)", curated.count ?? 0],
          ["Ready to publish", byStatus.ready],
          ["Held for review", byStatus.review],
          ["Linked to curated careers", byStatus.linked],
          ["Duplicates held", byStatus.held_duplicate],
          ["Recommendation-ready imported", 0],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-primary">{Number(value).toLocaleString("en-IN")}</p>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <h2 className="text-lg font-semibold text-primary">Publication</h2>
        <p className="mt-1 text-sm text-muted">Link accepted curated matches first, then publish ready records in batches. Each action is checked again in the database and written to the audit log.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <form action={applyAcceptedMatchesAction}>
            <ConfirmSubmitButton confirmLabel="Click again to link (content of curated careers is not changed)">Link accepted matches</ConfirmSubmitButton>
          </form>
          <form action={publishReadyOccupationsAction}>
            <input type="hidden" name="batch" value="500" />
            <ConfirmSubmitButton confirmLabel="Click again to publish 500 to the public site">{`Publish next 500 ready (${byStatus.ready.toLocaleString("en-IN")} waiting)`}</ConfirmSubmitButton>
          </form>
          {admin.role === "super_admin" ? (
            <form action={hideImportedCareersAction}>
              <ConfirmSubmitButton confirmLabel="Click again to hide every imported career">Hide all imported careers (rollback)</ConfirmSubmitButton>
            </form>
          ) : null}
        </div>
      </Card>

      <Card className="mt-6">
        <h2 className="text-lg font-semibold text-primary">Datasets</h2>
        {(datasets.data ?? []).length === 0 ? (
          <EmptyState title="No datasets" description="Import 000_datasets.sql." />
        ) : (
          <AdminTable headers={["Dataset", "Version", "Licence", "Records", "Retrieved"]}>
            {(datasets.data ?? []).map((d) => (
              <tr key={d.id}>
                <Td>
                  <a className="font-medium text-primary underline" href={d.source_url} target="_blank" rel="noopener noreferrer">
                    {d.title}
                  </a>
                </Td>
                <Td>{d.version}</Td>
                <Td>{d.licence}</Td>
                <Td>{d.record_count.toLocaleString("en-IN")}</Td>
                <Td>{d.retrieved_at.slice(0, 10)}</Td>
              </tr>
            ))}
          </AdminTable>
        )}
      </Card>

      <Card className="mt-6">
        <h2 className="text-lg font-semibold text-primary">Possible matches with curated careers ({(candidates.data ?? []).length} pending)</h2>
        {(candidates.data ?? []).length === 0 ? (
          <EmptyState title="Nothing to review" description="Every possible match has been decided." />
        ) : (
          <AdminTable headers={["Occupation", "Curated career", "Why", "Decision"]}>
            {(candidates.data ?? []).map((m) => (
              <tr key={`${m.occupation_id}-${m.career_id}`}>
                <Td>{occName.get(m.occupation_id) ?? m.occupation_id}</Td>
                <Td>
                  {car.get(m.career_id) ? (
                    <Link className="underline" href={`/careers/${car.get(m.career_id)!.slug}`}>
                      {car.get(m.career_id)!.title}
                    </Link>
                  ) : (
                    m.career_id
                  )}
                </Td>
                <Td>
                  {m.reason} ({Number(m.score).toFixed(2)})
                </Td>
                <Td>
                  <div className="flex gap-2">
                    {(["accepted", "rejected"] as const).map((decision) => (
                      <form key={decision} action={reviewMatchAction}>
                        <input type="hidden" name="occupation_id" value={m.occupation_id} />
                        <input type="hidden" name="career_id" value={m.career_id} />
                        <input type="hidden" name="decision" value={decision} />
                        <button type="submit" className="rounded-md border border-border px-3 py-1 text-sm font-medium text-primary hover:bg-surface-alt">
                          {decision === "accepted" ? "Same occupation" : "Different"}
                        </button>
                      </form>
                    ))}
                  </div>
                </Td>
              </tr>
            ))}
          </AdminTable>
        )}
      </Card>

      <Card className="mt-6">
        <h2 className="text-lg font-semibold text-primary">Review queue — missing information</h2>
        {issueCounts.size > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {[...issueCounts.entries()].map(([k, v]) => (
              <li key={k} className="rounded-full bg-surface-alt px-3 py-1">
                {k}: <b>{v}</b>
              </li>
            ))}
          </ul>
        ) : null}
        {(review.data ?? []).length === 0 ? (
          <EmptyState title="Queue empty" description="No occupation is waiting for review." />
        ) : (
          <AdminTable headers={["Occupation", "Family", "ISCO", "Issues", "Enrichment", "Checked"]}>
            {(review.data ?? []).map((r) => (
              <tr key={r.id}>
                <Td>{r.title}</Td>
                <Td>{r.family_key}</Td>
                <Td>{r.isco_code ?? "—"}</Td>
                <Td>{((r.quality as { reasons?: string[] } | null)?.reasons ?? []).join("; ") || "—"}</Td>
                <Td>
                  <StatusBadge status={r.enrichment_status} />
                </Td>
                <Td>{r.verified_at}</Td>
              </tr>
            ))}
          </AdminTable>
        )}
      </Card>

      <Card className="mt-6">
        <h2 className="text-lg font-semibold text-primary">Import history</h2>
        {(runs.data ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-muted">No import runs recorded in the database yet. Batch imports record their reports in the release package (report.json).</p>
        ) : (
          <AdminTable headers={["Dataset", "Started", "Finished", "Status", "Counts"]}>
            {(runs.data ?? []).map((r) => (
              <tr key={r.id}>
                <Td>{r.dataset_id}</Td>
                <Td>{r.started_at.slice(0, 16).replace("T", " ")}</Td>
                <Td>{r.finished_at ? r.finished_at.slice(0, 16).replace("T", " ") : "—"}</Td>
                <Td>
                  <StatusBadge status={r.status} />
                </Td>
                <Td>
                  <code className="text-xs">{JSON.stringify(r.counts)}</code>
                </Td>
              </tr>
            ))}
          </AdminTable>
        )}
      </Card>
    </div>
  );
}
