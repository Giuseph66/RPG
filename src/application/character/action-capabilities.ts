/**
 * action-capabilities — deriva `ActionCapability[]` (contrato de UI-003,
 * `src/features/actions/types.ts`) a partir do estado real do personagem, do `CharacterDerived`
 * (RULE-001) e do `RulePack` ativo. Corrige o achado #1 de QA-004: a página `/actions` mostrava
 * "ActionDispatcher pendente" para sempre porque nada produzia capacidades nem um dispatcher.
 *
 * Decisão de arquitetura central: para cada capacidade "executável" (attack/damage/spell/rest/
 * concentration) esta função também produz uma `ActionCapabilityExecution` — um par
 * `{ command, rollPlan, resolve }` guardado num `Map` por `capability.id`. `command` é o
 * `Command` já totalmente formado (com IDs de rolagem pré-alocados via `idGenerator`, prontos
 * para aparecerem em `diceResultIds`/`attackRollId`/`damageRollIds`, conforme
 * `domain/contracts/rules.ts`: "consumo de aleatoriedade ocorre no Dice Engine antes da
 * resolução, com resultados vinculados ao comando"). `rollPlan` lista quais rolagens o
 * dispatcher precisa gerar (com o RNG real, no momento do commit) antes de chamar `resolve`.
 * `resolve` é uma função pura que recebe o personagem ATUAL (não o capturado no momento da
 * derivação — o app pode ter mudado de personagem ou persistido algo entre a listagem e o
 * clique) mais as rolagens geradas, e devolve o `RuleResult` chamando a função de domínio certa
 * (`resolveCombatCommand`, `resolveRest` ou `resolveCharacterCommand`). Isso mantém `action-dispatcher.ts`
 * genérico: ele não precisa conhecer `command.kind` nem `pack`, só executa o `rollPlan` e chama
 * `resolve`.
 *
 * Decisões de mapeamento documentadas (ver handoff para a lista completa):
 * - "attack": um `resolve-attack` por `derived.attacks[]`. O domínio (`resolveAttack`, em
 *   `domain/rules/combat/index.ts`) SÓ aceita `targetId === character.id` — ele resolve dano
 *   contra o PRÓPRIO personagem recebido, não contra um alvo externo (este app não modela
 *   inimigos como entidades separadas). `targetId` é sempre o próprio personagem. A CA do alvo,
 *   porém, agora É coletada: a capacidade ganha `inputKind: "target-armor-class"` (types.ts),
 *   `Actions.tsx` mostra um input obrigatório (sem default — nunca inventa CA 0/10) e
 *   `action-dispatcher.ts` repassa `intent.targetArmorClass` até aqui via `resolve({...,
 *   targetArmorClass})`, que o encaminha para `CombatCommandContext.targetArmorClass` →
 *   `ResolveAttackInput.targetArmorClass`. Sem valor informado (ex.: intent antigo, ou UI que
 *   não colete o campo), o comportamento honesto de antes se mantém: `resolveAttack` devolve
 *   `needsInput` pedindo a CA em vez de aplicar dano à toa. A rolagem de ataque e de dano
 *   continua acontecendo de verdade (consome RNG real) antes de `resolve`.
 * - "damage" (dano/cura manual avulsos): `ActionIntent.value` (types.ts) agora carrega a
 *   quantidade digitada pelo usuário. A capacidade ganha `inputKind: "amount"` +
 *   `inputDefault: PRESET_AMOUNT` para a UI mostrar um campo numérico pré-preenchido com 5;
 *   `resolve({..., value})` usa `value ?? PRESET_AMOUNT` — nunca quebra se ninguém informar
 *   (compatível com chamadas antigas de teste que não passam `value`). O `Command` e o preview
 *   expostos na listagem continuam fixados em `PRESET_AMOUNT` (a quantidade real só é conhecida
 *   no momento do commit, quando o intent chega); o valor de fato aplicado é recomputado dentro
 *   de `resolve` a partir do `value` recebido. Ambas usam `kind: "damage"` porque
 *   `ActionCapabilityKind` não tem uma variante "healing" — cosmético, fora do meu ownership
 *   consertar.
 * - "spell": uma por `DefinitionRef` conhecido/preparado em cada `castingSources[]`, resolvida
 *   contra `pack.spells`. `automationStatus === "blocked"` vira `status: "blocked"` citando
 *   `pendingDecisionIds`. Magias sem alvo modelado continuam pendentes sem uma escolha inventada;
 *   magias de cura de um único alvo usam a própria ficha como alvo explícito (o único alvo que a
 *   tela consegue representar) e escolhem o primeiro espaço compatível ainda disponível. Assim
 *   Curar Ferimentos tem revisão e execução reais, consumindo o espaço e aplicando a rolagem.
 * - "rest": duas capacidades fixas (curto/longo), sem seleção de Dados de Vida a recuperar
 *   escolhidos na intent (`hitDice`); `prepare` pré-aloca uma rolagem por dado.
 * - "concentration": só aparece quando `character.concentration` está ativo; sempre
 *   `reason: "voluntary"`.
 * - "resource" (recursos de personagem e features de classe não passivas): `Command.kind
 *   "spend-resource"` é resolvido por `spendResource` (`domain/rules/resources/index.ts`). Cada
 *   `ResourceState` do personagem com `spendRules` inequívoco (exatamente uma regra
 *   `{kind: "per-use"}`) ganha uma `ActionCapabilityExecution` que gasta esse valor fixo,
 *   validando saldo contra `derived.resourceCapacities` (nunca recalculado aqui). Recurso sem
 *   definição no pack, sem entrada em `resourceCapacities`, ou com custo `"variable"`/múltiplas
 *   `spendRules` (quantidade depende de escolha de mesa) fica `status: "unsupported"` — o motor
 *   não inventa qual quantidade gastar. Features de classe/subclasse com
 *   `automationStatus !== "automated"` continuam `status: "blocked"`/`"pending"` citando
 *   `pendingDecisionIds`: não existe `Command` dedicado à ativação genérica de uma feature, só ao
 *   gasto de um `ResourceState` já existente.
 *
 * "item" (uso de item consumível) não é coberto nesta rodada — não há Command dedicado a uso de
 * item nem contexto suficiente para derivar uma lista seguramente; ver handoff.
 */

import { type Character, type PendingResolution } from "@domain/contracts/character";
import { type AttackOption, type CharacterDerived } from "@domain/contracts/derived";
import { type RulePack } from "@domain/contracts/definitions/rulepack";
import { type FeatureDefinition } from "@domain/contracts/definitions/feature";
import { type CastRequest, type FeatureCastingOption, type SpellComponentContext, type SpellDefinition, type SpellTargetContext } from "@domain/contracts/definitions/spell";
import { type DefinitionRef, type EntityId, type Uuid } from "@domain/contracts/ids";
import { type DamageType, type SourceRef } from "@domain/contracts/primitives";
import { type DiceExpression, type DicePurpose, type DiceRoll } from "@domain/contracts/dice";
import { type Command, type RuleResult } from "@domain/contracts/rules";
import { type IdGenerator } from "@application/ports/id-generator";
import { resolveCombatCommand, type CombatCommandContext } from "@domain/rules/combat";
import { REST_RULE_SOURCE_REF, resolveRest, type RestInput } from "@domain/rules/rest";
import { deriveCharacter } from "@domain/rules/derived/derive-character";
import { spendResource } from "@domain/rules/resources";
import { resolveCharacterCommand } from "./command-dispatcher";
import { reconcileMonkSpells } from "@domain/character/evolution/spell-state";
import { isMonkCastingSource, previewCast, supportsTableResolution } from "@domain/spells";
import { type ResourceDefinition } from "@domain/contracts/definitions/resource";
import { type ActionCapability, type ActionCapabilityKind } from "@features/actions/types";
import { rangerTableSpell } from "@data/spells/ranger-assisted";
import { EXTRACTED_PHB_SPELLS } from "@data/spells/spells-book-catalog";

