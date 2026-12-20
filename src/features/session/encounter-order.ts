import type { EncounterCombatant } from "@domain/session";

export function encounterKey(combatant: Pick<EncounterCombatant, "entityType" | "entityId">): string {
  return combatant.entityType + ":" + combatant.entityId;
}

/**
 * Maior iniciativa primeiro; quem ainda não disse a sua fica no fim. No empate vale a ordem guardada na lista, que o
 * mestre define arrastando.
 */
export function orderCombatants(combatants: readonly EncounterCombatant[]): readonly EncounterCombatant[] {
  return [...combatants].sort((left, right) => Number(left.waiting ?? false) - Number(right.waiting ?? false) || right.initiative - left.initiative);
}

/** Primeira e última posição de quem tem a mesma iniciativa da posição `index` (lista já ordenada). */
export function tieRange(ordered: readonly EncounterCombatant[], index: number): { readonly first: number; readonly last: number } {
  const entry = ordered[index];
  const tied = (other: EncounterCombatant | undefined) => entry !== undefined && other !== undefined && !entry.waiting && !other.waiting && other.initiative === entry.initiative;
  let first = index, last = index;
  while (tied(ordered[first - 1])) first -= 1;
  while (tied(ordered[last + 1])) last += 1;
  return { first, last };
}

/** Troca de posição dentro do empate; fora dele devolve a mesma lista, porque a iniciativa é que manda. */
export function moveWithinTie(ordered: readonly EncounterCombatant[], from: number, to: number): readonly EncounterCombatant[] {
  const { first, last } = tieRange(ordered, from);
  if (from === to || !ordered[from] || to < first || to > last) return ordered;
  const next = [...ordered];
  const [taken] = next.splice(from, 1);
  next.splice(to, 0, taken!);
  return next;
}
