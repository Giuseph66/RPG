import { type Character, type CastingSourceState, type ConditionInstance, type InventoryItem } from "@domain/contracts/character";
import { type ClassDefinition, type SubclassDefinition } from "@domain/contracts/definitions/class";
import { type ConditionDefinition } from "@domain/contracts/definitions/condition";
import { type SpellDefinition, type CastRequest, type CastPreview, type SpellDuration, type SpellComponentContext } from "@domain/contracts/definitions/spell";
import { type CommandId, type DefinitionRef, type EntityId, type Uuid } from "@domain/contracts/ids";
import { type AvailableAction, type Effect, type InputRequest, type RuleResult } from "@domain/contracts/rules";
import { type DiceRoll } from "@domain/contracts/dice";
import { type Duration, type DurationExpiryTrigger, type SourceRef } from "@domain/contracts/primitives";
import { applyDamage, applyHealing, type DamageDefense } from "@domain/rules/combat";
import { applyCondition } from "@domain/rules/conditions";
import { spendResource } from "@domain/rules/resources";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";

export * from "./sorcery";

export interface ArcaneRecoveryRequest {
  readonly poolIds: readonly Uuid[];
  readonly shortRestConfirmed: boolean;
  readonly capacity?: number;
}

/** Recupera espaços após confirmação explícita de descanso curto; não toca pools de pacto. */
export function restoreArcaneRecovery(character: Character, request: ArcaneRecoveryRequest): Result<Character, AppError> {
  if (!request.shortRestConfirmed) return err(appError.validation("shortRestConfirmed", "Recuperação Arcana exige confirmação do descanso curto pelo mestre."));
  const wizardLevel = Math.max(0, ...character.classes.filter((entry) => entry.classId === ("wizard" as EntityId)).map((entry) => entry.level));
  if (wizardLevel < 1) return err(appError.validation("classes", "Recuperação Arcana exige pelo menos um nível de Mago."));
  const capacity = Math.max(1, Math.ceil(wizardLevel / 2));
  if (request.poolIds.length === 0) return err(appError.validation("poolIds", "Selecione ao menos um espaço para recuperar."));
  const keys = new Set<string>();
  let total = 0;
  const slots = request.poolIds.map((poolId) => {
    const candidates = character.spellSlots.filter((candidate) => candidate.poolId === poolId && candidate.kind !== "pact" && candidate.temporarySorcery !== true && candidate.spent > 0).sort((left, right) => right.slotLevel - left.slotLevel);
    return candidates[0];
  });
  for (const slot of slots) {
    if (!slot) return err(appError.validation("poolIds", "Espaço não encontrado, já cheio ou pertencente a pacto."));
    if (slot.slotLevel >= 6) return err(appError.validation("poolIds", "Recuperação Arcana não recupera espaços de 6º círculo ou superior."));
    const key = `${slot.poolId}:${slot.slotLevel}`;
    if (keys.has(key)) return err(appError.validation("slots", "O mesmo espaço foi selecionado mais de uma vez."));
    keys.add(key);
    total += slot.slotLevel;
  }
  if (total > capacity) return err(appError.validation("slots", `A Recuperação Arcana permite no máximo ${capacity} círculos somados neste descanso.`));
  const recoveryRef = { rulesetId: character.rulesetRef.id, entityId: "wizard.arcane-recovery" as EntityId };
  const resource = character.resources.find((candidate) => candidate.definitionRef.rulesetId === recoveryRef.rulesetId && candidate.definitionRef.entityId === recoveryRef.entityId);
  if (!resource) return err(appError.validation("resources", "Recurso de Recuperação Arcana não encontrado."));
  if (resource.spent >= 1) return err(appError.validation("resources", "Recuperação Arcana já foi usada desde o último descanso longo."));
  return ok({
    ...character,
    resources: character.resources.map((candidate) => candidate.id === resource.id ? { ...candidate, spent: candidate.spent + 1 } : candidate),
    spellSlots: character.spellSlots.map((candidate) => slots.some((slot) => slot?.poolId === candidate.poolId && slot.slotLevel === candidate.slotLevel) ? { ...candidate, spent: candidate.spent - 1 } : candidate),
  });
}

/** Alias de domínio mantido para consumidores que já usam o nome curto. */
export const arcaneRecovery = restoreArcaneRecovery;

export interface SpellResolutionContext {
  readonly classId?: EntityId;
  readonly classDefinition?: ClassDefinition;
  readonly subclassDefinitions?: ReadonlyMap<EntityId, SubclassDefinition>;
  /** Política explícita do foco para origens que não são classes. */
  readonly spellcastingFocusAllowed?: boolean;
  readonly availableActions?: readonly AvailableAction[];
  readonly canSpeak?: boolean;
  readonly freeHands?: boolean;
  readonly replaceConcentration?: boolean;
  readonly concentrationEffectId?: Uuid;
  readonly consumedInventoryItemId?: Uuid;
  readonly processedCommandIds?: ReadonlySet<CommandId>;
  /** Resultados já rolados e vinculados ao comando; ausência preserva o adaptador legado. */
  readonly diceResults?: ReadonlyMap<Uuid, DiceRoll>;
  /** Máximo efetivo de PV, necessário quando a magia cura. */
  readonly maximumHitPoints?: number;
  /** Modificador efetivo já derivado da habilidade da fonte de conjuração. */
  readonly casterAbilityModifier?: number;
  /** Catálogo necessário para efeitos `apply-condition`. */
  readonly conditionDefinitions?: ReadonlyMap<EntityId, ConditionDefinition>;
  /** ID explícito para cada instância de condição criada por este comando. */
  readonly conditionInstanceIds?: ReadonlyMap<string, Uuid>;
  /** Distância já medida pelo chamador; o domínio não inventa posições. */
  readonly targetDistanceCm?: number;
  /** Necessário para alvos cuja definição exige visibilidade. */
  readonly lineOfSight?: boolean;
  /** Acerto já resolvido para ataques mágicos. */
  readonly spellAttackHit?: boolean;
  /** Resultado já resolvido de uma resistência mágica. */
  readonly spellSaveSucceeded?: boolean;
  readonly defense?: DamageDefense;
  /** Capacidades derivadas indexadas pelo estado do recurso. */
  readonly resourceCapacities?: ReadonlyMap<string, number>;
  /** Referência autorizada pela capability derivada de uma concessão racial assistida. */
  readonly manualRacialCantripRef?: DefinitionRef;
}

