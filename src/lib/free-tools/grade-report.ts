import type { Block, DocumentModel } from "./document/model";
import { findDestination, RESULT_STATUS_LABEL, type Conversion } from "./grades";

/** PDF model of a conversion: each destination with method, steps, sources and limitations. */
export function gradeReportModel(list: Conversion[], original: string, preparedOn: string): DocumentModel {
  const blocks: Block[] = [
    {
      kind: "table",
      columns: [
        { label: "Destination", width: 2 },
        { label: "Result", width: 2 },
        { label: "Status", width: 3 },
      ],
      rows: list.map((c) => [findDestination(c.destination)?.name ?? c.destination, c.value ? `${c.value}` : "—", RESULT_STATUS_LABEL[c.status]]),
    },
  ];
  for (const c of list) {
    const name = findDestination(c.destination)?.name ?? c.destination;
    blocks.push({ kind: "heading", text: `${name} — ${c.methodName}`, level: 2 });
    blocks.push({
      kind: "keyValue",
      rows: [
        ["Status", RESULT_STATUS_LABEL[c.status]],
        ["Original", c.original],
        ...(c.value ? ([["Result", `${c.value}${c.targetScale ? ` (${c.targetScale})` : ""}`]] as const) : []),
        ...(c.exact && c.exact !== c.value ? ([["Unrounded", c.exact]] as const) : []),
        ...(c.methodVersion ? ([["Method version", c.methodVersion]] as const) : []),
      ],
    });
    if (c.steps.length) blocks.push({ kind: "bullets", items: c.steps.map((t) => [{ text: t }]) });
    if (c.needed.length) blocks.push({ kind: "notice", title: "What is needed", text: c.needed.join(" ") });
    if (c.limitations.length) blocks.push({ kind: "bullets", items: c.limitations.map((t) => [{ text: t, italic: true }]) });
    if (c.sources.length) blocks.push({ kind: "sources", items: c.sources.map((s) => ({ label: `${s.organisation} — ${s.title}`, url: s.url, verified: s.verified })) });
  }
  blocks.push({ kind: "paragraph", tone: "small", runs: [{ text: "Reference estimates only. They are not an admission decision or an official equivalence; the receiving institution or an official assessment decides. No admission chances are implied." }] });
  return { title: "Grade conversion", subtitleLines: [original], branding: "nextwise", template: "classic", footerNote: `Prepared on ${preparedOn}`, blocks };
}