const ABILITY_SHORT_LABELS: Readonly<Record<string, string>> = {
  str: "FOR",
  dex: "DES",
  con: "CON",
  int: "INT",
  wis: "SAB",
  cha: "CAR",
};

/** Nome impresso da magia (catálogo do cap. 11) para as que ainda não têm definição estruturada. */
function bookSpellName(spellId: string): string | undefined {
  return EXTRACTED_PHB_SPELLS.find((spell) => spell.id === spellId)?.name;
}

function actionCostForSpell(spell: SpellDefinition): ActionCapability["actionCost"] {
  return spell.castingTime.kind === "action" || spell.castingTime.kind === "bonus-action" || spell.castingTime.kind === "reaction"
    ? spell.castingTime.kind
    : undefined;
}

/** Uma rolagem que `action-dispatcher.ts` precisa gerar (com RNG real) antes de `resolve`. */
export interface RollPlanRequest {
  readonly id: Uuid;
  readonly expression: DiceExpression;
  readonly purpose: DicePurpose;
  /** Rótulo exibido no histórico de rolagens. */
  readonly label?: string;
}

/** Escolhas do jogador que mudam o comando no momento do commit (ex.: Dados de Vida). */
export interface ActionIntentChoices {
  readonly hitDice?: Readonly<Record<string, number>>;
  readonly ateAndDrank?: boolean;
}

/**
 * Tudo que `createActionDispatcher` precisa para executar uma capacidade, sem conhecer
 * `pack`/`command.kind`. `resolve` é síncrona e pura: recebe o personagem ATUAL (lido pelo
 * dispatcher no momento do commit, não o capturado aqui) e as rolagens já feitas.
 */
export interface ActionCapabilityExecution {
  readonly command: Command;
  readonly rollPlan: readonly RollPlanRequest[];
  /** Opções explicitamente autorizadas para esta magia/fonte, se houver. */
  readonly featureCastingOptions?: readonly FeatureCastingOption[];
  /**
   * `value`/`targetArmorClass` são opcionais e vêm de `ActionIntent` via `action-dispatcher.ts`
   * (repassados sem interpretação). Capacidades que não pedem input (`inputKind` ausente na
   * `ActionCapability`) simplesmente ignoram os dois campos; capacidades de dano/cura manual
   * usam `value`; a capacidade "attack" usa `targetArmorClass`. Adicionar campos aqui é
   * compatível com chamadores existentes: são opcionais e vêm depois dos já usados.
   */
  /**
   * Opcional: remonta comando e rolagens a partir das escolhas da intent (descanso curto
   * pré-aloca um id de rolagem por Dado de Vida escolhido). Sem ele, vale `command`/`rollPlan`.
   */
  readonly prepare?: (choices: ActionIntentChoices, newId: () => Uuid) => { readonly command: Command; readonly rollPlan: readonly RollPlanRequest[] };
  readonly resolve: (args: {
    readonly character: Character;
    readonly rolls: ReadonlyMap<Uuid, DiceRoll>;
    readonly value?: number;
    readonly targetArmorClass?: number;
    readonly spellTargetContext?: SpellTargetContext;
    readonly spellComponentContext?: SpellComponentContext;
    readonly command?: Command;
    readonly choices?: ActionIntentChoices;
  }) => RuleResult;
}

export interface DeriveActionCapabilitiesResult {
  readonly capabilities: readonly ActionCapability[];
  /** Só contém entradas para capacidades com `status "available"` (as demais não são executáveis). */
  readonly executions: ReadonlyMap<string, ActionCapabilityExecution>;
}

function sameRef(a: DefinitionRef, b: DefinitionRef): boolean {
  return a.rulesetId === b.rulesetId && a.entityId === b.entityId;
}

function dedupeRefs(refs: readonly DefinitionRef[]): readonly DefinitionRef[] {
  const result: DefinitionRef[] = [];
  for (const ref of refs) if (!result.some((existing) => sameRef(existing, ref))) result.push(ref);
  return result;
}

/**
 * Enumera as `FeatureDefinition` concedidas pelas classes/subclasses do personagem, direto do
 * `RulePack` público (mesmos dados que `deriveCharacter` já teria lido) — não é um novo cálculo
 * de regra, só uma travessia de leitura. Referências ausentes/inconsistentes são ignoradas
 * silenciosamente (lista vazia é aceitável; "não travar o app" tem prioridade sobre reportar
 * aqui — erros estruturais de pack já são responsabilidade de `deriveCharacter`).
 */
function collectGrantedFeatures(character: Character, pack: RulePack): readonly FeatureDefinition[] {
  const features: FeatureDefinition[] = [];
  const seen = new Set<EntityId>();
  const push = (id: EntityId) => {
    if (seen.has(id)) return;
    const feature = pack.features.get(id);
    if (feature) {
      seen.add(id);
      features.push(feature);
    }
  };
  for (const classLevel of character.classes) {
    const classDefinition = pack.classes.get(classLevel.classId);
    if (!classDefinition) continue;
    for (let level = 1; level <= classLevel.level; level += 1) {
      const progression = classDefinition.progression[level - 1];
      if (!progression || progression.level !== level) continue;
      for (const featureRef of progression.featureRefs) push(featureRef.entityId);
    }
    if (classLevel.subclassId) {
      const subclass = pack.subclasses.get(classLevel.subclassId);
      if (!subclass) continue;
      for (const grant of subclass.featureGrants) {
        if (grant.level > classLevel.level) continue;
        push(grant.featureRef.entityId);
      }
    }
  }
  for (const choice of character.choices) {
    for (const selected of choice.selectedIds) {
      if (selected.rulesetId === pack.manifest.id && pack.features.get(selected.entityId)?.tags.includes("invocation")) push(selected.entityId);
    }
  }
  return features;
}

function buildAttackCapabilities(
  character: Character,
  derived: CharacterDerived,
  pack: RulePack,
  idGenerator: IdGenerator,
): { readonly capabilities: ActionCapability[]; readonly executions: readonly (readonly [string, ActionCapabilityExecution])[] } {
  const capabilities: ActionCapability[] = [];
  const executions: (readonly [string, ActionCapabilityExecution])[] = [];
  derived.attacks.forEach((attack: AttackOption, index: number) => {
    const definition = pack.equipment.get(attack.sourceRef.entityId);
    const label = attack.label ?? definition?.name ?? String(attack.sourceRef.entityId);
    const commandId = idGenerator.commandId();
    const attackRollId = idGenerator.uuid();
    const damageRollIds = attack.damageParts.map(() => idGenerator.uuid());
    const damageTypes = new Map<Uuid, DamageType>(damageRollIds.map((id, partIndex) => [id, attack.damageParts[partIndex].damageType]));
    const command: Command = {
      commandId,
      characterId: character.id,
      expectedRevision: character.revision,
      kind: "resolve-attack",
      payload: { attackSourceRef: attack.sourceRef, targetId: character.id, attackRollId, damageRollIds },
    };
    const rollPlan: RollPlanRequest[] = [
      { id: attackRollId, expression: { quantity: 1, faces: 20, modifier: attack.attackModifier.value, mode: "normal" }, purpose: "attack", label: `${label} — ataque` },
      ...attack.damageParts.map((part, partIndex) => ({
        id: damageRollIds[partIndex],
        expression: { quantity: part.expression.quantity, faces: part.expression.faces, modifier: part.modifierBonus.value, mode: "normal" } satisfies DiceExpression,
        purpose: "damage" as const,
        label: `${label} — dano ${part.damageType}`,
      })),
    ];
    const execution: ActionCapabilityExecution = {
      command,
      rollPlan,
      resolve: ({ character: liveCharacter, rolls, targetArmorClass }) =>
        resolveCombatCommand(liveCharacter, command, {
          diceResults: rolls,
          damageTypes,
          maximumHitPoints: derived.hitPointsMax.value,
          targetArmorClass,
        } satisfies CombatCommandContext),
    };
    const id = `attack:${index}:${String(attack.sourceRef.entityId)}`;
    capabilities.push({
      id,
      commandId,
      kind: "attack",
      label: `Atacar com ${label}`,
      description: attack.label
        ? "Informe a CA do alvo para rolar o ataque e o dano imediato estruturado; efeitos condicionais publicados devem ser resolvidos manualmente conforme a descrição da ação."
        : "Informe a CA do alvo para rolar o ataque e o dano.",
      effectSummary: [
        `Ataque: 1d20 ${attack.attackModifier.value >= 0 ? "+" : "−"}${Math.abs(attack.attackModifier.value)} contra a CA informada.`,
        ...attack.damageParts.map((part) => `Dano: ${part.expression.quantity}d${part.expression.faces} ${part.modifierBonus.value >= 0 ? "+" : "−"}${Math.abs(part.modifierBonus.value)} (${part.damageType}).`),
      ],
      costs: [{ label: "Ação", available: true }],
      sourceRefs: [attack.sourceRef],
      status: "available",
      actionCost: "action",
      inputKind: "target-armor-class",
    });
    executions.push([id, execution]);
  });
  return { capabilities, executions };
}

