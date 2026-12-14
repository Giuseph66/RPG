import { describe, expect, it } from "vitest";
import { asEntityId } from "@domain/contracts/ids";
import { minimalCharacter } from "@domain/contracts/fixtures";
import { composeOptionalRuleContent, optionalRuleOptionsForLevel } from "@domain/character/creation/optional-rules";
import { loadPhbPtBrLocal2017 } from "@data/rulepacks/phb-ptbr-local-2017";
import { weaponsById } from "@data/equipment/weapons";
import {
  TASHA_ADDITIONAL_WIZARD_SPELLS,
  TASHA_ADDITIONAL_WIZARD_SPELLS_ABSENT,
  TASHA_ADDITIONAL_WIZARD_SPELL_IDS,
  TASHA_BLADESINGING_WEAPON_IDS,
  TASHA_WIZARD_OPTIONAL_PACK as pack,
  TASHA_WIZARD_PUBLISHED_SPELL_IDS,
} from "./tasha-wizard";
import { TASHA_RANGER_OPTIONAL_PACK } from "./tasha-ranger";

const loaded = loadPhbPtBrLocal2017();
if (!loaded.ok) throw new Error(loaded.error.message);
const base = loaded.value;
const wizardPackId = asEntityId("tasha-wizard-options");
const rangerPackId = asEntityId("tasha-ranger-options");
const wizardId = asEntityId("wizard");
const ref = (entityId: string) => ({ rulesetId: base.manifest.id, entityId: asEntityId(entityId) });
const additionalSelection = {
  supplementId: wizardPackId, optionId: asEntityId("wizard.optional-additional-spells"), selectedFeatureRefs: [],
  selectedSpellRefs: TASHA_ADDITIONAL_WIZARD_SPELL_IDS.map(ref),
};

