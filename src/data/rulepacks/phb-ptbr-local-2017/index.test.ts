import { describe, expect, it } from "vitest";

import { asEntityId } from "@domain/contracts/ids";
import { isOk } from "@domain/contracts/errors";

import { resolveClass, resolveCondition, resolveEquipment, resolveRace, resolveSpell } from "../lookup";
import { validateRulePack } from "../validate";
import { XANATHAR_SOURCE_ID } from "../manifest";
import { PHB_PTBR_LOCAL_2017_INPUT, SPELL_CATALOG_COVERAGE, loadPhbPtBrLocal2017 } from "./index";

const ref = (entityId: string) => ({ rulesetId: PHB_PTBR_LOCAL_2017_INPUT.manifest.id, entityId: asEntityId(entityId) });

describe("loadPhbPtBrLocal2017", () => {
  it("publica os catálogos aceitos e valida o manifesto", () => {
    const result = loadPhbPtBrLocal2017();
    expect(isOk(result)).toBe(true);
    if (isOk(result)) {
      expect(result.value.manifest.id).toBe("phb-ptbr-local-2017");
      expect(result.value.races.size).toBe(9);
      expect(result.value.classes.size).toBe(12);
      expect(result.value.equipment.size).toBe(result.value.manifest.entityCounts.equipment);
      expect(result.value.spells.size).toBe(result.value.manifest.entityCounts.spell);
      expect(result.value.conditions.size).toBe(15);
      expect(result.value.progression.table).toHaveLength(20);
      expect(result.value.creatures?.size).toBe(96); // 95 do livro + o dragão próprio da mesa
      expect([...(result.value.creatures?.values() ?? [])].filter((creature) => creature.image !== undefined)).toHaveLength(95);
      expect(result.value.creatures?.get(asEntityId("homebrew-dragao-vermelho-escarlate"))).toMatchObject({ name: "Dragão Vermelho Escarlate", creatureType: "dragon", image: { origin: "bundled" } });
      expect(result.value.creatures?.get(asEntityId("appendix-a-lobo"))?.name).toBe("LOBO");
      expect(result.value.creatures?.get(asEntityId("appendix-a-lobo"))?.image?.src).toBe("https://www.dnd5eapi.co/api/images/monsters/wolf.png");
      expect(result.value.creatures?.get(asEntityId("appendix-a-lobo"))?.armorClass).toBe(13);
      expect(result.value.creatures?.get(asEntityId("appendix-a-enxame-de-piranhas"))?.image).toBeUndefined();
      expect(isOk(resolveRace(result.value, ref("dwarf")))).toBe(true);
      expect(isOk(resolveClass(result.value, ref("barbarian")))).toBe(true);
      expect(isOk(resolveEquipment(result.value, ref("dagger")))).toBe(true);
      expect(isOk(resolveSpell(result.value, ref("fireball")))).toBe(true);
      const poisoned = resolveCondition(result.value, ref("poisoned"));
      expect(isOk(poisoned)).toBe(true);
      if (isOk(poisoned)) expect(poisoned.value.sourceRefs[0]?.sourceId).toBe(result.value.manifest.id);
      const missingCondition = resolveCondition(result.value, ref("condition-not-in-catalog"));
      expect(isOk(missingCondition)).toBe(false);
      if (!isOk(missingCondition)) expect(missingCondition.error.code).toBe("not-found");
    }
  });

  it("integra Xanathar ao catálogo existente, com fontes declaradas e sem exigir suplemento opcional", () => {
    const result = loadPhbPtBrLocal2017();
    if (!result.ok) throw new Error(result.error.message);
    const pack = result.value;
    const fromXanathar = <T extends { readonly sourceRefs: readonly { readonly sourceId: unknown }[] }>(catalog: ReadonlyMap<unknown, T>) =>
      [...catalog.values()].filter((entry) => entry.sourceRefs.some((source) => source.sourceId === XANATHAR_SOURCE_ID));
    expect(fromXanathar(pack.subclasses)).toHaveLength(31);
    expect(fromXanathar(pack.feats)).toHaveLength(15);
    expect(fromXanathar(pack.equipment)).toHaveLength(48);
    expect(fromXanathar(pack.spells)).toHaveLength(95);
    expect(pack.optionalRulePacks?.has(asEntityId(String(XANATHAR_SOURCE_ID)))).toBe(false);
    for (const subclass of fromXanathar(pack.subclasses)) {
      expect(pack.classes.get(subclass.classId)?.subclassIds).toContain(subclass.id);
      expect(subclass.featureGrants.every((grant) => pack.features.has(grant.featureRef.entityId))).toBe(true);
    }
  });

  it("mantém a validação estrita do input publicado", () => {
    const result = validateRulePack(PHB_PTBR_LOCAL_2017_INPUT);
    expect(isOk(result)).toBe(true);
  });

  it("expõe abilities/skills/dice na entrada, fora do RulePack publicado", () => {
    expect(PHB_PTBR_LOCAL_2017_INPUT.abilities?.length).toBe(6);
    expect(PHB_PTBR_LOCAL_2017_INPUT.skills?.length).toBe(18);
    expect(PHB_PTBR_LOCAL_2017_INPUT.diceFaces?.length).toBe(7);
  });

  it("alcança o catálogo de magias com fonte e cobertura parcial explícita", () => {
    expect(PHB_PTBR_LOCAL_2017_INPUT.spells).toHaveLength(PHB_PTBR_LOCAL_2017_INPUT.manifest.entityCounts.spell);
    expect(PHB_PTBR_LOCAL_2017_INPUT.spells.every((spell) => spell.sourceRefs.length > 0 && spell.sourceRefs.every((source) => PHB_PTBR_LOCAL_2017_INPUT.manifest.sourceRefs.some((declared) => declared.sourceId === source.sourceId)))).toBe(true);
    expect(SPELL_CATALOG_COVERAGE.status).toBe("partial");
    expect(SPELL_CATALOG_COVERAGE.includedIds).toEqual(PHB_PTBR_LOCAL_2017_INPUT.spells.map((spell) => spell.id));
  });
});
