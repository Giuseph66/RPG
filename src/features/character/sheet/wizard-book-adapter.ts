/**
 * Apresentação do grimório de Mago na ficha. As regras vivem no domínio
 * (`@domain/character/evolution/wizard-book` e `@domain/spells`); aqui ficam só os reexports e os helpers de leitura.
 *
 * Nada aqui debita ouro ou tempo: o custo de cópia é texto sugerido ao jogador; o mestre decide e ajusta à mão.
 */
import type { Character, CastingSourceState, SpellSlotState } from "@domain/contracts/character";
import type { DefinitionRef, EntityId, Uuid } from "@domain/contracts/ids";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { updateWizardBook as domainUpdateWizardBook, type WizardBookOperation } from "@domain/character/evolution/wizard-book";
import { cantripsKnownAt, ownSlots, preparedLimitFor, spellbookSizeAt } from "@domain/character/evolution/spell-tables";

export { restoreArcaneRecovery, type ArcaneRecoveryRequest } from "@domain/spells";

export type WizardBookOperationKind = WizardBookOperation["kind"];
export type { WizardBookOperation };
export type WizardSpellInput = Parameters<typeof domainUpdateWizardBook>[1];

/** Delegação ao domínio; `levelOf` resolve o círculo no catálogo para o limite de preparação ignorar truques. */
export function updateWizardBook(character: Character, spell: WizardSpellInput, operation: WizardBookOperationKind, newId: () => Uuid, intModifier?: number, levelOf?: (id: EntityId) => number | undefined): Result<Character, AppError> {
  return domainUpdateWizardBook(character, spell, operation, newId, intModifier, levelOf);
}

export const WIZARD_ID = "wizard";
export const ARCANE_RECOVERY_ID = "wizard.arcane-recovery";
/** Recuperação Arcana não restaura espaço de 6º círculo ou maior (Livro do Jogador, Mago). */
export const ARCANE_RECOVERY_MAX_SLOT = 5;

const same = (left: DefinitionRef, id: string): boolean => String(left.entityId) === id;

export function wizardSourceOf(character: Pick<Character, "castingSources">): CastingSourceState | undefined {
  return character.castingSources.find((source) => String(source.grantingRef.entityId) === WIZARD_ID);
}

export function wizardLevelOf(character: Pick<Character, "classes">): number {
  return character.classes.find((entry) => String(entry.classId) === WIZARD_ID)?.level ?? 0;
}

/** Maior círculo da tabela PRÓPRIA do mago (multiclasse não infla o que o grimório pode receber). */
export function wizardMaxCircle(wizardLevel: number): number {
  const slots = wizardLevel > 0 ? ownSlots("full", wizardLevel) : [];
  let max = 0;
  slots.forEach((count, index) => { if (count > 0) max = index + 1; });
  return max;
}

/** Custo sugerido de cópia: 2 h e 50 po por círculo; metade para magia da escola do mago (especialista). */
export function copyCost(circle: number, schoolMatches: boolean, quill = false): { readonly hours: number; readonly gold: number; readonly minutes?: number } {
  const factor = schoolMatches ? 0.5 : 1;
  // Pena Mágica (Ordem dos Escribas, Tasha p. 70): 2 min por círculo; o preço em ouro segue o normal.
  if (quill) return { hours: (2 * circle) / 60, minutes: 2 * circle, gold: 50 * circle * factor };
  return { hours: 2 * circle * factor, gold: 50 * circle * factor };
}

/** Ordem dos Escribas no 2º nível de Mago com a característica Pena Mágica na ficha. */
export function hasWizardlyQuill(character: Pick<Character, "classes">): boolean {
  const wizard = character.classes.find((entry) => String(entry.classId) === WIZARD_ID);
  return Boolean(wizard && wizard.level >= 2 && String(wizard.subclassId ?? "") === "order-of-scribes");
}

