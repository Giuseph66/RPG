import { describe, expect, it } from "vitest";
import { getClassSpellcastingAbility, getSpellAccess, getSpellsForClass, hasClassAccess } from "./access";
import { findSpell, SPELL_DEFINITIONS, spells } from "./spells";
import { validateSpellCatalog, validateSpellDefinition } from "./validate";

describe("SPELL-001 — catálogo estruturado", () => {
  it("publica IDs únicos, fontes locais e os seis registros canônicos", () => {
    expect(spells).toHaveLength(6);
    expect(new Set(spells.map((spell) => spell.id)).size).toBe(spells.length);
    expect(spells.every((spell) => spell.sourceRefs[0]?.sourceId === "phb-ptbr-local-2017")).toBe(true);
    expect(spells.every((spell) => spell.level >= 0 && spell.level <= 9)).toBe(true);
  });

  it("preserva IDs quando labels são traduzidos e consulta por ID", () => {
    expect(findSpell("fireball")?.name).toBe("Bola de Fogo");
    expect(findSpell("Bola de Fogo")).toBeUndefined();
    expect(findSpell("fireball")?.id).toBe("fireball");
  });

  it("estrutura Artes das Sombras sem cobrar Chi pelo truque nem remover materiais de outras fontes", () => {
    for (const id of ["ilusao-menor", "escuridao", "visao-no-escuro", "passos-sem-pegadas", "silencio"]) {
      const spell = findSpell(id);
      expect(spell).toMatchObject({ automationStatus: "assisted", pendingDecisionIds: [] });
      expect(validateSpellDefinition(spell)).toEqual([]);
    }
    expect(findSpell("ilusao-menor")).toMatchObject({
      level: 0, components: { somatic: true, material: { consumed: false } },
      range: { distanceCm: 900 }, duration: { amount: 1, unit: "minute" }, targetType: { type: "point" },
    });
    expect(findSpell("visao-no-escuro")?.duration).toMatchObject({ amount: 8, unit: "hour" });
  });

  it("publica opções reais suficientes para a criação inicial de Bardo", () => {
    const bardCantrips = SPELL_DEFINITIONS.filter((spell) => spell.classes.some((classId) => String(classId) === "bard") && spell.level === 0);
    const bardLevelOne = SPELL_DEFINITIONS.filter((spell) => spell.classes.some((classId) => String(classId) === "bard") && spell.level === 1);
    expect(SPELL_DEFINITIONS).toHaveLength(361 + 95);
    expect(bardCantrips.map((spell) => spell.id)).toEqual(expect.arrayContaining(["prestidigitacao", "zombaria-viciosa"]));
    expect(bardCantrips.length).toBeGreaterThanOrEqual(2);
    expect(bardLevelOne.map((spell) => spell.id)).toEqual(expect.arrayContaining(["cure-wounds", "disfarcar-se", "enfeiticar-pessoa", "fogo-das-fadas"]));
    expect(bardLevelOne.length).toBeGreaterThanOrEqual(4);
    expect(SPELL_DEFINITIONS.filter((spell) => spell.automationStatus === "blocked")).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "disfarcar-se", sourceRefs: [expect.objectContaining({ sourceId: "phb-ptbr-local-2017" })] })]),
    );
  });

  it("publica truques e magias de 1º nível para todas as classes conjuradoras de nível 1", () => {
    for (const classId of ["cleric", "druid", "sorcerer", "warlock", "wizard"]) {
      const forClass = SPELL_DEFINITIONS.filter((spell) => spell.classes.some((entry) => String(entry) === classId));
      expect(forClass.some((spell) => spell.level === 0), classId).toBe(true);
      expect(forClass.some((spell) => spell.level === 1), classId).toBe(true);
    }
  });

  it("representa truque, concentração, ritual e componente consumido", () => {
    expect(findSpell("fire-bolt")?.level).toBe(0);
    expect(findSpell("detect-magic")).toMatchObject({ concentration: true, ritual: true });
    expect(findSpell("revivify")?.components.material).toMatchObject({ costCp: 30000, consumed: true });
    expect(findSpell("fireball")?.components.material?.consumed).toBe(false);
  });

  it("expõe acesso por classe sem guardar known/prepared na definição", () => {
    expect(hasClassAccess("wizard", "fireball")).toBe(true);
    expect(hasClassAccess("cleric", "fireball")).toBe(false);
    expect(getSpellsForClass("wizard").map((spell) => spell.id)).toEqual(expect.arrayContaining(["fireball", "fire-bolt", "detect-magic"]));
    expect(getSpellsForClass("bard").map((spell) => spell.id)).toEqual(expect.arrayContaining(["prestidigitacao", "zombaria-viciosa", "disfarcar-se"]));
    expect("prepared" in (findSpell("fireball") as object)).toBe(false);
    expect(getClassSpellcastingAbility("bard")).toBe("cha");
    expect(getClassSpellcastingAbility("cleric")).toBe("wis");
    expect(getSpellAccess("wizard", "fireball")?.resource).toEqual({ kind: "spell-slot", minimumSlotLevel: 3 });
    expect(getSpellAccess("wizard", "fire-bolt")?.resource).toEqual({ kind: "none" });
  });

  it("rejeita entradas malformadas, fonte estrangeira e duplicidade", () => {
    expect(validateSpellDefinition({ id: "Bad Label", name: "x" }).map((issue) => issue.code)).toEqual(expect.arrayContaining(["invalid-id", "missing-source", "invalid-level"]));
    const duplicate = [spells[0], spells[0]];
    expect(validateSpellCatalog(duplicate).some((issue) => issue.code === "duplicate-id")).toBe(true);
    expect(validateSpellDefinition({ ...spells[0], sourceRefs: [{ ...spells[0].sourceRefs[0], sourceId: "other-pack" }] }).some((issue) => issue.code === "foreign-source")).toBe(true);
    expect(validateSpellCatalog(spells)).toEqual([]);
  });
});
