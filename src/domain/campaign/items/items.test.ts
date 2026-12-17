import { describe, expect, it } from "vitest";

import { asAccountId, asEntityId, asIsoTimestamp, asRulesetId, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { minimalCharacter } from "@domain/contracts/fixtures";
import { loadPhbPtBrLocal2017 } from "@data/rulepacks/phb-ptbr-local-2017";
import { deriveCharacter } from "@domain/rules/derived/derive-character";

import {
  buildEquipmentDefinition,
  emptyItemDraft,
  isCampaignItem,
  isCustomEquipmentId,
  isItemProposal,
  validateItemDraft,
  type CampaignItem,
  type ItemDraft,
  type ItemProposal,
} from "./index";

const rulesetId = asRulesetId("phb-ptbr-local-2017");
const amulet: ItemDraft = {
  ...emptyItemDraft("adventuring-gear"),
  name: "Amuleto do Corvo",
  description: "Um amuleto de osso com um corvo gravado.",
  weightGrams: 100,
  valueCp: 5000,
  bonuses: [{ kind: "armor-class", amount: 1 }, { kind: "ability-score", ability: "str", amount: 2 }, { kind: "resistance", damageType: "fire" }],
};
const now = asIsoTimestamp("2026-12-17T12:00:00.000Z");

function campaignItem(draft: ItemDraft = amulet): CampaignItem {
  return {
    id: "custom.item-00000000-0000-4000-8000-0000000000aa",
    campaignId: asUuid("00000000-0000-4000-8000-000000000001"),
    schemaVersion: 1,
    revision: asRevision(0),
    createdBy: asAccountId("master-1"),
    rulesetId,
    draft,
    createdAt: now,
    updatedAt: now,
  };
}

describe("validateItemDraft", () => {
  it("aceita um item simples e normaliza o nome", () => {
    const result = validateItemDraft({ ...amulet, name: "  Amuleto   do Corvo " });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.name).toBe("Amuleto do Corvo");
  });

  it("rejeita nome curto, peso e valor fora dos limites ou fracionados", () => {
    expect(validateItemDraft({ ...amulet, name: "A" }).ok).toBe(false);
    expect(validateItemDraft({ ...amulet, weightGrams: -1 }).ok).toBe(false);
    expect(validateItemDraft({ ...amulet, weightGrams: 1.5 }).ok).toBe(false);
    expect(validateItemDraft({ ...amulet, valueCp: 1e12 }).ok).toBe(false);
  });

  it("exige o bloco certo para cada categoria e recusa blocos fora dela", () => {
    expect(validateItemDraft({ ...amulet, category: "armor" }).ok).toBe(false);
    expect(validateItemDraft({ ...amulet, category: "weapon" }).ok).toBe(false);
    expect(validateItemDraft({ ...amulet, armor: { armorCategory: "light", baseArmorClass: 11, stealthDisadvantage: false } }).ok).toBe(false);
    expect(validateItemDraft({ ...amulet, category: "armor", armor: { armorCategory: "light", baseArmorClass: 11, stealthDisadvantage: false } }).ok).toBe(true);
    expect(validateItemDraft({
      ...amulet,
      category: "weapon",
      weapon: { damageParts: [{ expression: { quantity: 1, faces: 8 }, damageType: "slashing" }], reachCm: 150, abilityPolicy: { kind: "fixed", ability: "str" }, proficiencyCategory: "martial", properties: [] },
    }).ok).toBe(true);
    expect(validateItemDraft({
      ...amulet,
      category: "weapon",
      weapon: { damageParts: [{ expression: { quantity: 1, faces: 9 }, damageType: "slashing" }], reachCm: 150, abilityPolicy: { kind: "fixed", ability: "str" }, proficiencyCategory: "martial", properties: [] },
    }).ok).toBe(false);
  });

  it("limita os bônus a um subconjunto fechado, com valores sensatos", () => {
    expect(validateItemDraft({ ...amulet, bonuses: [{ kind: "armor-class", amount: 11 }] }).ok).toBe(false);
    expect(validateItemDraft({ ...amulet, bonuses: [{ kind: "ability-score", ability: "luck", amount: 1 }] }).ok).toBe(false);
    // Deslocamento livre, em metros, com até duas casas: 5 m, 4,5 m e 1,5 m valem; 3 casas e fora da faixa não.
    for (const meters of [5, 4.5, 1.5, 2, -3, 0.25, 60, -30]) expect(validateItemDraft({ ...amulet, bonuses: [{ kind: "speed", meters }] }).ok).toBe(true);
    for (const meters of [5.123, 61, -31, Number.NaN, Number.POSITIVE_INFINITY]) expect(validateItemDraft({ ...amulet, bonuses: [{ kind: "speed", meters }] }).ok).toBe(false);
    // Vida extra: PV máximos de −100 a +100.
    expect(validateItemDraft({ ...amulet, bonuses: [{ kind: "hit-points-max", amount: 20 }] }).ok).toBe(true);
    expect(validateItemDraft({ ...amulet, bonuses: [{ kind: "hit-points-max", amount: 101 }] }).ok).toBe(false);
    expect(validateItemDraft({ ...amulet, bonuses: [{ kind: "hit-points-max", amount: 2.5 }] }).ok).toBe(false);
    expect(validateItemDraft({ ...amulet, bonuses: [{ kind: "teleport" }] }).ok).toBe(false);
    expect(validateItemDraft({ ...amulet, bonuses: Array.from({ length: 9 }, () => ({ kind: "initiative", amount: 1 })) }).ok).toBe(false);
  });
});