const SOURCE: SourceRef = {
  sourceId: "phb-ptbr-local-2017" as SourceRef["sourceId"],
  chapter: "Capítulo 10",
  printedPage: 203,
  pdfPage: 202,
  section: "Conjuração",
};

function sourceRefs(spell: SpellDefinition): readonly SourceRef[] {
  return spell.sourceRefs.length > 0 ? spell.sourceRefs : [SOURCE];
}

function reject(spell: SpellDefinition, message: string, code: "invalid-context" | "invalid-command" | "insufficient-resource" | "unresolved-rule" | "unsupported-ruleset" = "invalid-context"): RuleResult {
  return { status: "rejected", errors: [{ code, message, sourceRef: spell.sourceRefs[0] ?? SOURCE }], sourceRefs: sourceRefs(spell) };
}

function ask(spell: SpellDefinition, requestId: Uuid, reason: string): RuleResult {
  const request: InputRequest = { id: requestId, reason, validOptions: [] };
  return { status: "needsInput", requests: [request], sourceRefs: sourceRefs(spell) };
}

function success(character: Character, nextState: Character, effects: readonly Effect[], spell: SpellDefinition, descriptions: readonly string[]): RuleResult {
  return {
    status: "success",
    nextState,
    effects,
    explanations: descriptions.map((description) => ({ value: description, contributions: [{ sourceRef: spell.sourceRefs[0] ?? SOURCE, description }] })),
    sourceRefs: sourceRefs(spell),
  };
}

function sameRef(a: DefinitionRef, b: DefinitionRef): boolean {
  return a.rulesetId === b.rulesetId && a.entityId === b.entityId;
}

export function isMonkCastingSource(source: CastingSourceState): boolean {
  return source.sourceKind === "feature" && (source.grantingRef.entityId === "way-of-shadow-feature-level-3"
    || source.grantingRef.entityId === "way-of-the-four-elements-feature-level-3");
}

function sourceFor(character: Character, request: CastRequest): CastingSourceState | undefined {
  return character.castingSources.find((source) => source.id === request.castingSourceId);
}

function classIdFor(source: CastingSourceState, context: SpellResolutionContext): EntityId {
  return context.classId ?? source.spellListClassId ?? source.grantingRef.entityId;
}

function hasRef(refs: readonly DefinitionRef[], target: DefinitionRef): boolean {
  return refs.some((ref) => sameRef(ref, target));
}

function actionAvailable(request: CastRequest, context: SpellResolutionContext, spell: SpellDefinition): RuleResult | undefined {
  const kind = spell.castingTime.kind;
  if (!context.availableActions) return ask(spell, request.commandId as unknown as Uuid, "Informe as ações disponíveis neste turno para validar o custo da conjuração.");
  const action = kind === "action" ? "action" : kind === "bonus-action" ? "bonus-action" : kind === "reaction" ? "reaction" : undefined;
  if (action && !context.availableActions.includes(action)) return reject(spell, `Ação de conjuração indisponível: ${kind}.`);
  return undefined;
}

/** Apenas efeitos exclusivamente narrativos podem ser resolvidos fora da ficha. */
export function supportsTableResolution(spell: SpellDefinition): boolean {
  return spell.automationStatus === "assisted" && spell.targetType.manualResolution === true
    && spell.pendingDecisionIds.length === 0 && spell.damage.length === 0 && spell.healing.length === 0
    && spell.effects.length > 0 && spell.effects.every((effect) => effect.kind === "narrative");
}