function buildManualHpCapabilities(
  character: Character,
  derived: CharacterDerived,
  idGenerator: IdGenerator,
): { readonly capabilities: ActionCapability[]; readonly executions: readonly (readonly [string, ActionCapabilityExecution])[] } {
  const PRESET_AMOUNT = 5;
  const capabilities: ActionCapability[] = [];
  const executions: (readonly [string, ActionCapabilityExecution])[] = [];

  const damageCommandId = idGenerator.commandId();
  const damageCommand: Command = {
    commandId: damageCommandId,
    characterId: character.id,
    expectedRevision: character.revision,
    kind: "apply-damage",
    payload: { amount: PRESET_AMOUNT, damageType: "bludgeoning", diceResultIds: [] },
  };
  // Sem rolagem (`rollPlan: []`), `resolveCombatCommand` é uma função pura sobre o estado
  // recebido — chamá-la aqui só para compor a prévia não persiste nada nem consome RNG; é o
  // mesmo cálculo que `resolve()` refaria no commit real. Isso evita que Actions.tsx (que trata
  // "sem preview" como "pendente" e desabilita Confirmar) bloqueie ações que já são executáveis.
  const damagePreview = resolveCombatCommand(character, damageCommand, { maximumHitPoints: derived.hitPointsMax.value });
  capabilities.push({
    id: "manual-damage",
    commandId: damageCommandId,
    kind: "damage",
    label: `Aplicar ${PRESET_AMOUNT} de dano (contundente)`,
    description: "Ação avulsa para registrar dano recebido manualmente. Informe a quantidade abaixo; sem preenchimento, usa o valor padrão.",
    status: "available",
    preview: damagePreview,
    inputKind: "amount",
    inputDefault: PRESET_AMOUNT,
  });
  executions.push([
    "manual-damage",
    {
      command: damageCommand,
      rollPlan: [],
      resolve: ({ character: liveCharacter, value }) =>
        resolveCombatCommand(
          liveCharacter,
          { ...damageCommand, payload: { ...damageCommand.payload, amount: value ?? PRESET_AMOUNT } },
          { maximumHitPoints: derived.hitPointsMax.value },
        ),
    },
  ]);

  const healCommandId = idGenerator.commandId();
  const healCommand: Command = {
    commandId: healCommandId,
    characterId: character.id,
    expectedRevision: character.revision,
    kind: "apply-healing",
    payload: { amount: PRESET_AMOUNT, diceResultIds: [] },
  };
  const healPreview = resolveCombatCommand(character, healCommand, { maximumHitPoints: derived.hitPointsMax.value });
  capabilities.push({
    id: "manual-healing",
    commandId: healCommandId,
    kind: "damage",
    label: `Aplicar ${PRESET_AMOUNT} de cura`,
    description: "Ação avulsa para registrar cura manual. Informe a quantidade abaixo; sem preenchimento, usa o valor padrão.",
    status: "available",
    preview: healPreview,
    inputKind: "amount",
    inputDefault: PRESET_AMOUNT,
  });
  executions.push([
    "manual-healing",
    {
      command: healCommand,
      rollPlan: [],
      resolve: ({ character: liveCharacter, value }) =>
        resolveCombatCommand(
          liveCharacter,
          { ...healCommand, payload: { ...healCommand.payload, amount: value ?? PRESET_AMOUNT } },
          { maximumHitPoints: derived.hitPointsMax.value },
        ),
    },
  ]);

  return { capabilities, executions };
}

function minimalCastRequest(command: Extract<Command, { readonly kind: "cast-spell" }>): CastRequest {
  return {
    commandId: command.commandId,
    characterId: command.characterId,
    expectedRevision: command.expectedRevision,
    spellRef: command.payload.spellRef,
    castingSourceId: command.payload.castingSourceId,
    mode: command.payload.mode,
    resourcePoolId: command.payload.resourcePoolId,
    resourceStateId: command.payload.resourceStateId,
    featureCastingOption: command.payload.featureCastingOption,
    slotLevel: command.payload.slotLevel,
    targetContext: command.payload.targetContext,
    componentContext: command.payload.componentContext,
    choices: command.payload.choices,
    diceResultIds: command.payload.diceResultIds,
  };
}

