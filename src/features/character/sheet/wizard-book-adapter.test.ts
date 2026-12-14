import { describe, expect, it } from "vitest";

import type { Character, CastingSourceState, SpellSlotState } from "@domain/contracts/character";
import { minimalCharacter } from "@domain/contracts/fixtures";
import { asEntityId, asRulesetId, asUuid } from "@domain/contracts/ids";

import {
  ARCANE_RECOVERY_ID,
  arcaneRecoveryBudget,
  copyCost,
  recoverableSlots,
  restoreArcaneRecovery,
  specialistSchool,
  summarizeWizardBook,
  swapWizardCantrip,
  updateWizardBook,
  wizardMaxCircle,
} from "./wizard-book-adapter";

const rulesetId = asRulesetId("phb-ptbr-local-2017");
const ref = (id: string) => ({ rulesetId, entityId: asEntityId(id) });
const uuid = (n: number) => asUuid(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`);
let counter = 100;
const newId = () => uuid(counter++);
const spell = (id: string, level: number, classes: readonly string[] = ["wizard"]) => ({ id: asEntityId(id), level, classes: classes.map((entry) => asEntityId(entry)) });
const slot = (n: number, slotLevel: number, spent: number, extra: Partial<SpellSlotState> = {}): SpellSlotState => ({ poolId: uuid(n), kind: "spellcasting", slotLevel, spent, ...extra });

function wizard(level: number, patch: Partial<CastingSourceState> = {}, extra: Partial<Character> = {}): Character {
  const sourceId = uuid(1);
  return {
    ...minimalCharacter,
    classes: [{ classId: asEntityId("wizard"), level, subclassId: asEntityId("school-of-evocation") } as Character["classes"][number]],
    castingSources: [{ id: sourceId, grantingRef: ref("wizard"), ability: "int", knownSpellRefs: [], preparedSpellRefs: [], spellbookRefs: [], resourcePoolIds: [], ...patch }],
    spellbookEntries: [],
    preparedSelections: [],
    spellSlots: [],
    resources: [],
    ...extra,
  };
}

const source = (character: Character) => character.castingSources[0]!;

describe("tabela do Mago", () => {
  it("usa a tabela própria do mago para o círculo máximo", () => {
    expect([1, 3, 5, 9, 17].map(wizardMaxCircle)).toEqual([1, 2, 3, 5, 9]);
    expect(wizardMaxCircle(0)).toBe(0);
  });

  it("custo de cópia: 2 h e 50 po por círculo, metade para a escola do mago", () => {
    expect(copyCost(3, false)).toEqual({ hours: 6, gold: 150 });
    expect(copyCost(3, true)).toEqual({ hours: 3, gold: 75 });
    expect(copyCost(3, false, true)).toEqual({ hours: 0.1, minutes: 6, gold: 150 });
  });

  it("deriva a escola de especialização da subclasse", () => {
    expect(specialistSchool(wizard(2))).toBe("evocation");
    expect(specialistSchool({ classes: [{ classId: asEntityId("wizard"), level: 2 } as Character["classes"][number]] })).toBeUndefined();
  });
});

describe("updateWizardBook (delegação ao domínio)", () => {
  it("aprender grava origem 'learned' e copiar grava 'copied' sem usar a cota", () => {
    const learned = updateWizardBook(wizard(1), spell("escudo-arcano", 1), "learn", newId);
    expect(learned.ok).toBe(true);
    if (!learned.ok) return;
    expect(learned.value.spellbookEntries[0]?.origin).toBe("learned");
    const copied = updateWizardBook(learned.value, spell("misseis-magicos", 1), "copy", newId);
    expect(copied.ok).toBe(true);
    if (!copied.ok) return;
    expect(copied.value.spellbookEntries.map((entry) => entry.origin)).toEqual(["learned", "copied"]);
  });

  it("origem anterior (sem origin) conta como aprendizado e bloqueia 'learn' com a cota cheia", () => {
    const refs = Array.from({ length: 6 }, (_, index) => ref(`s${index}`));
    const full = wizard(1, { spellbookRefs: refs }, { spellbookEntries: refs.map((spellRef, index) => ({ id: uuid(60 + index), spellRef, castingSourceId: uuid(1) })) });
    expect(updateWizardBook(full, spell("escudo-arcano", 1), "learn", newId).ok).toBe(false);
    expect(updateWizardBook(full, spell("escudo-arcano", 1), "copy", newId).ok).toBe(true);
  });

  it("preparada fora do grimório pode ser aprendida ou copiada sem perder a preparação", () => {
    const legacy = wizard(3, { preparedSpellRefs: [ref("old")] }, { preparedSelections: [{ castingSourceId: uuid(1), spellRef: ref("old"), alwaysPrepared: false }] });
    const copied = updateWizardBook(legacy, spell("old", 1), "copy", newId);
    expect(copied.ok).toBe(true);
    if (!copied.ok) return;
    expect(source(copied.value).spellbookRefs).toEqual([ref("old")]);
    expect(source(copied.value).preparedSpellRefs).toEqual([ref("old")]);
    expect(copied.value.spellbookEntries[0]?.origin).toBe("copied");
    const unprepared = updateWizardBook(legacy, spell("old", 1), "unprepare", newId);
    expect(unprepared.ok).toBe(true);
    if (unprepared.ok) expect(unprepared.value.preparedSelections).toEqual([]);
  });
});

describe("summarizeWizardBook", () => {
  const meta = (id: string) => ({ level: id.startsWith("c") ? 0 : 1, ritual: id === "ritual-1" });
  const entry = (id: string, origin?: "learned" | "copied") => ({ id: newId(), spellRef: ref(id), castingSourceId: uuid(1), ...(origin ? { origin } : {}) });

  it("usa as origens reais e marca entrada sem origem como 'Origem anterior' (conta na cota)", () => {
    const refs = [ref("ritual-1"), ref("s1"), ref("s2"), ref("extra")];
    const character = wizard(1, { spellbookRefs: refs, preparedSpellRefs: [ref("s1")], knownSpellRefs: [ref("c1"), ref("c2")] }, { spellbookEntries: [entry("ritual-1", "learned"), entry("s1", "learned"), entry("s2"), entry("extra", "copied")] });
    const summary = summarizeWizardBook(character, meta, 3);
    expect(summary?.learned.map((item) => item.spellId)).toEqual(["ritual-1", "s1"]);
    expect(summary?.legacy.map((item) => item.spellId)).toEqual(["s2"]);
    expect(summary?.copied.map((item) => item.spellId)).toEqual(["extra"]);
    expect(summary?.learnQuota).toEqual({ used: 3, max: 6 });
    expect(summary?.rituals.map((item) => item.spellId)).toEqual(["ritual-1"]);
    expect(summary?.preparedCount).toBe(1);
    expect(summary?.prepareLimit).toBe(4);
    expect(summary?.cantrips).toEqual({ known: 2, expected: 3 });
  });

  it("atualiza o resumo depois de aprender e copiar", () => {
    const base = wizard(1);
    const step1 = updateWizardBook(base, spell("a", 1), "learn", newId);
    if (!step1.ok) throw new Error("learn");
    const step2 = updateWizardBook(step1.value, spell("b", 1), "copy", newId);
    if (!step2.ok) throw new Error("copy");
    const summary = summarizeWizardBook(step2.value, meta, 0);
    expect(summary?.learned.map((item) => item.spellId)).toEqual(["a"]);
    expect(summary?.copied.map((item) => item.spellId)).toEqual(["b"]);
    expect(summary?.learnQuota.used).toBe(1);
  });

  it("não inventa limite sem o modificador derivado e lista preparadas fora do grimório", () => {
    expect(summarizeWizardBook(wizard(1), () => undefined)?.prepareLimit).toBeUndefined();
    expect(summarizeWizardBook({ ...minimalCharacter, castingSources: [], classes: [] }, () => undefined)).toBeUndefined();
    const legacy = wizard(3, { preparedSpellRefs: [ref("old")] }, { preparedSelections: [{ castingSourceId: uuid(1), spellRef: ref("old"), alwaysPrepared: false }] });
    expect(summarizeWizardBook(legacy, () => ({ level: 1, ritual: false }), 2)?.orphanPrepared.map((item) => item.spellId)).toEqual(["old"]);
  });
});

describe("Formulação de Truques", () => {
  const lookup = (id: string) => (id.startsWith("t") ? { level: 0, classes: ["wizard"] } : id === "other" ? { level: 0, classes: ["cleric"] } : { level: 1, classes: ["wizard"] });
  const optionalRuleSelections = [{ supplementId: asEntityId("tasha-wizard-options"), optionId: asEntityId("wizard.optional-cantrip-formulas"), selectedFeatureRefs: [] }];
  const base = wizard(3, { knownSpellRefs: [ref("t1"), ref("t2")] }, { optionalRuleSelections });

  it("exige opção ativa e descanso longo confirmado", () => {
    expect(swapWizardCantrip({ ...base, optionalRuleSelections: [] }, { longRestConfirmed: true, oldSpellId: "t1", newSpellId: "t3", lookup }).ok).toBe(false);
    expect(swapWizardCantrip(base, { longRestConfirmed: false, oldSpellId: "t1", newSpellId: "t3", lookup }).ok).toBe(false);
  });

  it("troca um truque por outro da lista de mago e recusa lista alheia, magia com círculo ou repetido", () => {
    const done = swapWizardCantrip(base, { longRestConfirmed: true, oldSpellId: "t1", newSpellId: "t3", lookup });
    expect(done.ok).toBe(true);
    if (done.ok) expect(source(done.value).knownSpellRefs).toEqual([ref("t3"), ref("t2")]);
    for (const newSpellId of ["other", "s1", "t2"]) expect(swapWizardCantrip(base, { longRestConfirmed: true, oldSpellId: "t1", newSpellId, lookup }).ok).toBe(false);
  });
});

describe("Recuperação Arcana", () => {
  const resource = { id: uuid(50), definitionRef: ref(ARCANE_RECOVERY_ID), spent: 0 } as Character["resources"][number];
  const withSlots = (level: number, spent = 0): Character => wizard(level, {}, { resources: [{ ...resource, spent }], spellSlots: [slot(10, 1, 1), slot(11, 2, 1), slot(12, 3, 1), slot(13, 6, 1), slot(14, 1, 1, { temporarySorcery: true }), { ...slot(15, 2, 1), kind: "pact" }, slot(16, 1, 0), slot(17, 1, 1)] });

  it("orçamento é metade do nível arredondada para cima (1-1-2)", () => {
    expect([1, 2, 3, 4, 5, 20].map(arcaneRecoveryBudget)).toEqual([1, 1, 2, 2, 3, 10]);
  });

  it("só oferece espaços de Conjuração gastos, permanentes e até o 5º círculo", () => {
    expect(recoverableSlots(withSlots(5)).map((entry) => entry.poolId)).toEqual([uuid(10), uuid(11), uuid(12), uuid(17)]);
  });

  it("exige descanso curto confirmado (regra do domínio)", () => {
    expect(restoreArcaneRecovery(withSlots(3), { shortRestConfirmed: false, poolIds: [uuid(10)] }).ok).toBe(false);
  });

  it("restaura dentro do orçamento e gasta o recurso no mesmo resultado", () => {
    expect(restoreArcaneRecovery(withSlots(3), { shortRestConfirmed: true, poolIds: [uuid(10), uuid(17)] }).ok).toBe(true);
    expect(restoreArcaneRecovery(withSlots(3), { shortRestConfirmed: true, poolIds: [uuid(11), uuid(12)] }).ok).toBe(false);
    const done = restoreArcaneRecovery(withSlots(3), { shortRestConfirmed: true, poolIds: [uuid(11)] });
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.value.spellSlots.find((entry) => entry.poolId === uuid(11))?.spent).toBe(0);
    expect(done.value.resources[0]?.spent).toBe(1);
  });

  it("recusa segunda vez no dia, espaço de 6º círculo ou seleção vazia", () => {
    expect(restoreArcaneRecovery(withSlots(20, 1), { shortRestConfirmed: true, poolIds: [uuid(10)] }).ok).toBe(false);
    expect(restoreArcaneRecovery(withSlots(20), { shortRestConfirmed: true, poolIds: [uuid(13)] }).ok).toBe(false);
    expect(restoreArcaneRecovery(withSlots(3), { shortRestConfirmed: true, poolIds: [] }).ok).toBe(false);
  });
});