function validateTargets(
  request: CastRequest,
  spell: SpellDefinition,
  source: CastingSourceState,
  context: SpellResolutionContext,
): string | undefined {
  const targets = request.targetContext.targetIds;
  if (spell.targetType.manualResolution === true) {
    if (supportsTableResolution(spell)) {
      return request.targetContext.manualResolution === true && targets.length === 0 && request.targetContext.pointCm === undefined
        ? undefined : "Confirme a resolução dos alvos e efeitos na mesa, sem aplicar efeitos à ficha.";
    }
    const isSupportedManualRacialCantrip = request.targetContext.manualResolution === true
      && targets.length === 0
      && request.targetContext.pointCm === undefined
      && source.sourceKind === "race"
      && source.knownSpellRefs.some((entry) => sameRef(entry, request.spellRef))
      && context.manualRacialCantripRef !== undefined
      && sameRef(context.manualRacialCantripRef, request.spellRef)
      && spell.level === 0
      && spell.automationStatus === "blocked"
      && spell.pendingDecisionIds.length > 0
      && spell.pendingDecisionIds.every((decisionId) => decisionId === "PEND-SPELL-STRUCTURE")
      && spell.damage.length === 0
      && spell.healing.length === 0
      && spell.effects.every((effect) => effect.kind === "narrative");
    return isSupportedManualRacialCantrip
      ? undefined
      : "Esta resolução sem alvo de ficha exige uma concessão racial assistida válida e confirmação manual do efeito.";
  }
  if (request.targetContext.manualResolution === true) {
    return "Esta magia não declara resolução manual sem alvo; informe um alvo ou ponto válido.";
  }
  // Uma invocação cria o alvo da magia; ele ainda não existe como criatura/objeto
  // selecionável na ficha. Sua posição e resolução continuam assistidas pela mesa.
  const createsSummon = spell.effects.some((effect) => effect.kind === "summon");
  if (targets.length === 0 && createsSummon && spell.targetType.type !== "point" && spell.targetType.type !== "self") return undefined;
  if (targets.length === 0 && spell.targetType.type !== "point") return "Informe explicitamente ao menos um alvo; o motor não escolhe alvos.";
  if (spell.targetType.type === "point" && !request.targetContext.pointCm) return "Informe o ponto de origem da área; o motor não escolhe posição.";
  if (spell.targetType.count !== undefined && targets.length !== spell.targetType.count) return `A magia exige exatamente ${spell.targetType.count} alvo(s), mas recebeu ${targets.length}.`;
  return undefined;
}

function conditionKey(ref: DefinitionRef): string {
  return `${String(ref.rulesetId)}:${String(ref.entityId)}`;
}

function conditionDuration(duration: SpellDuration): Duration {
  const trigger = duration.endTriggers[0];
  const expiryTrigger: DurationExpiryTrigger | undefined = trigger?.kind === "end-of-turn" || trigger?.kind === "start-of-turn"
    ? trigger
    : trigger?.kind === "concentration-ends" || trigger?.kind === "short-rest" || trigger?.kind === "long-rest" || trigger?.kind === "damage-taken" || trigger?.kind === "table-decision"
      ? trigger
      : undefined;
  const withTrigger = (base: Duration): Duration => expiryTrigger ? { ...base, expiryTrigger } : base;
  switch (duration.kind) {
    case "instantaneous": return withTrigger({ kind: "instant" });
    case "rounds": return withTrigger({ kind: "rounds", value: duration.amount });
    case "minutes": return withTrigger({ kind: "minutes", value: duration.amount });
    case "hours": return withTrigger({ kind: "hours", value: duration.amount });
    case "until-dispelled": return withTrigger({ kind: "untilRemoved" });
    case "special": return withTrigger({ kind: "special" });
  }
}

function spellHasStatefulEffects(spell: SpellDefinition): boolean {
  return spell.damage.length > 0 || spell.healing.length > 0 || spell.effects.some((effect) => effect.kind === "apply-condition");
}

const CAST_BLOCKING_CONDITIONS = new Set(["incapacitated", "unconscious", "stunned", "paralyzed", "petrified"]);

function castBlockingState(character: Character, spell: SpellDefinition): RuleResult | undefined {
  if (character.hp.current <= 0) return reject(spell, "A criatura com 0 PV está inconsciente/morrendo e não pode conjurar; nenhum espaço foi consumido.");
  const condition = character.conditions.find((entry) => CAST_BLOCKING_CONDITIONS.has(String(entry.definitionRef.entityId)));
  if (condition) return reject(spell, `A condição ${condition.definitionRef.entityId} impede a conjuração; nenhum espaço foi consumido.`);
  return undefined;
}

function extraHealingSteps(spell: SpellDefinition, slotLevel: number | undefined): number {
  if (slotLevel === undefined || spell.higherLevels.kind !== "extra-healing-dice-per-slot-level") return 0;
  return Math.max(0, slotLevel - spell.level);
}

function validateEffectContext(character: Character, spell: SpellDefinition, request: CastRequest, context: SpellResolutionContext): RuleResult | undefined {
  if (!context.diceResults || !spellHasStatefulEffects(spell)) return undefined;

  const targets = request.targetContext.targetIds;
  if (targets.length === 0) return ask(spell, request.commandId as unknown as Uuid, "Selecione explicitamente os alvos dos efeitos; o motor não escolhe criaturas da área.");
  if (targets.some((targetId) => targetId !== character.id)) {
    return ask(spell, request.commandId as unknown as Uuid, "O estado do alvo informado não está carregado; forneça um agregado de personagem por alvo antes de aplicar o efeito.");
  }
  if (spell.range.kind === "distance") {
    if (context.targetDistanceCm === undefined) return ask(spell, request.commandId as unknown as Uuid, "Informe a distância medida até o alvo ou ponto da magia para validar o alcance.");
    if (!Number.isInteger(context.targetDistanceCm) || context.targetDistanceCm < 0) return reject(spell, "A distância do alvo deve ser um inteiro não negativo.");
    if (spell.range.distanceCm !== undefined && context.targetDistanceCm > spell.range.distanceCm) return reject(spell, "O alvo ou ponto está fora do alcance da magia.");
  }
  if (spell.targetType.visibilityRequired && context.lineOfSight !== true) return ask(spell, request.commandId as unknown as Uuid, "Confirme linha de visão para o alvo visível exigido pela magia.");
  if (spell.attackType !== "none" && context.spellAttackHit === undefined) return ask(spell, request.commandId as unknown as Uuid, "Resolva o ataque mágico antes de aplicar o dano.");
  if (spell.savingThrow && context.spellSaveSucceeded === undefined) return ask(spell, request.commandId as unknown as Uuid, "Resolva o teste de resistência do alvo antes de aplicar o efeito da magia.");

  const diceResultIds = request.diceResultIds ?? [];
  const expectedRolls = spell.damage.length + spell.healing.reduce((total, _part) => total + 1 + extraHealingSteps(spell, request.slotLevel), 0);
  if (diceResultIds.length < expectedRolls) return ask(spell, request.commandId as unknown as Uuid, "Forneça todas as rolagens vinculadas aos efeitos da magia.");
  for (const rollId of diceResultIds.slice(0, expectedRolls)) {
    const roll = context.diceResults.get(rollId);
    if (!roll || !Number.isFinite(roll.total) || !Number.isInteger(roll.total)) return ask(spell, rollId, "A rolagem do efeito não foi encontrada no histórico do comando.");
    if (roll.commandId !== undefined && roll.commandId !== request.commandId) return reject(spell, "A rolagem vinculada pertence a outro comando.", "invalid-command");
  }
  for (const effect of spell.effects) {
    if (effect.kind !== "apply-condition") continue;
    if (!context.conditionDefinitions?.has(effect.conditionRef.entityId)) return reject(spell, `Definição da condição ${effect.conditionRef.entityId} ausente no rule pack.`, "unsupported-ruleset");
    if (!context.conditionInstanceIds?.has(conditionKey(effect.conditionRef))) return ask(spell, request.commandId as unknown as Uuid, `Forneça o ID da instância para aplicar ${effect.conditionRef.entityId}.`);
  }
  if (spell.healing.length > 0 && (!Number.isInteger(context.maximumHitPoints) || (context.maximumHitPoints ?? 0) <= 0)) return ask(spell, request.commandId as unknown as Uuid, "Informe o máximo efetivo de PV para aplicar a cura da magia.");
  return undefined;
}

