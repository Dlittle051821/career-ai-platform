import { MASTER_LOGO } from "@/lib/brand/master-logo";
import { isSafeLink, type Block, type DocumentModel, type Inline } from "@/lib/free-tools/document/model";

/**
 * On-screen rendering of a DocumentModel — the same model the PDF and Word
 * files are made from. React escapes every string, so student text can never
 * become markup. On a phone it reflows to the screen width (no shrunken
 * desktop page); from 640 px it reads like a sheet of paper.
 */

function Runs({ runs }: { runs: Inline[] }) {
  return (
    <>
      {runs.map((r, i) => {
        const inner = r.bold ? <strong>{r.text}</strong> : r.italic ? <em>{r.text}</em> : r.text;
        return isSafeLink(r.link) ? (
          <a key={i} href={r.link} target="_blank" rel="noopener noreferrer">
            {inner}
          </a>
        ) : (
          <span key={i}>{inner}</span>
        );
      })}
    </>
  );
}

function BlockView({ b }: { b: Block }) {
  switch (b.kind) {
    case "heading":
      return b.level === 1 ? <h2>{b.text}</h2> : <h3>{b.text}</h3>;
    case "paragraph":
      return (
        <p className={b.tone ? "ft-muted-line" : undefined}>
          <Runs runs={b.runs} />
        </p>
      );
    case "bullets":
      return (
        <ul>
          {b.items.map((i, k) => (
            <li key={k}>
              <Runs runs={i} />
            </li>
          ))}
        </ul>
      );
    case "entry":
      return (
        <div className="ft-entry">
          <div className="ft-entry-when">{b.when}</div>
          <div>
            <strong>{b.title}</strong>
            {b.subtitle ? <div className="ft-entry-sub">{b.subtitle}</div> : null}
            {(b.lines ?? []).map((l, k) => (
              <div key={k}>{l}</div>
            ))}
            {b.bullets?.length ? (
              <ul>
                {b.bullets.map((l, k) => (
                  <li key={k}>{l}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      );
    case "keyValue":
      return (
        <dl className="ft-kv">
          {b.rows.map(([k, v], i) => (
            <div key={i} style={{ display: "contents" }}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      );
    case "table":
      return (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                {b.columns.map((c, i) => (
                  <th key={i} data-num={c.align === "right" ? "" : undefined} scope="col">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, k) => (
                    <td key={k} data-num={b.columns[k]?.align === "right" ? "" : undefined}>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {b.total ? (
              <tfoot>
                <tr>
                  {b.total.map((v, k) => (
                    <td key={k} data-num={b.columns[k]?.align === "right" ? "" : undefined}>
                      {v}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      );
    case "checklist":
      return (
        <div>
          {b.items.map((i, k) => (
            <div key={k} className="ft-check-line">
              <span aria-hidden="true">{i.done ? "☑" : "☐"}</span>
              <div>
                <span style={{ fontWeight: i.done ? 400 : 700 }}>{i.text}</span>
                <span className="sr-only">{i.done ? " (done)" : " (to do)"}</span>
                {i.tag || i.due ? <div className="ft-muted-line">{[i.tag, i.due ? `Target: ${i.due}` : ""].filter(Boolean).join(" · ")}</div> : null}
                {i.note ? <div className="ft-muted-line" style={{ fontStyle: "italic" }}>{i.note}</div> : null}
              </div>
            </div>
          ))}
        </div>
      );
    case "sources":
      return (
        <div>
          {b.title ? <h3>{b.title}</h3> : null}
          {b.items.map((s, k) => (
            <p key={k} className="ft-muted-line">
              <strong>{s.label}</strong>
              {s.verified ? ` — ${s.verified}` : ""}
              <br />
              {isSafeLink(s.url) ? (
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.url}
                </a>
              ) : (
                s.url
              )}
            </p>
          ))}
        </div>
      );
    case "notice":
      return (
        <div className="ft-doc-notice">
          <strong>{b.title}</strong> {b.text}
        </div>
      );
    case "divider":
      return <hr style={{ border: 0, borderTop: "1px solid #D5DDE8", margin: "10px 0" }} />;
  }
}

export function DocumentPreview({ model, label = "Document preview" }: { model: DocumentModel; label?: string }) {
  return (
    <article className="ft-paper" data-template={model.template} aria-label={label}>
      {model.branding === "nextwise" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="ft-paper-logo" src={MASTER_LOGO.horizontalLight.src} width={MASTER_LOGO.horizontalLight.width} height={MASTER_LOGO.horizontalLight.height} alt="Nextwise" />
      ) : null}
      {/* the page has its own h1; the document's title is the preview's heading */}
      <h2 className="ft-paper-title">{model.title}</h2>
      {(model.subtitleLines ?? []).map((l, i) => (
        <p key={i} className="ft-paper-sub">
          {l}
        </p>
      ))}
      {model.blocks.map((b, i) => (
        <BlockView key={i} b={b} />
      ))}
      {model.footerNote ? <p className="ft-paper-foot">{model.footerNote}</p> : null}
    </article>
  );
}