function buildSpellCapabilities(
  character: Character,
  derived: CharacterDerived,
  pack: RulePack,
  idGenerator: IdGenerator,
): { readonly capabilities: ActionCapability[]; readonly executions: readonly (readonly [string, ActionCapabilityExecution])[] } {
  const capabilities: ActionCapability[] = [];
  const executions: (readonly [string, ActionCapabilityExecution])[] = [];
  const grantedFeatures = collectGrantedFeatures(character, pack);
  const hasRangerDruidicFocus = character.classes.some((entry) => String(entry.classId) === "ranger")
    && grantedFeatures.some((feature) => String(feature.id) === "ranger.druidic-focus");

  character = reconcileMonkSpells(character, pack);
  const rangerSource = character.castingSources.find((entry) => entry.grantingRef.entityId === "ranger");
  const styleCantrips = character.castingSources.find((entry) => entry.grantingRef.entityId === "ranger.druidic-warrior")?.knownSpellRefs;
  for (const source of character.castingSources) {
    const monkSource = isMonkCastingSource(source);
    const isRangerDruidicWarriorSource = source.sourceKind === "feature" && String(source.grantingRef.entityId) === "ranger.druidic-warrior";
    const isRangerSpellSource = source.sourceKind !== "race" && (
      String(source.grantingRef.entityId) === "ranger"
      || String(source.spellListClassId) === "ranger"
      || isRangerDruidicWarriorSource
    );
    const spellRefs = dedupeRefs([...source.knownSpellRefs, ...source.preparedSpellRefs]);
    for (const spellRef of spellRefs) {
      if (source === rangerSource && styleCantrips?.some((entry) => sameRef(entry, spellRef))) continue;
      const definition = pack.spells.get(spellRef.entityId);
      const spell = definition && isRangerSpellSource
        ? rangerTableSpell(definition, source.grantingRef.entityId) : definition;
      const baseId = `spell:${source.id}:${String(spellRef.entityId)}`;
      if (!spell) {
        capabilities.push({
          id: baseId,
          commandId: idGenerator.commandId(),
          kind: "spell",
          label: bookSpellName(String(spellRef.entityId)) ?? String(spellRef.entityId),
          description: "Magia do Livro do Jogador ainda sem automação: role e resolva o efeito na mesa.",
          status: "pending",
          pendingReasons: ["Definição da magia ausente no rule pack ativo; nada foi inventado no lugar."],
        });
        continue;
      }

      const featureSpellResource = source.featureSpellResources?.find((entry) => sameRef(entry.spellRef, spellRef));
      const featureResourceId = featureSpellResource?.resourceId ?? source.featureResourceId;
      const featureResourceState = featureResourceId ? character.resources.find((entry) => entry.id === featureResourceId && entry.ownerInstanceId === (monkSource ? character.id : source.id)) : undefined;
      const featureResourceCapacity = featureResourceState
        ? derived.resourceCapacities.find((entry) => sameRef(entry.definitionRef, featureResourceState.definitionRef))
        : undefined;
      const featureSpellOverride = source.sourceKind === "feature"
        ? source.featureSpellOverrides?.find((entry) => sameRef(entry.spellRef, spellRef))
        : undefined;
      const invocation = source.sourceKind === "feature" && pack.features.get(source.grantingRef.entityId)?.tags.includes("invocation");
      const atWill = invocation && source.grantingRef.entityId === "invocacao-sudario-das-sombras";
      // A opção por espaço de Passo Nebuloso já vem da classe. Preserve o uso sem espaço da característica.
      const duplicateRangerSlot = source.sourceKind === "feature" && isRangerSpellSource && !featureSpellOverride
        && rangerSource?.knownSpellRefs.some((entry) => sameRef(entry, spellRef));
      const noSlots = duplicateRangerSlot || monkSource || invocation || (source.sourceKind === "feature" && !source.usesSpellSlots && pack.features.get(source.grantingRef.entityId)?.tags.includes("xanathar"));
      const hasFeatureUse = spell.level > 0 && (atWill || source.requiresFeatureResource === true || featureResourceId !== undefined);
      const selfHealing = spell.healing.length > 0 && spell.damage.length === 0 && spell.targetType.type === "creature" && spell.targetType.count === 1;
      // Guerreiro Druídico usa a lista de Druida somente para escolher truques; esses
      // truques contam como magias de Guardião e não herdam o foco permitido a Druidas.
      const focusClassId = source.sourceKind === "race"
        ? undefined
        : isRangerDruidicWarriorSource ? "ranger" : source.spellListClassId ?? source.grantingRef.entityId;
      const focusClass = focusClassId ? pack.classes.get(focusClassId as EntityId) : undefined;
      const spellcastingFocusAllowed = source.sourceKind !== "race" && (
        (!isRangerDruidicWarriorSource && focusClass?.spellcasting?.spellcastingFocusAllowed === true)
        || (isRangerSpellSource && hasRangerDruidicFocus)
      );
      const requiresTrackedMaterial = Boolean(
        spell.components.material
        && !featureSpellOverride?.ignoreMaterialComponents
        && (spell.components.material.costCp !== undefined || spell.components.material.consumed || spell.components.material.requiredItemKind !== undefined),
      );
      const reagentId = isRangerSpellSource && requiresTrackedMaterial && spell.components.material?.consumed
        ? spell.components.material.requiredItemKind : undefined;
      const reagent = reagentId ? character.inventory.find((entry) => entry.equipmentRef.entityId === reagentId
        && entry.equipmentRef.rulesetId === pack.manifest.id && entry.quantity > 0 && entry.equippedState !== "stored") : undefined;
      const reagentName = reagentId ? pack.equipment.get(reagentId)?.name : undefined;
      const missingMaterial = requiresTrackedMaterial && !(reagent && reagentName);
      const spellFocusAllowed = spellcastingFocusAllowed && !requiresTrackedMaterial;
      const racialGrant = source.sourceKind === "race"
        ? pack.races.get(character.raceRef.entityId)?.spellcastingSources?.find((entry) => sameRef(
          { rulesetId: pack.manifest.id, entityId: entry.id },
          source.grantingRef,
        ))
        : undefined;
      const explicitlySupportedRacialAssist = Boolean(
        racialGrant
        && racialGrant.spellRefs.some((entry) => sameRef(entry, spellRef))
        && racialGrant.usesPerLongRest === 1
        && racialGrant.resourceRef
        && racialGrant.canUseSpellSlots === true
        && racialGrant.spellListClassId
        && spell.pendingDecisionIds.every((decisionId) => decisionId === "PEND-SPELL-STRUCTURE")
        && spell.damage.length === 0
        && spell.healing.length === 0
        && spell.effects.every((effect) => effect.kind === "narrative"),
      );
      const explicitlySupportedRacialCantripAssist = Boolean(
        racialGrant
        && spell.level === 0
        && racialGrant.cantripRefs?.some((entry) => sameRef(entry, spellRef))
        && source.knownSpellRefs.some((entry) => sameRef(entry, spellRef))
        && spell.pendingDecisionIds.length > 0
        && spell.pendingDecisionIds.every((decisionId) => decisionId === "PEND-SPELL-STRUCTURE")
        && spell.damage.length === 0
        && spell.healing.length === 0
        && spell.effects.every((effect) => effect.kind === "narrative"),
      );
      const assistedRacialGrant = spell.automationStatus === "blocked"
        && (explicitlySupportedRacialAssist || explicitlySupportedRacialCantripAssist);
      const manualRacialCantripResolution = explicitlySupportedRacialCantripAssist && spell.targetType.manualResolution === true;
      const resolveAtTable = manualRacialCantripResolution || supportsTableResolution(spell);
      if (spell.automationStatus === "blocked" && !assistedRacialGrant) {
        capabilities.push({
          id: baseId,
          commandId: idGenerator.commandId(),
          kind: "spell",
          label: spell.name,
          sourceRefs: spell.sourceRefs,
          ...(actionCostForSpell(spell) ? { actionCost: actionCostForSpell(spell) } : {}),
          spellRequiresMaterial: Boolean(spell.components.material && !featureSpellOverride?.ignoreMaterialComponents),
          spellMaterialRequiresTrackedItem: requiresTrackedMaterial,
          ...(reagent && reagentName ? { spellReagentName: reagentName } : {}),
          spellAllowsFocus: spellFocusAllowed,
          status: "blocked",
          blockedReason: `Bloqueada pela fonte: ${spell.pendingDecisionIds.length ? spell.pendingDecisionIds.join(", ") : "pendência sem ID registrado"}.`,
        });
        continue;
      }
      const selectedSlot = spell.level > 0
        ? character.spellSlots
          .filter((slot) => slot.spent < 1 && slot.slotLevel >= spell.level && source.resourcePoolIds.includes(slot.poolId))
          .sort((a, b) => a.slotLevel - b.slotLevel)[0]
        : undefined;
      const effectSummary = selfHealing ? spell.healing.map((part) => {
        const bonusAbility = part.bonusPerCasterAbility ?? (part.bonusPerCastingSourceAbility ? source.ability : undefined);
        const bonus = bonusAbility ? ` + modificador de ${ABILITY_SHORT_LABELS[String(bonusAbility)] ?? String(bonusAbility)}` : "";
        const scaling = spell.higherLevels.kind === "extra-healing-dice-per-slot-level"
          ? `; +${spell.higherLevels.diceIncrease.quantity}d${spell.higherLevels.diceIncrease.faces} por nível acima do ${spell.level}º`
          : "";
        return `Cura ${part.expression.quantity}d${part.expression.faces}${bonus}${scaling} na própria ficha, limitada ao máximo de PV.`;
      }) : spell.automationStatus === "assisted"
        ? spell.effects.flatMap((effect) => effect.kind === "narrative" ? [effect.description] : [])
        : undefined;
      const casterAbilityModifier = derived.abilityScores.find((entry) => entry.ability === source.ability)?.modifier.value;
      const baseCastContext = {
        subclassDefinitions: pack.subclasses,
        ...(reagent ? { consumedInventoryItemId: reagent.id } : {}),
        availableActions: ["action", "bonus-action", "reaction", "free"] as const,
        // Esta camada não modela silêncio nem mãos ocupadas; estados explícitos de incapacidade
        // continuam barrados pelo resolver canônico. Material permanece confirmação do jogador.
        canSpeak: true,
        freeHands: true,
        ...(casterAbilityModifier !== undefined ? { casterAbilityModifier } : {}),
        ...(selfHealing ? { canSpeak: true, freeHands: true, maximumHitPoints: derived.hitPointsMax.value } : {}),
        spellcastingFocusAllowed: spellFocusAllowed,
        ...(manualRacialCantripResolution ? { manualRacialCantripRef: spellRef } : {}),
      };
      const featureCastingOptions = spell.concentration && featureSpellOverride?.concentrationAlternativeMinutes === 1
        ? [{ kind: "drop-concentration" as const, durationMinutes: 1 as const }]
        : undefined;

      const modes = spell.level === 0
        ? [{ kind: "cantrip" as const, mode: "normal" as const }]
        : [
          ...(noSlots ? [] : [{ kind: "slot" as const, mode: "normal" as const }]),
          ...(hasFeatureUse ? (() => {
            const baseCost = featureSpellResource?.amount ?? 1;
            const costPerLevel = featureSpellResource?.amountPerSlotLevel ?? 0;
            const monkLevel = Math.max(0, ...character.classes.filter((entry) => String(entry.classId) === "monk").map((entry) => entry.level));
            const maximumChi = String(source.grantingRef.entityId) === "way-of-the-four-elements-feature-level-3"
              ? monkLevel < 3 ? 0 : monkLevel < 5 ? 2 : monkLevel < 9 ? 3 : monkLevel < 13 ? 4 : monkLevel < 17 ? 5 : 6
              : Number.POSITIVE_INFINITY;
            const availableChi = featureResourceState && featureResourceCapacity
              ? featureResourceCapacity.capacity.value - featureResourceState.spent
              : 0;
            const maximumCost = Math.min(maximumChi, availableChi);
            const levelCount = costPerLevel > 0 ? Math.max(0, Math.floor((maximumCost - baseCost) / costPerLevel)) : 0;
            return Array.from({ length: levelCount + 1 }, (_, index) => ({
              kind: "feature" as const,
              mode: "feature" as const,
              ...(index > 0 ? { slotLevel: spell.level + index } : {}),
            }));
          })() : []),
        ];

      for (const castingMode of modes) {
        const id = spell.level === 0 ? baseId : `${baseId}:${castingMode.kind}${"slotLevel" in castingMode && castingMode.slotLevel !== undefined ? `:${castingMode.slotLevel}` : ""}`;
        const commandId = idGenerator.commandId();
        const castContext = {
          ...baseCastContext,
          ...(spell.concentration ? { concentrationEffectId: idGenerator.uuid() } : {}),
        };
        const slot = castingMode.kind === "slot" ? selectedSlot : undefined;
        const extraHealingDice = slot && spell.higherLevels.kind === "extra-healing-dice-per-slot-level"
          ? Math.max(0, slot.slotLevel - spell.level)
          : 0;
        const effectRollPlans: RollPlanRequest[] = [
          ...spell.damage.map((part) => ({ id: idGenerator.uuid(), expression: { quantity: part.expression.quantity, faces: part.expression.faces, modifier: 0, mode: "normal" as const }, purpose: "damage" as const })),
          ...spell.healing.flatMap((part) => [
            { id: idGenerator.uuid(), expression: { quantity: part.expression.quantity, faces: part.expression.faces, modifier: 0, mode: "normal" as const }, purpose: "healing" as const },
            ...Array.from({ length: extraHealingDice }, () => ({
              id: idGenerator.uuid(),
              expression: spell.higherLevels.kind === "extra-healing-dice-per-slot-level"
                ? { quantity: spell.higherLevels.diceIncrease.quantity, faces: spell.higherLevels.diceIncrease.faces, modifier: 0, mode: "normal" as const }
                : { quantity: part.expression.quantity, faces: part.expression.faces, modifier: 0, mode: "normal" as const },
              purpose: "healing" as const,
            })),
          ]),
        ];
        const targetContext: SpellTargetContext = {
          targetIds: selfHealing ? [character.id] : [],
          ...(resolveAtTable ? { manualResolution: true } : {}),
        };
        const featureMode = castingMode.kind === "feature";
        const featureCostAmount = featureMode
          ? (featureSpellResource?.amount ?? 1) + Math.max(0, (("slotLevel" in castingMode ? castingMode.slotLevel : undefined) ?? spell.level) - spell.level) * (featureSpellResource?.amountPerSlotLevel ?? 0)
          : 0;
        const featureRemaining = featureResourceState && featureResourceCapacity
          ? Math.max(0, featureResourceCapacity.capacity.value - featureResourceState.spent)
          : 0;
        const featureReady = featureMode && Boolean(atWill || featureResourceState && featureResourceCapacity && featureRemaining >= featureCostAmount);
        const command: Command = {
          commandId,
          characterId: character.id,
          expectedRevision: character.revision,
          kind: "cast-spell",
          payload: {
            spellRef,
            castingSourceId: source.id,
            mode: castingMode.mode,
            targetContext,
            componentContext: { materialProvided: false, focusUsed: false },
            choices: [],
            diceResultIds: effectRollPlans.map((planned) => planned.id),
            ...(featureMode && featureResourceId ? { resourceStateId: featureResourceId } : {}),
            ...(slot ? { resourcePoolId: slot.poolId, slotLevel: slot.slotLevel } : "slotLevel" in castingMode && castingMode.slotLevel !== undefined ? { slotLevel: castingMode.slotLevel } : {}),
          },
        };
        const castCommand = command as Extract<Command, { readonly kind: "cast-spell" }>;
        const resourceCapacities = featureMode && featureResourceState && featureResourceCapacity
          ? new Map([[String(featureResourceState.id), featureResourceCapacity.capacity.value]])
          : undefined;
        let preview: RuleResult | undefined;
        try {
          preview = previewCast(character, spell, minimalCastRequest(castCommand), {
            ...castContext,
            ...(resourceCapacities ? { resourceCapacities } : {}),
          });
        } catch {
          preview = undefined;
        }
        const modeDescription = castingMode.kind === "feature"
          ? atWill ? "À vontade, sem gastar espaço de magia." : monkSource
            ? `Custa ${featureCostAmount} Chi. Restam ${featureRemaining} pontos. Não consome espaço de magia.`
            : featureReady
            ? "Usa 1 conjuração gratuita da característica; não gasta espaço de magia."
            : !featureResourceState
              ? "A fonte concede conjuração gratuita, mas seu estado de uso não foi restaurado; opção bloqueada sem gasto."
              : !featureResourceCapacity
                ? "A capacidade do uso gratuito não foi derivada; opção bloqueada sem gasto."
                : "Uso gratuito esgotado; escolha a opção de espaço separadamente, se disponível."
          : castingMode.kind === "slot"
            ? slot ? `Usa espaço de ${slot.slotLevel}º nível; o slot é descontado no mesmo commit.` : `Nenhum espaço compatível de nível ${spell.level} ou superior está disponível.`
            : "Truque: não consome espaço nem uso por descanso.";
        const assistedDescription = assistedRacialGrant
          ? manualRacialCantripResolution
            ? "Concessão racial sem alvo de ficha: confirme a conjuração e escolha/resolva o efeito, alvo ou posição manualmente na mesa; nada é aplicado automaticamente."
            : "Esta concessão racial permite registrar a conjuração e seu custo; alvo e efeito ficam assistidos pela mesa conforme a modelagem da fonte."
          : undefined;
        const description = [
          modeDescription,
          selfHealing ? "A rolagem de cura e o modificador efetivo da fonte são resolvidos na ficha." : undefined,
          assistedDescription,
          resolveAtTable && !manualRacialCantripResolution ? "Confirme a conjuração e resolva os alvos e efeitos na mesa." : undefined,
        ].filter(Boolean).join(" ");
        const available = !missingMaterial && (castingMode.kind === "cantrip" || castingMode.kind === "slot" && slot !== undefined || featureReady);
        const capabilityStatus = available ? "available" : "blocked";
        capabilities.push({
          id,
          commandId,
          kind: "spell",
          label: spell.level === 0
            ? `${spell.name} (truque)`
            : castingMode.kind === "feature"
              ? atWill ? `${spell.name} (à vontade)` : monkSource ? `${spell.name} (${featureCostAmount} Chi)` : `${spell.name} (uso gratuito da característica)`
              : `${spell.name} (espaço de ${slot?.slotLevel ?? spell.level}º nível)`,
          description,
          costs: spell.level === 0 || atWill
            ? [{ label: "Custo", value: "Sem gasto" }]
            : castingMode.kind === "feature"
              ? [
                { label: "Custo", value: monkSource ? `${featureCostAmount} Chi; sem espaço` : "1 uso gratuito; sem espaço" },
                { label: monkSource ? "Chi restante" : "Usos restantes", remaining: featureRemaining },
              ]
              : [{ label: "Custo", value: slot ? `Espaço ${slot.slotLevel}º nível` : `Espaço de nível ${spell.level}+` }],
          effectSummary: assistedRacialGrant
            ? [manualRacialCantripResolution
              ? "Escolha e resolva o efeito e qualquer alvo ou posição manualmente na mesa; sem alvo de ficha e sem efeito automático."
              : "Registre alvo e resultado manualmente após confirmar a conjuração."]
            : effectSummary,
          sourceRefs: spell.sourceRefs,
          preview,
          ...(spell.concentration && character.concentration ? { spellRequiresEndingConcentration: true as const } : {}),
          ...(assistedRacialGrant ? { assistedRacialGrant: true as const } : {}),
          ...(actionCostForSpell(spell) ? { actionCost: actionCostForSpell(spell) } : {}),
          ...(!selfHealing && !spell.effects.some((effect) => effect.kind === "summon") && !resolveAtTable ? { spellTargeting: spell.targetType } : {}),
          spellRequiresMaterial: Boolean(spell.components.material && !featureSpellOverride?.ignoreMaterialComponents),
          spellMaterialRequiresTrackedItem: requiresTrackedMaterial,
          ...(reagent && reagentName ? { spellReagentName: reagentName } : {}),
          spellAllowsFocus: spellFocusAllowed,
          status: capabilityStatus,
          ...(featureCastingOptions ? {
            featureCastingOptions: featureCastingOptions.map((option) => ({
              ...option,
              label: `Variante assistida sem concentração por ${option.durationMinutes} minuto(s); registrar e encerrar manualmente.`,
            })),
          } : {}),
          ...(!available ? {
            blockedReason: missingMaterial && reagentName ? `Falta no inventário carregado: ${reagentName}.` : castingMode.kind === "feature"
              ? missingMaterial
                ? "O componente material exige item/custo rastreável no inventário; esta confirmação não pode ser concluída neste fluxo. Nenhum recurso será gasto."
                : monkSource
                  ? `Chi insuficiente. Custo de ${featureCostAmount} pontos, saldo de ${featureRemaining}.`
                : !featureResourceState
                  ? "O estado do uso gratuito da característica não está disponível."
                  : !featureResourceCapacity
                    ? "A capacidade do uso gratuito não foi derivada."
                    : "Todos os usos gratuitos desta característica foram gastos."
              : missingMaterial
                ? "O componente material exige item/custo rastreável no inventário; esta confirmação não pode ser concluída neste fluxo. Nenhum recurso será gasto."
                : `Nenhum espaço de nível ${spell.level} ou superior está disponível para esta magia.`,
          } : {}),
        });
        if (!available) continue;
        executions.push([
          id,
          {
            command,
            rollPlan: effectRollPlans,
            ...(featureCastingOptions ? { featureCastingOptions } : {}),
            resolve: ({ character: liveCharacter, rolls, command: currentCommand, spellTargetContext, spellComponentContext }) => {
              const resolvedCommand = currentCommand?.kind === "cast-spell" ? currentCommand : castCommand;
              const resolvedTargetContext = spellTargetContext ?? resolvedCommand.payload.targetContext;
              const resolvedComponentContext = spellComponentContext ?? resolvedCommand.payload.componentContext;
              const targetContext = resolveAtTable
                && resolvedTargetContext.targetIds.length === 0
                && resolvedTargetContext.pointCm === undefined
                ? { ...resolvedTargetContext, manualResolution: true as const }
                : resolvedTargetContext;
              const commandForDomain = {
                ...resolvedCommand,
                characterId: liveCharacter.id,
                expectedRevision: liveCharacter.revision,
                payload: { ...resolvedCommand.payload, targetContext, componentContext: resolvedComponentContext },
              } as Extract<Command, { readonly kind: "cast-spell" }>;
              return resolveCharacterCommand(monkSource ? reconcileMonkSpells(liveCharacter, pack) : liveCharacter, commandForDomain, {
                spellDefinitions: new Map([[spell.id, spell]]),
                classDefinitions: pack.classes,
                subclassDefinitions: pack.subclasses,
                availableActions: castContext.availableActions,
                canSpeak: castContext.canSpeak,
                freeHands: castContext.freeHands,
                maximumHitPoints: castContext.maximumHitPoints,
                resourceCapacities,
                diceResults: rolls,
                spell: {
                  ...castContext,
                  diceResults: rolls,
                  ...(resourceCapacities ? { resourceCapacities } : {}),
                },
              });
            },
          },
        ]);
      }
    }
  }
  return { capabilities, executions };
}