interface AppliedSpellEffects {
  readonly nextState: Character;
  readonly effects: readonly Effect[];
  readonly descriptions: readonly string[];
}

function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

function applySpellEffects(character: Character, spell: SpellDefinition, request: CastRequest, context: SpellResolutionContext): RuleResult | AppliedSpellEffects {
  if (!context.diceResults || !spellHasStatefulEffects(spell)) return { nextState: character, effects: [], descriptions: [] };
  let nextState = character;
  const effects: Effect[] = [];
  const descriptions: string[] = [];
  let rollIndex = 0;

  for (const part of spell.damage) {
    const rollId = request.diceResultIds?.[rollIndex++];
    const roll = rollId ? context.diceResults.get(rollId) : undefined;
    if (!roll) return ask(spell, rollId ?? (request.commandId as unknown as Uuid), "A rolagem de dano vinculada não está disponível.");
    if (spell.attackType !== "none" && context.spellAttackHit === false) {
      descriptions.push("O ataque mágico não atingiu o alvo; nenhum dano foi aplicado.");
      continue;
    }
    const saveMultiplier = spell.savingThrow && context.spellSaveSucceeded === true ? 0.5 : 1;
    const amount = Math.floor(roll.total * saveMultiplier);
    const applied = applyDamage(nextState, { amount, damageType: part.damageType, defense: context.defense, sourceRef: request.spellRef });
    if (applied.status !== "success") return applied;
    nextState = applied.nextState;
    effects.push(...applied.effects);
    descriptions.push(`${spell.name}: ${amount} de ${part.damageType} aplicado ao alvo explicitamente informado.`);
  }

  const source = sourceFor(character, request);
  for (const part of spell.healing) {
    let rolledAmount = 0;
    const rollsForPart = 1 + extraHealingSteps(spell, request.slotLevel);
    for (let die = 0; die < rollsForPart; die += 1) {
      const rollId = request.diceResultIds?.[rollIndex++];
      const roll = rollId ? context.diceResults.get(rollId) : undefined;
      if (!roll) return ask(spell, rollId ?? (request.commandId as unknown as Uuid), "Uma rolagem de cura vinculada não está disponível.");
      rolledAmount += roll.total;
    }
    const score = source ? character.abilityGeneration.baseScores[source.ability] : undefined;
    const modifier = context.casterAbilityModifier ?? (typeof score === "number" && Number.isFinite(score) ? abilityModifier(score) : undefined);
    if (modifier === undefined || !Number.isFinite(modifier)) return reject(spell, `O modificador da habilidade ${source?.ability ?? "da fonte"} não está disponível para calcular a cura.`, "unresolved-rule");
    const amount = rolledAmount + (part.bonusPerCasterAbility || part.bonusPerCastingSourceAbility ? modifier : 0);
    const applied = applyHealing(nextState, { amount, maximumHitPoints: context.maximumHitPoints as number, sourceRef: request.spellRef });
    if (applied.status !== "success") return applied;
    nextState = applied.nextState;
    effects.push(...applied.effects);
    descriptions.push(`${spell.name}: ${amount} de cura aplicado ao alvo explicitamente informado.`);
  }

  for (const descriptor of spell.effects) {
    if (descriptor.kind !== "apply-condition") continue;
    const definition = context.conditionDefinitions?.get(descriptor.conditionRef.entityId);
    const instanceId = context.conditionInstanceIds?.get(conditionKey(descriptor.conditionRef));
    if (!definition || !instanceId) return reject(spell, `A condição ${descriptor.conditionRef.entityId} não está completamente modelada para aplicação.`, "unsupported-ruleset");
    const instance: ConditionInstance = { id: instanceId, definitionRef: descriptor.conditionRef, origin: { kind: "spell", spellRef: request.spellRef }, duration: conditionDuration(descriptor.duration) };
    const applied = applyCondition(nextState, instance, definition);
    if (applied.status !== "success") return applied;
    nextState = applied.nextState;
    effects.push(...applied.effects);
    descriptions.push(`${definition.name} aplicada pela magia como instância explícita ${instance.id}.`);
  }
  return { nextState, effects, descriptions };
}

