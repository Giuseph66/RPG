import { describe, expect, it } from "vitest";
import { classes } from "./classes";
import { equipment } from "@data/equipment";
import { features, resources, FEATURE_PENDING_DECISIONS } from "./features";
import { subclasses } from "@data/subclasses/subclasses";
import { backgrounds } from "@data/backgrounds/backgrounds";
import { feats, FEAT_PENDING_DECISIONS } from "@data/feats/feats";
import { characterTemplates } from "@data/character-templates/templates";
import { progression } from "@data/progression/progression";
import { OPTION_GROUPS } from "@data/evolution/options";
import { SUBCLASS_FEATURE_CHOICES } from "@data/evolution/choices";

describe("catálogo DATA-005", () => {
  it("Mago publica as duas perícias da lista e três escolhas independentes de equipamento", () => {
    const wizard = classes.find((entry) => entry.id === "wizard")!;
    expect(wizard.skillChoices.optionSet).toEqual({ kind: "explicit", options: ["arcana", "history", "insight", "investigation", "medicine", "religion"].map((entityId) => expect.objectContaining({ entityId })) });
    expect(wizard.initialEquipmentChoices.map((choice) => choice.id)).toEqual(["wizard.equipment.weapon", "wizard.equipment.focus", "wizard.equipment.pack"]);
    for (const choice of wizard.initialEquipmentChoices) expect(choice.count).toEqual({ min: 1, max: 1 });
  });

  it("Magia de Pacto do bruxo: círculo dos espaços sobe de 1º a 5º e a quantidade segue a tabela", () => {
    const warlock = classes.find((entry) => entry.id === "warlock")!;
    const at = (level: number) => warlock.progression[level - 1].spellSlotsGranted?.slotsByLevel ?? [];
    expect(at(1)).toEqual([{ slotLevel: 1, count: 1 }]);
    expect(at(2)).toEqual([{ slotLevel: 1, count: 2 }]);
    expect(at(3)).toEqual([{ slotLevel: 2, count: 2 }]);
    expect(at(5)).toEqual([{ slotLevel: 3, count: 2 }]);
    expect(at(9)).toEqual([{ slotLevel: 5, count: 2 }]);
    expect(at(11)).toEqual([{ slotLevel: 5, count: 3 }]);
    expect(at(17)).toEqual([{ slotLevel: 5, count: 4 }]);
    for (const level of [3, 4, 5, 6, 7, 8, 9, 10, 11, 20]) expect(at(level)).toHaveLength(1);
  });

  it("Bardo publica escolhas iniciais, contagem conhecida, espaços e rapieira", () => {
    const bard = classes.find((entry) => entry.id === "bard")!;
    const levelOne = bard.progression[0];
    expect(levelOne.choicesGranted).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "bard.cantrips.1", kind: "cantrip", count: { min: 0, max: 2 }, optionSet: { kind: "selector", selector: { kind: "any-entity-of-type", entityType: "spell", filterTag: "cantrip" } } }),
      expect.objectContaining({ id: "bard.spells.1", kind: "spell", count: { min: 0, max: 4 }, optionSet: { kind: "selector", selector: { kind: "any-entity-of-type", entityType: "spell" } } }),
    ]));
    expect(levelOne.spellSlotsGranted).toMatchObject({ slotsByLevel: [{ slotLevel: 1, count: 2 }], cantripsKnown: 2, spellsKnown: 4 });
    expect(bard.initialProficiencies.some((entry) => entry.entityId === "proficiency.rapier")).toBe(true);
  });

  it("multiclasse: guerreiro aceita FOR 13 OU DES 13; monge/paladino/patrulheiro exigem os dois", () => {
    const prerequisites = (id: string) => classes.find((entry) => entry.id === id)!.multiclassPrerequisites;
    expect(prerequisites("fighter")).toEqual([{ kind: "any-of", options: [{ kind: "min-ability-score", ability: "str", score: 13 }, { kind: "min-ability-score", ability: "dex", score: 13 }] }]);
    for (const id of ["monk", "paladin", "ranger"]) {
      expect(prerequisites(id)).toHaveLength(2);
      expect(prerequisites(id).every((entry) => entry.kind === "min-ability-score")).toBe(true);
    }
  });

  it("publica o ID do foco arcano coerente com o nome (bastão x cajado)", () => {
    const byId = (id: string) => equipment.find((entry) => entry.id === id)!;
    expect(byId("arcane-focus-rod").name).toBe("Foco arcano: bastão");
    expect(byId("arcane-focus-staff").name).toBe("Foco arcano: cajado");
    expect(Number(byId("arcane-focus-rod").valueCp)).toBe(1000);
    expect(Number(byId("arcane-focus-staff").valueCp)).toBe(500);
  });

  it("zarabatana causa dano fixo 1 perfurante (1d1)", () => {
    const blowgun = equipment.find((entry) => entry.id === "blowgun")!;
    expect(blowgun.weapon?.damageParts).toEqual([{ expression: { quantity: 1, faces: 1 }, damageType: "piercing" }]);
  });

  it("publica as doze classes e uma progressão completa por nível", () => {
    expect(classes).toHaveLength(12);
    expect(new Set(classes.map((entry) => entry.id)).size).toBe(12);
    for (const entry of classes) {
      expect(entry.progression).toHaveLength(20);
      expect(entry.progression.map((level) => level.level)).toEqual(Array.from({ length: 20 }, (_, index) => index + 1));
      expect(entry.subclassIds).toHaveLength(({ barbarian: 5, bard: 5, warlock: 5, cleric: 9, druid: 4, sorcerer: 5, fighter: 6, rogue: 7, wizard: 9, monk: 6, paladin: 5, ranger: 6 } as const)[entry.id as "barbarian"]);
      expect(entry.sourceRefs[0]?.sourceId).toBe("phb-ptbr-local-2017");
    }
  });

  it("mantém a relação classe/subclasse e IDs de características resolvíveis", () => {
    const featureIds = new Set(features.map((entry) => entry.id));
    expect(subclasses).toHaveLength(72);
    for (const subclass of subclasses) {
      const parent = classes.find((entry) => entry.id === subclass.classId);
      expect(parent?.subclassIds).toContain(subclass.id);
      for (const grant of subclass.featureGrants) expect(featureIds).toContain(grant.featureRef.entityId);
    }
    for (const cls of classes) for (const level of cls.progression) for (const feature of level.featureRefs) expect(featureIds).toContain(feature.entityId);
  });

  it("preserva progressão total da fonte e recuperações declaradas", () => {
    expect(progression.table).toHaveLength(20);
    expect(progression.table[4]).toMatchObject({ totalLevel: 5, xpThreshold: 6500, proficiencyBonus: 3 });
    expect(progression.table[19]).toMatchObject({ totalLevel: 20, xpThreshold: 355000, proficiencyBonus: 6 });
    expect(resources.length).toBeGreaterThanOrEqual(8);
    expect(resources.find((entry) => entry.id === "barbarian.rage")?.recoveryTriggers).toEqual([{ kind: "long-rest" }]);
    expect(resources.find((entry) => entry.id === "bard.bardic-inspiration")?.recoveryTriggers).toEqual([{ kind: "short-rest" }, { kind: "long-rest" }]);
  });

  it("cataloga antecedentes, variantes, talentos e templates revisáveis", () => {
    expect(backgrounds).toHaveLength(13);
    expect(backgrounds.flatMap((entry) => entry.variants)).toHaveLength(5);
    expect(feats).toHaveLength(57);
    expect(new Set(feats.map((entry) => entry.id)).size).toBe(57);
    expect(feats.every((entry) => entry.optionalRule)).toBe(true);
    expect(characterTemplates).toHaveLength(12);
    expect(characterTemplates.every((entry) => entry.requiresReview === true)).toBe(true);
  });

  it("publica os conclaves base e os três arquétipos de Xanathar", () => {
    const ranger = classes.find((entry) => entry.id === "ranger");
    expect(ranger?.subclassIds).toEqual(["beast-conclave", "hunter-conclave", "deep-stalker-conclave", "gloom-stalker", "horizon-walker", "monster-slayer"]);
    expect(subclasses.filter((entry) => entry.classId === "ranger")).toHaveLength(6);
    // Inclui listas expandidas do PHB e as concessões de Xanathar; UA segue preservado sob o ID antigo.
    expect(subclasses.filter((entry) => entry.spellGrants.length > 0).map((entry) => entry.id).sort()).toEqual([
      "deep-stalker-conclave", "forge-domain", "gloom-stalker", "grave-domain", "horizon-walker", "knowledge-domain", "life-domain", "light-domain", "monster-slayer", "nature-domain", "oath-of-conquest", "oath-of-devotion", "oath-of-redemption", "oath-of-the-ancients", "oath-of-vengeance",
      "tempest-domain", "the-archfey", "the-celestial", "the-fiend", "the-great-old-one", "the-hexblade", "trickery-domain", "war-domain",
    ]);
    // Patronos só ampliam a lista (não ficam preparadas); domínios e juramentos ficam sempre preparadas.
    for (const patron of subclasses.filter((entry) => ["the-archfey", "the-fiend", "the-great-old-one"].includes(String(entry.id)))) {
      expect(patron.spellGrants).toHaveLength(10);
      expect(patron.spellGrants.every((grant) => !grant.alwaysPrepared && [1, 3, 5, 7, 9].includes(grant.level))).toBe(true);
    }
    expect(subclasses.find((entry) => entry.id === "deep-stalker-conclave")?.spellGrants.map((grant) => grant.level)).toEqual([3, 5, 9, 13, 17]);
  });

  it("expõe pendências de fonte sem transformar lacunas em defaults", () => {
    expect(FEATURE_PENDING_DECISIONS["wizard.signature-spells"]).toEqual(["PEND-005"]);
    expect(FEATURE_PENDING_DECISIONS["warlock.eldritch-invocations"]).toEqual(["PEND-006"]);
    expect(FEAT_PENDING_DECISIONS.grappler).toEqual(["PEND-018"]);
    expect(FEAT_PENDING_DECISIONS["medium-armor-master"]).toEqual(["PEND-019"]);
  });

  it("mantém referências de opções na página da classe dona", () => {
    const metamagia = features.find((entry) => entry.id === "metamagic.quickened-spell");
    const manobra = features.find((entry) => entry.id === "maneuver.parry");
    const disciplina = features.find((entry) => entry.id === "elemental-discipline.water-whip");
    expect(metamagia?.sourceRefs[0]).toMatchObject({ printedPage: 77, pdfPage: 76 });
    expect(manobra?.sourceRefs[0]).toMatchObject({ printedPage: 85, pdfPage: 84 });
    expect(disciplina?.sourceRefs[0]).toMatchObject({ printedPage: 104, pdfPage: 103 });
    expect([metamagia, manobra, disciplina].every((entry) => entry?.sourceRefs[0]?.printedPage !== 46)).toBe(true);
  });

  it("registra as concessões fixas e referências do nível 3 do Monge", () => {
    const elements = SUBCLASS_FEATURE_CHOICES["way-of-the-four-elements-feature-level-3"] ?? [];
    expect(elements.find((choice) => choice.id.endsWith("disciplines.3"))?.count).toEqual({ min: 0, max: 1 });
    expect(SUBCLASS_FEATURE_CHOICES["way-of-shadow-feature-level-3"]).toEqual([]);
    expect(features.find((entry) => entry.id === "way-of-shadow-feature-level-3")?.effects).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "grants-spell", spellRef: expect.objectContaining({ entityId: "ilusao-menor" }) }),
    ]));
    expect(features.find((entry) => entry.id === "way-of-the-open-hand-feature-level-3")?.effects[0]).toMatchObject({ kind: "narrative" });
    expect(OPTION_GROUPS.find((group) => group.id === "beast-companion")?.options.every((option) => option.creatureRef?.startsWith("appendix-a-"))).toBe(true);
  });

  it("publica recursos de nível 3 do Mestre de Batalha e dos juramentos", () => {
    const superiorityDice = resources.find((entry) => entry.id === "battle-master.superiority-dice");
    expect(superiorityDice).toMatchObject({
      unit: "dice",
      capacityRule: {
        kind: "by-class-level",
        classRef: { entityId: "fighter" },
        amountsByLevel: [{ level: 3, count: 4 }, { level: 7, count: 5 }, { level: 15, count: 6 }],
      },
      recoveryTriggers: [{ kind: "short-rest" }, { kind: "long-rest" }],
    });
    const channelDivinity = resources.find((entry) => entry.id === "paladin.channel-divinity");
    expect(channelDivinity).toMatchObject({
      unit: "uses",
      capacityRule: { kind: "fixed", amount: 1 },
      recoveryTriggers: [{ kind: "short-rest" }, { kind: "long-rest" }],
    });
    expect(subclasses.find((entry) => entry.id === "battle-master")?.resourceChanges).toEqual([
      expect.objectContaining({ resourceRef: expect.objectContaining({ entityId: "battle-master.superiority-dice" }) }),
    ]);
    for (const id of ["oath-of-devotion", "oath-of-the-ancients", "oath-of-vengeance"]) {
      expect(subclasses.find((entry) => entry.id === id)?.resourceChanges).toEqual([
        expect.objectContaining({ resourceRef: expect.objectContaining({ entityId: "paladin.channel-divinity" }) }),
      ]);
    }
    expect(SUBCLASS_FEATURE_CHOICES["battle-master-feature-level-3"]).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "battle-master.maneuvers.3", count: { min: 0, max: 3 } }),
      expect.objectContaining({ id: "battle-master.student-of-war.3", optionSet: { kind: "selector", selector: { kind: "any-tool-proficiency" } } }),
    ]));
  });
});