/** Escola de especialização a partir da subclasse ("school-of-evocation" -> "evocation"). */
export function specialistSchool(character: Pick<Character, "classes">): string | undefined {
  const subclass = character.classes.find((entry) => String(entry.classId) === WIZARD_ID)?.subclassId;
  const match = subclass ? /^school-of-(.+)$/.exec(String(subclass)) : null;
  return match?.[1];
}

export interface WizardSpellMeta { readonly level: number; readonly ritual: boolean }
/** `legacy` = entrada gravada antes de existir origem: tratada como aprendizado (conservador) até o jogador classificar. */
export type WizardBookOrigin = "learned" | "copied" | "legacy";
export interface WizardBookEntry { readonly spellId: string; readonly level: number; readonly ritual: boolean; readonly prepared: boolean; readonly origin: WizardBookOrigin }

export interface WizardBookSummary {
  readonly sourceId: Uuid;
  readonly wizardLevel: number;
  readonly maxCircle: number;
  readonly learned: readonly WizardBookEntry[];
  readonly copied: readonly WizardBookEntry[];
  /** Origem anterior (sem registro): conta na cota de aprendizado, como o domínio faz. */
  readonly legacy: readonly WizardBookEntry[];
  readonly prepared: readonly WizardBookEntry[];
  readonly rituals: readonly WizardBookEntry[];
  /** `used` = aprendidas + origem anterior (conservador). */
  readonly learnQuota: { readonly used: number; readonly max: number };
  readonly prepareLimit: number | undefined;
  readonly preparedCount: number;
  /** Preparadas que não constam no grimório (fichas gravadas pelo gerenciador antigo ou pela criação). */
  readonly orphanPrepared: readonly WizardBookEntry[];
  readonly cantrips: { readonly known: number; readonly expected: number };
}

/** Visão do grimório para a ficha. `meta` resolve círculo/ritual do catálogo; a origem vem de `spellbookEntries`. */
export function summarizeWizardBook(character: Character, meta: (spellId: string) => WizardSpellMeta | undefined, intModifier?: number): WizardBookSummary | undefined {
  const source = wizardSourceOf(character);
  const wizardLevel = wizardLevelOf(character);
  if (!source || wizardLevel < 1) return undefined;
  const preparedIds = new Set([...source.preparedSpellRefs.map((ref) => String(ref.entityId)), ...character.preparedSelections.filter((entry) => entry.castingSourceId === source.id).map((entry) => String(entry.spellRef.entityId))]);
  const originOf = (id: string): WizardBookOrigin => character.spellbookEntries.find((entry) => entry.castingSourceId === source.id && same(entry.spellRef, id))?.origin ?? "legacy";
  const entry = (ref: DefinitionRef): WizardBookEntry => {
    const id = String(ref.entityId);
    const info = meta(id);
    return { spellId: id, level: info?.level ?? 1, ritual: info?.ritual ?? false, prepared: preparedIds.has(id), origin: originOf(id) };
  };
  const book = source.spellbookRefs.map(entry);
  const bookIds = new Set(book.map((item) => item.spellId));
  const orphanPrepared = [...preparedIds].filter((id) => !bookIds.has(id) && (meta(id)?.level ?? 1) > 0).map((id) => ({ spellId: id, level: meta(id)?.level ?? 1, ritual: meta(id)?.ritual ?? false, prepared: true, origin: "legacy" as const }));
  const known = source.knownSpellRefs.filter((ref) => (meta(String(ref.entityId))?.level ?? 1) === 0).length;
  const learned = book.filter((item) => item.origin === "learned");
  const legacy = book.filter((item) => item.origin === "legacy");
  return {
    sourceId: source.id,
    wizardLevel,
    maxCircle: wizardMaxCircle(wizardLevel),
    learned,
    copied: book.filter((item) => item.origin === "copied"),
    legacy,
    prepared: book.filter((item) => item.prepared),
    rituals: book.filter((item) => item.ritual),
    learnQuota: { used: learned.length + legacy.length, max: spellbookSizeAt(wizardLevel) },
    prepareLimit: intModifier === undefined ? undefined : preparedLimitFor(WIZARD_ID, wizardLevel, intModifier),
    preparedCount: preparedIds.size,
    orphanPrepared,
    cantrips: { known, expected: cantripsKnownAt(WIZARD_ID, wizardLevel) },
  };
}