function buildRestCapabilities(
  character: Character,
  derived: CharacterDerived,
  pack: RulePack,
  idGenerator: IdGenerator,
): { readonly capabilities: ActionCapability[]; readonly executions: readonly (readonly [string, ActionCapabilityExecution])[] } {
  const capabilities: ActionCapability[] = [];
  const executions: (readonly [string, ActionCapabilityExecution])[] = [];
  const resourceDefinitions = new Map<string, ResourceDefinition>([...pack.resources].map(([entityId, definition]) => [String(entityId), definition]));
  const tirelessFeature = collectGrantedFeatures(character, pack).find((feature) => String(feature.id) === "ranger.tireless" && feature.activation.kind === "action");

  let originalDerived: CharacterDerived | undefined;
  let originalDerivationFailure: string | undefined;
  if (character.transformation) {
    const { transformation: _transformation, ...currentOriginal } = character;
    const result = deriveCharacter(currentOriginal, pack, { availableActions: [], tablePolicies: [] });
    if (result.ok) originalDerived = result.value;
    else originalDerivationFailure = result.error.message;
  }

  const className = (classId: string) => pack.classes.get(classId as never)?.name ?? classId;
  for (const restKind of ["short", "long"] as const) {
    const commandId = idGenerator.commandId();
    const command: Command = {
      commandId,
      characterId: character.id,
      expectedRevision: character.revision,
      kind: "rest",
      payload: { restKind, hitDiceSpent: [] },
    };
    const id = `rest:${restKind}`;
    const restPreviewInput: RestInput = {
      restKind,
      hitDiceSpent: [],
      maximumHitPoints: derived.hitPointsMax.value,
      ...(originalDerived ? {
        originalMaximumHitPoints: originalDerived.hitPointsMax.value,
        originalConstitutionModifier: originalDerived.abilityScores.find((entry) => entry.ability === "con")?.modifier.value,
      } : {}),
      ...(tirelessFeature ? { tirelessActive: true, ...(tirelessFeature.sourceRefs[0] ? { tirelessSourceRef: tirelessFeature.sourceRefs[0] } : {}) } : {}),
      resourceDefinitions,
    };
    capabilities.push({
      id,
      commandId,
      kind: "rest",
      label: restKind === "short" ? "Descanso curto" : "Descanso longo",
      description: restKind === "short"
        ? "Pelo menos 1 hora. Gaste Dados de Vida para recuperar pontos de vida."
        : "Pelo menos 8 horas. Recupera todos os pontos de vida, metade dos Dados de Vida e os espaços de magia.",
      status: originalDerivationFailure ? "blocked" : "available",
      ...(originalDerivationFailure ? { blockedReason: `A ficha sem transformação não pôde ser derivada: ${originalDerivationFailure}` } : {}),
      preview: resolveRest(character, restPreviewInput),
      sourceRefs: [REST_RULE_SOURCE_REF],
    });
    executions.push([
      id,
      {
        command,
        rollPlan: [],
        prepare: ({ hitDice }, newId) => {
          if (restKind !== "short" || !hitDice) return { command, rollPlan: [] };
          const rollPlan: RollPlanRequest[] = [];
          const hitDiceSpent = character.hitDiceSpent.flatMap((entry) => {
            const count = Math.max(0, Math.floor(hitDice[String(entry.classId)] ?? 0));
            if (count === 0) return [];
            const rollIds = Array.from({ length: count }, () => newId());
            for (const rollId of rollIds) rollPlan.push({ id: rollId, expression: { quantity: 1, faces: entry.hitDie, modifier: 0, mode: "normal" }, purpose: "healing", label: `Dado de Vida (${className(String(entry.classId))})` });
            return [{ classId: entry.classId, count, rollIds }];
          });
          return { command: { ...command, payload: { restKind, hitDiceSpent } }, rollPlan };
        },
        resolve: ({ character: liveCharacter, rolls, command: prepared, choices }) => {
          if (liveCharacter.transformation && !originalDerived) return {
            status: "rejected",
            errors: [{ code: "unresolved-rule", message: `A ficha sem transformação não pôde ser derivada: ${originalDerivationFailure ?? "contexto original ausente"}.` }],
            sourceRefs: [REST_RULE_SOURCE_REF],
          };
          const payload = prepared?.kind === "rest" ? prepared.payload : command.payload as RestInput;
          const input: RestInput = {
            restKind,
            hitDiceSpent: payload.hitDiceSpent,
            hitDiceRolls: rolls,
            constitutionModifier: derived.abilityScores.find((entry) => entry.ability === "con")?.modifier.value ?? 0,
            maximumHitPoints: derived.hitPointsMax.value,
            ...(originalDerived ? {
              originalMaximumHitPoints: originalDerived.hitPointsMax.value,
              originalConstitutionModifier: originalDerived.abilityScores.find((entry) => entry.ability === "con")?.modifier.value,
            } : {}),
            ...(tirelessFeature ? { tirelessActive: true, ...(tirelessFeature.sourceRefs[0] ? { tirelessSourceRef: tirelessFeature.sourceRefs[0] } : {}) } : {}),
            resourceDefinitions,
            ...(choices?.ateAndDrank !== undefined ? { ateAndDrank: choices.ateAndDrank } : {}),
          };
          return resolveRest(liveCharacter, input);
        },
      },
    ]);
  }
  return { capabilities, executions };
}

