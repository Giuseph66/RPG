import { describe, expect, it } from "vitest";

import { asEntityId, asUuid } from "@domain/contracts/ids";
import { minimalCharacter } from "@domain/contracts/fixtures";
import { loadPhbPtBrLocal2017 } from "@data/rulepacks/phb-ptbr-local-2017";
import { TASHA_RANGER_SUPPLEMENT_ID } from "@data/rulepacks/optional-supplements";
import { applyLevelUp, buildLevelUpPreview, getProgressionStatus, grantExperience } from ".";
import type { ChoiceDefinition } from "@domain/contracts/primitives";

const loaded = loadPhbPtBrLocal2017();
if (!loaded.ok) throw new Error(loaded.error.message);
const catalog = loaded.value;
const fighter = asEntityId("fighter");
const ref = (entityId: string) => ({ rulesetId: catalog.manifest.id, entityId: asEntityId(entityId) });
const baseRequest = { classId: fighter, hitPointGain: { kind: "fixed-average" as const, amount: 5 }, choices: [] };

describe("progressão de personagem", () => {
  it("calcula os limiares XP, PB e o limite do nível 20", () => {
    const below = getProgressionStatus(6499, 4, catalog);
    const eligible = getProgressionStatus(6500, 4, catalog);
    expect(below.ok && below.value.eligibleLevels).toEqual([]);
    expect(eligible.ok && eligible.value.eligibleLevels).toEqual([5]);
    const final = getProgressionStatus(355000, 20, catalog);
    expect(final.ok && final.value.proficiencyBonus).toBe(6);
    expect(final.ok && final.value.nextThreshold).toBeUndefined();
    expect(final.ok && final.value.progress).toBe(1);
  });

  it("preserva o estado atual de PV e aplica um nível de classe imutavelmente", () => {
    const character = { ...minimalCharacter, xp: 300, hp: { current: 3, temp: 2 } };
    const result = applyLevelUp(character, baseRequest, catalog);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).not.toBe(character);
    expect(result.value.classes[0].level).toBe(2);
    expect(result.value.hp).toEqual(character.hp);
    expect(result.value.progressionHistory).toHaveLength(character.progressionHistory.length + 1);
  });

  it("exige escolha publicada, rejeita opção inválida e impede salto/reaplicação", () => {
    const choice: ChoiceDefinition = { id: "fighter.asi.2", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [
      { rulesetId: catalog.manifest.id, entityId: asEntityId("str") },
    ] }, prerequisites: [], unique: true, sourceRefs: catalog.classes.get(fighter)!.sourceRefs };
    const customClass = { ...catalog.classes.get(fighter)!, progression: catalog.classes.get(fighter)!.progression.map((entry) => entry.level === 2 ? { ...entry, choicesGranted: [choice] } : entry) };
    const custom = { ...catalog, classes: new Map([...catalog.classes, [fighter, customClass]]) };
    const character = { ...minimalCharacter, xp: 300 };
    const missing = buildLevelUpPreview(character, baseRequest, custom);
    expect(missing.ok && missing.value.pending.some((entry) => entry.code === "required-choice")).toBe(true);
    const invalid = buildLevelUpPreview(character, { ...baseRequest, choices: [{ choiceId: choice.id, selectedIds: [{ rulesetId: catalog.manifest.id, entityId: asEntityId("dex") }], grantedAtLevel: 2, grantingRef: { rulesetId: catalog.manifest.id, entityId: fighter } }] }, custom);
    expect(invalid.ok && invalid.value.pending.some((entry) => entry.code === "invalid-choice")).toBe(true);
    const jumped = buildLevelUpPreview(character, { ...baseRequest, targetClassLevel: 3 }, custom);
    expect(jumped.ok && jumped.value.pending.some((entry) => entry.code === "invalid-level")).toBe(true);
    const validSelection = { choiceId: choice.id, selectedIds: [{ rulesetId: catalog.manifest.id, entityId: asEntityId("str") }], grantedAtLevel: 2, grantingRef: { rulesetId: catalog.manifest.id, entityId: fighter } };
    const applied = applyLevelUp(character, { ...baseRequest, choices: [validSelection], targetClassLevel: 2, mode: "milestone" }, custom);
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    const replay = applyLevelUp(applied.value, { ...baseRequest, targetClassLevel: 2, mode: "milestone" }, custom);
    expect(!replay.ok && replay.error.some((entry) => entry.code === "already-applied")).toBe(true);
  });

  it("mantém escolhas pendentes como avisos e não bloqueia magias omitidas", () => {
    const pendingSpell: ChoiceDefinition = {
      id: "fighter.pending-spell.2", kind: "spell", count: { min: 1, max: 1 },
      optionSet: { kind: "selector", selector: { kind: "any-entity-of-type", entityType: "spell" } },
      prerequisites: [], unique: true, sourceRefs: catalog.classes.get(fighter)!.sourceRefs,
    };
    const customClass = {
      ...catalog.classes.get(fighter)!,
      progression: catalog.classes.get(fighter)!.progression.map((entry) => entry.level === 2
        ? { ...entry, choicesGranted: [...entry.choicesGranted, pendingSpell] }
        : entry),
    };
    const custom = { ...catalog, classes: new Map([...catalog.classes, [fighter, customClass]]) };
    const preview = buildLevelUpPreview({ ...minimalCharacter, xp: 300 }, baseRequest, custom);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    const pending = preview.value.pending.find((entry) => entry.field === "choices.fighter.pending-spell.2");
    expect(pending?.code).toBe("required-choice");
    expect(pending?.blocking).toBe(false);
    expect(preview.value.valid).toBe(true);
  });

  it("recupera terreno pendente do Druida sem repetir grant ou escolha resolvida", () => {
    const druid = asEntityId("druid");
    const land = asEntityId("circle-of-the-land");
    const firstLevel = { ...minimalCharacter.progressionHistory[0]!, classId: druid, level: 1, hitPointGain: { kind: "first-level-max" as const, amount: 8 } };
    const character = { ...minimalCharacter, xp: 900, classes: [{ classId: druid, level: 1, choices: [] }], progressionHistory: [firstLevel] };
    const levelTwo = { classId: druid, targetClassLevel: 2, subclassId: land, mode: "milestone" as const, hitPointGain: { kind: "fixed-average" as const, amount: 4 }, choices: [] };
    const pending = buildLevelUpPreview(character, levelTwo, catalog);
    expect(pending.ok).toBe(true);
    if (!pending.ok) return;
    expect(pending.value.choices.some((choice) => choice.id === "circle-of-the-land.terrain.2")).toBe(true);
    expect(pending.value.featureRefs.map((entry) => entry.entityId)).toContain(asEntityId("circle-of-the-land-feature-level-2"));
    expect(pending.value.pending.filter((entry) => entry.blocking).map((entry) => entry.field)).not.toContain("subclassId");
    const terrain = pending.value.choices.find((choice) => choice.id === "circle-of-the-land.terrain.2")!;
    if (terrain.optionSet.kind !== "explicit") return;
    const selectedTerrain = { choiceId: terrain.id, selectedIds: [terrain.optionSet.options[0]!], grantedAtLevel: 2, grantingRef: ref("circle-of-the-land-feature-level-2") };
    const applied = applyLevelUp(character, { ...levelTwo, choices: [selectedTerrain] }, catalog);
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    const next = buildLevelUpPreview(applied.value, { classId: druid, targetClassLevel: 3, mode: "milestone", hitPointGain: { kind: "fixed-average" as const, amount: 5 }, choices: [] }, catalog);
    expect(next.ok).toBe(true);
    if (!next.ok) return;
    expect(next.value.featureRefs.map((entry) => entry.entityId)).not.toContain(asEntityId("circle-of-the-land-feature-level-2"));
    expect(next.value.choices.map((choice) => choice.id)).not.toContain("circle-of-the-land.terrain.2");
  });

  it("mantém o swap opcional do Guerreiro Druídico sem apagar os truques", () => {
    const ranger = asEntityId("ranger");
    const druidCantrips = [...catalog.spells.values()].filter((spell) => spell.level === 0 && spell.classes.includes(asEntityId("druid"))).slice(0, 2);
    expect(druidCantrips).toHaveLength(2);
    const history = [
      { ...minimalCharacter.progressionHistory[0]!, classId: ranger, level: 1, hitPointGain: { kind: "first-level-max" as const, amount: 10 } },
      { ...minimalCharacter.progressionHistory[0]!, id: asUuid("11111111-1111-4111-8111-111111111111"), classId: ranger, level: 2, hitPointGain: { kind: "fixed-average" as const, amount: 6 } },
    ];
    const character = {
      ...minimalCharacter, classes: [{ classId: ranger, level: 2, choices: [] }], progressionHistory: history,
      selectedSupplementIds: [TASHA_RANGER_SUPPLEMENT_ID],
      optionalRuleSelections: [{ supplementId: TASHA_RANGER_SUPPLEMENT_ID, optionId: asEntityId("ranger.optional-fighting-style"), selectedFeatureRefs: [] }],
      choices: [
        { choiceId: "ranger.fighting-style.2", selectedIds: [ref("ranger.druidic-warrior")], grantedAtLevel: 2, grantingRef: ref("ranger.fighting-style") },
        { choiceId: "ranger.cantrips.2", selectedIds: druidCantrips.map((spell) => ref(String(spell.id))), grantedAtLevel: 2, grantingRef: ref("ranger.druidic-warrior") },
      ],
    };
    const request = { classId: ranger, targetClassLevel: 3, mode: "milestone" as const, hitPointGain: { kind: "fixed-average" as const, amount: 6 }, choices: [] };
    const preview = buildLevelUpPreview(character, request, catalog);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.value.choices.some((choice) => choice.id === "ranger.druidic-warrior-cantrip-swap.3")).toBe(true);
    expect(preview.value.pending.filter((entry) => entry.blocking).some((entry) => entry.field.includes("druidic-warrior-cantrip-swap"))).toBe(false);
    const applied = applyLevelUp(character, request, catalog);
    expect(applied.ok).toBe(true);
    if (applied.ok) expect(applied.value.choices.find((selection) => selection.choiceId === "ranger.cantrips.2")?.selectedIds).toEqual(druidCantrips.map((spell) => ref(String(spell.id))));
  });

  it("multiclasse de guerreiro exige FOR 13 OU DES 13, não os dois", () => {
    const wizardLevelOne = (scores: { str: number; dex: number }) => ({
      ...minimalCharacter,
      xp: 900,
      classes: [{ classId: asEntityId("wizard"), level: 2, choices: [] }],
      abilityGeneration: { ...minimalCharacter.abilityGeneration, baseScores: { ...minimalCharacter.abilityGeneration.baseScores, int: 13, ...scores } },
    });
    const codes = (scores: { str: number; dex: number }) => {
      const preview = buildLevelUpPreview(wizardLevelOne(scores), baseRequest, catalog);
      return preview.ok ? preview.value.pending.map((entry) => entry.code) : preview.error.map((entry) => entry.code);
    };
    expect(codes({ str: 13, dex: 8 })).not.toContain("multiclass-prerequisite");
    expect(codes({ str: 8, dex: 13 })).not.toContain("multiclass-prerequisite");
    expect(codes({ str: 11, dex: 11 })).toContain("multiclass-prerequisite");
    const rejected = buildLevelUpPreview(wizardLevelOne({ str: 11, dex: 11 }), baseRequest, catalog);
    const message = JSON.stringify(rejected);
    expect(message).toContain("FOR 13 ou DES 13");
  });

  it("valida os requisitos das classes envolvidas com atributos raciais efetivos", () => {
    const barbarian = asEntityId("barbarian");
    const druid = asEntityId("druid");
    const character = (strength: number) => ({
      ...minimalCharacter,
      raceRef: ref("elf"),
      subraceRef: ref("wood-elf"),
      xp: 900,
      classes: [{ classId: barbarian, level: 2, choices: [] }],
      abilityGeneration: { ...minimalCharacter.abilityGeneration, baseScores: { ...minimalCharacter.abilityGeneration.baseScores, str: strength, wis: 12 } },
      progressionHistory: [
        { ...minimalCharacter.progressionHistory[0]!, classId: barbarian, level: 1, hitPointGain: { kind: "first-level-max" as const, amount: 12 } },
        { ...minimalCharacter.progressionHistory[0]!, id: asUuid("22222222-2222-4222-8222-222222222222"), classId: barbarian, level: 2, hitPointGain: { kind: "fixed-average" as const, amount: 7 } },
      ],
    });
    const request = { classId: druid, targetClassLevel: 1, mode: "milestone" as const, hitPointGain: { kind: "first-level-max" as const, amount: 8 }, choices: [] };
    const blocked = buildLevelUpPreview(character(12), request, catalog);
    const blockedCodes = blocked.ok ? blocked.value.pending.map((entry) => entry.code) : blocked.error.map((entry) => entry.code);
    expect(blockedCodes).toContain("multiclass-prerequisite");
    const allowed = buildLevelUpPreview(character(13), request, catalog);
    const allowedCodes = allowed.ok ? allowed.value.pending.map((entry) => entry.code) : allowed.error.map((entry) => entry.code);
    expect(allowedCodes).not.toContain("multiclass-prerequisite");
  });

  it("mantém XP monotônico e diagnostica ganho inválido", () => {
    const granted = grantExperience(minimalCharacter, 300);
    expect(granted.ok && granted.value.xp).toBe(300);
    expect(grantExperience(minimalCharacter, -1).ok).toBe(false);
    const unavailable = buildLevelUpPreview({ ...minimalCharacter, xp: 300 }, { ...baseRequest, choices: [{ choiceId: "fighter.missing", selectedIds: [], grantedAtLevel: 2, grantingRef: { rulesetId: catalog.manifest.id, entityId: fighter } }] }, catalog);
    expect(unavailable.ok && unavailable.value.pending.some((entry) => entry.code === "invalid-choice")).toBe(true);
  });

  it("exige pelo menos 1 PV-base por nível", () => {
    const preview = buildLevelUpPreview({ ...minimalCharacter, xp: 300 }, { ...baseRequest, hitPointGain: { kind: "fixed-average", amount: 0 } }, catalog);
    expect(preview.ok && preview.value.pending.some((entry) => entry.code === "invalid-hit-points" && entry.blocking)).toBe(true);
  });

  it("preserva gasto somente da referência de recurso do mesmo ruleset", () => {
    const classDefinition = catalog.classes.get(fighter)!;
    const resourceRef = { rulesetId: catalog.manifest.id, entityId: asEntityId("fighter.second-wind") };
    const customClass = {
      ...classDefinition,
      progression: classDefinition.progression.map((entry) => entry.level === 2
        ? { ...entry, resourceChanges: [{ resourceRef, capacityRule: { kind: "fixed" as const, amount: 1 } }] }
        : entry),
    };
    const custom = { ...catalog, classes: new Map([...catalog.classes, [fighter, customClass]]) };
    const foreign = { ...minimalCharacter, xp: 300, resources: [{ id: asUuid("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"), definitionRef: { rulesetId: "foreign-pack" as never, entityId: resourceRef.entityId }, ownerInstanceId: minimalCharacter.id, spent: 1 }] };
    const result = applyLevelUp(foreign, { ...baseRequest, mode: "milestone", targetClassLevel: 2 }, custom);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.resources).toHaveLength(2);
      expect(result.value.resources.some((entry) => entry.definitionRef.rulesetId === catalog.manifest.id && entry.definitionRef.entityId === resourceRef.entityId && entry.spent === 0)).toBe(true);
    }
  });
});