function validateComponents(character: Character, request: CastRequest, spell: SpellDefinition, context: SpellResolutionContext, ignoreMaterialComponents = false): { readonly item?: InventoryItem; readonly error?: RuleResult } {
  const components = request.componentContext as SpellComponentContext & { readonly canSpeak?: boolean; readonly freeHands?: boolean };
  if (spell.components.verbal && components.canSpeak !== true && context.canSpeak !== true) return { error: ask(spell, request.commandId as unknown as Uuid, "Confirme que a criatura pode vocalizar o componente verbal.") };
  if (spell.components.somatic && components.freeHands !== true && context.freeHands !== true) return { error: ask(spell, request.commandId as unknown as Uuid, "Confirme uma mão livre para o componente somático.") };
  const material = ignoreMaterialComponents ? undefined : spell.components.material;
  if (!material) return {};
  const focus = request.componentContext.focusUsed;
  if (focus && (context.spellcastingFocusAllowed ?? context.classDefinition?.spellcasting?.spellcastingFocusAllowed) === false) return { error: reject(spell, "A fonte de conjuração não permite usar foco como componente material.") };
  if (!request.componentContext.materialProvided && !focus) return { error: reject(spell, "Componente material ou foco permitido não foi fornecido.") };
  if (material.costCp !== undefined || material.consumed || material.requiredItemKind !== undefined) {
    const itemId = context.consumedInventoryItemId;
    if (!itemId) return { error: ask(spell, request.commandId as unknown as Uuid, "Selecione o item material específico que será usado nesta conjuração.") };
    const item = character.inventory.find((candidate) => candidate.id === itemId);
    if (!item || item.quantity < 1 || item.equippedState === "stored" || item.equipmentRef.rulesetId !== request.spellRef.rulesetId || (material.requiredItemKind !== undefined && item.equipmentRef.entityId !== material.requiredItemKind)) return { error: reject(spell, "O item material selecionado não satisfaz o componente exigido.") };
    return { item };
  }
  return {};
}

function durationOf(spell: SpellDefinition): SpellDuration["kind"] {
  return spell.duration.kind;
}

function concentrationDuration(spell: SpellDefinition): { readonly kind: "instant" | "rounds" | "minutes" | "hours" | "untilRemoved" | "special"; readonly value?: number; readonly expiryTrigger?: { readonly kind: "concentration-ends" } } {
  switch (durationOf(spell)) {
    case "rounds": return { kind: "rounds", value: spell.duration.amount, ...(spell.duration.endTriggers.some((trigger) => trigger.kind === "concentration-ends") ? { expiryTrigger: { kind: "concentration-ends" as const } } : {}) };
    case "minutes": return { kind: "minutes", value: spell.duration.amount, ...(spell.duration.endTriggers.some((trigger) => trigger.kind === "concentration-ends") ? { expiryTrigger: { kind: "concentration-ends" as const } } : {}) };
    case "hours": return { kind: "hours", value: spell.duration.amount, ...(spell.duration.endTriggers.some((trigger) => trigger.kind === "concentration-ends") ? { expiryTrigger: { kind: "concentration-ends" as const } } : {}) };
    case "until-dispelled": return { kind: "untilRemoved", expiryTrigger: { kind: "concentration-ends" } };
    default: return { kind: "special", expiryTrigger: { kind: "concentration-ends" } };
  }
}

function slotFor(character: Character, source: CastingSourceState, request: CastRequest, spell: SpellDefinition, pactMagic: boolean): { readonly index: number; readonly error?: RuleResult } {
  if (spell.level === 0) {
    if (request.slotLevel !== undefined || request.resourcePoolId !== undefined) return { index: -1, error: reject(spell, "Truque não consome espaço de magia.") };
    return { index: -1 };
  }
  if (request.mode === "ritual" || request.mode === "feature") {
    if (request.mode === "feature" && request.slotLevel !== undefined) {
      const featureCost = source.featureSpellResources?.find((entry) => sameRef(entry.spellRef, request.spellRef));
      if (!featureCost || featureCost.amountPerSlotLevel === undefined || request.slotLevel < spell.level) {
        return { index: -1, error: reject(spell, "Esta concessão não permite elevar a magia por Chi; nenhum espaço foi consumido.", "invalid-command") };
      }
    }
    if (request.resourcePoolId !== undefined || (request.mode === "ritual" && request.slotLevel !== undefined)) return { index: -1, error: reject(spell, `${request.mode} não usa espaço de magia nesta resolução.`) };
    return { index: -1 };
  }
  if (request.slotLevel === undefined || request.resourcePoolId === undefined) return { index: -1, error: ask(spell, request.commandId as unknown as Uuid, "Selecione explicitamente o espaço e o nível usados para a conjuração.") };
  if (request.slotLevel < spell.level) return { index: -1, error: reject(spell, `Espaço de nível ${request.slotLevel} não pode conjurar magia de nível ${spell.level}.`, "insufficient-resource") };
  if (!source.resourcePoolIds.includes(request.resourcePoolId)) return { index: -1, error: reject(spell, "O pool de recurso selecionado não pertence à fonte de conjuração.", "insufficient-resource") };
  const index = character.spellSlots.findIndex((slot) => slot.poolId === request.resourcePoolId && slot.slotLevel === request.slotLevel);
  if (index < 0) return { index: -1, error: reject(spell, "Espaço de magia/pool não encontrado.", "insufficient-resource") };
  if (pactMagic && character.spellSlots[index].kind !== "pact") return { index: -1, error: reject(spell, "A fonte de Magia de Pacto exige um espaço do pool pact.", "insufficient-resource") };
  if (character.spellSlots[index].spent >= 1) return { index: -1, error: reject(spell, "Espaço de magia esgotado.", "insufficient-resource") };
  return { index };
}

