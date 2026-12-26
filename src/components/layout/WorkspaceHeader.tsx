import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/ui/Breadcrumbs";
import "@/styles/workspace-header.css";

/**
 * NW-FT03 — the compact header of a functional page (a tool, a search or
 * discovery page, a booking or a dashboard): breadcrumbs, one compact title,
 * at most one line of essential context, and the page's own controls (search,
 * filters, access status) directly beneath. No eyebrow, no slogan, no badges,
 * no illustration — the page's real content starts immediately after it.
 *
 * Marketing, legal and informational pages keep the shared PageHero
 * (src/components/sections/PageHero.tsx, locked by the UI baseline); this
 * header does not replace or restyle it.
 */
export function WorkspaceHeader({
  title,
  id,
  breadcrumbs,
  lead,
  meta,
  actions,
  children,
  width = "default",
}: {
  title: string;
  /** id prefix: the h1 gets `${id}-title` */
  id?: string;
  breadcrumbs?: Crumb[];
  /** one essential line (access status, data scope) — not marketing copy */
  lead?: ReactNode;
  /** small inline facts beside the title (a result count, an availability status) */
  meta?: ReactNode;
  /** compact actions aligned with the title */
  actions?: ReactNode;
  /** the page's primary controls: search field, filters, inputs */
  children?: ReactNode;
  width?: "default" | "wide";
}) {
  const titleId = `${id ?? "page"}-title`;
  return (
    <section className="wsh" data-width={width} aria-labelledby={titleId}>
      <div className="wsh-inner">
        {breadcrumbs ? (
          <div className="wsh-crumbs">
            <Breadcrumbs items={breadcrumbs} />
          </div>
        ) : null}
        <div className="wsh-row">
          <div className="wsh-titles">
            <h1 id={titleId} className="wsh-title">
              {title}
            </h1>
            {meta ? <div className="wsh-meta">{meta}</div> : null}
          </div>
          {actions ? <div className="wsh-actions">{actions}</div> : null}
        </div>
        {lead ? <p className="wsh-lead">{lead}</p> : null}
        {children ? <div className="wsh-controls">{children}</div> : null}
      </div>
    </section>
  );
}