function buildConcentrationCapability(
  character: Character,
  idGenerator: IdGenerator,
): { readonly capabilities: ActionCapability[]; readonly executions: readonly (readonly [string, ActionCapabilityExecution])[] } {
  if (!character.concentration) return { capabilities: [], executions: [] };
  const concentration = character.concentration;
  const commandId = idGenerator.commandId();
  const command: Command = {
    commandId,
    characterId: character.id,
    expectedRevision: character.revision,
    kind: "end-concentration",
    payload: { reason: "voluntary" },
  };
  const id = "concentration:end";
  return {
    capabilities: [{
      id,
      commandId,
      kind: "concentration",
      label: "Encerrar concentração",
      sourceRefs: [concentration.sourceRef],
      status: "available",
      preview: resolveCombatCommand(character, command, {}),
    }],
    executions: [[id, {
      command,
      rollPlan: [],
      resolve: ({ character: liveCharacter }) => resolveCombatCommand(liveCharacter, command, {}),
    }]],
  };
}

function pendingResolutionLabel(pending: PendingResolution): string {
  return pending.kind === "unresolved-rule" ? pending.description : pending.kind;
}

/**
 * `resource`: recursos de estado do personagem + features de classe/subclasse não passivas.
 * Um `ResourceState` só ganha `ActionCapabilityExecution` quando a definição está no pack, tem
 * capacidade derivada (`derived.resourceCapacities`) e exatamente uma `spendRule` do tipo
 * `"per-use"` (quantidade fixa, sem ambiguidade). Caso contrário fica `status: "unsupported"`
 * explicando o motivo, nunca mascarada. Features não passivas continuam
 * `status: "blocked"`/`"pending"` — não existe `Command` dedicado à ativação genérica delas.
 */
