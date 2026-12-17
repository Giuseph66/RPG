/**
 * Itens avulsos da campanha: sugestões dos jogadores, aprovação do mestre e a definição de
 * equipamento que sai delas.
 *
 * Funções puras: sem relógio, IDs ou armazenamento. Uma sugestão (`ItemProposal`) guarda o
 * rascunho do jogador e, quando o mestre ajusta algo, a versão revisada. Aprovar cria um
 * `CampaignItem`, o registro compartilhado da campanha. Só dele sai a `EquipmentDefinition`
 * que entra no catálogo da mesa (`buildEquipmentDefinition`).
 */

import { type AccountId, type IsoTimestamp, type RulesetId, type Uuid, asEntityId } from "@domain/contracts/ids";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { type Revision } from "@domain/contracts/versioning";
import {
  CUSTOM_EQUIPMENT_ID_PREFIX,
  isCustomEquipmentId,
  type ArmorDefinition,
  type ConsumableDefinition,
  type EquipmentCategory,
  type EquipmentDefinition,
  type EquipmentProperty,
  type ToolDefinition,
  type WeaponAbilityPolicy,
  type WeaponDamagePart,
  type WeaponDefinition,
} from "@domain/contracts/definitions/equipment";
import {
  asCentimeters,
  asCopperPieces,
  asGrams,
  isDiceFaces,
  type Ability,
  type DamageType,
  type RuleModifier,
  type Skill,
  type SourceRef,
} from "@domain/contracts/primitives";
import { ABILITIES, SKILLS } from "@domain/rules/core/modifiers";

export const ITEM_SCHEMA_VERSION = 1;
export const ITEM_PROPOSAL_ID_PREFIX = "item-proposal__";
export { CUSTOM_EQUIPMENT_ID_PREFIX as CUSTOM_ITEM_ID_PREFIX, isCustomEquipmentId };

/** ID de definição de um item avulso; `uuid` vem do gerador de IDs da aplicação. */
export function customItemId(uuid: string): string {
  return `${CUSTOM_EQUIPMENT_ID_PREFIX}item-${uuid}`;
}

export const EQUIPMENT_CATEGORIES: readonly EquipmentCategory[] = ["weapon", "armor", "tool", "adventuring-gear", "consumable", "mount", "vehicle", "trade-good", "container", "focus"];
export const EQUIPMENT_PROPERTIES: readonly EquipmentProperty[] = ["light", "heavy", "finesse", "reach", "thrown", "two-handed", "versatile", "ammunition", "loading", "special"];
const DAMAGE_TYPES: readonly DamageType[] = ["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"];
const ARMOR_CATEGORIES = ["light", "medium", "heavy", "shield"] as const;
const TOOL_CATEGORIES = ["artisan", "gaming-set", "musical-instrument", "other"] as const;

export const ITEM_LIMITS = {
  name: 80,
  description: 1000,
  note: 500,
  effectDescription: 500,
  maxWeightGrams: 1_000_000,
  maxValueCp: 100_000_000,
  maxBonuses: 8,
  maxDamageParts: 4,
} as const;

// ---------------------------------------------------------------------------
// Bônus do item: subconjunto fechado do sistema de modificadores
// ---------------------------------------------------------------------------

/**
 * O que um item pode conceder enquanto está equipado. É uma lista curta e fechada de propósito:
 * cada tipo vira um `RuleModifier` do motor de regras, sem permitir fórmulas livres.
 * `speed` usa metros; a conversão para centímetros acontece em `bonusToModifier`.
 */
export type ItemBonus =
  | { readonly kind: "armor-class"; readonly amount: number }
  | { readonly kind: "ability-score"; readonly ability: Ability; readonly amount: number }
  | { readonly kind: "saving-throw"; readonly ability: Ability; readonly amount: number }
  | { readonly kind: "skill"; readonly skill: Skill; readonly amount: number }
  | { readonly kind: "attack-roll"; readonly amount: number }
  | { readonly kind: "damage-roll"; readonly amount: number }
  | { readonly kind: "initiative"; readonly amount: number }
  | { readonly kind: "speed"; readonly meters: number }
  /** Vida extra: soma aos pontos de vida máximos enquanto o item está equipado. */
  | { readonly kind: "hit-points-max"; readonly amount: number }
  | { readonly kind: "skill-proficiency"; readonly skill: Skill }
  | { readonly kind: "saving-throw-proficiency"; readonly ability: Ability }
  | { readonly kind: "resistance"; readonly damageType: DamageType };

