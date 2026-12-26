import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FREE_TOOL_IDS } from "@/config/upcoming-tools";
import { ACADEMIC_TOOL_ID } from "./academic";
import { CHECKLIST_TOOL_ID } from "./checklist";
import { ELIGIBILITY_TOOL_ID } from "./eligibility";
import { SCHOLARSHIP_TOOL_ID } from "./scholarships";
import { SOP_TOOL_ID } from "./sop";
import { CAREER_REALITY_TOOL_ID } from "./career-reality";
import { LOAN_TOOL_ID } from "./loan";
import { GRADE_TOOL_ID } from "./grades";

describe("Free Tools — ids agree everywhere", () => {
  it("every tool's storage id is a catalogue id, and the latest database check (0030) lists exactly the catalogue", () => {
    for (const id of [ACADEMIC_TOOL_ID, CHECKLIST_TOOL_ID, ELIGIBILITY_TOOL_ID, SCHOLARSHIP_TOOL_ID, SOP_TOOL_ID, CAREER_REALITY_TOOL_ID, LOAN_TOOL_ID, GRADE_TOOL_ID, "country-cv-studio", "study-cost-calculator"]) expect(FREE_TOOL_IDS).toContain(id);
    // 0028 created the eight-tool check; 0030 (NW-FT03) replaces it with the ten-tool list.
    const v1 = readFileSync("supabase/migrations-proposed/free-tools-v1/0028_free_tools_v1.sql", "utf8");
    expect(/tool_id in \(([^)]*)\)/.exec(v1)![1].match(/'([a-z-]+)'/g)).toHaveLength(8);
    const sql = readFileSync("supabase/migrations-proposed/nw-ft03/0030_free_tools_ten_tool_ids.sql", "utf8");
    const list = /tool_id in \(([^)]*)\)/.exec(sql)![1].match(/'([a-z-]+)'/g)!.map((s) => s.slice(1, -1));
    expect([...list].sort()).toEqual([...FREE_TOOL_IDS].sort());
  });
});
