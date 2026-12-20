import { describe, expect, it } from "vitest";
import { XANATHAR_MAGIC_ITEMS } from "@data/equipment/xanathar";
import { XANATHAR_COMPENDIUM_ITEMS } from "./xanathar";
import { drawXanatharName, XANATHAR_NAME_GROUPS, XANATHAR_NAME_ROWS } from "./xanathar-names";

describe("Xanathar DM catalog", () => {
  it("adds all 48 magic items with assisted source refs and no fabricated price or weight", () => {
    const items = XANATHAR_MAGIC_ITEMS;
    expect(items).toHaveLength(48);
    expect(new Set(items.map((item) => item.id)).size).toBe(48);
    expect(items.every((item) => item.tags.includes("revisao-assistida"))).toBe(true);
    expect(items.every((item) => item.sourceRefs[0]?.sourceId === "xanathar-guide-to-everything")).toBe(true);
    expect(items.every((item) => item.valueCp === 0 && item.weightGrams === 0)).toBe(true);
    expect(items.every((item) => item.description?.includes("valores 0 são marcadores"))).toBe(true);
  });

  it("publishes source-linked master references and all 55 name tables", () => {
    const dm = XANATHAR_COMPENDIUM_ITEMS;
    expect(dm.length).toBeGreaterThan(20);
    expect(new Set(dm.map((item) => "id" in item.definition ? String(item.definition.id) : "")).size).toBe(dm.length);
    expect(dm.every((item) => item.definition.sourceRefs[0]?.sourceId === "xanathar-guide-to-everything")).toBe(true);
    expect(XANATHAR_NAME_GROUPS).toHaveLength(55);
    expect(XANATHAR_NAME_ROWS.length).toBe(2748);
  });

  it("exposes usable procedures for traps and downtime in the catalog", () => {
    const textFor = (id: string) => {
      const item = XANATHAR_COMPENDIUM_ITEMS.find((entry) => "id" in entry.definition && entry.definition.id === id);
      expect(item && "kind" in item.definition && item.definition.kind).toBe("book-rule");
      return item && "kind" in item.definition && item.definition.kind === "book-rule" ? item.definition.text : "";
    };
    expect(textFor("xan-simple-traps")).toContain("CD 15");
    expect(textFor("xan-crafting-items")).toContain("lendário 50 / 100.000 po");
    expect(textFor("xan-crime")).toContain("Zero sucessos");
    expect(textFor("xan-pit-fighting")).toContain("0, 50, 100 ou 200 po");
    expect(textFor("xan-training")).toContain("25 po por semana");
  });

  it("draws the indexed d100 row and keeps source gaps visible", () => {
    const group = XANATHAR_NAME_GROUPS[0]!;
    const matching = XANATHAR_NAME_ROWS.find((row) => row.group === group)!;
    expect(drawXanatharName(group, matching.from)).toBe(matching.name);
    expect(drawXanatharName("Arábico, Feminino", 99)).toBeUndefined();
    expect(() => drawXanatharName(group, 101)).toThrow(RangeError);
  });
});