function validateScaling(request: CastRequest, spell: SpellDefinition, featureScaling = false): RuleResult | undefined {
  if (request.slotLevel === undefined || request.slotLevel <= spell.level || spell.level === 0) return undefined;
  if (spell.higherLevels.kind === "none") return undefined;
  if (spell.higherLevels.kind === "custom" && !featureScaling) return reject(spell, "Escalonamento acima do nível base não está estruturado para resolução automática; consulte a pendência da magia.", "unresolved-rule");
  return undefined;
}

/** Executa uma conjuração validada, sem rolar dados, escolher alvo ou persistir estado. */
export function castSpell(character: Character, spell: SpellDefinition, request: CastRequest, context: SpellResolutionContext = {}): RuleResult {
  if (request.characterId !== character.id) return reject(spell, "Comando de conjuração não pertence ao personagem recebido.");
  if (context.processedCommandIds?.has(request.commandId)) return success(character, character, [], spell, ["Comando de conjuração já processado; nenhum recurso foi consumido novamente."]);
  const blocked = castBlockingState(character, spell);
  if (blocked) return blocked;
  const source = sourceFor(character, request);
  if (!source) return reject(spell, "Fonte de conjuração não encontrada no personagem.");
  const featureSpellOverride = source.sourceKind === "feature" ? source.featureSpellOverrides?.find((entry) => sameRef(entry.spellRef, request.spellRef)) : undefined;
  const noConcentrationAlternative = request.featureCastingOption;
  if (noConcentrationAlternative && (!spell.concentration || !featureSpellOverride?.concentrationAlternativeMinutes || featureSpellOverride.concentrationAlternativeMinutes !== noConcentrationAlternative.durationMinutes || !Number.isInteger(noConcentrationAlternative.durationMinutes) || noConcentrationAlternative.durationMinutes <= 0)) {
    return reject(spell, "A variante sem concentração não foi concedida por esta fonte de magia.", "invalid-command");
  }
  const classId = source.sourceKind === "race" ? source.grantingRef.entityId : classIdFor(source, context);
  // Definitions from optional supplements remain indexed by the active RulePack's ruleset ID;
  // their printed source IDs identify the book, not the DefinitionRef namespace.
  if (request.spellRef.rulesetId !== character.rulesetRef.id || request.spellRef.entityId !== spell.id) return reject(spell, "A referência da requisição não corresponde à definição de magia recebida.", "invalid-command");
  const known = hasRef(source.knownSpellRefs, request.spellRef);
  const prepared = hasRef(source.preparedSpellRefs, request.spellRef);
  const monkSource = isMonkCastingSource(source);
  if (monkSource) {
    const monk = character.classes.find((entry) => entry.classId === "monk" && entry.level >= 3
      && `${entry.subclassId}-feature-level-3` === source.grantingRef.entityId);
    if (!monk || !known || request.mode !== (spell.level === 0 ? "normal" : "feature")) return reject(spell, "Magia indisponível para esta tradição ou modo de conjuração.");
    if (spell.level > 0 && !character.resources.some((entry) => entry.id === request.resourceStateId
      && entry.definitionRef.entityId === "monk.ki" && entry.definitionRef.rulesetId === request.spellRef.rulesetId
      && entry.ownerInstanceId === character.id)) return reject(spell, "Reserva de Chi indisponível.");
  }
  const explicitlyGrantedFeatureSpell = source.sourceKind === "feature" && (
    ((source.usesSpellSlots === true || monkSource) && known)
    || ((known || prepared) && (spell.level === 0 || request.mode === "feature"))
  );
  const activeSubclassGrant = character.classes.flatMap((entry) => {
    if (entry.classId !== classId || !entry.subclassId) return [];
    const subclass = context.subclassDefinitions?.get(entry.subclassId);
    if (!subclass || subclass.classId !== classId) return [];
    return subclass.spellGrants.filter((grant) => grant.level <= entry.level && sameRef(grant.spellRef, request.spellRef));
  }).some((grant) => (grant.knownWithoutCount === true && known) || (grant.alwaysPrepared && prepared));
  if (source.sourceKind !== "race" && !spell.classes.some((id) => id === classId) && !explicitlyGrantedFeatureSpell && !activeSubclassGrant) return reject(spell, `A classe ${classId} não concede acesso a esta magia.`);
  const inSpellbook = hasRef(source.spellbookRefs, request.spellRef);
  const classDescriptor = context.classDefinition?.spellcasting;
  const accessKind = classDescriptor?.kind;
  const ritualAllowed = classDescriptor?.ritualCasting ?? classId === "wizard";
  if (!known && !prepared && !inSpellbook) return reject(spell, "Magia não está conhecida, preparada ou no grimório da fonte escolhida.");
  if (accessKind === "known" && !known) return reject(spell, "A fonte exige uma magia conhecida.");
  if (spell.level > 0 && (accessKind === "prepared" || accessKind === "spellbook-prepared") && !prepared && !(request.mode === "ritual" && accessKind === "spellbook-prepared" && inSpellbook)) return reject(spell, "A fonte exige uma magia preparada.");
  if (request.mode === "ritual") {
    if (!spell.ritual) return reject(spell, "Esta magia não possui marca ritual.");
    if (!ritualAllowed) return reject(spell, "A fonte escolhida não concede capacidade de conjuração ritual.");
  }
  const targetError = validateTargets(request, spell, source, context);
  if (targetError) return reject(spell, targetError);
  const elementalArea = monkSource && spell.id === "fireball" && request.targetContext.pointCm !== undefined && request.targetContext.targetIds.length === 0;
  const effectContextError = elementalArea ? undefined : validateEffectContext(character, spell, request, context);
  if (effectContextError) return effectContextError;
  const actionError = actionAvailable(request, context, spell);
  if (actionError) return actionError;
  const components = validateComponents(character, request, spell, context, featureSpellOverride?.ignoreMaterialComponents === true);
  if (components.error) return components.error;
  const slot = slotFor(character, source, request, spell, classDescriptor?.progressionType === "pact" || classId === "warlock");
  if (slot.error) return slot.error;
  let featureSpend: RuleResult | undefined;
  const featureSpellResource = source.featureSpellResources?.find((entry) => sameRef(entry.spellRef, request.spellRef));
  const spellResourceId = featureSpellResource?.resourceId ?? source.featureResourceId;
  const requiresFeatureResource = request.mode === "feature" && spell.level > 0 && (source.requiresFeatureResource === true || spellResourceId !== undefined);
  if (requiresFeatureResource) {
    if (!spellResourceId) return reject(spell, "A fonte exige um pool de uso por descanso, mas ele não foi restaurado; magia bloqueada.", "unsupported-ruleset");
    if (request.resourceStateId !== spellResourceId) return ask(spell, request.commandId as unknown as Uuid, "Selecione o uso por descanso da fonte desta magia.");
    const capacity = context.resourceCapacities?.get(String(spellResourceId));
    if (capacity === undefined) return reject(spell, "Capacidade do uso por descanso não foi derivada; nenhum recurso foi gasto.", "unsupported-ruleset");
    const levelIncrease = Math.max(0, (request.slotLevel ?? spell.level) - spell.level);
    const amount = (featureSpellResource?.amount ?? 1) + levelIncrease * (featureSpellResource?.amountPerSlotLevel ?? 0);
    if (!Number.isInteger(amount) || amount < 1) return reject(spell, "O custo de Chi desta concessão está inválido; nenhum recurso foi gasto.", "unsupported-ruleset");
    if (String(source.grantingRef.entityId) === "way-of-the-four-elements-feature-level-3") {
      const monkLevel = Math.max(0, ...character.classes.filter((entry) => String(entry.classId) === "monk").map((entry) => entry.level));
      const maximumKiSpend = monkLevel < 3 ? 0 : monkLevel < 5 ? 2 : monkLevel < 9 ? 3 : monkLevel < 13 ? 4 : monkLevel < 17 ? 5 : 6;
      if (amount > maximumKiSpend) return reject(spell, `A disciplina permite gastar no máximo ${maximumKiSpend} Chi nesta conjuração pelo nível atual de monge.`, "insufficient-resource");
    }
    featureSpend = spendResource(character, { resourceStateId: spellResourceId, amount, capacity, ownerInstanceId: monkSource ? character.id : source.id, sourceRef: request.spellRef });
    if (featureSpend.status !== "success") return featureSpend;
  } else if (request.resourceStateId !== undefined) {
    return reject(spell, "Pool de usos por descanso não é válido para este modo/fonte de conjuração.", "invalid-command");
  }
  const scaling = validateScaling(request, spell, featureSpellResource?.amountPerSlotLevel !== undefined);
  if (scaling) return scaling;
  if (spell.concentration && !noConcentrationAlternative && character.concentration && context.replaceConcentration !== true) return ask(spell, request.commandId as unknown as Uuid, "Confirme explicitamente a substituição da concentração ativa.");
  if (spell.concentration && !noConcentrationAlternative && !context.concentrationEffectId) return ask(spell, request.commandId as unknown as Uuid, "Forneça o ID do novo efeito de concentração para persistir sua identidade.");
  const spellRef = request.spellRef;
  let nextState = featureSpend?.status === "success" ? featureSpend.nextState : character;
  const effects: Effect[] = [];
  const descriptions: string[] = [
    ...(featureSpend?.status === "success" ? [`${featureSpend.effects.length ? "Recurso da característica" : "Uso por descanso"} consumido na mesma transação da conjuração${featureSpellResource ? ` (${featureSpellResource.amount ?? 1} base${featureSpellResource.amountPerSlotLevel ? ` + ${featureSpellResource.amountPerSlotLevel} por nível elevado` : ""}).` : "."}`] : []),
    request.mode === "ritual" ? "Conjuração ritual elegível: adicionou 10 minutos ao tempo e não consumiu espaço." : spell.level === 0 ? "Truque conjurado sem consumo de espaço." : request.mode === "feature" ? "Magia concedida por característica conjurada após validar seu recurso." : `Espaço de nível ${request.slotLevel} consumido somente após validação completa.`,
    ...(noConcentrationAlternative ? [`Variante da fonte aplicada: sem concentração por ${noConcentrationAlternative.durationMinutes} minuto(s). A invocação e sua expiração permanecem assistidas; registre a criatura e encerre-a manualmente ao fim da duração.`] : []),
  ];
  if (featureSpend?.status === "success") effects.push(...featureSpend.effects);
  if (slot.index >= 0) {
    const slotState = character.spellSlots[slot.index];
    const spellSlots = character.spellSlots.map((entry, index) => index === slot.index ? { ...entry, spent: entry.spent + 1 } : entry);
    nextState = { ...nextState, spellSlots };
    effects.push({ kind: "spell-slot-spent", targetCharacterId: character.id, sourceRef: spellRef, payload: { poolId: slotState.poolId, slotLevel: slotState.slotLevel, newSpent: slotState.spent + 1 } });
  }
  if (components.item && spell.components.material?.consumed) {
    const inventory = character.inventory.flatMap((item) => item.id !== components.item?.id ? [item] : item.quantity > 1 ? [{ ...item, quantity: item.quantity - 1 }] : []);
    nextState = { ...nextState, inventory };
    effects.push({ kind: "inventory-changed", targetCharacterId: character.id, sourceRef: spellRef, payload: { inventoryItemId: components.item.id } });
    descriptions.push(`Componente material consumido: item ${components.item.id}; a remoção ocorreu na mesma transação.`);
  }
  if (spell.concentration && !noConcentrationAlternative) {
    const concentration = { effectId: context.concentrationEffectId as Uuid, sourceRef: spellRef, duration: concentrationDuration(spell), pendingSaveIds: [] };
    if (character.concentration) {
      effects.push({ kind: "concentration-ended", targetCharacterId: character.id, sourceRef: character.concentration.sourceRef, payload: { reason: "replaced" } });
      descriptions.push("Concentração anterior substituída somente após decisão explícita.");
    }
    nextState = { ...nextState, concentration };
    effects.push({ kind: "concentration-started", targetCharacterId: character.id, sourceRef: spellRef, payload: { concentration } });
  }
  const appliedSpellEffects = elementalArea
    ? { nextState, effects: [], descriptions: ["Resolva a salvaguarda e o dano de cada criatura na área da Bola de Fogo na mesa."] }
    : applySpellEffects(nextState, spell, request, context);
  if ("status" in appliedSpellEffects) return appliedSpellEffects;
  nextState = appliedSpellEffects.nextState;
  effects.push(...appliedSpellEffects.effects);
  descriptions.push(...appliedSpellEffects.descriptions);
  if (spell.effects.some((effect) => effect.kind === "narrative" || effect.kind === "summon" || effect.kind === "interrupt")) descriptions.push("A magia possui efeito assistido/narrativo; sua resolução específica permanece vinculada à fonte.");
  return success(character, nextState, effects, spell, descriptions);
}

