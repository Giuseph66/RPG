import type { Character, ClassLevel, ProgressionHitPointGain } from "@domain/contracts/character";
import type { ChoiceDefinition, ChoiceSelection } from "@domain/contracts/primitives";
import type { RulePack } from "@domain/contracts/definitions/rulepack";
import type { EntityId, Uuid } from "@domain/contracts/ids";
import { deriveCharacter } from "@domain/rules/derived";

/** Ajudantes puros da tela de evolução: PV reais, avisos não bloqueantes e limpeza de escolhas obsoletas. */

export type HpMode = "average" | "rolled" | "manual";

const CONTEXT = { gameTime: { day: 0, hour: 0, minute: 0 }, availableActions: [], tablePolicies: [] } as const;

/** Opção do Pacto do Tomo e invocação que depende dela (ids do catálogo de evolução). */
export const TOME_PACT_ID = "pact-boon.tome";
export const BOOK_OF_ANCIENT_SECRETS_ID = "invocation.book-of-ancient-secrets";

export const DRUIDIC_SWAP_PATTERN = /druidic-warrior-cantrip-swap/;

/**
 * Ganho-base de PV registrado, com a origem preservada: valor fixo grava `fixed-average`, rolado no app grava
 * `rolled` (com `rollId`) e resultado informado à mão grava `manual` (sem `rollId`). Nunca se mistura um valor informado com a média.
 */
export function hitPointGainFor(mode: HpMode, hitDie: number, amount: number | undefined, rollId: Uuid | undefined): { readonly amount: number; readonly gain: ProgressionHitPointGain } {
  const average = Math.floor(hitDie / 2) + 1;
  if (mode === "average" || (mode === "rolled" && !rollId)) return { amount: average, gain: { kind: "fixed-average", amount: average } };
  const raw = Number.isFinite(amount) ? Math.trunc(amount as number) : average;
  const clamped = Math.min(hitDie, Math.max(1, raw));
  return mode === "manual" ? { amount: clamped, gain: { kind: "manual", amount: clamped } } : { amount: clamped, gain: { kind: "rolled", amount: clamped, rollId: rollId as Uuid } };
}

export interface ProjectedHitPoints {
  readonly before: number;
  readonly after: number;
  /** Diferença do máximo derivado, já com CON, bônus raciais e de talento. */
  readonly gained: number;
}

/**
 * PV máximos antes e depois do nível, pela derivação completa da ficha (como `evolveCharacter` faz ao somar o PV atual).
 * Devolve `undefined` quando a derivação não fecha (ficha antiga sem histórico completo): a tela então mostra só a estimativa.
 */
export function projectHitPoints(character: Character, pack: RulePack, input: { readonly classId: string; readonly targetLevel: number; readonly subclassId?: string; readonly gain: ProgressionHitPointGain; readonly historyId: Uuid; /** Escolhas deste nível (talentos como Robusto mudam o PV). */ readonly choices?: readonly ChoiceSelection[] }): ProjectedHitPoints | undefined {
  const owned = character.classes.find((entry) => String(entry.classId) === input.classId);
  const classes: readonly ClassLevel[] = owned
    ? character.classes.map((entry) => (entry === owned ? { ...entry, level: input.targetLevel, ...(input.subclassId ? { subclassId: input.subclassId as EntityId } : {}) } : entry))
    : [...character.classes, { classId: input.classId as EntityId, level: 1, ...(input.subclassId ? { subclassId: input.subclassId as EntityId } : {}), choices: [] }];
  const projected: Character = {
    ...character,
    classes,
    choices: [...character.choices, ...(input.choices ?? [])],
    progressionHistory: [...character.progressionHistory, { id: input.historyId, classId: input.classId as EntityId, level: input.targetLevel, hitPointGain: input.gain, choices: [], recordedAt: character.updatedAt }],
  };
  const before = deriveCharacter(character, pack, CONTEXT);
  const after = deriveCharacter(projected, pack, CONTEXT);
  if (!before.ok || !after.ok) return undefined;
  return { before: before.value.hitPointsMax.value, after: after.value.hitPointsMax.value, gained: after.value.hitPointsMax.value - before.value.hitPointsMax.value };
}

const idsOf = (selection: ChoiceSelection | undefined): readonly string[] => selection?.selectedIds.map((ref) => String(ref.entityId)) ?? [];

/**
 * Remove do envio escolhas que perderam o sentido quando outra mudou, sem apagar o que o jogador marcou na tela
 * nem o histórico da ficha (só o que seria gravado neste nível é filtrado):
 * - Truques do Tomo só valem com o Pacto do Tomo;
 * - a troca de invocação não mantém a nova invocação se o pré-requisito (Pacto do Tomo) saiu;
 * - rituais do Livro de Segredos Antigos só valem com Tomo e com a invocação *atual*: já tida e não esquecida agora,
 *   ou recebida numa troca que sobreviveu à limpeza.
 * `invocationAllowed` diz se a invocação que entra ainda cumpre os pré-requisitos; `owned` são as opções vigentes da ficha.
 */
