import { describe, expect, it } from "vitest";

import { minimalCharacter } from "@domain/contracts/fixtures";
import { type Character, type CastingSourceState } from "@domain/contracts/character";
import { asEntityId, asUuid } from "@domain/contracts/ids";

import { adjustSorceryPoints, chosenMetamagic, convertPointsToSlot, convertSlotToPoints, metamagicCost, METAMAGIC_CATALOG, SORCERY_POINTS_RESOURCE_ID, spendMetamagic } from "./sorcery";

const resourceId = asUuid("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
const pool = asUuid("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
const pool2 = asUuid("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee");
const pactPool = asUuid("dddddddd-dddd-4ddd-8ddd-dddddddddddd");
const newPool = asUuid("ffffffff-ffff-4fff-8fff-ffffffffffff");
const rulesetId = minimalCharacter.rulesetRef.id;

const source = (id: string, entity: string, pools: CastingSourceState["resourcePoolIds"]): CastingSourceState => ({
  id: asUuid(id), grantingRef: { rulesetId, entityId: asEntityId(entity) }, ability: "cha", knownSpellRefs: [], preparedSpellRefs: [], spellbookRefs: [], resourcePoolIds: pools,
});
const sorcererSource = source("11111111-1111-4111-8111-111111111111", "sorcerer", [pool, pool2]);
const warlockSource = source("22222222-2222-4222-8222-222222222222", "warlock", [pactPool]);

function sorcerer(spent: number, slots: Character["spellSlots"], extra: Partial<Character> = {}): Character {
  return {
    ...minimalCharacter,
    resources: [{ id: resourceId, definitionRef: { rulesetId, entityId: asEntityId(SORCERY_POINTS_RESOURCE_ID) }, ownerInstanceId: minimalCharacter.id, spent }],
    spellSlots: slots,
    castingSources: [sorcererSource, warlockSource],
    ...extra,
  };
}
const input = <T extends object>(extra: T): { resourceStateId: typeof resourceId; capacity: number } & T => ({ resourceStateId: resourceId, capacity: 3, ...extra });
const chosen = (...ids: string[]): Partial<Character> => ({
  choices: [{ choiceId: "sorcerer.metamagic.3", selectedIds: ids.map((id) => ({ rulesetId, entityId: asEntityId(`metamagic.${id}`) })), grantedAtLevel: 3, grantingRef: { rulesetId, entityId: asEntityId("sorcerer") } }],
});

describe("Pontos de Feitiçaria", () => {
  it("gasta e recupera pontos dentro de 0..capacidade", () => {
    const base = sorcerer(0, []);
    const spent = adjustSorceryPoints(base, input({ delta: 2 }));
    expect(spent.ok && spent.character.resources[0].spent).toBe(2);
    expect(adjustSorceryPoints(base, input({ delta: 4 })).ok).toBe(false);
    expect(adjustSorceryPoints(base, input({ delta: -1 })).ok).toBe(false);
  });

  it("rejeita recurso que não é Pontos de Feitiçaria", () => {
    const base = sorcerer(0, []);
    const other: Character = { ...base, resources: [{ ...base.resources[0], definitionRef: { rulesetId, entityId: asEntityId("fighter.second-wind") } }] };
    expect(adjustSorceryPoints(other, input({ delta: 1 })).ok).toBe(false);
    expect(convertPointsToSlot(other, input({ slotLevel: 1 })).ok).toBe(false);
  });

  it("cria espaço EXTRA temporário com poolId próprio, mesmo com todos os espaços cheios, e preserva Pacto", () => {
    const base = sorcerer(0, [{ poolId: pool, kind: "spellcasting", slotLevel: 1, spent: 1 }, { poolId: pool2, kind: "spellcasting", slotLevel: 2, spent: 1 }, { poolId: pactPool, kind: "pact", slotLevel: 1, spent: 1 }]);
    const result = convertPointsToSlot(base, input({ slotLevel: 1, newPoolId: newPool }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.character.resources[0].spent).toBe(2);
    expect(result.character.spellSlots).toHaveLength(4);
    expect(result.character.spellSlots[3]).toEqual({ poolId: newPool, kind: "spellcasting", slotLevel: 1, spent: 0, temporarySorcery: true });
    // espaços originais intocados (continuam gastos) e Pacto sem vínculo/alteração
    expect(result.character.spellSlots.slice(0, 3)).toEqual(base.spellSlots);
    expect(result.character.castingSources[0].resourcePoolIds).toEqual([pool, pool2, newPool]);
    expect(result.character.castingSources[1]).toEqual(warlockSource);
    // pode criar outro extra em seguida (pool distinto), gastando mais pontos
    const second = convertPointsToSlot(result.character, input({ slotLevel: 1, capacity: 5 }));
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.character.resources[0].spent).toBe(4);
    const poolIds = second.character.spellSlots.map((slot) => slot.poolId);
    expect(new Set(poolIds).size).toBe(poolIds.length); // UUID gerado distinto
    expect(convertPointsToSlot(second.character, input({ slotLevel: 1, capacity: 5 })).ok).toBe(false); // restam 1
  });

  it("usa custo do livro (1º=2, 3º=5, 5º=7) e valida círculo e saldo", () => {
    const slots = [{ poolId: pool, kind: "spellcasting" as const, slotLevel: 1, spent: 0 }];
    const rich = (level: number) => convertPointsToSlot(sorcerer(0, slots), { resourceStateId: resourceId, capacity: 10, slotLevel: level, newPoolId: newPool });
    const spentOf = (level: number) => { const r = rich(level); return r.ok ? r.character.resources[0].spent : -1; };
    expect([1, 2, 3, 4, 5].map(spentOf)).toEqual([2, 3, 5, 6, 7]);
    expect(rich(0).ok).toBe(false);
    expect(rich(6).ok).toBe(false);
    expect(rich(1.5).ok).toBe(false);
    expect(convertPointsToSlot(sorcerer(2, slots), input({ slotLevel: 2 })).ok).toBe(false); // custa 3, resta 1
  });

  it("não cria sem origem de Conjuração autorizada (só Pacto) nem com poolId duplicado", () => {
    const onlyPact = sorcerer(0, [{ poolId: pactPool, kind: "pact", slotLevel: 3, spent: 0 }], { castingSources: [warlockSource] });
    expect(convertPointsToSlot(onlyPact, input({ slotLevel: 1, capacity: 10 })).ok).toBe(false);
    const base = sorcerer(0, [{ poolId: pool, kind: "spellcasting", slotLevel: 1, spent: 0 }]);
    expect(convertPointsToSlot(base, input({ slotLevel: 1, newPoolId: pool })).ok).toBe(false);
  });

  it("vincula só origens cuja lista de espaços alcança o círculo criado", () => {
    const racial = source("33333333-3333-4333-8333-333333333333", "tiefling", [pool2]); // só 2º+
    const base = sorcerer(0, [{ poolId: pool, kind: "spellcasting", slotLevel: 1, spent: 0 }, { poolId: pool2, kind: "spellcasting", slotLevel: 2, spent: 0 }], { castingSources: [sorcererSource, racial] });
    const first = convertPointsToSlot(base, { resourceStateId: resourceId, capacity: 10, slotLevel: 1, newPoolId: newPool });
    expect(first.ok && first.character.castingSources[1].resourcePoolIds).toEqual([pool2]);
    const third = convertPointsToSlot(base, { resourceStateId: resourceId, capacity: 10, slotLevel: 3, newPoolId: newPool });
    expect(third.ok && third.character.castingSources.map((entry) => entry.resourcePoolIds.includes(newPool))).toEqual([true, true]);
  });

  it("converte espaço em pontos iguais ao círculo, limitado ao máximo", () => {
    const base = sorcerer(1, [{ poolId: pool, kind: "spellcasting", slotLevel: 2, spent: 0 }]);
    const result = convertSlotToPoints(base, input({ slotLevel: 2 }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.character.resources[0].spent).toBe(0); // recuperou só 1 (teto)
    expect(result.character.spellSlots[0].spent).toBe(1);
    expect(convertSlotToPoints(result.character, input({ slotLevel: 2 })).ok).toBe(false);
  });

  it("não converte espaço de Pacto em pontos", () => {
    const base = sorcerer(2, [{ poolId: pactPool, kind: "pact", slotLevel: 1, spent: 0 }]);
    expect(convertSlotToPoints(base, input({ slotLevel: 1 })).ok).toBe(false);
  });
});

describe("Metamagia", () => {
  it("lê as metamagias escolhidas em qualquer registro de escolhas", () => {
    expect(chosenMetamagic(sorcerer(0, [])).map((entry) => entry.id)).toEqual([]);
    expect(chosenMetamagic(sorcerer(0, [], chosen("twinned-spell", "careful-spell"))).map((entry) => entry.id)).toEqual(["careful-spell", "twinned-spell"]);
  });

  it("custos do livro: fixos e variável pelo círculo (mín. 1)", () => {
    const cost = (id: string, level?: number) => metamagicCost(METAMAGIC_CATALOG.find((entry) => entry.id === id)!, level);
    expect(["careful-spell", "distant-spell", "empowered-spell", "extended-spell", "subtle-spell"].map((id) => cost(id))).toEqual([1, 1, 1, 1, 1]);
    expect([cost("quickened-spell"), cost("heightened-spell")]).toEqual([2, 3]);
    expect([cost("twinned-spell"), cost("twinned-spell", 0), cost("twinned-spell", 4)]).toEqual([undefined, 1, 4]);
    expect(cost("twinned-spell", 10)).toBeUndefined();
  });

  it("gasta pontos manualmente só para opção escolhida, validando saldo e círculo", () => {
    const base = sorcerer(0, [], chosen("twinned-spell", "quickened-spell"));
    const quick = spendMetamagic(base, input({ optionId: "quickened-spell" }));
    expect(quick.ok && quick.character.resources[0].spent).toBe(2);
    const twin = spendMetamagic(base, input({ optionId: "twinned-spell", spellLevel: 3 }));
    expect(twin.ok && twin.character.resources[0].spent).toBe(3);
    expect(spendMetamagic(base, input({ optionId: "twinned-spell" })).ok).toBe(false); // falta círculo
    expect(spendMetamagic(base, input({ optionId: "twinned-spell", spellLevel: 4 })).ok).toBe(false); // saldo
    expect(spendMetamagic(base, input({ optionId: "heightened-spell" })).ok).toBe(false); // não escolhida
  });
});
