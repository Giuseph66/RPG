import { describe, expect, it } from "vitest";
import { asEntityId } from "@domain/contracts/ids";
import { minimalCharacter } from "@domain/contracts/fixtures";
import { loadPhbPtBrLocal2017 } from "./phb-ptbr-local-2017";
import { composeOptionalRuleContent } from "@domain/character/creation/optional-rules";
import { applyLevelUp, buildLevelUpPreview } from "@domain/character/progression";
import { TASHA_ADDITIONAL_RANGER_SPELL_IDS } from "@data/classes/tasha-ranger";
import { TASHA_WIZARD_PUBLISHED_SPELL_IDS } from "@data/classes/tasha-wizard";

const loaded = loadPhbPtBrLocal2017();
if (!loaded.ok) throw new Error(loaded.error.message);
const base = loaded.value;
const tashaId = asEntityId("tasha-ranger-options");
const ref = (entityId: string) => ({ rulesetId: base.manifest.id, entityId: asEntityId(entityId) });
const additionalSpellRefs = TASHA_ADDITIONAL_RANGER_SPELL_IDS.map((id) => ref(id));

describe("packs opcionais", () => {
  it("publica o catálogo disponível sem ativar Fada, Tasha ou as novas magias", () => {
    expect([...base.optionalRulePacks?.keys() ?? []]).toEqual([asEntityId("fairy-supplement"), tashaId, asEntityId("tasha-wizard-options"), asEntityId("variant-human-option")]);
    expect(base.races.has(asEntityId("variant-human"))).toBe(false);
    expect(base.races.has(asEntityId("fairy"))).toBe(false);
    expect(base.classes.get(asEntityId("ranger"))?.subclassIds).not.toContain(asEntityId("fey-wanderer"));
    expect(base.spells.has(asEntityId("invocar-fera"))).toBe(false);
    for (const id of TASHA_WIZARD_PUBLISHED_SPELL_IDS) expect(base.spells.has(asEntityId(id)), id).toBe(false);
  });

  it("aplica somente as substituições escolhidas e troca também o grant de subclasse", () => {
    const selections = [
      { supplementId: tashaId, optionId: asEntityId("ranger.optional-favored-foe"), selectedFeatureRefs: [ref("ranger.favored-foe")] },
      { supplementId: tashaId, optionId: asEntityId("ranger.optional-primal-companion"), selectedFeatureRefs: [ref("ranger.primal-companion")] },
    ];
    const composed = composeOptionalRuleContent(base, [tashaId], selections);
    expect(composed.ok).toBe(true);
    if (!composed.ok) return;
    const ranger = composed.value.classes.get(asEntityId("ranger"))!;
    expect(ranger.progression[0]?.featureRefs.map((entry) => entry.entityId)).toContain(asEntityId("ranger.favored-foe"));
    expect(ranger.progression[0]?.featureRefs.map((entry) => entry.entityId)).not.toContain(asEntityId("ranger.favored-enemy"));
    // Inimigo Favorito Maior depende de Inimigo Favorito: some junto com ele e com as escolhas de tipo/idioma.
    expect(ranger.progression[5]?.featureRefs.map((entry) => entry.entityId)).not.toContain(asEntityId("ranger.favored-enemy-greater"));
    expect(ranger.progression[0]?.choicesGranted.map((entry) => entry.id)).not.toContain("ranger.favored-enemy.1");
    expect(ranger.progression[0]?.choicesGranted.map((entry) => entry.id)).not.toContain("ranger.favored-enemy-language.1");
    expect(ranger.progression[5]?.choicesGranted.map((entry) => entry.id)).not.toContain("ranger.greater-favored-enemy.6");
    expect(base.classes.get(asEntityId("ranger"))?.progression[0]?.choicesGranted.map((entry) => entry.id)).toContain("ranger.favored-enemy.1");
    const beastMaster = composed.value.subclasses.get(asEntityId("beast-conclave"))!;
    expect(beastMaster.featureGrants.some((entry) => entry.featureRef.entityId === asEntityId("beast-conclave-feature-level-3"))).toBe(false);
    expect(beastMaster.featureGrants.some((entry) => entry.featureRef.entityId === asEntityId("ranger.primal-companion") && entry.level === 3)).toBe(true);
    // Magias Adicionais de Guardião são automáticas com o Tasha ligado: entram na lista mesmo sem seleção gravada.
    expect(composed.value.spells.get(asEntityId("invocar-fera"))?.classes).toContain(asEntityId("ranger"));
    expect(base.classes.get(asEntityId("ranger"))?.progression[0]?.featureRefs.map((entry) => entry.entityId)).toContain(asEntityId("ranger.favored-enemy"));
  });

  it("estende a escolha de estilo existente e adiciona a tabela completa à lista sem conceder magia conhecida", () => {
    const composed = composeOptionalRuleContent(base, [tashaId], [
      { supplementId: tashaId, optionId: asEntityId("ranger.optional-fighting-style"), selectedFeatureRefs: [] },
      { supplementId: tashaId, optionId: asEntityId("ranger.optional-additional-spells"), selectedFeatureRefs: [], selectedSpellRefs: additionalSpellRefs },
    ]);
    expect(composed.ok).toBe(true);
    if (!composed.ok) return;
    const ranger = composed.value.classes.get(asEntityId("ranger"))!;
    const styleChoice = ranger.progression[1]?.choicesGranted.find((entry) => entry.id === "ranger.fighting-style.2");
    expect(styleChoice?.optionSet.kind === "explicit" && styleChoice.optionSet.options.map((entry) => entry.entityId)).toEqual(expect.arrayContaining([
      asEntityId("ranger.blind-fighting"), asEntityId("ranger.druidic-warrior"), asEntityId("ranger.thrown-weapon-fighting"),
    ]));
    for (const id of TASHA_ADDITIONAL_RANGER_SPELL_IDS) {
      expect(composed.value.spells.get(asEntityId(id))?.classes).toContain(asEntityId("ranger"));
    }
    expect(ranger.progression[1]?.featureRefs.map((entry) => entry.entityId)).not.toContain(asEntityId("ranger.blind-fighting"));
    const repeated = composeOptionalRuleContent(composed.value, [tashaId], [
      { supplementId: tashaId, optionId: asEntityId("ranger.optional-fighting-style"), selectedFeatureRefs: [] },
      { supplementId: tashaId, optionId: asEntityId("ranger.optional-additional-spells"), selectedFeatureRefs: [], selectedSpellRefs: additionalSpellRefs },
    ]);
    expect(repeated.ok).toBe(true);
  });

  it("mantém o estilo de Tasha alcançável ao evoluir Ranger 1→2 e abre a escolha condicional de truques", () => {
    const rangerId = asEntityId("ranger");
    const character = {
      ...minimalCharacter,
      classes: [{ classId: rangerId, level: 1, choices: [] }],
      selectedSupplementIds: [tashaId],
      optionalRuleSelections: [{ supplementId: tashaId, optionId: asEntityId("ranger.optional-fighting-style"), selectedFeatureRefs: [] }],
    };
    const druidCantrips = [...base.spells.values()]
      .filter((spell) => spell.level === 0 && spell.classes.includes(asEntityId("druid")))
      .slice(0, 2);
    expect(druidCantrips).toHaveLength(2);
    const levelTwoChoices = [
      { choiceId: "ranger.fighting-style.2", selectedIds: [ref("ranger.druidic-warrior")], grantedAtLevel: 2, grantingRef: ref("ranger.fighting-style") },
      { choiceId: "ranger.spells.2", selectedIds: [ref("cure-wounds")], grantedAtLevel: 2, grantingRef: ref("ranger") },
      { choiceId: "ranger.cantrips.2", selectedIds: druidCantrips.map((spell) => ref(String(spell.id))), grantedAtLevel: 2, grantingRef: ref("ranger.druidic-warrior") },
    ];
    const preview = buildLevelUpPreview(character, {
      classId: rangerId,
      targetClassLevel: 2,
      mode: "milestone",
      hitPointGain: { kind: "fixed-average", amount: 6 },
      choices: levelTwoChoices,
    }, base);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.value.choices.map((choice) => choice.id)).toContain("ranger.cantrips.2");
    expect(preview.value.pending.filter((entry) => entry.blocking !== false)).toEqual([]);
    const wizardOnly = [...base.spells.values()].find((spell) => spell.level === 0 && spell.classes.includes(asEntityId("wizard")) && !spell.classes.includes(asEntityId("druid")));
    expect(wizardOnly).toBeDefined();
    const invalidCantrip = buildLevelUpPreview(character, {
      classId: rangerId, targetClassLevel: 2, mode: "milestone", hitPointGain: { kind: "fixed-average", amount: 6 },
      choices: [...levelTwoChoices.slice(0, 2), { ...levelTwoChoices[2], selectedIds: [ref(String(druidCantrips[0].id)), ref(String(wizardOnly!.id))] }],
    }, base);
    expect(invalidCantrip.ok).toBe(true);
    if (invalidCantrip.ok) expect(invalidCantrip.value.pending.some((entry) => entry.code === "invalid-choice" && entry.field === "choices.ranger.cantrips.2")).toBe(true);

    const appliedTwo = applyLevelUp(character, {
      classId: rangerId, targetClassLevel: 2, mode: "milestone", hitPointGain: { kind: "fixed-average", amount: 6 }, choices: levelTwoChoices,
    }, base);
    expect(appliedTwo.ok).toBe(true);
    if (!appliedTwo.ok) return;
    const reloaded = JSON.parse(JSON.stringify(appliedTwo.value)) as typeof appliedTwo.value;
    const knownCantrips = reloaded.choices.find((selection) => selection.choiceId === "ranger.cantrips.2")!.selectedIds;
    const druidFeature = (base.optionalRulePacks?.get(tashaId)?.features ?? []).find((feature) => feature.id === "ranger.druidic-warrior")!;
    const allowedIds = druidFeature.choices[0].optionSet.kind === "explicit" ? druidFeature.choices[0].optionSet.options.map((entry) => entry.entityId) : [];
    const newCantrip = [...base.spells.values()].find((spell) => spell.level === 0 && spell.classes.includes(asEntityId("druid")) && allowedIds.includes(spell.id) && !knownCantrips.some((known) => known.entityId === spell.id));
    expect(newCantrip).toBeDefined();
    const swap = {
      classId: rangerId, targetClassLevel: 3, mode: "milestone" as const, hitPointGain: { kind: "fixed-average" as const, amount: 6 },
      choices: [{ choiceId: "ranger.druidic-warrior-cantrip-swap.3", selectedIds: [knownCantrips[0], ref(String(newCantrip!.id))], grantedAtLevel: 3, grantingRef: ref("ranger.druidic-warrior") }],
    };
    const previewThree = buildLevelUpPreview(reloaded, swap, base);
    expect(previewThree.ok).toBe(true);
    if (previewThree.ok) expect(previewThree.value.pending.filter((entry) => entry.blocking !== false)).toEqual([]);
    const appliedThree = applyLevelUp(reloaded, swap, base);
    expect(appliedThree.ok).toBe(true);
    if (appliedThree.ok) {
      expect(appliedThree.value.choices.find((selection) => selection.choiceId === "ranger.cantrips.2")?.selectedIds).toEqual([knownCantrips[0], ref(String(newCantrip!.id))]);
      expect(appliedThree.value.choices.some((selection) => selection.choiceId === "ranger.druidic-warrior-cantrip-swap.3")).toBe(false);
    }
  });

  it("expande a lista do Guardião sem conceder todas as magias conhecidas", () => {
    const rangerId = asEntityId("ranger");
    const character = {
      ...minimalCharacter,
      classes: [{ classId: rangerId, level: 1, choices: [] }],
      selectedSupplementIds: [tashaId],
      optionalRuleSelections: [
        { supplementId: tashaId, optionId: asEntityId("ranger.optional-fighting-style"), selectedFeatureRefs: [] },
        { supplementId: tashaId, optionId: asEntityId("ranger.optional-additional-spells"), selectedFeatureRefs: [], selectedSpellRefs: additionalSpellRefs },
      ],
    };
    const preview = buildLevelUpPreview(character, {
      classId: rangerId, targetClassLevel: 2, mode: "milestone", hitPointGain: { kind: "fixed-average", amount: 6 },
      choices: [
        { choiceId: "ranger.fighting-style.2", selectedIds: [ref("ranger.blind-fighting")], grantedAtLevel: 2, grantingRef: ref("ranger.fighting-style") },
        { choiceId: "ranger.spells.2", selectedIds: [ref("destruicao-lancinante")], grantedAtLevel: 2, grantingRef: ref("ranger") },
      ],
    }, base);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;
    expect(preview.value.pending.filter((entry) => entry.blocking !== false)).toEqual([]);
    const applied = applyLevelUp(character, {
      classId: rangerId, targetClassLevel: 2, mode: "milestone", hitPointGain: { kind: "fixed-average", amount: 6 },
      choices: [
        { choiceId: "ranger.fighting-style.2", selectedIds: [ref("ranger.blind-fighting")], grantedAtLevel: 2, grantingRef: ref("ranger.fighting-style") },
        { choiceId: "ranger.spells.2", selectedIds: [ref("destruicao-lancinante")], grantedAtLevel: 2, grantingRef: ref("ranger") },
      ],
    }, base);
    expect(applied.ok).toBe(true);
    if (applied.ok) {
      expect(applied.value.choices.find((selection) => selection.choiceId === "ranger.spells.2")?.selectedIds).toEqual([ref("destruicao-lancinante")]);
      expect(applied.value.choices.some((selection) => selection.selectedIds.some((spellRef) => spellRef.entityId === asEntityId("invocar-fera")))).toBe(false);
    }
  });

  it("ficha antiga com Inimigo Eleito e escolha de Inimigo Favorito ainda sobe de nível", () => {
    const rangerId = asEntityId("ranger");
    const character = {
      ...minimalCharacter,
      classes: [{ classId: rangerId, level: 1, choices: [] }],
      choices: [
        { choiceId: "ranger.favored-enemy.1", selectedIds: [ref("favored-enemy.beasts")], grantedAtLevel: 1, grantingRef: ref("ranger") },
        { choiceId: "ranger.favored-enemy-language.1", selectedIds: [ref("elvish")], grantedAtLevel: 1, grantingRef: ref("ranger") },
      ],
      selectedSupplementIds: [tashaId],
      optionalRuleSelections: [{ supplementId: tashaId, optionId: asEntityId("ranger.optional-favored-foe"), selectedFeatureRefs: [ref("ranger.favored-foe")] }],
    };
    const preview = buildLevelUpPreview(character, {
      classId: rangerId, targetClassLevel: 2, mode: "milestone", hitPointGain: { kind: "fixed-average", amount: 6 }, choices: [],
    }, base);
    expect(preview.ok).toBe(true);
    if (preview.ok) expect(preview.value.pending.filter((entry) => entry.blocking !== false)).toEqual([]);
  });

  it("rejeita substituição parcial e magias adicionais parciais", () => {
    const partialBundle = composeOptionalRuleContent(base, [tashaId], [
      { supplementId: tashaId, optionId: asEntityId("ranger.optional-canny"), selectedFeatureRefs: [ref("ranger.canny")] },
    ]);
    expect(partialBundle.ok).toBe(false);
    const partialSpells = composeOptionalRuleContent(base, [tashaId], [
      { supplementId: tashaId, optionId: asEntityId("ranger.optional-additional-spells"), selectedFeatureRefs: [], selectedSpellRefs: [ref("invocar-fera")] },
    ]);
    expect(partialSpells.ok).toBe(false);
  });

  it("publica as sete magias de Mago do Tasha só com o pack ligado, com círculo e escola do livro", () => {
    const wizardPackId = asEntityId("tasha-wizard-options");
    const expected: readonly (readonly [string, number, string])[] = [
      ["chicote-eletrico", 0, "evocation"], ["farpa-mental", 0, "enchantment"], ["lamina-da-chama-esverdeada", 0, "evocation"],
      ["lamina-estrondosa", 0, "evocation"], ["rompante-de-espadas", 0, "conjuration"],
      ["beberagem-caustica-de-tasha", 1, "evocation"], ["chicote-mental-de-tasha", 2, "enchantment"],
    ];
    expect(TASHA_WIZARD_PUBLISHED_SPELL_IDS).toEqual(expected.map(([id]) => id));
    expect(TASHA_WIZARD_PUBLISHED_SPELL_IDS).toHaveLength(7);
    const composed = composeOptionalRuleContent(base, [wizardPackId], []);
    expect(composed.ok).toBe(true);
    if (!composed.ok) return;
    for (const [id, level, school] of expected) {
      expect(base.spells.has(asEntityId(id)), id).toBe(false);
      const spell = composed.value.spells.get(asEntityId(id));
      expect(spell, id).toBeDefined();
      expect(spell).toMatchObject({ level, school, classes: [asEntityId("wizard")], automationStatus: "assisted" });
    }
    expect(composed.value.spells.get(asEntityId("beberagem-caustica-de-tasha"))?.concentration).toBe(true);
  });
});