export function pruneObsoleteSelections(selections: readonly ChoiceSelection[], invocationAllowed: (invocationId: string, current: readonly ChoiceSelection[]) => boolean, owned: ReadonlySet<string> = new Set()): readonly ChoiceSelection[] {
  const pact = selections.find((entry) => /\.pact-boon\.\d+$/.test(entry.choiceId));
  // Com Dádiva escolhida agora, vale ela; sem escolha, vale o Tomo que a ficha já tinha.
  const hasTome = pact ? idsOf(pact).includes(TOME_PACT_ID) : owned.has(TOME_PACT_ID);
  const withoutTome = selections.filter((entry) => hasTome || !/tome-cantrips/.test(entry.choiceId));
  const swapped = withoutTome.filter((entry) => {
    if (!/invocation-swap/.test(entry.choiceId)) return true;
    const [, incoming] = idsOf(entry);
    return !incoming || invocationAllowed(incoming, withoutTome);
  });
  // Invocações vigentes depois das trocas que sobraram: a que sai deixa de valer, a que entra passa a valer.
  const current = new Set(owned);
  for (const entry of swapped) {
    if (!/invocation-swap/.test(entry.choiceId)) continue;
    const [outgoing, incoming] = idsOf(entry);
    if (outgoing && incoming) { current.delete(outgoing); current.add(incoming); }
  }
  const hasBook = current.has(BOOK_OF_ANCIENT_SECRETS_ID);
  return swapped.filter((entry) => !/\.rituals\.\d+$/.test(entry.choiceId) || (hasTome && hasBook));
}

export interface MissingChoice {
  readonly choiceId: string;
  readonly title: string;
  readonly missing: number;
  readonly expected: number;
}

/**
 * Escolhas que ficaram abaixo do esperado. Nada disso bloqueia: o jogador tem liberdade com o mestre para
 * completar depois. Trocas (opcionais por natureza) e escolhas sem nenhuma opção disponível não geram aviso.
 */
export function missingChoices(choices: readonly ChoiceDefinition[], selections: readonly ChoiceSelection[], options: { readonly titleOf: (choiceId: string) => string; readonly isSwap: (choice: ChoiceDefinition) => boolean; readonly isAlternative: (choice: ChoiceDefinition) => boolean; readonly hasOptions: (choice: ChoiceDefinition) => boolean }): readonly MissingChoice[] {
  const out: MissingChoice[] = [];
  let alternativeDone = false;
  const alternatives = choices.filter(options.isAlternative);
  for (const choice of alternatives) if (idsOf(selections.find((entry) => entry.choiceId === choice.id)).length > 0) alternativeDone = true;
  for (const choice of choices) {
    if (options.isSwap(choice) || !options.hasOptions(choice)) continue;
    const picked = idsOf(selections.find((entry) => entry.choiceId === choice.id)).length;
    // Aumento de atributo e talento são alternativas: basta uma delas.
    if (options.isAlternative(choice)) {
      if (alternativeDone) continue;
      if (choice === alternatives[0]) out.push({ choiceId: choice.id, title: options.titleOf(choice.id), missing: 1, expected: 1 });
      continue;
    }
    const expected = Math.max(choice.count.min, choice.count.max);
    if (picked < expected) out.push({ choiceId: choice.id, title: options.titleOf(choice.id), missing: expected - picked, expected });
  }
  return out;
}

interface ReviewIssueLike {
  readonly code: string;
  readonly field: string;
  readonly blocking: boolean;
}

/**
 * Pendências do domínio que valem mostrar na revisão. `required-choice` não bloqueante já vira aviso em
 * `missingChoices` (mesmo choiceId): não se repete. Troca omitida nunca avisa (é opcional); o que bloqueia sempre aparece.
 */
export function reviewIssues<T extends ReviewIssueLike>(issues: readonly T[], missing: readonly MissingChoice[], isSwapChoiceId: (choiceId: string) => boolean): readonly T[] {
  const covered = new Set(missing.map((entry) => entry.choiceId));
  return issues.filter((entry) => {
    if (entry.code !== "required-choice" || entry.blocking) return true;
    const choiceId = entry.field.replace(/^choices\./, "");
    return !covered.has(choiceId) && !isSwapChoiceId(choiceId);
  });
}

export function missingChoiceMessage(entry: MissingChoice): string {
  return entry.missing === entry.expected
    ? `${entry.title}: nada escolhido (${entry.expected} esperada${entry.expected === 1 ? "" : "s"}).`
    : `${entry.title}: faltam ${entry.missing} de ${entry.expected}.`;
}
