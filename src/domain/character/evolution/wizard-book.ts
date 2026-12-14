import type { Character, SpellbookEntry } from "@domain/contracts/character";
import type { SpellDefinition } from "@domain/contracts/definitions/spell";
import type { AppError, Result } from "@domain/contracts/errors";
import { appError, err, ok } from "@domain/contracts/errors";
import type { EntityId, Uuid } from "@domain/contracts/ids";
import { spellbookSizeAt } from "./spell-tables";
import { castingSourcesOf, ownMaxSpellLevel } from "./context";

export type WizardBookOperation = { readonly kind: "learn" | "copy" | "prepare" | "unprepare"; readonly spellId: EntityId };
const WIZARD = "wizard" as EntityId;
const same = (entry: { readonly entityId: EntityId }, id: EntityId): boolean => entry.entityId === id;
const sourceOf = (character: Character) => character.castingSources.find((source) => source.grantingRef.entityId === WIZARD);
const levelOf = (character: Character): number => Math.max(0, ...character.classes.filter((entry) => entry.classId === WIZARD).map((entry) => entry.level));
const fail = (field: string, message: string): Result<Character, AppError> => err(appError.validation(field, message));

export function updateWizardBook(character: Character, spell: Pick<SpellDefinition, "id" | "classes" | "level">, operation: WizardBookOperation["kind"], newId: () => Uuid, intelligenceModifier?: number, spellCircleOf?: (id: EntityId) => number | undefined): Result<Character, AppError> {
  const source = sourceOf(character);
  if (!source) return fail("castingSources", "O personagem não possui uma fonte de conjuração de Mago.");
  if (!spell.classes.includes(WIZARD)) return fail("spellId", "A magia não pertence à lista de Mago.");
  const level = levelOf(character);
  if (spell.level === 0) return fail("spellId", "Truques não ocupam o grimório; use a escolha de truques conhecidos.");
  const descriptor = castingSourcesOf(character.classes).find((candidate) => candidate.key === "wizard");
  if (!descriptor || spell.level > ownMaxSpellLevel({ ...descriptor, level })) return fail("spellId", "A magia excede o maior círculo que o Mago pode aprender.");
  const ref = { rulesetId: character.rulesetRef.id, entityId: spell.id };
  const inBook = source.spellbookRefs.some((candidate) => same(candidate, spell.id));
  const prepared = source.preparedSpellRefs.some((candidate) => same(candidate, spell.id));
  const add = (refs: readonly typeof ref[]): readonly typeof ref[] => refs.some((candidate) => same(candidate, spell.id)) ? refs : [...refs, ref];
  if (operation === "learn" || operation === "copy") {
    if (inBook) return fail("spellId", "A magia já está no grimório.");
    if (operation === "learn") {
      // Legados sem origin são aprendidos conservadoramente para não liberar cota.
      const learnedEntries = character.spellbookEntries.filter((candidate) => candidate.castingSourceId === source.id && candidate.origin !== "copied");
      const registeredIds = new Set(character.spellbookEntries.filter((candidate) => candidate.castingSourceId === source.id).map((candidate) => String(candidate.spellRef.entityId)));
      const legacyLearnedRefs = source.spellbookRefs.filter((candidate) => !registeredIds.has(String(candidate.entityId)));
      const learnedIds = new Set([...learnedEntries.map((candidate) => candidate.spellRef.entityId), ...legacyLearnedRefs.map((candidate) => candidate.entityId)]);
      if (learnedIds.size >= spellbookSizeAt(level)) return fail("spellbookEntries", "A cota histórica de magias aprendidas foi atingida.");
      if (spellCircleOf && level === 3 && spell.level === 2) {
        const sameCircle = [...learnedIds].filter((id) => spellCircleOf(id) === 2).length;
        if (sameCircle >= 2) return fail("spellbookEntries", "O Mago de nível 3 já aprendeu duas magias de 2º círculo. Cópias continuam permitidas.");
      }
    }
    const nextEntry: SpellbookEntry = { id: newId(), spellRef: ref, castingSourceId: source.id, origin: operation === "copy" ? "copied" : "learned" };
    return ok({ ...character, castingSources: character.castingSources.map((candidate) => candidate.id === source.id ? { ...candidate, spellbookRefs: add(candidate.spellbookRefs) } : candidate), spellbookEntries: [...character.spellbookEntries, nextEntry] });
  }
  if (operation === "unprepare") {
    return ok({ ...character, castingSources: character.castingSources.map((candidate) => candidate.id === source.id ? { ...candidate, preparedSpellRefs: candidate.preparedSpellRefs.filter((ref) => !same(ref, spell.id)) } : candidate), preparedSelections: character.preparedSelections.filter((candidate) => !(candidate.castingSourceId === source.id && same(candidate.spellRef, spell.id))) });
  }
  if (!inBook) return fail("spellId", "A magia precisa estar no grimório desta fonte.");
  if (operation === "prepare") {
    if (prepared) return ok(character);
    const modifier = intelligenceModifier ?? Math.floor(((character.abilityGeneration.baseScores?.int ?? 10) - 10) / 2);
    if (source.preparedSpellRefs.length >= Math.max(1, level + modifier)) return fail("preparedSpellRefs", "O limite de magias preparadas foi atingido.");
    return ok({ ...character, castingSources: character.castingSources.map((candidate) => candidate.id === source.id ? { ...candidate, preparedSpellRefs: add(candidate.preparedSpellRefs) } : candidate), preparedSelections: character.preparedSelections.some((candidate) => candidate.castingSourceId === source.id && same(candidate.spellRef, spell.id)) ? character.preparedSelections : [...character.preparedSelections, { castingSourceId: source.id, spellRef: ref, alwaysPrepared: false }] });
  }
  return ok(character);
}
