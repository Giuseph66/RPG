import type { EquipmentCategory, EquipmentProperty } from "@domain/contracts/definitions/equipment";
import type { Ability, DamageType } from "@domain/contracts/primitives";
import type { ItemBonus, ItemBonusKind, ItemDraft } from "@domain/campaign/items";
import { ABILITY_LABELS, SKILL_LABELS } from "@features/character/creation/mapping";

export { ABILITY_LABELS, SKILL_LABELS };

export const CATEGORY_LABELS: Readonly<Record<EquipmentCategory, string>> = {
  weapon: "Arma",
  armor: "Armadura",
  tool: "Ferramenta",
  "adventuring-gear": "Equipamento de aventura",
  consumable: "Consumível",
  mount: "Montaria",
  vehicle: "Veículo",
  "trade-good": "Mercadoria",
  container: "Recipiente",
  focus: "Foco",
};

export const PROPERTY_LABELS: Readonly<Record<EquipmentProperty, string>> = {
  light: "Leve",
  heavy: "Pesada",
  finesse: "Acuidade",
  reach: "Alcance",
  thrown: "Arremesso",
  "two-handed": "Duas mãos",
  versatile: "Versátil",
  ammunition: "Munição",
  loading: "Recarga",
  special: "Especial",
};

export const DAMAGE_TYPE_LABELS: Readonly<Record<DamageType, string>> = {
  acid: "Ácido",
  bludgeoning: "Contundente",
  cold: "Frio",
  fire: "Fogo",
  force: "Energia",
  lightning: "Elétrico",
  necrotic: "Necrótico",
  piercing: "Perfurante",
  poison: "Veneno",
  psychic: "Psíquico",
  radiant: "Radiante",
  slashing: "Cortante",
  thunder: "Trovejante",
};

export const BONUS_KIND_LABELS: Readonly<Record<ItemBonusKind, string>> = {
  "armor-class": "Classe de Armadura (CA)",
  "ability-score": "Valor de atributo",
  "saving-throw": "Teste de resistência",
  skill: "Perícia",
  "attack-roll": "Jogada de ataque",
  "damage-roll": "Dano das armas",
  initiative: "Iniciativa",
  speed: "Deslocamento",
  "hit-points-max": "Vida extra (PV máximos)",
  "skill-proficiency": "Proficiência em perícia",
  "saving-throw-proficiency": "Proficiência em resistência",
  resistance: "Resistência a dano",
};

export const ARMOR_CATEGORY_LABELS = { light: "Leve", medium: "Média", heavy: "Pesada", shield: "Escudo" } as const;
export const TOOL_CATEGORY_LABELS = { artisan: "Ofício", "gaming-set": "Jogo", "musical-instrument": "Instrumento musical", other: "Outra" } as const;

/** Faces de dado oferecidas ao descrever o dano de uma arma. */
export const WEAPON_DICE_FACES = [4, 6, 8, 10, 12] as const;

export type BonusDraft = ItemBonus;

export function describeBonus(bonus: ItemBonus): string {
  const signed = (amount: number) => `${amount >= 0 ? "+" : "−"}${Math.abs(amount)}`;
  switch (bonus.kind) {
    case "armor-class": return `${signed(bonus.amount)} na CA`;
    case "ability-score": return `${signed(bonus.amount)} em ${ABILITY_LABELS[bonus.ability]}`;
    case "saving-throw": return `${signed(bonus.amount)} em resistência de ${ABILITY_LABELS[bonus.ability]}`;
    case "skill": return `${signed(bonus.amount)} em ${SKILL_LABELS[bonus.skill]}`;
    case "attack-roll": return `${signed(bonus.amount)} nos ataques`;
    case "damage-roll": return `${signed(bonus.amount)} no dano das armas`;
    case "initiative": return `${signed(bonus.amount)} na iniciativa`;
    case "speed": return `${bonus.meters >= 0 ? "+" : "−"}${Math.abs(bonus.meters).toString().replace(".", ",")} m de deslocamento`;
    case "hit-points-max": return `${signed(bonus.amount)} PV máximos`;
    case "skill-proficiency": return `Proficiência em ${SKILL_LABELS[bonus.skill]}`;
    case "saving-throw-proficiency": return `Proficiência em resistência de ${ABILITY_LABELS[bonus.ability]}`;
    case "resistance": return `Resistência a dano ${DAMAGE_TYPE_LABELS[bonus.damageType].toLowerCase()}`;
  }
}

/** O que o item faz (CA, dano, bônus), sem a categoria; vazio quando é só um objeto comum. */
export function describeEffects(draft: ItemDraft): string {
  const parts: string[] = [];
  if (draft.armor) parts.push(`CA ${draft.armor.baseArmorClass}`);
  if (draft.weapon) parts.push(draft.weapon.damageParts.map((part) => `${part.expression.quantity}d${part.expression.faces} ${DAMAGE_TYPE_LABELS[part.damageType].toLowerCase()}`).join(" + "));
  if (draft.bonuses.length) parts.push(draft.bonuses.map(describeBonus).join(", "));
  return parts.join(" · ");
}

/** Categoria e efeitos numa frase curta, para listas e cartões do mestre. */
export function describeDraft(draft: ItemDraft): string {
  return [CATEGORY_LABELS[draft.category], describeEffects(draft)].filter(Boolean).join(" · ");
}

export function formatKilograms(grams: number): string {
  return `${(grams / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} kg`;
}

export function formatCopper(cp: number): string {
  if (cp >= 100 && cp % 100 === 0) return `${(cp / 100).toLocaleString("pt-BR")} po`;
  if (cp >= 10 && cp % 10 === 0) return `${(cp / 10).toLocaleString("pt-BR")} pp`;
  return `${cp.toLocaleString("pt-BR")} pc`;
}

export const ABILITY_ORDER: readonly Ability[] = ["str", "dex", "con", "int", "wis", "cha"];
