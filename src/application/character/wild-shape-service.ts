import type { CreatureService } from "@application/campaign/creature-service";
import type { IdGenerator } from "@application/ports/id-generator";
import type { Character, BeastSightingState, EquipmentDisposition } from "@domain/contracts/character";
import type { RulePack } from "@domain/contracts/definitions/rulepack";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import type { AccountId, DefinitionRef, EntityId, Uuid } from "@domain/contracts/ids";
import type { AvailableAction, Command } from "@domain/contracts/rules";
import type { GameTime } from "@domain/contracts/primitives";
import type { CreatureStatBlock } from "@domain/creatures";
import { composeCharacterRuleContent, composeOptionalRuleContent } from "@domain/character/creation/optional-rules";
import { deriveCharacter } from "@domain/rules/derived/derive-character";
import { suggestEligibleBeasts, wildShapeActionCost, type EligibleBeastSuggestion } from "@domain/rules/wild-shape";
import { dispatchCharacterCommand, type CharacterCommandResolutionContext } from "./command-dispatcher";
import type { CharacterCommandOutcome } from "./commands";
import type { CharacterApplicationService } from "./service";

export interface WildShapeDispatchInput {
  readonly characterId: Uuid;
  readonly expectedRevision: Character["revision"];
  readonly command: Command;
  readonly gameTime?: GameTime;
  readonly availableActions?: readonly AvailableAction[];
}

export interface EnterWildShapeInput {
  readonly characterId: Uuid;
  readonly expectedRevision: Character["revision"];
  readonly beastRef: DefinitionRef;
  readonly equipmentDisposition?: EquipmentDisposition;
  readonly actionCost?: "action" | "bonus-action";
  readonly gameTime?: GameTime;
  readonly availableActions?: readonly AvailableAction[];
}

export interface ExitWildShapeInput {
  readonly characterId: Uuid;
  readonly expectedRevision: Character["revision"];
  readonly gameTime?: GameTime;
  readonly availableActions?: readonly AvailableAction[];
}

export interface MarkBeastSeenInput {
  readonly characterId: Uuid;
  readonly expectedRevision: Character["revision"];
  readonly beastRef: DefinitionRef;
  readonly gameTime?: GameTime;
}

/** Lista completa de bestas vistas; a revisão vem da ficha em memória no momento do salvamento. */
export interface SetBeastSightingsInput {
  readonly characterId: Uuid;
  readonly beastRefs: readonly DefinitionRef[];
  /** Blocos das bestas do catálogo ampliado escolhidas agora (ausentes do pack). */
  readonly definitions?: readonly CreatureStatBlock[];
  readonly gameTime?: GameTime;
}

export interface AdvanceWildShapeTimeInput {
  readonly characterId: Uuid;
  readonly expectedRevision: Character["revision"];
  readonly minutes: number;
}

export interface WildShapeApplicationOptions {
  readonly characterService: CharacterApplicationService;
  readonly creatureService: CreatureService;
  readonly baseRulePack: RulePack;
  readonly idGenerator: IdGenerator;
  readonly currentAccountId?: () => AccountId | undefined;
  readonly gameTimeFor?: (character: Character) => GameTime;
  readonly availableActionsFor?: (character: Character) => readonly AvailableAction[];
}

export interface WildShapeApplicationService {
  listCatalog(options?: { readonly selectedSupplementIds?: readonly EntityId[] }): Result<readonly CreatureStatBlock[], AppError>;
  listCampaignCatalog(characterId: Uuid): Promise<Result<readonly CreatureStatBlock[], AppError>>;
  listEligibleBeasts(characterId: Uuid): Promise<Result<readonly EligibleBeastSuggestion[], AppError>>;
  actionCost(characterId: Uuid, availableActions: readonly AvailableAction[], operation: "enter" | "exit"): Result<"action" | "bonus-action" | undefined, AppError>;
  listSightings(characterId: Uuid): Result<readonly BeastSightingState[], AppError>;
  markSeen(input: MarkBeastSeenInput): Promise<Result<CharacterCommandOutcome, AppError>>;
  setSightings(input: SetBeastSightingsInput): Promise<Result<CharacterCommandOutcome, AppError>>;
  enter(input: EnterWildShapeInput): Promise<Result<CharacterCommandOutcome, AppError>>;
  exit(input: ExitWildShapeInput): Promise<Result<CharacterCommandOutcome, AppError>>;
  advanceTime(input: AdvanceWildShapeTimeInput): Promise<Result<CharacterCommandOutcome, AppError>>;
  effective(character: Character): Character;
  dispatchCommand(input: WildShapeDispatchInput): Promise<Result<CharacterCommandOutcome, AppError>>;
}

