import type { Metadata } from "next";
import Link from "next/link";
import { UPCOMING_TOOLS } from "@/config/upcoming-tools";
import { listFreeToolDrafts } from "@/app/(site)/tools/actions";
import { DeleteDraftButton } from "@/components/free-tools/DeleteDraftButton";
import "@/styles/free-tools.css";

export const metadata: Metadata = { title: "My saved tools" };
export const dynamic = "force-dynamic";

const fmt = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Student Studio: work saved from the Free Tools (public.free_tool_drafts, owner-only by RLS). */
export default async function StudioToolsPage() {
  const res = await listFreeToolDrafts();
  const byId = new Map(UPCOMING_TOOLS.map((t) => [t.id, t]));
  return (
    <div className="ft" style={{ maxWidth: 960 }}>
      <p className="ft-small ft-muted" style={{ textTransform: "uppercase", letterSpacing: ".08em", fontWeight: 700 }}>
        Studio
      </p>
      <h1 style={{ fontSize: 28, marginTop: 6 }}>My saved tools</h1>
      <p className="ft-muted" style={{ marginTop: 6 }}>
        Work you saved from the <Link href="/tools">Free Tools</Link>. Only you can see it.
      </p>
      <div style={{ marginTop: 20 }}>
        {!res.ok ? (
          <div className="ft-notice" data-tone="warning">
            <p>{res.message}</p>
          </div>
        ) : res.value.length === 0 ? (
          <div className="ft-empty">
            <h3>Nothing saved yet</h3>
            <p>
              Open a <Link href="/tools">free tool</Link> and choose &ldquo;Save to Studio&rdquo;.
            </p>
          </div>
        ) : (
          <ul className="ft-results">
            {res.value.map((d) => {
              const tool = byId.get(d.toolId);
              return (
                <li key={d.id} className="ft-result" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{ minWidth: 0 }}>
                    <h3>{d.title}</h3>
                    <p className="ft-small ft-muted">
                      {tool?.name ?? d.toolId} · saved {fmt(d.updatedAt)}
                    </p>
                  </div>
                  <div className="ft-actions">
                    {tool ? (
                      <Link className="ft-btn" data-variant="primary" data-size="sm" href={`${tool.route}?draft=${d.id}`}>
                        Open
                      </Link>
                    ) : null}
                    <DeleteDraftButton id={d.id} title={d.title} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
