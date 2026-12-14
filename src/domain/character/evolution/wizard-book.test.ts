import { describe, expect, it } from "vitest";
import { minimalCharacter } from "@domain/contracts/fixtures";
import type { Character } from "@domain/contracts/character";
import { asEntityId, asUuid } from "@domain/contracts/ids";
import { updateWizardBook } from "./wizard-book";

const ref = (id: string) => ({ rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId(id) });
const uid = (n: number) => asUuid(`00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`);
const spell = (id: string, level: number) => ({ id: asEntityId(id), level, classes: [asEntityId("wizard")] });

function wizard(level: number, spellbookRefs: readonly ReturnType<typeof ref>[] = [], entries: Character["spellbookEntries"] = []): Character {
  return {
    ...minimalCharacter,
    classes: [{ classId: asEntityId("wizard"), level, choices: [] }],
    abilityGeneration: { method: "manual", baseScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } },
    castingSources: [{ id: uid(1), grantingRef: ref("wizard"), ability: "int", knownSpellRefs: [], preparedSpellRefs: [], spellbookRefs, resourcePoolIds: [] }],
    spellbookEntries: entries,
  };
}

describe("wizard book operations", () => {
  it("enforces the level-3 second-circle quota while allowing copies and preparation", () => {
    const refs = [ref("a"), ref("b")];
    const entries = refs.map((spellRef, index) => ({ id: uid(index + 2), spellRef, castingSourceId: uid(1), origin: "learned" as const }));
    const character = wizard(3, refs, entries);
    const learned = updateWizardBook(character, spell("c", 2), "learn", () => uid(9), 2, () => 2);
    expect(learned.ok).toBe(false);
    const copied = updateWizardBook(character, spell("c", 2), "copy", () => uid(9), 2, () => 2);
    expect(copied.ok).toBe(true);
    if (!copied.ok) return;
    const prepared = updateWizardBook(copied.value, spell("c", 2), "prepare", () => uid(10), 2, () => 2);
    expect(prepared.ok).toBe(true);
  });

  it("counts legacy refs once and permits preparing a legacy ref without an entry", () => {
    const character = wizard(1, [ref("legacy")]);
    const prepared = updateWizardBook(character, spell("legacy", 1), "prepare", () => uid(20), 0);
    expect(prepared.ok).toBe(true);
  });

  it("allows two more second-circle learned spells at level four", () => {
    const refs = [ref("a"), ref("b")];
    const entries = refs.map((spellRef, index) => ({ id: uid(index + 30), spellRef, castingSourceId: uid(1), origin: "learned" as const }));
    const result = updateWizardBook(wizard(4, refs, entries), spell("c", 2), "learn", () => uid(40), 0, () => 2);
    expect(result.ok).toBe(true);
  });
});
