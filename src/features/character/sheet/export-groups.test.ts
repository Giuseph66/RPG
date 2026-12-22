import { describe, expect, it } from "vitest";

import { ALL_GROUPS, filterPdfData, groupOfField, previewBlocks } from "./export-groups";

const data = {
  name: "Bromm",
  fields: { "Classe e Nível": "Guerreiro 1", STR: 15, STRmod: "+2", Atletismo: "+4", "RB-Atletismo": true, AC: 16, Equipamento: "Machado ×1", PO: 10, Ideais: "Honra", "Campo novo": "fica" },
  spells: [{ name: "Luz", level: 0 }],
  slots: [{ level: 1, spent: 0, total: 2, kind: "spellcasting" }],
  portraitUrl: "blob:retrato",
};

describe("exportar ficha: partes do PDF", () => {
  it("cada campo do formulário pertence a uma parte", () => {
    expect(groupOfField("Classe e Nível")).toBe("identity");
    expect(groupOfField("STRmod")).toBe("abilities");
    expect(groupOfField("Atletismo")).toBe("abilities");
    expect(groupOfField("Check Box 2")).toBe("combat");
    expect(groupOfField("PO")).toBe("equipment");
    expect(groupOfField("Ideais")).toBe("story");
    expect(groupOfField("Campo novo")).toBeUndefined();
  });

  it("só vai o que foi marcado; nome e campos desconhecidos vão sempre", () => {
    const only = filterPdfData(data, new Set(["identity", "combat"]));
    expect(only.name).toBe("Bromm");
    expect(Object.keys(only.fields).sort()).toEqual(["AC", "Campo novo", "Classe e Nível"]);
    expect(only.spells).toBeUndefined();
    expect(only.portraitUrl).toBeUndefined();
    const all = filterPdfData(data, ALL_GROUPS);
    expect(all.spells).toHaveLength(1);
    expect(all.portraitUrl).toBe("blob:retrato");
  });

  it("a prévia mostra os mesmos valores que vão para o PDF", () => {
    const blocks = previewBlocks(data);
    expect(blocks.find((block) => block.id === "abilities")?.abilities?.[0]).toEqual({ short: "FOR", score: "15", mod: "+2" });
    expect(blocks.find((block) => block.id === "abilities")?.rows).toContainEqual(["Perícias", "Atletismo"]);
    expect(blocks.find((block) => block.id === "equipment")?.rows).toContainEqual(["Moedas", "PO 10"]);
    expect(blocks.find((block) => block.id === "proficiencies")?.empty).toBe(true);
  });
});