// ---------------------------------------------------------------------------
// Recuperação Arcana (a regra está em `@domain/spells`; aqui só a leitura para a tela)
// ---------------------------------------------------------------------------

/** Orçamento em círculos somados: metade do nível de mago, arredondada para cima (1, 1, 2 nos níveis 1–3). */
export function arcaneRecoveryBudget(wizardLevel: number): number {
  return Math.ceil(Math.max(0, wizardLevel) / 2);
}

/** Espaços gastos que a Recuperação Arcana pode restaurar: Conjuração, não temporários, até o 5º círculo. */
export function recoverableSlots(character: Pick<Character, "spellSlots">): readonly SpellSlotState[] {
  return character.spellSlots.filter((slot) => slot.kind === "spellcasting" && !slot.temporarySorcery && slot.spent > 0 && slot.slotLevel <= ARCANE_RECOVERY_MAX_SLOT);
}

// ---------------------------------------------------------------------------
// Formulação de Truques (Tasha p. 68): troca assistida, só com a opção ativa e descanso longo confirmado
// ---------------------------------------------------------------------------

export const CANTRIP_FORMULAS_OPTION_ID = "wizard.optional-cantrip-formulas";

export function cantripFormulasActive(character: Pick<Character, "optionalRuleSelections">): boolean {
  return (character.optionalRuleSelections ?? []).some((selection) => String(selection.optionId) === CANTRIP_FORMULAS_OPTION_ID);
}

export interface CantripSwapRequest {
  readonly longRestConfirmed: boolean;
  readonly oldSpellId: string;
  readonly newSpellId: string;
  /** Resolve círculo/classes do catálogo; a troca só vale entre truques da lista de mago. */
  readonly lookup: (spellId: string) => { readonly level: number; readonly classes: readonly string[] } | undefined;
}

const invalid = (field: string, message: string): Result<Character, AppError> => err(appError.validation(field, message));

/** Troca um truque conhecido por outro da lista de mago. Não mexe em grimório, preparadas nem recursos. */
export function swapWizardCantrip(character: Character, request: CantripSwapRequest): Result<Character, AppError> {
  const source = wizardSourceOf(character);
  if (!source || wizardLevelOf(character) < 3 || !cantripFormulasActive(character)) return invalid("wizard", "Formulação de Truques não está ativa nesta ficha.");
  if (!request.longRestConfirmed) return invalid("longRest", "Confirme que um descanso longo foi concluído e que você consultou o grimório.");
  if (request.oldSpellId === request.newSpellId) return invalid("spell", "Escolha um truque diferente.");
  const old = source.knownSpellRefs.find((ref) => same(ref, request.oldSpellId));
  if (!old || request.lookup(request.oldSpellId)?.level !== 0) return invalid("spell", "O truque a substituir não está mais na ficha.");
  const next = request.lookup(request.newSpellId);
  if (!next || next.level !== 0 || !next.classes.includes(WIZARD_ID)) return invalid("spell", "O novo truque precisa ser da lista de mago.");
  if (source.knownSpellRefs.some((ref) => same(ref, request.newSpellId))) return invalid("spell", "Você já conhece esse truque.");
  const ref: DefinitionRef = { rulesetId: old.rulesetId, entityId: request.newSpellId as EntityId };
  return ok({ ...character, castingSources: character.castingSources.map((entry) => (entry.id === source.id ? { ...entry, knownSpellRefs: entry.knownSpellRefs.map((item) => (item === old ? ref : item)) } : entry)) });
}
