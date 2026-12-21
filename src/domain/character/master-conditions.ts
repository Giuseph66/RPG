import type { ConditionInstance } from "@domain/contracts/character";
import type { DefinitionRef } from "@domain/contracts/ids";
import type { Uuid } from "@domain/contracts/ids";

/** Origem gravada quando o mestre aplica a condição pelo painel do Elenco. Só o mestre retira essas. */
export const MASTER_CONDITION_ORIGIN = { kind: "table-decision", description: "Aplicada pelo mestre" } as const;

export const EXHAUSTION_CONDITION_ID = "exhaustion";
export const EXHAUSTION_MAX_LEVEL = 6;

export function isExhaustion(condition: Pick<ConditionInstance, "definitionRef">): boolean {
  return String(condition.definitionRef.entityId) === EXHAUSTION_CONDITION_ID;
}

export function isMasterCondition(condition: Pick<ConditionInstance, "origin">): boolean {
  return condition.origin.kind === "table-decision" && condition.origin.description === MASTER_CONDITION_ORIGIN.description;
}

/** Nível efetivo de exaustão: sem severidade gravada conta como nível 1 (o efeito por nível depende dela). */
export function exhaustionLevelOf(condition: Pick<ConditionInstance, "severity">): number {
  return Math.min(Math.max(condition.severity ?? 1, 1), EXHAUSTION_MAX_LEVEL);
}

export function isValidExhaustionLevel(level: number): boolean {
  return Number.isInteger(level) && level >= 1 && level <= EXHAUSTION_MAX_LEVEL;
}

export interface MasterConditionValues {
  /** Ids das condições que devem ficar ativas depois do salvamento. */
  readonly conditionIds: readonly string[];
  /** Nível de exaustão escolhido; só altera a exaustão. */
  readonly exhaustionLevel?: number;
}

/**
 * Aplica a escolha do mestre sobre as condições atuais: mantém as que continuam marcadas (com o nível de
 * exaustão escolhido), retira as desmarcadas e aplica as novas com a origem do mestre.
 */
export function applyMasterConditions(
  current: readonly ConditionInstance[],
  values: MasterConditionValues,
  lookup: (id: string) => DefinitionRef | undefined,
  newId: () => Uuid,
): readonly ConditionInstance[] {
  const kept = current
    .filter((condition) => values.conditionIds.includes(String(condition.definitionRef.entityId)))
    .map((condition) => (isExhaustion(condition) && values.exhaustionLevel !== undefined ? { ...condition, severity: values.exhaustionLevel } : condition));
  const added = values.conditionIds
    .filter((id) => !kept.some((condition) => String(condition.definitionRef.entityId) === id))
    .flatMap((id): ConditionInstance[] => {
      const ref = lookup(id);
      if (!ref) return [];
      return [{
        id: newId(),
        definitionRef: ref,
        origin: MASTER_CONDITION_ORIGIN,
        ...(id === EXHAUSTION_CONDITION_ID ? { severity: values.exhaustionLevel ?? 1 } : {}),
      }];
    });
  return [...kept, ...added];
}

/** Campo `exhaustionLevel` da projeção do Elenco: só existe quando a ficha tem exaustão. */
export function exhaustionLevelField(conditions: readonly ConditionInstance[]): { readonly exhaustionLevel?: number } {
  const exhaustion = conditions.find(isExhaustion);
  return exhaustion ? { exhaustionLevel: exhaustionLevelOf(exhaustion) } : {};
}