describe("guardas de armazenamento", () => {
  it("reconhecem item da campanha e sugestão válidos", () => {
    expect(isCampaignItem(campaignItem())).toBe(true);
    expect(isCampaignItem({ ...campaignItem(), id: "outro-id" })).toBe(false);
    const proposal: ItemProposal = {
      id: "item-proposal__00000000-0000-4000-8000-0000000000bb",
      campaignId: asUuid("00000000-0000-4000-8000-000000000001"),
      schemaVersion: 1,
      revision: asRevision(0),
      proposedBy: asAccountId("player-2"),
      status: "pending",
      draft: amulet,
      note: "Achado no tesouro do dragão.",
      createdAt: now,
      updatedAt: now,
    };
    expect(isItemProposal(proposal)).toBe(true);
    expect(isItemProposal({ ...proposal, status: "maybe" })).toBe(false);
    expect(isItemProposal({ ...proposal, draft: { ...amulet, name: "" } })).toBe(false);
  });
});

describe("buildEquipmentDefinition", () => {
  it("usa o ID custom e converte os bônus em modificadores do motor", () => {
    const definition = buildEquipmentDefinition(campaignItem());
    expect(isCustomEquipmentId(String(definition.id))).toBe(true);
    expect(definition.name).toBe("Amuleto do Corvo");
    expect(definition.modifiers).toHaveLength(3);
    expect(definition.modifiers?.[0]).toMatchObject({ target: { kind: "armor-class" }, operator: "add", value: { kind: "number", amount: 1 } });
    expect(buildEquipmentDefinition(campaignItem({ ...amulet, bonuses: [] })).modifiers).toBeUndefined();
  });
});

