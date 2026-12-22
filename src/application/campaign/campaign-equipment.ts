/**
 * Equipamentos criados pela campanha, vistos pelo motor de regras como parte do catálogo.
 *
 * `pack.equipment` é consultado por ID em toda parte (derivação da ficha, peso, inventário, PDF,
 * chat). Em vez de espalhar um segundo lookup, o pack ativo ganha um mapa de equipamento que
 * também responde pelos itens da campanha em `get` e `has`. A enumeração (`values`, `keys`,
 * iteração) continua só com o livro: itens de uma campanha não aparecem na criação de personagem
 * nem no compêndio, e entram no seletor de itens apenas pela campanha do personagem.
 */

import { type RulePack } from "@domain/contracts/definitions/rulepack";
import { type EquipmentDefinition } from "@domain/contracts/definitions/equipment";
import { type EntityId } from "@domain/contracts/ids";

class CampaignEquipmentMap extends Map<EntityId, EquipmentDefinition> {
  private extra: ReadonlyMap<EntityId, EquipmentDefinition> = new Map();

  constructor(book: ReadonlyMap<EntityId, EquipmentDefinition>) {
    super(book);
  }

  setExtra(extra: ReadonlyMap<EntityId, EquipmentDefinition>): void {
    this.extra = extra;
  }

  override get(key: EntityId): EquipmentDefinition | undefined {
    return super.get(key) ?? this.extra.get(key);
  }

  override has(key: EntityId): boolean {
    return super.has(key) || this.extra.has(key);
  }
}

export interface CampaignEquipmentRegistry {
  /** Pack para usar no lugar do pack do livro: mesmo conteúdo, com os itens da campanha resolvíveis. */
  readonly pack: RulePack;
  /** Troca o conjunto de itens da campanha. Devolve `true` se algo mudou (para quem precisa reler fichas). */
  replace(definitions: readonly EquipmentDefinition[]): boolean;
  readonly size: number;
}

function sameDefinitions(left: ReadonlyMap<EntityId, EquipmentDefinition>, right: ReadonlyMap<EntityId, EquipmentDefinition>): boolean {
  if (left.size !== right.size) return false;
  for (const [id, definition] of left) {
    const other = right.get(id);
    if (!other || JSON.stringify(other) !== JSON.stringify(definition)) return false;
  }
  return true;
}

export function createCampaignEquipmentRegistry(base: RulePack): CampaignEquipmentRegistry {
  const equipment = new CampaignEquipmentMap(base.equipment);
  let current: ReadonlyMap<EntityId, EquipmentDefinition> = new Map();
  return {
    pack: { ...base, equipment },
    replace(definitions) {
      const next = new Map(definitions.map((definition) => [definition.id, definition] as const));
      if (sameDefinitions(current, next)) return false;
      current = next;
      equipment.setExtra(next);
      return true;
    },
    get size() {
      return current.size;
    },
  };
}