export interface CreatureApplicationRuntime {
  /** Conteúdo publicado disponível; opt-in de regra é aplicado por listCatalog/por personagem. */
  readonly definitions: readonly CreatureStatBlock[];
  readonly service: CreatureService;
  readonly wildShape: WildShapeApplicationService;
}

const OUT_OF_COMBAT_ACTIONS: readonly AvailableAction[] = ["action", "bonus-action", "reaction", "free"];

function definitionsFrom(pack: RulePack): ReadonlyMap<EntityId, CreatureStatBlock> {
  return pack.creatures ?? new Map<EntityId, CreatureStatBlock>();
}

/** Compara blocos por conteúdo, sem transformar a ordem de chaves do JSON em conflito. */
function canonicalCreatureValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalCreatureValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, canonicalCreatureValue(entry)]),
    );
  }
  return value;
}

function sameCreatureDefinition(left: CreatureStatBlock, right: CreatureStatBlock): boolean {
  return JSON.stringify(canonicalCreatureValue(left)) === JSON.stringify(canonicalCreatureValue(right));
}

function notActive(characterId: Uuid): Result<never, AppError> {
  return err(appError.validation("characterId", `A ficha ativa não corresponde a ${characterId}.`));
}

async function campaignDefinitions(character: Character, service: CreatureService, currentAccountId?: () => AccountId | undefined): Promise<Result<readonly CreatureStatBlock[], AppError>> {
  if (!character.campaignId) return ok([]);
  // Revelações e projeções pertencem à conta que está visualizando a ficha,
  // nunca ao dono armazenado do personagem. Isso evita que uma ficha de outra
  // pessoa selecione a projeção privada do dono por engano.
  const accountId = (currentAccountId?.() ?? "local") as AccountId;
  const records = await service.listCreatures(character.campaignId);
  if (!records.ok) return records;
  const sightings = await service.listSightings(character.campaignId, accountId);
  if (!sightings.ok) return sightings;
  // O registro aprovado pode chegar por reveal direto ou pela projeção privada
  // sincronizada do jogador. Nunca se consulta scope=all para descobrir conteúdo
  // aprovado de outra conta.
  const explicitlyRevealed = records.value
    .filter((record) => record.statBlock && record.reveals.some((reveal) => reveal.accountId === accountId && reveal.fields.includes("statBlock")))
    .map((record) => record.statBlock!);
  const byId = new Map<EntityId, CreatureStatBlock>();
  const addDefinition = (definition: CreatureStatBlock): AppError | undefined => {
    const existing = byId.get(definition.id);
    if (existing && !sameCreatureDefinition(existing, definition)) {
      return appError.validation("creatureCatalog", `ID de criatura de campanha duplicado: ${definition.id}.`);
    }
    byId.set(definition.id, definition);
    return undefined;
  };
  for (const definition of explicitlyRevealed) {
    const conflict = addDefinition(definition);
    if (conflict) return err(conflict);
  }
  for (const sighting of sightings.value) {
    const definition = sighting.revealed.statBlock;
    if (!definition) continue;
    const conflict = addDefinition(definition);
    if (conflict) return err(conflict);
  }
  return ok([...byId.values()]);
}

