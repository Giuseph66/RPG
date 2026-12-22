import type { RulePack } from "@domain/contracts/definitions/rulepack";
import type { DefinitionRef } from "@domain/contracts/ids";
import type { Prerequisite } from "@domain/contracts/primitives";

/** Variantes humanas continuam sendo humanas para requisitos raciais. */
export function raceIdsFor(character: { readonly raceRef?: DefinitionRef; readonly subraceRef?: DefinitionRef }): ReadonlySet<string> {
  const ids = new Set<string>();
  if (character.raceRef) ids.add(String(character.raceRef.entityId));
  if (character.subraceRef) ids.add(String(character.subraceRef.entityId));
  if (ids.has("variant-human")) ids.add("human");
  return ids;
}

export function isSmallRace(character: Parameters<typeof raceIdsFor>[0], pack: RulePack): boolean {
  return character.raceRef !== undefined && pack.races.get(character.raceRef.entityId)?.size === "small";
}

export function raceRequirementMet(prerequisite: Extract<Prerequisite, { kind: "race-or-subrace" }>, ids: ReadonlySet<string>, small: boolean): boolean {
  return Boolean(prerequisite.allowSmall && small) || prerequisite.ids.some((id) => ids.has(String(id)));
}

export function racePrerequisitesMet(prerequisites: readonly Prerequisite[], character: Parameters<typeof raceIdsFor>[0], pack: RulePack): boolean {
  const ids = raceIdsFor(character);
  const small = isSmallRace(character, pack);
  return prerequisites.every((prerequisite) => prerequisite.kind !== "race-or-subrace" || raceRequirementMet(prerequisite, ids, small));
}