function buildResourceCapabilities(
  character: Character,
  derived: CharacterDerived,
  pack: RulePack,
  idGenerator: IdGenerator,
): { readonly capabilities: ActionCapability[]; readonly executions: readonly (readonly [string, ActionCapabilityExecution])[] } {
  const capabilities: ActionCapability[] = [];
  const executions: (readonly [string, ActionCapabilityExecution])[] = [];
  const grantedFeatures = collectGrantedFeatures(character, pack);
  const tirelessFeature = grantedFeatures.find((feature) => String(feature.id) === "ranger.tireless" && feature.activation.kind === "action");

  for (const resourceState of character.resources) {
    const definition = pack.resources.get(resourceState.definitionRef.entityId);
    const capacity = derived.resourceCapacities.find((entry) => sameRef(entry.definitionRef, resourceState.definitionRef));
    const id = `resource:${resourceState.id}`;
    const remaining = capacity ? Math.max(0, capacity.capacity.value - resourceState.spent) : undefined;
    const spendRule = definition && definition.spendRules.length === 1 && definition.spendRules[0].kind === "per-use" ? definition.spendRules[0] : undefined;

    if (!definition || !capacity || !spendRule) {
      capabilities.push({
        id,
        commandId: idGenerator.commandId(),
        kind: "resource",
        label: definition?.name ?? String(resourceState.definitionRef.entityId),
        description: !definition
          ? "Definição do recurso ausente no rule pack ativo; nada foi inventado no lugar."
          : !capacity
            ? "Capacidade do recurso não foi derivada; o motor não gasta recurso sem um máximo conhecido."
            : "Custo de uso variável ou ambíguo (mais de uma regra de gasto); requer decisão de mesa não modelada nesta versão.",
        sourceRefs: definition?.sourceRefs,
        costs: remaining !== undefined ? [{ label: "Usos restantes", remaining }] : undefined,
        status: "unsupported",
      });
      continue;
    }

    if (String(resourceState.definitionRef.entityId) === "ranger.tireless-use" && tirelessFeature &&
      sameRef(definition.ownerRef, { rulesetId: pack.manifest.id, entityId: tirelessFeature.id })) {
      const commandId = idGenerator.commandId();
      const rollId = idGenerator.uuid();
      const command: Command = {
        commandId,
        characterId: character.id,
        expectedRevision: character.revision,
        kind: "use-tireless",
        payload: {
          resourceStateId: resourceState.id,
          rollId,
          sourceRef: { rulesetId: pack.manifest.id, entityId: tirelessFeature.id },
        },
      };
      const wisdomModifier = derived.abilityScores.find((entry) => entry.ability === "wis")?.modifier.value;
      const tirelessContext = {
        diceResults: new Map<Uuid, DiceRoll>(),
        resourceCapacities: new Map([[String(resourceState.id), capacity.capacity.value]]),
        resourceDefinitions: pack.resources,
        ...(wisdomModifier !== undefined ? { abilityModifiers: { wis: wisdomModifier } } : {}),
      };
      const preview = resolveCharacterCommand(character, command, tirelessContext);
      const rollRequestIds = preview.status === "needsInput"
        && preview.requests.length > 0
        && preview.requests.every(({ id }) => id === rollId)
        ? [rollId]
        : undefined;
      const available = (remaining ?? 0) > 0 && rollRequestIds !== undefined;
      capabilities.push({
        id,
        commandId,
        kind: "resource",
        label: definition.name,
        description: "Ação: role 1d8 e some o modificador de Sabedoria (mínimo 1) para ganhar PV temporários; eles não acumulam.",
        sourceRefs: definition.sourceRefs,
        costs: [{ label: "Usos restantes", remaining: remaining ?? 0 }],
        preview,
        ...(rollRequestIds ? { rollsOnConfirm: rollRequestIds } : {}),
        status: available ? "available" : "blocked",
        ...(available ? {} : { blockedReason: (remaining ?? 0) <= 0
          ? "Todos os usos de Incansável foram gastos até o próximo descanso longo."
          : "A prévia canônica não está aguardando apenas a rolagem d8 planejada; nenhum recurso será gasto." }),
        actionCost: "action",
      });
      if (available) executions.push([
        id,
        {
          command,
          rollPlan: [{ id: rollId, expression: { quantity: 1, faces: 8, modifier: 0, mode: "normal" }, purpose: "healing", label: "Incansável — PV temporários" }],
          resolve: ({ character: liveCharacter, rolls, command: prepared }) => {
            const liveCommand = prepared?.kind === "use-tireless" ? prepared : command;
            return resolveCharacterCommand(liveCharacter, liveCommand, {
              diceResults: rolls,
              resourceCapacities: new Map([[String(resourceState.id), capacity.capacity.value]]),
              resourceDefinitions: pack.resources,
              ...(wisdomModifier !== undefined ? { abilityModifiers: { wis: wisdomModifier } } : {}),
            });
          },
        },
      ]);
      continue;
    }

    const commandId = idGenerator.commandId();
    const command: Command = {
      commandId,
      characterId: character.id,
      expectedRevision: character.revision,
      kind: "spend-resource",
      payload: { resourceStateId: resourceState.id, amount: spendRule.amount },
    };
    const resolveSpend = (liveCharacter: Character) =>
      spendResource(liveCharacter, { ...command.payload, capacity: capacity.capacity.value, sourceRef: definition.sourceRefs[0], ownerInstanceId: resourceState.ownerInstanceId });
    capabilities.push({
      id,
      commandId,
      kind: "resource",
      preview: resolveSpend(character),
      label: definition.name,
      description: `Gasta ${spendRule.amount} uso(s) de ${definition.name}.`,
      sourceRefs: definition.sourceRefs,
      costs: [{ label: "Usos restantes", remaining: remaining ?? 0 }],
      status: "available",
    });
    executions.push([
      id,
      {
        command,
        rollPlan: [],
        resolve: ({ character: liveCharacter }) =>
          resolveSpend(liveCharacter),
      },
    ]);
  }

  const pendingLabels = character.pendingResolutions.map(pendingResolutionLabel);
  for (const feature of grantedFeatures) {
    if (feature.activation.kind === "passive" || feature === tirelessFeature) continue;
    if (feature.automationStatus === "automated") continue; // sem Command de ativação genérica; nada a bloquear ou expor aqui
    // A mesa resolve o efeito narrativo. A ficha confirma apenas a ação e o custo publicado.
    const cost = feature.resourceCosts.length === 1 ? feature.resourceCosts[0] : undefined;
    const narrative = feature.effects.find((effect) => effect.kind === "narrative");
    if ((feature.tags.includes("xanathar") || feature.tags.includes("ranger-option")) && feature.automationStatus === "assisted"
      && feature.effects.some((effect) => effect.kind === "grants-spell")
      && character.castingSources.some((source) => source.grantingRef.entityId === feature.id)) continue;
    const assistedCost = feature.tags.includes("xanathar") || feature.tags.includes("ranger-option");
    if (assistedCost && cost && narrative?.kind === "narrative"
      && feature.automationStatus === "assisted" && !feature.pendingDecisionIds.length) {
      const pool = character.resources.find((entry) => sameRef(entry.definitionRef, cost.resourceRef) && entry.ownerInstanceId === character.id);
      const capacity = derived.resourceCapacities.find((entry) => sameRef(entry.definitionRef, cost.resourceRef))?.capacity.value;
      if (pool && capacity !== undefined) {
        const id = `feature:${feature.id}`;
        const command: Command = {
          commandId: idGenerator.commandId(), characterId: character.id, expectedRevision: character.revision,
          kind: "spend-resource", payload: { resourceStateId: pool.id, amount: cost.amount },
        };
        const spend = (live: Character) => spendResource(live, { ...command.payload, capacity, sourceRef: feature.sourceRefs[0] });
        const preview = spend(character);
        capabilities.push({
          id, commandId: command.commandId, kind: "resource", label: feature.name, sourceRefs: feature.sourceRefs,
          actionCost: feature.activation.kind, description: "Confirme o gasto e resolva o efeito na mesa.",
          effectSummary: [narrative.description], preview,
          costs: [{ label: pack.resources.get(cost.resourceRef.entityId)?.name ?? "Recurso", value: cost.amount, remaining: Math.max(0, capacity - pool.spent) }],
          status: preview.status === "success" ? "available" : "blocked",
          ...(preview.status === "success" ? {} : { blockedReason: "Recurso indisponível para esta característica." }),
        });
        if (preview.status === "success") executions.push([id, { command, rollPlan: [], resolve: ({ character: live }) => spend(live) }]);
        continue;
      }
    }
    capabilities.push({
      id: `feature:${String(feature.id)}`,
      commandId: idGenerator.commandId(),
      kind: "resource",
      label: feature.name,
      ...(narrative?.kind === "narrative" ? { effectSummary: [narrative.description] } : {}),
      sourceRefs: feature.sourceRefs,
      status: feature.automationStatus === "blocked" ? "blocked" : "pending",
      blockedReason: feature.automationStatus === "blocked"
        ? `Pendência(s) da fonte: ${feature.pendingDecisionIds.length ? feature.pendingDecisionIds.join(", ") : "sem ID registrado"}.`
        : undefined,
      pendingReasons: feature.automationStatus === "assisted"
        ? ["Feature requer decisão assistida; sem Command dedicado para ativação genérica nesta versão.", ...pendingLabels]
        : undefined,
    });
  }
  return { capabilities, executions };
}