async function resolveCommandContext(
  character: Character,
  options: WildShapeApplicationOptions,
  transformationId: Uuid,
  requestId: Uuid,
  includeCampaignCreatures: boolean,
  overrides: Pick<WildShapeDispatchInput, "gameTime" | "availableActions"> = {},
): Promise<Result<CharacterCommandResolutionContext, AppError>> {
  const gameTime = overrides.gameTime ?? options.gameTimeFor?.(character);
  const availableActions = overrides.availableActions ?? options.availableActionsFor?.(character) ?? OUT_OF_COMBAT_ACTIONS;
  const derived = deriveCharacter(character, options.baseRulePack, {
    ...(gameTime ? { gameTime } : {}),
    availableActions,
    tablePolicies: [],
  });
  if (!derived.ok) return derived;
  const resourceCapacities = new Map<string, number>();
  for (const capacity of derived.value.resourceCapacities) {
    const state = character.resources.find((entry) => entry.definitionRef.entityId === capacity.definitionRef.entityId);
    if (state) resourceCapacities.set(String(state.id), capacity.capacity.value);
    resourceCapacities.set(String(capacity.definitionRef.entityId), capacity.capacity.value);
  }
  const composed = composeOptionalRuleContent(options.baseRulePack, character.selectedSupplementIds ?? [], character.optionalRuleSelections ?? []);
  if (!composed.ok) return composed;
  const activePack = composed.value;
  const definitions = new Map(definitionsFrom(activePack));
  withSightingDefinitions(definitions, character);
  if (includeCampaignCreatures) {
    const campaign = await campaignDefinitions(character, options.creatureService, options.currentAccountId);
    if (!campaign.ok) return campaign;
    for (const definition of campaign.value) {
      if (definitions.has(definition.id) && !sameCreatureDefinition(definitions.get(definition.id)!, definition)) {
        return err(appError.validation("creatureCatalog", `A criatura de campanha colide com o catálogo publicado: ${definition.id}.`));
      }
      definitions.set(definition.id, definition);
    }
  }
  const wildShape = {
    definitions,
    gameTime,
    availableActions,
    transformationId,
    requestId,
    originalMaximumHitPoints: derived.value.hitPointsMax.value,
  };
  return ok({
    maximumHitPoints: derived.value.hitPointsMax.value,
    resourceCapacities,
    resourceDefinitions: activePack.resources,
    spellDefinitions: activePack.spells,
    conditionDefinitions: activePack.conditions,
    equipmentDefinitions: activePack.equipment,
    classDefinitions: activePack.classes,
    conditionImmunities: derived.value.resistanceProfile.conditionImmunities,
    availableActions,
    rest: { resourceDefinitions: new Map([...activePack.resources].map(([id, definition]) => [String(id), definition])) },
    spell: { resourceCapacities },
    wildShape,
  });
}

/** Bestas vistas fora do pack levam a cópia do bloco na ficha; o pack e a campanha continuam tendo precedência. */
function withSightingDefinitions(definitions: Map<EntityId, CreatureStatBlock>, character: Character): void {
  for (const sighting of character.beastSightings ?? []) {
    if (sighting.definition && !definitions.has(sighting.definition.id)) definitions.set(sighting.definition.id, sighting.definition);
  }
}

