import type { ReactNode } from "react";
import Link from "next/link";
import { PageHero } from "@/components/sections/PageHero";
import { FREE_TOOLS_PATH, type UpcomingTool } from "@/config/upcoming-tools";
import "@/styles/free-tools.css";

/**
 * The shared shell of every Free Tool page: the site's own page hero (compact,
 * with breadcrumbs), the free-to-use line, the tool itself, and a plain
 * statement of where the student's information is kept.
 */
export function ToolPage({ tool, intro, children, dataNote }: { tool: UpcomingTool; intro?: ReactNode; children: ReactNode; dataNote?: ReactNode }) {
  return (
    <>
      <PageHero
        size="compact"
        eyebrow="Free tool"
        title={tool.name}
        description={intro ?? tool.description}
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Free Tools", href: FREE_TOOLS_PATH },
          { label: tool.name },
        ]}
        fadeTo="muted"
        id={`tool-${tool.slug}`}
      >
        <ul className="ft-trust" aria-label="About this tool">
          <li>Free to use</li>
          <li>No account needed</li>
          <li>Download your result</li>
        </ul>
      </PageHero>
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