export const ITEM_BONUS_KINDS = ["armor-class", "ability-score", "saving-throw", "skill", "attack-roll", "damage-roll", "initiative", "speed", "hit-points-max", "skill-proficiency", "saving-throw-proficiency", "resistance"] as const;
export type ItemBonusKind = (typeof ITEM_BONUS_KINDS)[number];

// ---------------------------------------------------------------------------
// Rascunho
// ---------------------------------------------------------------------------

/** Tudo que o jogador preenche. Valores simples e serializáveis; nada de tipos nominais. */
export interface ItemDraft {
  readonly name: string;
  readonly category: EquipmentCategory;
  readonly description: string;
  readonly weightGrams: number;
  readonly valueCp: number;
  readonly stackable: boolean;
  readonly properties: readonly EquipmentProperty[];
  readonly armor?: ArmorDefinition;
  readonly weapon?: WeaponDefinition;
  readonly tool?: ToolDefinition;
  readonly consumable?: ConsumableDefinition;
  readonly bonuses: readonly ItemBonus[];
}

export type ItemProposalStatus = "pending" | "approved" | "rejected";
export const ITEM_PROPOSAL_STATUSES: readonly ItemProposalStatus[] = ["pending", "approved", "rejected"];

export interface ItemProposal {
  readonly id: string;
  readonly campaignId: Uuid;
  readonly schemaVersion: typeof ITEM_SCHEMA_VERSION;
  readonly revision: Revision;
  readonly proposedBy: AccountId;
  readonly status: ItemProposalStatus;
  readonly draft: ItemDraft;
  /** Observação do jogador para o mestre (por que o item existe, de onde veio). */
  readonly note: string;
  /** Versão final definida pelo mestre; o rascunho enviado permanece preservado em `draft`. */
  readonly reviewedDraft?: ItemDraft;
  readonly reviewNote?: string;
  readonly reviewedBy?: AccountId;
  readonly reviewedAt?: IsoTimestamp;
  /** ID do `CampaignItem` criado pela aprovação. */
  readonly itemId?: string;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

/** Item aprovado da campanha: o que todos os participantes enxergam no catálogo. */
export interface CampaignItem {
  /** `custom.item-<uuid>`: é o `entityId` usado pelos itens do inventário. */
  readonly id: string;
  readonly campaignId: Uuid;
  readonly schemaVersion: typeof ITEM_SCHEMA_VERSION;
  readonly revision: Revision;
  readonly createdBy: AccountId;
  /** Pack de regras em que o item vive; as referências do inventário usam o mesmo `rulesetId`. */
  readonly rulesetId: RulesetId;
  readonly proposalId?: string;
  readonly draft: ItemDraft;
  /**
   * Desativado pelo mestre: some da busca de itens e de Regras, mas quem já o tem na ficha continua usando.
   * Excluir é outra coisa: apaga a definição.
   */
  readonly disabled?: boolean;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

// ---------------------------------------------------------------------------
// Validação
// ---------------------------------------------------------------------------

function fail(field: string, message: string): Result<never, AppError> {
  return err(appError.validation(field, message));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function oneOf<T extends string>(value: unknown, list: readonly T[]): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

function validateArmor(value: unknown): Result<ArmorDefinition, AppError> {
  if (!isRecord(value)) return fail("armor", "Informe os dados da armadura.");
  if (!oneOf(value.armorCategory, ARMOR_CATEGORIES)) return fail("armor.armorCategory", "Escolha o tipo da armadura.");
  if (!isInt(value.baseArmorClass, 0, 30)) return fail("armor.baseArmorClass", "A CA base deve ser um inteiro de 0 a 30.");
  if (value.dexModifierCap !== undefined && !isInt(value.dexModifierCap, 0, 10)) return fail("armor.dexModifierCap", "O teto de Destreza deve ser um inteiro de 0 a 10.");
  if (value.strengthRequirement !== undefined && !isInt(value.strengthRequirement, 1, 30)) return fail("armor.strengthRequirement", "A exigência de Força deve ser um inteiro de 1 a 30.");
  if (typeof value.stealthDisadvantage !== "boolean") return fail("armor.stealthDisadvantage", "Informe se a armadura dá desvantagem em Furtividade.");
  return ok({
    armorCategory: value.armorCategory,
    baseArmorClass: value.baseArmorClass,
    ...(value.dexModifierCap === undefined ? {} : { dexModifierCap: value.dexModifierCap }),
    ...(value.strengthRequirement === undefined ? {} : { strengthRequirement: value.strengthRequirement }),
    stealthDisadvantage: value.stealthDisadvantage,
  });
}

function validateWeaponAbilityPolicy(value: unknown): Result<WeaponAbilityPolicy, AppError> {
  if (!isRecord(value)) return fail("weapon.abilityPolicy", "Escolha o atributo da arma.");
  if (value.kind === "spellcasting-ability") return ok({ kind: "spellcasting-ability" });
  if (value.kind === "fixed" && oneOf(value.ability, ABILITIES)) return ok({ kind: "fixed", ability: value.ability });
  if (value.kind === "finesse" && Array.isArray(value.abilities) && value.abilities.length === 2 && oneOf(value.abilities[0], ABILITIES) && oneOf(value.abilities[1], ABILITIES)) {
    return ok({ kind: "finesse", abilities: [value.abilities[0], value.abilities[1]] });
  }
  return fail("weapon.abilityPolicy", "Escolha o atributo da arma.");
}

function validateWeapon(value: unknown, properties: readonly EquipmentProperty[]): Result<WeaponDefinition, AppError> {
  if (!isRecord(value)) return fail("weapon", "Informe os dados da arma.");
  if (!Array.isArray(value.damageParts) || value.damageParts.length < 1 || value.damageParts.length > ITEM_LIMITS.maxDamageParts) return fail("weapon.damageParts", `Informe de 1 a ${ITEM_LIMITS.maxDamageParts} tipos de dano.`);
  const damageParts: WeaponDamagePart[] = [];
  for (const part of value.damageParts) {
    if (!isRecord(part) || !isRecord(part.expression) || !isInt(part.expression.quantity, 1, 20) || !isDiceFaces(part.expression.faces) || !oneOf(part.damageType, DAMAGE_TYPES)) {
      return fail("weapon.damageParts", "Cada dano precisa de quantidade de dados, faces e tipo de dano válidos.");
    }
    damageParts.push({ expression: { quantity: part.expression.quantity, faces: part.expression.faces }, damageType: part.damageType });
  }
  const abilityPolicy = validateWeaponAbilityPolicy(value.abilityPolicy);
  if (!abilityPolicy.ok) return abilityPolicy;
  if (!oneOf(value.proficiencyCategory, ["simple", "martial"] as const)) return fail("weapon.proficiencyCategory", "Escolha se a arma é simples ou marcial.");
  if (!isInt(value.reachCm, 0, 1000)) return fail("weapon.reachCm", "O alcance corpo a corpo deve ser um inteiro de 0 a 1000 cm.");
  let rangeCm: WeaponDefinition["rangeCm"];
  if (value.rangeCm !== undefined) {
    if (!isRecord(value.rangeCm) || !isInt(value.rangeCm.normal, 1, 100_000) || !isInt(value.rangeCm.long, 1, 100_000) || value.rangeCm.long < value.rangeCm.normal) {
      return fail("weapon.rangeCm", "O alcance à distância precisa de um normal e um máximo maior ou igual.");
    }
    rangeCm = { normal: asCentimeters(value.rangeCm.normal), long: asCentimeters(value.rangeCm.long) };
  }
  return ok({
    damageParts,
    ...(rangeCm ? { rangeCm } : {}),
    reachCm: asCentimeters(value.reachCm),
    abilityPolicy: abilityPolicy.value,
    proficiencyCategory: value.proficiencyCategory,
    properties,
  });
}

function validateTool(value: unknown): Result<ToolDefinition, AppError> {
  if (!isRecord(value) || !oneOf(value.toolCategory, TOOL_CATEGORIES)) return fail("tool.toolCategory", "Escolha o tipo da ferramenta.");
  if (value.associatedAbility !== undefined && !oneOf(value.associatedAbility, ABILITIES)) return fail("tool.associatedAbility", "Atributo da ferramenta inválido.");
  return ok({ toolCategory: value.toolCategory, ...(value.associatedAbility === undefined ? {} : { associatedAbility: value.associatedAbility }) });
}

function validateConsumable(value: unknown): Result<ConsumableDefinition, AppError> {
  if (!isRecord(value)) return fail("consumable", "Informe os dados do consumível.");
  if (typeof value.effectDescription !== "string" || !value.effectDescription.trim() || value.effectDescription.length > ITEM_LIMITS.effectDescription) return fail("consumable.effectDescription", `Descreva o efeito em até ${ITEM_LIMITS.effectDescription} caracteres.`);
  if (typeof value.consumeOnUse !== "boolean") return fail("consumable.consumeOnUse", "Informe se o item é consumido ao usar.");
  if (value.charges !== undefined && !isInt(value.charges, 1, 100)) return fail("consumable.charges", "As cargas devem ser um inteiro de 1 a 100.");
  return ok({ consumeOnUse: value.consumeOnUse, effectDescription: value.effectDescription.trim(), ...(value.charges === undefined ? {} : { charges: value.charges }) });
}

/**
 * Faixas dos bônus numéricos. Uma só para todos (o formulário e a validação não podem divergir, senão um
 * valor "aceito" na tela some ao salvar). O deslocamento é em metros, com até duas casas (centímetros).
 */
export const ITEM_BONUS_LIMITS = {
  amount: { min: -10, max: 10 },
  speedMeters: { min: -30, max: 60 },
  hitPoints: { min: -100, max: 100 },
} as const;

const AMOUNT_RANGE_MESSAGE = (label: string) => `${label} vai de −${Math.abs(ITEM_BONUS_LIMITS.amount.min)} a +${ITEM_BONUS_LIMITS.amount.max}.`;

function validBonusAmount(value: unknown): value is number {
  return isInt(value, ITEM_BONUS_LIMITS.amount.min, ITEM_BONUS_LIMITS.amount.max);
}

function validSpeedMeters(value: unknown): value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  if (value < ITEM_BONUS_LIMITS.speedMeters.min || value > ITEM_BONUS_LIMITS.speedMeters.max) return false;
  // Centímetros inteiros: o modificador do motor usa cm.
  return Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

function validateBonus(value: unknown): Result<ItemBonus, AppError> {
  if (!isRecord(value) || !oneOf(value.kind, ITEM_BONUS_KINDS)) return fail("bonuses", "Tipo de bônus inválido.");
  switch (value.kind) {
    case "armor-class": return validBonusAmount(value.amount) ? ok({ kind: "armor-class", amount: value.amount }) : fail("bonuses", AMOUNT_RANGE_MESSAGE("O bônus de CA"));
    case "ability-score":
      if (!oneOf(value.ability, ABILITIES)) return fail("bonuses", "Escolha o atributo do bônus.");
      return validBonusAmount(value.amount) ? ok({ kind: "ability-score", ability: value.ability, amount: value.amount }) : fail("bonuses", AMOUNT_RANGE_MESSAGE("O bônus de atributo"));
    case "saving-throw":
      if (!oneOf(value.ability, ABILITIES)) return fail("bonuses", "Escolha o atributo do teste de resistência.");
      return validBonusAmount(value.amount) ? ok({ kind: "saving-throw", ability: value.ability, amount: value.amount }) : fail("bonuses", AMOUNT_RANGE_MESSAGE("O bônus de resistência"));
    case "skill":
      if (!oneOf(value.skill, SKILLS)) return fail("bonuses", "Escolha a perícia do bônus.");
      return validBonusAmount(value.amount) ? ok({ kind: "skill", skill: value.skill, amount: value.amount }) : fail("bonuses", AMOUNT_RANGE_MESSAGE("O bônus de perícia"));
    case "attack-roll": return validBonusAmount(value.amount) ? ok({ kind: "attack-roll", amount: value.amount }) : fail("bonuses", AMOUNT_RANGE_MESSAGE("O bônus de ataque"));
    case "damage-roll": return validBonusAmount(value.amount) ? ok({ kind: "damage-roll", amount: value.amount }) : fail("bonuses", AMOUNT_RANGE_MESSAGE("O bônus de dano"));
    case "initiative": return validBonusAmount(value.amount) ? ok({ kind: "initiative", amount: value.amount }) : fail("bonuses", AMOUNT_RANGE_MESSAGE("O bônus de iniciativa"));
    case "speed": return validSpeedMeters(value.meters)
      ? ok({ kind: "speed", meters: value.meters })
      : fail("bonuses", `O deslocamento vai de −${Math.abs(ITEM_BONUS_LIMITS.speedMeters.min)} a +${ITEM_BONUS_LIMITS.speedMeters.max} m, com até duas casas decimais.`);
    case "hit-points-max": return isInt(value.amount, ITEM_BONUS_LIMITS.hitPoints.min, ITEM_BONUS_LIMITS.hitPoints.max)
      ? ok({ kind: "hit-points-max", amount: value.amount })
      : fail("bonuses", `Os PV máximos vão de −${Math.abs(ITEM_BONUS_LIMITS.hitPoints.min)} a +${ITEM_BONUS_LIMITS.hitPoints.max}.`);
    case "skill-proficiency": return oneOf(value.skill, SKILLS) ? ok({ kind: "skill-proficiency", skill: value.skill }) : fail("bonuses", "Escolha a perícia da proficiência.");
    case "saving-throw-proficiency": return oneOf(value.ability, ABILITIES) ? ok({ kind: "saving-throw-proficiency", ability: value.ability }) : fail("bonuses", "Escolha o atributo da proficiência.");
    case "resistance": return oneOf(value.damageType, DAMAGE_TYPES) ? ok({ kind: "resistance", damageType: value.damageType }) : fail("bonuses", "Escolha o tipo de dano da resistência.");
  }
}

/** Valida e normaliza um rascunho. Blocos de armadura, arma, ferramenta e consumível só existem na categoria certa. */
export function validateItemDraft(input: unknown): Result<ItemDraft, AppError> {
  if (!isRecord(input)) return fail("draft", "Rascunho de item inválido.");
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > ITEM_LIMITS.name) return fail("name", `O nome precisa ter de 2 a ${ITEM_LIMITS.name} caracteres.`);
  if (!oneOf(input.category, EQUIPMENT_CATEGORIES)) return fail("category", "Escolha a categoria do item.");
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length > ITEM_LIMITS.description) return fail("description", `A descrição aceita até ${ITEM_LIMITS.description} caracteres.`);
  if (!isInt(input.weightGrams, 0, ITEM_LIMITS.maxWeightGrams)) return fail("weightGrams", "O peso deve ser um inteiro em gramas, de 0 a 1.000.000.");
  if (!isInt(input.valueCp, 0, ITEM_LIMITS.maxValueCp)) return fail("valueCp", "O valor deve ser um inteiro em peças de cobre, de 0 a 100.000.000.");
  if (typeof input.stackable !== "boolean") return fail("stackable", "Informe se o item empilha.");
  const properties = input.properties ?? [];
  if (!Array.isArray(properties) || properties.some((property) => !oneOf(property, EQUIPMENT_PROPERTIES)) || new Set(properties).size !== properties.length) return fail("properties", "Propriedades do item inválidas.");
  const category = input.category;