export function createWildShapeApplicationService(options: WildShapeApplicationOptions): WildShapeApplicationService {
  const dispatch = async (input: WildShapeDispatchInput): Promise<Result<CharacterCommandOutcome, AppError>> => {
    const character = options.characterService.store.getSnapshot().value;
    if (!character) return err(appError.validation("characterId", "Nenhum personagem ativo para executar o comando."));
    if (character.id !== input.characterId) return notActive(input.characterId);
    const needsCreatureCatalog = input.command.kind === "mark-beast-seen" || input.command.kind === "set-beast-sightings" || input.command.kind === "enter-wild-shape";
    const context = await resolveCommandContext(character, options, options.idGenerator.uuid(), options.idGenerator.uuid(), needsCreatureCatalog, input);
    if (!context.ok) return context;
    return dispatchCharacterCommand({ characterService: options.characterService }, input.command, context.value);
  };

  return {
    listCatalog(input = {}) {
      const selected = input.selectedSupplementIds ?? [];
      const composed = composeOptionalRuleContent(options.baseRulePack, selected, []);
      if (!composed.ok) return composed;
      return ok([...(composed.value.creatures ?? new Map()).values()]);
    },
    async listCampaignCatalog(characterId) {
      const character = options.characterService.store.getSnapshot().value;
      if (!character || character.id !== characterId) return notActive(characterId);
      return campaignDefinitions(character, options.creatureService, options.currentAccountId);
    },
    async listEligibleBeasts(characterId) {
      const character = options.characterService.store.getSnapshot().value;
      if (!character || character.id !== characterId) return notActive(characterId);
      const composed = composeCharacterRuleContent(options.baseRulePack, character);
      if (!composed.ok) return composed;
      const campaign = await campaignDefinitions(character, options.creatureService, options.currentAccountId);
      if (!campaign.ok) return campaign;
      const definitions = new Map(composed.value.creatures ?? []);
      withSightingDefinitions(definitions, character);
      for (const definition of campaign.value) {
        if (definitions.has(definition.id) && !sameCreatureDefinition(definitions.get(definition.id)!, definition)) {
          return err(appError.validation("creatureCatalog", `A criatura de campanha colide com o catálogo publicado: ${definition.id}.`));
        }
        definitions.set(definition.id, definition);
      }
      return ok(suggestEligibleBeasts(character, definitions.values()));
    },
    actionCost(characterId, availableActions, operation) {
      const character = options.characterService.store.getSnapshot().value;
      if (!character || character.id !== characterId) return notActive(characterId);
      return ok(wildShapeActionCost(character, availableActions, operation));
    },
    listSightings(characterId) {
      const character = options.characterService.store.getSnapshot().value;
      if (!character || character.id !== characterId) return notActive(characterId);
      return ok(character.beastSightings ?? []);
    },
    setSightings(input) {
      const character = options.characterService.store.getSnapshot().value;
      if (!character || character.id !== input.characterId) return Promise.resolve(notActive(input.characterId));
      const command: Command = {
        commandId: options.idGenerator.commandId(), characterId: input.characterId, expectedRevision: character.revision,
        kind: "set-beast-sightings", payload: { beastRefs: input.beastRefs, ...(input.definitions?.length ? { definitions: input.definitions } : {}) },
      };
      return dispatch({ characterId: input.characterId, expectedRevision: character.revision, command, gameTime: input.gameTime });
    },
    markSeen(input) {
      const command: Command = {
        commandId: options.idGenerator.commandId(), characterId: input.characterId, expectedRevision: input.expectedRevision,
        kind: "mark-beast-seen", payload: { beastRef: input.beastRef },
      };
      return dispatch({ characterId: input.characterId, expectedRevision: input.expectedRevision, command, gameTime: input.gameTime });
    },
    enter(input) {
      const command: Command = {
        commandId: options.idGenerator.commandId(), characterId: input.characterId, expectedRevision: input.expectedRevision,
        kind: "enter-wild-shape", payload: { beastRef: input.beastRef, ...(input.equipmentDisposition === undefined ? {} : { equipmentDisposition: input.equipmentDisposition }), ...(input.actionCost === undefined ? {} : { actionCost: input.actionCost }) },
      };
      return dispatch({ characterId: input.characterId, expectedRevision: input.expectedRevision, command, gameTime: input.gameTime, availableActions: input.availableActions });
    },
    exit(input) {
      const command: Command = {
        commandId: options.idGenerator.commandId(), characterId: input.characterId, expectedRevision: input.expectedRevision,
        kind: "exit-wild-shape", payload: { reason: "voluntary" },
      };
      return dispatch({ characterId: input.characterId, expectedRevision: input.expectedRevision, command, availableActions: input.availableActions });
    },
    advanceTime(input) {
      const command: Command = {
        commandId: options.idGenerator.commandId(), characterId: input.characterId, expectedRevision: input.expectedRevision,
        kind: "advance-wild-shape-time", payload: { minutes: input.minutes },
      };
      return dispatch({ characterId: input.characterId, expectedRevision: input.expectedRevision, command });
    },
    effective(character) {
      const transformation = character.transformation;
      if (!transformation) return character;
      return {
        ...character,
        hp: transformation.formHp,
      };
    },
    dispatchCommand: dispatch,
  };
}

export function createCreatureApplicationRuntime(input: {
  readonly service: CreatureService;
  readonly wildShape: WildShapeApplicationService;
  readonly baseRulePack: RulePack;
}): CreatureApplicationRuntime {
  const allSupplementIds = [...(input.baseRulePack.optionalRulePacks?.keys() ?? [])];
  const all = composeOptionalRuleContent(input.baseRulePack, allSupplementIds, []);
  const definitions = all.ok
    ? [...(all.value.creatures ?? new Map()).values()]
    : [...definitionsFrom(input.baseRulePack).values()];
  return { definitions, service: input.service, wildShape: input.wildShape };
}