describe("item avulso na derivação da ficha", () => {
  const context = { gameTime: { day: 1, hour: 0, minute: 0 }, availableActions: [], tablePolicies: [] } as const;

  function setup(equippedState: "equipped" | "carried", withDefinition = true) {
    const loaded = loadPhbPtBrLocal2017();
    if (!loaded.ok) throw new Error(loaded.error.message);
    const item = campaignItem();
    const definition = buildEquipmentDefinition(item);
    const pack = withDefinition ? { ...loaded.value, equipment: new Map([...loaded.value.equipment, [definition.id, definition]]) } : loaded.value;
    const subject = {
      ...minimalCharacter,
      raceRef: { rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId("human") },
      classes: [{ classId: asEntityId("fighter"), level: 1, choices: [] }],
      progressionHistory: [{ ...minimalCharacter.progressionHistory[0]!, classId: asEntityId("fighter"), hitPointGain: { kind: "first-level-max" as const, amount: 10 } }],
      hitDiceSpent: [{ classId: asEntityId("fighter"), hitDie: 10 as const, spent: 0 }],
      inventory: [{ id: "77777777-7777-4777-8777-777777777777" as never, equipmentRef: { rulesetId: pack.manifest.id, entityId: definition.id }, quantity: 1, equippedState, notes: "" }],
    };
    const bare = deriveCharacter({ ...subject, inventory: [] }, pack, context);
    const worn = deriveCharacter(subject, pack, context);
    return { bare, worn };
  }

  it("soma CA, atributo e resistência só com o item equipado", () => {
    const { bare, worn } = setup("equipped");
    expect(bare.ok && worn.ok).toBe(true);
    if (!bare.ok || !worn.ok) return;
    expect(worn.value.armorClass.value).toBe(bare.value.armorClass.value + 1);
    const strength = (derived: typeof bare.value) => derived.abilityScores.find((entry) => entry.ability === "str")?.score.value ?? 0;
    expect(strength(worn.value)).toBe(strength(bare.value) + 2);
    expect(worn.value.resistanceProfile.resistances).toContain("fire");
    expect(bare.value.resistanceProfile.resistances).not.toContain("fire");
  });

  it("item desativado continua com o nome, mas não pesa, não vale nem dá bônus", () => {
    const inert = buildEquipmentDefinition({ ...campaignItem(), disabled: true });
    expect(inert).toMatchObject({ name: "Amuleto do Corvo", weightGrams: 0, valueCp: 0 });
    expect(inert.tags).toContain("inactive");
    expect(inert.modifiers).toBeUndefined();
    expect(inert.armor).toBeUndefined();
    expect(inert.weapon).toBeUndefined();
    expect(buildEquipmentDefinition({ ...campaignItem(), disabled: false }).modifiers).toHaveLength(3);
  });

  it("não aplica os bônus quando o item está só carregado", () => {
    const { bare, worn } = setup("carried");
    expect(bare.ok && worn.ok).toBe(true);
    if (!bare.ok || !worn.ok) return;
    expect(worn.value.armorClass.value).toBe(bare.value.armorClass.value);
    expect(worn.value.resistanceProfile.resistances).not.toContain("fire");
  });

  it("segue sem quebrar quando a definição do item avulso ainda não chegou", () => {
    const { worn } = setup("equipped", false);
    if (!worn.ok) throw new Error(JSON.stringify(worn.error));
    expect(worn.ok).toBe(true);
  });

  it("vida extra soma aos PV máximos e deslocamento de 5 m vira +500 cm, só com o item equipado", () => {
    const loaded = loadPhbPtBrLocal2017();
    if (!loaded.ok) throw new Error(loaded.error.message);
    const item = campaignItem({ ...amulet, bonuses: [{ kind: "hit-points-max", amount: 7 }, { kind: "speed", meters: 5 }] });
    const definition = buildEquipmentDefinition(item);
    expect(definition.modifiers?.map((entry) => [entry.target.kind, entry.value])).toEqual([["hit-points-max", { kind: "number", amount: 7 }], ["speed", { kind: "number", amount: 500 }]]);
    const pack = { ...loaded.value, equipment: new Map([...loaded.value.equipment, [definition.id, definition]]) };
    const base = {
      ...minimalCharacter,
      raceRef: { rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId("human") },
      classes: [{ classId: asEntityId("fighter"), level: 1, choices: [] }],
      progressionHistory: [{ ...minimalCharacter.progressionHistory[0]!, classId: asEntityId("fighter"), hitPointGain: { kind: "first-level-max" as const, amount: 10 } }],
      hitDiceSpent: [{ classId: asEntityId("fighter"), hitDie: 10 as const, spent: 0 }],
    };
    const wearing = (equippedState: "equipped" | "carried") => deriveCharacter({ ...base, inventory: [{ id: "88888888-8888-4888-8888-888888888888" as never, equipmentRef: { rulesetId: pack.manifest.id, entityId: definition.id }, quantity: 1, equippedState, notes: "" }] }, pack, { gameTime: { day: 1, hour: 0, minute: 0 }, availableActions: [], tablePolicies: [] });
    const worn = wearing("equipped");
    const stored = wearing("carried");
    expect(worn.ok && stored.ok).toBe(true);
    if (!worn.ok || !stored.ok) return;
    expect(worn.value.hitPointsMax.value).toBe(stored.value.hitPointsMax.value + 7);
    const walk = (derived: typeof worn.value) => derived.speedsCm.find((entry) => entry.kind === "walk")?.value.value ?? 0;
    expect(walk(worn.value)).toBe(walk(stored.value) + 500);
  });
});
