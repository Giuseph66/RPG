import type { EquipmentImpact } from "@domain/inventory/impact";
import type { InventoryItem } from "@domain/contracts/character";
import type { CoinDenomination, CopperPieces, Currency, Grams } from "@domain/contracts/primitives";
import type { EquipmentProperty } from "@domain/contracts/definitions/equipment";
import type { CommandId, DefinitionRef } from "@domain/contracts/ids";
import type { AppError, Result } from "@domain/contracts/errors";
import type { ItemDraft, ItemProposalStatus } from "@domain/campaign/items";

/** Dados resolvidos para uma instância. O componente não consulta o rule pack. */
export interface InventoryItemView {
  readonly item: InventoryItem;
  readonly name: string;
  readonly category?: string;
  readonly unitWeightGrams?: Grams | number;
  readonly unitValueCp?: CopperPieces | number;
  readonly properties?: readonly EquipmentProperty[];
  readonly description?: string;
  readonly consumable?: { readonly consumeOnUse: boolean; readonly effectDescription: string };
  /** Item com bônus (itens avulsos da campanha): pode ser equipado mesmo fora de arma, armadura e foco. */
  readonly canEquip?: boolean;
  /** Frase curta com o que o item concede quando equipado. */
  readonly bonusSummary?: string;
  /** Desativado pelo mestre: continua na lista, sem efeito, e não pode ser equipado nem consumido. */
  readonly inactive?: boolean;
}

export type InventoryIntent =
  | { readonly kind: "add"; readonly equipmentRef: DefinitionRef; readonly quantity: number }
  | { readonly kind: "set-quantity"; readonly itemId: InventoryItem["id"]; readonly quantity: number }
  | { readonly kind: "set-currency"; readonly denomination: CoinDenomination; readonly amount: number }
  | { readonly kind: "equip"; readonly itemId: InventoryItem["id"] }
  | { readonly kind: "unequip"; readonly itemId: InventoryItem["id"] }
  | { readonly kind: "remove"; readonly itemId: InventoryItem["id"]; readonly equipped: boolean }
  | { readonly kind: "consume"; readonly itemId: InventoryItem["id"]; readonly equipmentRef: DefinitionRef; readonly commandId?: CommandId };

export type InventoryStatus = "idle" | "loading" | "error";

/** Opção do catálogo para o seletor "Adicionar item"; resolvida pelo consumidor. */
export interface InventoryCatalogOption {
  readonly equipmentRef: DefinitionRef;
  readonly name: string;
  readonly category?: string;
  readonly unitWeightGrams?: Grams | number;
  readonly unitValueCp?: CopperPieces | number;
  /** Item avulso criado pela campanha (aprovado pelo mestre). */
  readonly custom?: boolean;
  /** Resumo do que o item faz, mostrado no seletor. */
  readonly summary?: string;
  /**
   * Empilhável no domínio: uma nova unidade soma na instância existente. Ausente = não empilha
   * (itens da campanha não estão no rule pack, então o domínio também não empilha).
   */
  readonly stackable?: boolean;
}

/** Sugestão de item enviada por este jogador, com a decisão do mestre. */
export interface InventoryItemProposalView {
  readonly id: string;
  readonly name: string;
  readonly status: ItemProposalStatus;
  readonly reviewNote?: string;
}

/**
 * Item que o jogador sugeriu e o mestre ainda não aprovou. Aparece na lista da ficha só para consulta:
 * não tem quantidade, não pesa, não dá bônus e não pode ser equipado até virar um item aprovado.
 */
export interface InventoryPendingItemView {
  readonly id: string;
  readonly name: string;
  readonly category?: string;
  /** O que o item faz (CA, dano, bônus), como o jogador descreveu. */
  readonly summary?: string;
  readonly description?: string;
}

/** Cadastro de item avulso a partir do seletor de itens. */
export interface InventoryCustomItems {
  /** `propose`: jogador sugere ao mestre. `create`: o mestre cadastra já aprovado. */
  readonly mode: "propose" | "create";
  readonly onSubmit: (draft: ItemDraft, note: string) => Promise<Result<unknown, AppError>>;
  readonly proposals?: readonly InventoryItemProposalView[];
  /** Quando preenchido, o botão fica indisponível e mostra o motivo (ex.: ficha sem campanha). */
  readonly disabledReason?: string;
}

/** Carga carregada comparada à capacidade do livro (cap. 7): 7,5 kg × Força. */
export interface InventoryCarrying {
  readonly unknownWeightCount?: number;
  readonly totalGrams: number;
  readonly capacityGrams: number;
  /** Variação "Sobrecarga" (p.178): acima de 2,5 kg × Força, deslocamento −3 m. */
  readonly encumberedGrams?: number;
  /** Acima de 5 kg × Força: −6 m e desvantagem em FOR/DES/CON. */
  readonly heavilyEncumberedGrams?: number;
  readonly strengthScore: number;
}

export interface InventoryProps {
  /** Entries are already resolved by the consumer and keep their source order. */
  readonly items: readonly InventoryItemView[];
  readonly currency: Currency;
  /** Derived effects are injected; the UI never recalculates rules. */
  readonly impact?: Partial<Pick<EquipmentImpact, "unknownWeightCount">> & Pick<EquipmentImpact, "armorClass" | "properties" | "weightGrams" | "encumbrance" | "explanations" | "equipped">;
  readonly status?: InventoryStatus;
  readonly error?: unknown;
  readonly onIntent?: (intent: InventoryIntent) => void;
  readonly title?: string;
  /** Só leitura: quantidades e moedas viram texto e as ações somem. */
  readonly readOnly?: boolean;
  /** Itens do catálogo que podem ser adicionados; sem ele, o botão "Adicionar item" some. */
  readonly catalog?: readonly InventoryCatalogOption[];
  readonly carrying?: InventoryCarrying;
  /** Cadastro de item avulso (sugestão ao mestre ou criação direta). */
  readonly customItems?: InventoryCustomItems;
  /** Sugestões deste jogador que aguardam o mestre, listadas à parte e fora dos totais. */
  readonly pendingItems?: readonly InventoryPendingItemView[];
}
