import { describe, expect, it } from "vitest";
import { UPCOMING_TOOLS } from "@/config/upcoming-tools";
import { filterCatalogue } from "./catalogue-filter";

describe("filterCatalogue (kept for later; not shown in the UX V2.0 gallery)", () => {
  it("filters by category and by words in the name, description, category or outputs", () => {
    expect(filterCatalogue(UPCOMING_TOOLS, "all", "")).toHaveLength(10);
    expect(filterCatalogue(UPCOMING_TOOLS, "finance", "").map((t) => t.slug).sort()).toEqual(["study-cost-calculator", "study-loan-calculator"]);
    expect(filterCatalogue(UPCOMING_TOOLS, "all", "  LOAN ").map((t) => t.slug)).toContain("study-loan-calculator");
    expect(filterCatalogue(UPCOMING_TOOLS, "all", "zzz-no-match")).toEqual([]);
  });
});
