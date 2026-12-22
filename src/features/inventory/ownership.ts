import type { InventoryCatalogOption, InventoryItemView } from "./types";

/** O que o jogador já tem de um item do catálogo. */
export interface OwnedSummary {
  /** Soma das quantidades de todas as instâncias desse item. */
  readonly total: number;
  /**
   * Instância que o domínio usa para somar a nova quantidade. Só existe se o item for empilhável
   * e a instância não estiver equipada nem com nome próprio: é a mesma regra do comando "add"
   * (`applyIntent` em `src/application/character/inventory-dispatcher.ts`).
   */
  readonly stackTarget?: InventoryItemView;
  readonly stackable: boolean;
}

/** `undefined` quando o jogador não tem o item. Compara por `equipmentRef.entityId`, como o domínio. */
export function ownershipOf(items: readonly InventoryItemView[], option: Pick<InventoryCatalogOption, "equipmentRef" | "stackable">): OwnedSummary | undefined {
  const sameItem = items.filter((entry) => entry.item.equipmentRef.entityId === option.equipmentRef.entityId);
  if (sameItem.length === 0) return undefined;
  const stackable = option.stackable === true;
  const stackTarget = stackable ? sameItem.find((entry) => entry.item.equippedState !== "equipped" && !entry.item.customName) : undefined;
  return {
    total: sameItem.reduce((sum, entry) => sum + entry.item.quantity, 0),
    ...(stackTarget ? { stackTarget } : {}),
    stackable,
  };
}

/** Selo "Já na mochila ×N" do seletor. */
export function ownedBadgeText(owned: OwnedSummary): string {
  return `Já na mochila ×${owned.total}`;
}

/**
 * Mensagem ao tocar num item do catálogo. Descreve o que o domínio realmente faz:
 * soma na pilha existente, cria outra entrada separada, ou, quando não tem nada, só confirma.
 */
export function addedMessage(name: string, quantity: number, owned: OwnedSummary | undefined): string {
  if (!owned) return `${quantity > 1 ? `${quantity}× ` : ""}${name} adicionado ao inventário.`;
  if (owned.stackTarget) return `${name} já estava na mochila: agora são ${owned.stackTarget.item.quantity + quantity}.`;
  const count = owned.total === 1 ? "1" : `${owned.total}×`;
  const amount = quantity > 1 ? ` com ${quantity} unidades` : "";
  const reason = owned.stackable
    ? "a que você tem está equipada ou com nome próprio"
    : "este item não empilha";
  return `Você já tem ${count} ${name}; adicionada outra cópia${amount} (${reason}).`;
}