/**
 * Deriva `ActionCapability[]` + `ActionCapabilityExecution` map para o personagem/derivação/pack
 * fornecidos. Nunca lança: dados de fonte ausentes viram capacidades `"pending"`/`"blocked"`
 * (ou são simplesmente omitidos quando não há nada a listar), nunca travam a função.
 */
export function deriveActionCapabilities(
  character: Character,
  derived: CharacterDerived,
  pack: RulePack,
  idGenerator: IdGenerator,
): DeriveActionCapabilitiesResult {
  const attacks = buildAttackCapabilities(character, derived, pack, idGenerator);
  const manualHp = buildManualHpCapabilities(character, derived, idGenerator);
  const spells = buildSpellCapabilities(character, derived, pack, idGenerator);
  const rests = buildRestCapabilities(character, derived, pack, idGenerator);
  const concentration = buildConcentrationCapability(character, idGenerator);
  const resources = buildResourceCapabilities(character, derived, pack, idGenerator);

  const capabilities: ActionCapability[] = [
    ...attacks.capabilities,
    ...manualHp.capabilities,
    ...spells.capabilities,
    ...rests.capabilities,
    ...concentration.capabilities,
    ...resources.capabilities,
  ];
  const executions = new Map<string, ActionCapabilityExecution>([
    ...attacks.executions,
    ...manualHp.executions,
    ...spells.executions,
    ...rests.executions,
    ...resources.executions,
    ...concentration.executions,
  ]);

  return { capabilities, executions };
}

export type { ActionCapabilityKind };
