import { describe, expect, it } from "vitest";

import { equipment, findEquipment, XANATHAR_MAGIC_ITEMS } from "./index";

const ATTUNED_ITEM_IDS = [
  "item-amuleto-do-fragmento-negro",
  "item-boneca-falante",
  "item-chapeu-da-feiticaria",
  "item-dado-do-charlatao",
  "item-instrumento-da-escrita",
  "item-instrumento-de-ilusoes",
  "item-olho-de-ersatz",
  "item-rubi-do-mago-da-guerra",
];

describe("Xanathar common magic item catalog", () => {
  it("integrates all 48 sourced items in the equipment lookup", () => {
    expect(XANATHAR_MAGIC_ITEMS).toHaveLength(48);
    expect(new Set(XANATHAR_MAGIC_ITEMS.map((item) => item.id)).size).toBe(48);
    for (const item of XANATHAR_MAGIC_ITEMS) {
      expect(findEquipment(item.id)).toBe(item);
      expect(equipment).toContain(item);
      expect(item.sourceRefs).toHaveLength(1);
      expect(item.sourceRefs[0]).toMatchObject({
        sourceId: "xanathar-guide-to-everything",
        chapter: "Capítulo 2 — Itens Mágicos",
      });
      expect(item.sourceRefs[0]?.printedPage).toBeGreaterThanOrEqual(136);
      expect(item.sourceRefs[0]?.printedPage).toBeLessThanOrEqual(140);
      expect(item.sourceRefs[0]?.pdfPage).toBe(Number(item.sourceRefs[0]?.printedPage) - 1);
    }
  });

  it("marks absent prices and weights separately from actual zero values", () => {
    for (const item of XANATHAR_MAGIC_ITEMS) {
      expect(item).toMatchObject({ weightKnown: false, valueKnown: false });
      expect(item.weightGrams).toBe(0);
      expect(item.valueCp).toBe(0);
      expect(item.tags).toContain("peso-nao-informado");
      expect(item.tags).toContain("preco-nao-informado");
    }
  });

  it("matches the source attunement requirements", () => {
    const actual = XANATHAR_MAGIC_ITEMS
      .filter((item) => item.tags.includes("requer-sintonizacao"))
      .map((item) => item.id)
      .sort();
    expect(actual).toEqual([...ATTUNED_ITEM_IDS].sort());
  });

  it("keeps the item type and rarity tags for filtering", () => {
    for (const item of XANATHAR_MAGIC_ITEMS) {
      expect(item.tags).toContain("xanathar");
      expect(item.tags).toContain("magic-item");
      expect(item.tags).toContain("raridade:comum");
      expect(item.tags.some((tag) => tag.startsWith("tipo:"))).toBe(true);
    }
    expect(findEquipment("item-espada-lunar")?.category).toBe("weapon");
    expect(findEquipment("item-escudo-da-expressao")?.category).toBe("armor");
  });
});
