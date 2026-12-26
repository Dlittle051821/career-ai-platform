import type { ReactNode } from "react";
import Link from "next/link";
import { WorkspaceHeader } from "@/components/layout/WorkspaceHeader";
import { FREE_TOOLS_PATH, type UpcomingTool } from "@/config/upcoming-tools";
import "@/styles/free-tools.css";

/**
 * The shared shell of every Free Tool page (NW-FT03, functionality first):
 * a compact workspace header (breadcrumbs and the tool's name), then the tool's
 * own inputs immediately. Accuracy notices, sources and field help live next
 * to the fields and results they describe, inside each tool. The plain
 * statement of where the student's information is kept stays at the foot.
 *
 * `intro` is kept for compatibility and, when given, is shown as one short
 * line under the title (it should state scope, not promote the tool).
 */
export function ToolPage({ tool, intro, children, dataNote }: { tool: UpcomingTool; intro?: ReactNode; children: ReactNode; dataNote?: ReactNode }) {
  return (
    <>
      <WorkspaceHeader
        id={`tool-${tool.slug}`}
        title={tool.name}
        lead={intro}
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Free Tools", href: FREE_TOOLS_PATH },
          { label: tool.name },
        ]}
      />
      <div className="ft">
        <div className="ft-wrap">{children}</div>
        <div className="ft-wrap">
          <p className="ft-small ft-muted" style={{ marginTop: 40, maxWidth: "60em" }}>
            {dataNote ?? (
              <>
                What you type stays in this browser on this device. Nextwise does not receive it unless you are signed in and choose <em>Save to Studio</em>. Downloads are created on your
                device. <Link href="/privacy">Privacy policy</Link>
              </>
            )}
          </p>
        </div>
      </div>
    </>
  );
}
