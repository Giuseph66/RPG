import type { Alignment } from "@domain/contracts/character";
import { EXHAUSTION_CONDITION_ID, isValidExhaustionLevel } from "@domain/character/master-conditions";
import type { CampaignCharacterAdjustment } from "./types";

/** Estado que o mestre ajusta no diálogo "Ajustar estado". Cada mudança vai ao servidor sozinha. */
export interface SheetDraft {
  readonly hp: number;
  readonly tempHp: number;
  readonly conditionIds: readonly string[];
  /** Só existe quando Exaustão está marcada. */
  readonly exhaustionLevel?: number;
  readonly adjustments: readonly CampaignCharacterAdjustment[];
  readonly alignment?: Alignment;
}

const FIELDS = ["hp", "tempHp", "conditionIds", "exhaustionLevel", "adjustments", "alignment"] as const;
type Field = (typeof FIELDS)[number];

/** Nível de exaustão só vale com a condição marcada; sem ela o campo some. */
export function normalizeDraft(draft: SheetDraft): SheetDraft {
  const exhaustion = draft.conditionIds.includes(EXHAUSTION_CONDITION_ID);
  return { ...draft, exhaustionLevel: exhaustion ? (draft.exhaustionLevel ?? 1) : undefined };
}

function sameField(field: Field, left: SheetDraft, right: SheetDraft): boolean {
  if (field === "conditionIds") {
    const a = [...left.conditionIds].sort();
    const b = [...right.conditionIds].sort();
    return a.length === b.length && a.every((id, index) => id === b[index]);
  }
  if (field === "adjustments") return JSON.stringify(left.adjustments) === JSON.stringify(right.adjustments);
  return left[field] === right[field];
}

export function sameDraft(left: SheetDraft, right: SheetDraft): boolean {
  return FIELDS.every((field) => sameField(field, normalizeDraft(left), normalizeDraft(right)));
}

/** Motivo para não salvar, ou undefined se o estado pode ir ao servidor. */
export function draftProblem(draft: SheetDraft, maxHp?: number): string | undefined {
  if (!Number.isInteger(draft.hp) || draft.hp < 0) return "Pontos de vida devem ser um número inteiro, zero ou mais.";
  if (maxHp !== undefined && draft.hp > maxHp) return `Pontos de vida não podem passar de ${maxHp}.`;
  if (!Number.isInteger(draft.tempHp) || draft.tempHp < 0) return "PV temporários devem ser um número inteiro, zero ou mais.";
  if (draft.exhaustionLevel !== undefined && !isValidExhaustionLevel(draft.exhaustionLevel)) return "Nível de exaustão deve ser de 1 a 6.";
  return undefined;
}

/**
 * Depois de salvar, o servidor é a verdade: a base passa a ser a ficha devolvida (ele pode ter limitado o PV ao
 * máximo novo, ou a forma selvagem pode ter terminado). O rascunho só recebe a versão nova dos campos que o mestre
 * não mudou de novo durante o envio; o que ele digitou depois fica como está.
 */
export function reconcileSaved(baseline: SheetDraft, sent: SheetDraft, server: SheetDraft, current: SheetDraft): { readonly baseline: SheetDraft; readonly draft: SheetDraft } {
  const nextBaseline: Record<string, unknown> = { ...baseline };
  const nextDraft: Record<string, unknown> = { ...current };
  for (const field of FIELDS) {
    nextBaseline[field] = server[field];
    if (sameField(field, current, sent)) nextDraft[field] = server[field];
  }
  return { baseline: normalizeDraft(nextBaseline as unknown as SheetDraft), draft: normalizeDraft(nextDraft as unknown as SheetDraft) };
}
