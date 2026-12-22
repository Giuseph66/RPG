import { describe, expect, it } from "vitest";

import { buildEquipmentDefinition, emptyItemDraft, type CampaignItem } from "@domain/campaign/items";
import { asAccountId, asEntityId, asIsoTimestamp, asRulesetId, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { loadPhbPtBrLocal2017 } from "@data/rulepacks/phb-ptbr-local-2017";

import { createCampaignEquipmentRegistry } from "./campaign-equipment";

function item(name: string, uuidTail: string): CampaignItem {
  return {
    id: `custom.item-00000000-0000-4000-8000-${uuidTail}`,
    campaignId: asUuid("00000000-0000-4000-8000-000000000001"),
    schemaVersion: 1,
    revision: asRevision(1),
    createdBy: asAccountId("master-1"),
    rulesetId: asRulesetId("phb-ptbr-local-2017"),
    draft: { ...emptyItemDraft("adventuring-gear"), name },
    createdAt: asIsoTimestamp("2026-12-17T12:00:00.000Z"),
    updatedAt: asIsoTimestamp("2026-12-17T12:00:00.000Z"),
  };
}

describe("createCampaignEquipmentRegistry", () => {
  const loaded = loadPhbPtBrLocal2017();
  if (!loaded.ok) throw new Error(loaded.error.message);
  const base = loaded.value;

  it("resolve itens da campanha por ID sem mexer na enumeração do livro", () => {
    const registry = createCampaignEquipmentRegistry(base);
    const amulet = buildEquipmentDefinition(item("Amuleto do Corvo", "0000000000aa"));
    expect(registry.pack.equipment.get(amulet.id)).toBeUndefined();
    expect(registry.replace([amulet])).toBe(true);
    expect(registry.pack.equipment.get(amulet.id)?.name).toBe("Amuleto do Corvo");
    expect(registry.pack.equipment.has(amulet.id)).toBe(true);
    // Enumerar continua listando só o livro.
    expect([...registry.pack.equipment.keys()]).not.toContain(amulet.id);
    expect(registry.pack.equipment.size).toBe(base.equipment.size);
    // O pack do livro original não é alterado.
    expect(base.equipment.has(amulet.id)).toBe(false);
    // O restante do catálogo continua acessível.
    const bookId = [...base.equipment.keys()][0]!;
    expect(registry.pack.equipment.get(bookId)).toBe(base.equipment.get(bookId));
    expect(registry.pack.manifest).toBe(base.manifest);
  });

  it("avisa só quando o conjunto muda e passa a esquecer itens removidos", () => {
    const registry = createCampaignEquipmentRegistry(base);
    const amulet = buildEquipmentDefinition(item("Amuleto do Corvo", "0000000000aa"));
    expect(registry.replace([])).toBe(false);
    expect(registry.replace([amulet])).toBe(true);
    expect(registry.replace([buildEquipmentDefinition(item("Amuleto do Corvo", "0000000000aa"))])).toBe(false);
    expect(registry.replace([buildEquipmentDefinition(item("Amuleto renomeado", "0000000000aa"))])).toBe(true);
    expect(registry.pack.equipment.get(asEntityId(amulet.id))?.name).toBe("Amuleto renomeado");
    expect(registry.replace([])).toBe(true);
    expect(registry.pack.equipment.get(amulet.id)).toBeUndefined();
    expect(registry.size).toBe(0);
  });
});
