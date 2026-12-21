import { describe, expect, it } from "vitest";
import { drawXanatharEncounter, encounterCoverage, XANATHAR_ENCOUNTER_TABLES, XANATHAR_EXTRACTED_ENCOUNTER_TABLES } from "./xanathar-encounters";

describe("Xanathar encounter tables", () => {
  it("covers each d100 result exactly once, without overlaps or empty entries", () => {
    expect(XANATHAR_ENCOUNTER_TABLES.length).toBeGreaterThan(0);
    for (const table of XANATHAR_ENCOUNTER_TABLES) {
      for (let roll = 1; roll <= 100; roll++) {
        expect(table.rows.filter(([from, to]) => roll >= from && roll <= to), `${table.id}: ${roll}`).toHaveLength(1);
        expect(drawXanatharEncounter(table, roll)).toBeTruthy();
      }
    }
  });
  it("preserves all extracted environments and reports incomplete tables", () => {
    const all = [...XANATHAR_ENCOUNTER_TABLES, ...XANATHAR_EXTRACTED_ENCOUNTER_TABLES];
    expect(all).toHaveLength(42);
    expect(new Set(all.map((table) => table.environment)).size).toBe(11);
    const incomplete = XANATHAR_EXTRACTED_ENCOUNTER_TABLES.find((table) => table.id === "extracted-0")!;
    expect(encounterCoverage(incomplete).missing).toContain(93);
    expect(incomplete.preliminary).toBe(true);
    for (const table of all) {
      const expected = table.id === "extracted-0" ? [9, 10, 11, 12, 13, 14, 15, 16, 17, 93]
        : table.id === "extracted-40" ? [46] : [];
      expect(encounterCoverage(table), table.id).toEqual({ missing: expected, overlapping: [] });
      expect(table.rows.every(([from, to, text]) => from >= 1 && to <= 100 && from <= to && text.trim().length > 0)).toBe(true);
    }
    expect(encounterCoverage(XANATHAR_ENCOUNTER_TABLES[0]!)).toEqual({ missing: [], overlapping: [] });
  });
  it("uses the correct rows at boundaries and rejects invalid dice", () => {
    const table = XANATHAR_ENCOUNTER_TABLES[0]!;
    expect(drawXanatharEncounter(table, 1)).toContain("tigres");
    expect(drawXanatharEncounter(table, 5)).toContain("tigres");
    expect(drawXanatharEncounter(table, 6)).toContain("meio-ogros");
    expect(drawXanatharEncounter(table, 100)).toContain("remorhazes");
    expect(() => drawXanatharEncounter(table, 0)).toThrow(RangeError);
    expect(() => drawXanatharEncounter(table, 100.1)).toThrow(RangeError);
  });
});