describe("Opções de Mago de Tasha", () => {
  it("fica disponível no catálogo sem ativar subclasses, magias ou características no pack base", () => {
    expect(base.optionalRulePacks?.has(wizardPackId)).toBe(true);
    expect(pack.id).toBe(wizardPackId);
    expect(base.classes.get(wizardId)?.subclassIds).not.toContain(asEntityId("bladesinging"));
    expect(base.classes.get(wizardId)?.subclassIds).not.toContain(asEntityId("order-of-scribes"));
    expect(base.features.has(asEntityId("wizard.cantrip-formulas"))).toBe(false);
    for (const spell of TASHA_ADDITIONAL_WIZARD_SPELLS) expect(base.spells.get(asEntityId(spell.id))?.classes).not.toContain(wizardId);
  });

  it("só lista magias adicionais que existem no catálogo, com escola, círculo e ritual iguais aos do Tasha", () => {
    for (const expected of TASHA_ADDITIONAL_WIZARD_SPELLS) {
      const spell = base.spells.get(asEntityId(expected.id));
      expect(spell, expected.id).toBeDefined();
      expect(spell?.level, expected.id).toBe(expected.level);
      expect(spell?.school, expected.id).toBe(expected.school);
      expect(spell?.ritual, expected.id).toBe(expected.ritual);
    }
    // Presságio (Tasha) corresponde a Adivinhação no catálogo local.
    expect(TASHA_ADDITIONAL_WIZARD_SPELLS.find((spell) => spell.tashaName === "Presságio")?.id).toBe("adivinhacao");
    // As ausentes ficam documentadas e nenhuma foi republicada aqui nem tem id já usado pelo catálogo base.
    expect((pack.spells ?? []).map((spell) => String(spell.id))).toEqual(TASHA_WIZARD_PUBLISHED_SPELL_IDS);
    expect(pack.spells).toHaveLength(7);
    expect(pack.spells?.every((spell) => spell.automationStatus === "assisted")).toBe(true);
    expect(pack.spells?.every((spell) => [0, 1, 2].includes(spell.level))).toBe(true);
    expect(TASHA_ADDITIONAL_WIZARD_SPELLS_ABSENT.map((spell) => spell.name)).toEqual(expect.arrayContaining([
      "Chicote Elétrico", "Beberagem Cáustica de Tasha", "Invocar Elemental", "Lâmina do Desastre",
    ]));
    // 5 truques + 1 + 3 + 6 + 4 + 2 + 1 + 1 = 23 magias na lista impressa.
    expect(TASHA_ADDITIONAL_WIZARD_SPELLS.length + TASHA_ADDITIONAL_WIZARD_SPELLS_ABSENT.length).toBe(23);
    expect(pack.classOptions?.find((entry) => entry.id === "wizard.optional-additional-spells")).toMatchObject({
      kind: "extend", automatic: true, featureRefs: [], spellRefs: TASHA_ADDITIONAL_WIZARD_SPELL_IDS,
    });
  });

  it("com o pack ligado amplia a lista do Mago e libera as duas tradições, sem alterar o pack base", () => {
    const composed = composeOptionalRuleContent(base, [wizardPackId], []);
    expect(composed.ok).toBe(true);
    if (!composed.ok) return;
    for (const id of TASHA_ADDITIONAL_WIZARD_SPELL_IDS) expect(composed.value.spells.get(asEntityId(id))?.classes).toContain(wizardId);
    expect(composed.value.classes.get(wizardId)?.subclassIds).toEqual(expect.arrayContaining([asEntityId("bladesinging"), asEntityId("order-of-scribes")]));
    expect(composed.value.classes.get(wizardId)?.subclassIds).toEqual(expect.arrayContaining([asEntityId("school-of-evocation"), asEntityId("school-of-abjuration")]));
    expect(composed.value.subclasses.get(asEntityId("bladesinging"))?.selectionLevel).toBe(2);
    expect(base.classes.get(wizardId)?.subclassIds).not.toContain(asEntityId("bladesinging"));
    expect(base.spells.get(asEntityId("augurio"))?.classes).not.toContain(wizardId);
    // Ficha antiga com a seleção gravada continua válida e igual ao modo automático.
    const explicit = composeOptionalRuleContent(base, [wizardPackId], [additionalSelection]);
    expect(explicit.ok).toBe(true);
  });

  it("convive com o pack de Guardião sem ID duplicado e rejeita magias adicionais parciais", () => {
    const both = composeOptionalRuleContent(base, [rangerPackId, wizardPackId], []);
    expect(both.ok).toBe(true);
    const wizardIds = new Set([...(pack.features ?? []), ...(pack.subclasses ?? []), ...(pack.resources ?? [])].map((entry) => String(entry.id)));
    const rangerIds = new Set([...(TASHA_RANGER_OPTIONAL_PACK.features ?? []), ...(TASHA_RANGER_OPTIONAL_PACK.subclasses ?? []), ...(TASHA_RANGER_OPTIONAL_PACK.resources ?? [])].map((entry) => String(entry.id)));
    expect([...wizardIds].filter((id) => rangerIds.has(id))).toEqual([]);
    const partial = composeOptionalRuleContent(base, [wizardPackId], [{ ...additionalSelection, selectedSpellRefs: [ref("augurio")] }]);
    expect(partial.ok).toBe(false);
  });

  it("Lâmina Cantante: treinamento com escolha de arma válida e Canção da Lâmina sem modificadores permanentes", () => {
    const bladesinging = pack.subclasses?.find((entry) => entry.id === "bladesinging");
    expect(bladesinging).toMatchObject({ classId: wizardId, selectionLevel: 2, sourceRefs: [expect.objectContaining({ printedPage: 68 })] });
    expect(bladesinging?.featureGrants.map((grant) => [grant.level, String(grant.featureRef.entityId)])).toEqual([
      [2, "bladesinging.training"], [2, "bladesinging.bladesong"],
    ]);
    const training = pack.features?.find((entry) => entry.id === "bladesinging.training")!;
    expect(training.choices).toHaveLength(1);
    const choice = training.choices[0];
    expect(choice).toMatchObject({ id: "bladesinging.training.weapon", count: { min: 1, max: 1 } });
    const options = choice.optionSet.kind === "explicit" ? choice.optionSet.options.map((entry) => String(entry.entityId)) : [];
    expect(options).toEqual([...TASHA_BLADESINGING_WEAPON_IDS]);
    for (const id of options) {
      const weapon = base.equipment.get(asEntityId(id)) ?? weaponsById.get(id);
      expect(weapon, id).toBeDefined();
      expect(weapon?.properties, id).not.toEqual(expect.arrayContaining(["two-handed"]));
      expect(weapon?.properties, id).not.toContain("heavy");
      expect(weapon?.properties, id).not.toContain("special");
      expect(weapon?.properties, id).not.toContain("ammunition");
    }
    expect(options).not.toContain("dagger");
    expect(options).not.toContain("quarterstaff");
    // Atuação é proficiência permanente; armadura leve e arma seguem no texto de consulta.
    const trainingModifiers = training.effects.flatMap((effect) => effect.kind === "modifier" ? [effect.modifier] : []);
    expect(trainingModifiers).toHaveLength(1);
    expect(trainingModifiers[0]).toMatchObject({ target: { kind: "skill", skill: "performance" }, operator: "grant-proficiency", predicate: { kind: "always" } });
    expect(JSON.stringify(training.effects)).toMatch(/armaduras leves/);

    const bladesong = pack.features?.find((entry) => entry.id === "bladesinging.bladesong")!;
    expect(bladesong.activation).toEqual({ kind: "bonus-action" });
    // Benefícios só valem com a Canção ativa: nenhum modificador sempre ligado de CA, deslocamento ou concentração.
    expect(bladesong.effects.some((effect) => effect.kind === "modifier")).toBe(false);
    expect(JSON.stringify(bladesong.effects)).toMatch(/mínimo \+1/);
    expect(JSON.stringify(bladesong.effects)).toMatch(/descanso curto ou longo/);
    const use = pack.resources?.find((entry) => entry.id === "bladesinging.bladesong-use");
    expect(use?.capacityRule).toEqual({ kind: "proficiency-bonus" });
    expect(use?.recoveryTriggers.map((trigger) => trigger.kind)).toEqual(["short-rest", "long-rest"]);
    expect(bladesong.resourceCosts).toEqual([{ resourceRef: ref("bladesinging.bladesong-use"), amount: 1 }]);
  });

  it("Ordem dos Escribas: Pena Mágica e Livro Desperto com uso separado de ritual e efeitos situacionais manuais", () => {
    const scribes = pack.subclasses?.find((entry) => entry.id === "order-of-scribes");
    expect(scribes).toMatchObject({ classId: wizardId, selectionLevel: 2, sourceRefs: [expect.objectContaining({ printedPage: 70 })] });
    expect(scribes?.featureGrants.map((grant) => [grant.level, String(grant.featureRef.entityId)])).toEqual([
      [2, "order-of-scribes.wizardly-quill"], [2, "order-of-scribes.awakened-spellbook"],
    ]);
    const quill = pack.features?.find((entry) => entry.id === "order-of-scribes.wizardly-quill")!;
    expect(quill.activation).toEqual({ kind: "bonus-action" });
    expect(JSON.stringify(quill.effects)).toContain("2 minutos por círculo");
    expect(quill.resourceCosts).toEqual([]);
    const book = pack.features?.find((entry) => entry.id === "order-of-scribes.awakened-spellbook")!;
    expect(book.effects.some((effect) => effect.kind === "modifier")).toBe(false);
    const text = JSON.stringify(book.effects);
    for (const fragment of ["foco de conjuração", "tipo de dano", "somar 10 minutos", "descanso curto"]) expect(text).toContain(fragment);
    const ritual = pack.resources?.find((entry) => entry.id === "order-of-scribes.awakened-spellbook-ritual-use");
    expect(ritual?.capacityRule).toEqual({ kind: "fixed", amount: 1 });
    expect(ritual?.recoveryTriggers).toEqual([{ kind: "long-rest" }]);
    expect(ritual?.ownerRef.entityId).toBe("order-of-scribes.awakened-spellbook");
    // Cada característica e recurso publicado tem dono e id único.
    const ids = [...(pack.features ?? []), ...(pack.resources ?? []), ...(pack.subclasses ?? [])].map((entry) => String(entry.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const resource of pack.resources ?? []) expect(pack.features?.some((entry) => entry.id === resource.ownerRef.entityId)).toBe(true);
  });

  it("Formulação de Truques é opt-in do 3º nível e só aparece ao alcançar o Mago 3", () => {
    const option = pack.classOptions?.find((entry) => entry.id === "wizard.optional-cantrip-formulas");
    expect(option).toMatchObject({ kind: "extend", choiceLevel: 3, featureRefs: ["wizard.cantrip-formulas"] });
    expect(option?.automatic).toBeUndefined();
    const formulas = pack.features?.find((entry) => entry.id === "wizard.cantrip-formulas")!;
    expect(formulas.eligibility).toEqual([{ kind: "min-class-level", classRef: ref("wizard"), level: 3 }]);
    expect(formulas.automationStatus).toBe("assisted");
    expect(formulas.choices).toEqual([]);
    expect(JSON.stringify(formulas.effects)).toContain("descanso longo");

    const character = { ...minimalCharacter, selectedSupplementIds: [wizardPackId], optionalRuleSelections: [] };
    const levelThree = optionalRuleOptionsForLevel(base, character, wizardId, 3);
    expect(levelThree.map((entry) => String(entry.optionId))).toEqual(["wizard.optional-cantrip-formulas"]);
    expect(optionalRuleOptionsForLevel(base, character, wizardId, 1)).toEqual([]);
    expect(optionalRuleOptionsForLevel(base, character, wizardId, 2)).toEqual([]);
    const taken = { ...character, optionalRuleSelections: [levelThree[0].selection] };
    expect(optionalRuleOptionsForLevel(base, taken, wizardId, 3)).toEqual([]);

    const composed = composeOptionalRuleContent(base, [wizardPackId], [levelThree[0].selection]);
    expect(composed.ok).toBe(true);
    if (!composed.ok) return;
    const wizard = composed.value.classes.get(wizardId)!;
    expect(wizard.progression[2]?.featureRefs.map((entry) => String(entry.entityId))).toContain("wizard.cantrip-formulas");
    expect(wizard.progression[1]?.featureRefs.map((entry) => String(entry.entityId))).not.toContain("wizard.cantrip-formulas");
    expect(base.classes.get(wizardId)?.progression[2]?.featureRefs.map((entry) => String(entry.entityId))).not.toContain("wizard.cantrip-formulas");
  });
});