  const blocks: { armor?: ArmorDefinition; weapon?: WeaponDefinition; tool?: ToolDefinition; consumable?: ConsumableDefinition } = {};
  if (category === "armor") {
    const armor = validateArmor(input.armor);
    if (!armor.ok) return armor;
    blocks.armor = armor.value;
  } else if (input.armor !== undefined) return fail("armor", "Só armaduras têm dados de armadura.");
  if (category === "weapon") {
    const weapon = validateWeapon(input.weapon, properties as readonly EquipmentProperty[]);
    if (!weapon.ok) return weapon;
    blocks.weapon = weapon.value;
  } else if (input.weapon !== undefined) return fail("weapon", "Só armas têm dados de arma.");
  if (category === "tool") {
    const tool = validateTool(input.tool);
    if (!tool.ok) return tool;
    blocks.tool = tool.value;
  } else if (input.tool !== undefined) return fail("tool", "Só ferramentas têm dados de ferramenta.");
  if (category === "consumable") {
    const consumable = validateConsumable(input.consumable);
    if (!consumable.ok) return consumable;
    blocks.consumable = consumable.value;
  } else if (input.consumable !== undefined) return fail("consumable", "Só consumíveis têm dados de consumível.");

  const rawBonuses = input.bonuses ?? [];
  if (!Array.isArray(rawBonuses) || rawBonuses.length > ITEM_LIMITS.maxBonuses) return fail("bonuses", `Um item aceita até ${ITEM_LIMITS.maxBonuses} bônus.`);
  const bonuses: ItemBonus[] = [];
  for (const raw of rawBonuses) {
    const bonus = validateBonus(raw);
    if (!bonus.ok) return bonus;
    bonuses.push(bonus.value);
  }