export const cast = castSpell;
export const resolveCast = castSpell;

/** Prévia sem mutação: executa a mesma validação, mas não deve ser usada para confirmar gasto. */
export function previewCast(character: Character, spell: SpellDefinition, request: CastRequest, context: SpellResolutionContext = {}): RuleResult {
  const result = castSpell(character, spell, request, context);
  if (result.status !== "success") return result;
  // `castSpell` already validated the explicit manual decision for this narrow
  // racial cantrip path; do not reintroduce the same pending rule as a second
  // required intervention in the preview.
  const manualRacialDecisionApplied = request.targetContext.manualResolution === true
    && spell.targetType.manualResolution === true
    && spell.pendingDecisionIds.length > 0
    && spell.pendingDecisionIds.every((decisionId) => decisionId === "PEND-SPELL-STRUCTURE");
  const ritualTime = request.mode === "ritual" ? (() => {
    const base = spell.castingTime;
    if (base.kind === "minutes") return { kind: "minutes" as const, amount: (base.amount ?? 0) + 10, unit: "minute" as const };
    if (base.kind === "hours") return { kind: "minutes" as const, amount: (base.amount ?? 0) * 60 + 10, unit: "minute" as const };
    return { kind: "minutes" as const, amount: 10, unit: "minute" as const };
  })() : spell.castingTime;
  const preview: CastPreview = {
    ...(request.mode === "normal" && spell.level > 0 && request.resourcePoolId && request.slotLevel !== undefined ? { slotCost: { poolId: request.resourcePoolId, slotLevel: request.slotLevel } } : {}),
    resourceCosts: character.resources.flatMap((entry) => {
      if (entry.id !== request.resourceStateId) return [];
      const updated = result.nextState.resources.find((resource) => resource.id === entry.id);
      return updated && updated.spent > entry.spent ? [{ resourceRef: entry.definitionRef, amount: updated.spent - entry.spent }] : [];
    }),
    actionCost: ritualTime,
    componentsConsumed: sourceFor(character, request)?.featureSpellOverrides?.some((entry) => sameRef(entry.spellRef, request.spellRef) && entry.ignoreMaterialComponents === true) ? [] : spell.components.material?.consumed && spell.components.material.requiredItemKind ? [spell.components.material.requiredItemKind] : [],
    ...(character.concentration && spell.concentration && !request.featureCastingOption ? { concentrationReplaced: { priorEffectSourceRef: character.concentration.sourceRef } } : {}),
    interventionsRequired: spell.pendingDecisionIds
      .filter((pendencyId) => !(manualRacialDecisionApplied && pendencyId === "PEND-SPELL-STRUCTURE"))
      .map((pendencyId) => ({ reason: `Pendência da magia: ${pendencyId}`, relatedRef: request.spellRef })),
    sourceRefs: sourceRefs(spell),
  };
  return { status: "needsInput", requests: [], preview: { kind: "cast-spell", castPreview: preview }, sourceRefs: sourceRefs(spell) };
}

export { SOURCE as SPELL_RULE_SOURCE_REF };