  return ok({
    name,
    category,
    description,
    weightGrams: input.weightGrams,
    valueCp: input.valueCp,
    stackable: input.stackable,
    properties: properties as readonly EquipmentProperty[],
    ...blocks,
    bonuses,
  });
}

// ---------------------------------------------------------------------------
// Definição de equipamento
// ---------------------------------------------------------------------------

function modifier(id: string, sourceRef: SourceRef, target: RuleModifier["target"], operator: RuleModifier["operator"], value: RuleModifier["value"]): RuleModifier {
  return { id, sourceRef, target, operator, value, predicate: { kind: "always" } };
}

/** Converte um bônus do item no modificador do motor de regras. */
export function bonusToModifier(bonus: ItemBonus, id: string, sourceRef: SourceRef): RuleModifier {
  const number = (amount: number): RuleModifier["value"] => ({ kind: "number", amount });
  switch (bonus.kind) {
    case "armor-class": return modifier(id, sourceRef, { kind: "armor-class" }, "add", number(bonus.amount));
    case "ability-score": return modifier(id, sourceRef, { kind: "ability-score", ability: bonus.ability }, "add", number(bonus.amount));
    case "saving-throw": return modifier(id, sourceRef, { kind: "saving-throw", ability: bonus.ability }, "add", number(bonus.amount));
    case "skill": return modifier(id, sourceRef, { kind: "skill", skill: bonus.skill }, "add", number(bonus.amount));
    case "attack-roll": return modifier(id, sourceRef, { kind: "attack-roll" }, "add", number(bonus.amount));
    case "damage-roll": return modifier(id, sourceRef, { kind: "damage-roll" }, "add", number(bonus.amount));
    case "initiative": return modifier(id, sourceRef, { kind: "initiative" }, "add", number(bonus.amount));
    case "speed": return modifier(id, sourceRef, { kind: "speed", speedKind: "walk" }, "add", number(Math.round(bonus.meters * 100)));
    case "hit-points-max": return modifier(id, sourceRef, { kind: "hit-points-max" }, "add", number(bonus.amount));
    case "skill-proficiency": return modifier(id, sourceRef, { kind: "skill", skill: bonus.skill }, "grant-proficiency", { kind: "flag" });
    case "saving-throw-proficiency": return modifier(id, sourceRef, { kind: "saving-throw", ability: bonus.ability }, "grant-proficiency", { kind: "flag" });
    case "resistance": return modifier(id, sourceRef, { kind: "damage-roll", damageType: bonus.damageType }, "grant-resistance", { kind: "damage-type", damageType: bonus.damageType });
  }
}

/** Marca da definição de um item desativado pelo mestre. */
export const INACTIVE_ITEM_TAG = "inactive";

/** Monta a definição que entra no catálogo do pack. Os bônus viram `modifiers` (aplicados só com o item equipado). */
export function buildEquipmentDefinition(item: Pick<CampaignItem, "id" | "rulesetId" | "draft" | "disabled">): EquipmentDefinition {
  const { draft } = item;
  const sourceRef: SourceRef = { sourceId: item.rulesetId, chapter: "Item da campanha" };
  // Desativado: a ficha que o tem continua mostrando o nome, mas ele não pesa, não vale, não arma nem dá bônus.
  // A ficha não é alterada, então reativar devolve tudo como estava.
  if (item.disabled) {
    return {
      id: asEntityId(item.id),
      name: draft.name,
      tags: ["equipment", INACTIVE_ITEM_TAG, draft.category],
      sourceRefs: [sourceRef],
      category: draft.category,
      weightGrams: asGrams(0),
      valueCp: asCopperPieces(0),
      stackable: draft.stackable,
      properties: [],
      ...(draft.description ? { description: draft.description } : {}),
    };
  }
  return {
    id: asEntityId(item.id),
    name: draft.name,
    // A categoria vai nas tags para o item também aparecer nos atalhos Armas e Armaduras do compêndio.
    tags: ["equipment", draft.category],
    sourceRefs: [sourceRef],
    category: draft.category,
    weightGrams: asGrams(draft.weightGrams),
    valueCp: asCopperPieces(draft.valueCp),
    stackable: draft.stackable,
    properties: draft.properties,
    ...(draft.description ? { description: draft.description } : {}),
    ...(draft.armor ? { armor: draft.armor } : {}),
    ...(draft.weapon ? { weapon: draft.weapon } : {}),
    ...(draft.tool ? { tool: draft.tool } : {}),
    ...(draft.consumable ? { consumable: draft.consumable } : {}),
    ...(draft.bonuses.length ? { modifiers: draft.bonuses.map((bonus, index) => bonusToModifier(bonus, `${item.id}.bonus.${index}`, sourceRef)) } : {}),
  };
}

/** Itens com bônus podem ser equipados mesmo fora das categorias de arma, armadura e foco. */
export function itemHasBonuses(draft: Pick<ItemDraft, "bonuses">): boolean {
  return draft.bonuses.length > 0;
}

// ---------------------------------------------------------------------------
// Guardas de armazenamento
// ---------------------------------------------------------------------------

function isIsoLike(value: unknown): boolean {
  return typeof value === "string" && value.length >= 10;
}

function isStoredDraft(value: unknown): value is ItemDraft {
  return validateItemDraft(value).ok;
}

export function isCampaignItem(value: unknown): value is CampaignItem {
  if (!isRecord(value)) return false;
  return typeof value.id === "string" && isCustomEquipmentId(value.id) && typeof value.campaignId === "string" &&
    value.schemaVersion === ITEM_SCHEMA_VERSION && typeof value.revision === "number" && Number.isInteger(value.revision) && value.revision >= 0 &&
    typeof value.createdBy === "string" && typeof value.rulesetId === "string" &&
    (value.proposalId === undefined || typeof value.proposalId === "string") &&
    (value.disabled === undefined || typeof value.disabled === "boolean") &&
    isStoredDraft(value.draft) && isIsoLike(value.createdAt) && isIsoLike(value.updatedAt);
}

export function isItemProposal(value: unknown): value is ItemProposal {
  if (!isRecord(value)) return false;
  return typeof value.id === "string" && value.id.startsWith(ITEM_PROPOSAL_ID_PREFIX) && typeof value.campaignId === "string" &&
    value.schemaVersion === ITEM_SCHEMA_VERSION && typeof value.revision === "number" && Number.isInteger(value.revision) && value.revision >= 0 &&
    typeof value.proposedBy === "string" && oneOf(value.status, ITEM_PROPOSAL_STATUSES) &&
    isStoredDraft(value.draft) && typeof value.note === "string" &&
    (value.reviewedDraft === undefined || isStoredDraft(value.reviewedDraft)) &&
    (value.reviewNote === undefined || typeof value.reviewNote === "string") &&
    (value.reviewedBy === undefined || typeof value.reviewedBy === "string") &&
    (value.reviewedAt === undefined || isIsoLike(value.reviewedAt)) &&
    (value.itemId === undefined || (typeof value.itemId === "string" && isCustomEquipmentId(value.itemId))) &&
    isIsoLike(value.createdAt) && isIsoLike(value.updatedAt);
}

export function emptyItemDraft(category: EquipmentCategory = "adventuring-gear"): ItemDraft {
  return { name: "", category, description: "", weightGrams: 0, valueCp: 0, stackable: false, properties: [], bonuses: [] };
}

