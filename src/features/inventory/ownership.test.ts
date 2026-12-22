import { describe, expect, it } from "vitest";

import type { InventoryItem } from "@domain/contracts/character";

import { addedMessage, ownedBadgeText, ownershipOf } from "./ownership";
import type { InventoryItemView } from "./types";

function view(entityId: string, quantity: number, patch: { readonly equippedState?: InventoryItem["equippedState"]; readonly customName?: string } = {}): InventoryItemView {
  return {
    item: {
      id: `${entityId}-${quantity}-${Math.random()}` as InventoryItem["id"],
      equipmentRef: { rulesetId: "phb" as never, entityId: entityId as never },
      quantity,
      equippedState: patch.equippedState ?? "carried",
      notes: "",
      ...(patch.customName ? { customName: patch.customName } : {}),
    },
    name: entityId,
  };
}

const rations = { equipmentRef: { rulesetId: "phb" as never, entityId: "rations" as never }, name: "Rações de viagem (1 dia)", stackable: true };
const rope = { equipmentRef: { rulesetId: "phb" as never, entityId: "hempen-rope" as never }, name: "Corda de cânhamo" };

describe("ownershipOf", () => {
  it("não acha nada quando o item não está na mochila", () => {
    expect(ownershipOf([view("hempen-rope", 1)], rations)).toBeUndefined();
  });

  it("soma a quantidade de todas as instâncias para o selo", () => {
    const owned = ownershipOf([view("hempen-rope", 1), view("hempen-rope", 1)], rope);
    expect(owned?.total).toBe(2);
    expect(ownedBadgeText(owned!)).toBe("Já na mochila ×2");
  });

  it("empilhável sem nada equipado ou renomeado: a instância existente é o alvo da soma", () => {
    const owned = ownershipOf([view("rations", 2)], rations);
    expect(owned?.stackTarget?.item.quantity).toBe(2);
  });

  it("empilhável, mas a única cópia está equipada ou com nome próprio: não há alvo", () => {
    expect(ownershipOf([view("rations", 2, { equippedState: "equipped" })], rations)?.stackTarget).toBeUndefined();
    expect(ownershipOf([view("rations", 2, { customName: "Meu lanche" })], rations)?.stackTarget).toBeUndefined();
  });

  it("não empilhável nunca tem alvo, mesmo sem nada equipado", () => {
    expect(ownershipOf([view("hempen-rope", 1)], rope)?.stackTarget).toBeUndefined();
  });

  it("usa a primeira instância elegível, como o domínio", () => {
    const items = [view("rations", 1, { equippedState: "equipped" }), view("rations", 4), view("rations", 9)];
    expect(ownershipOf(items, rations)?.stackTarget?.item.quantity).toBe(4);
  });
});

describe("addedMessage", () => {
  it("sem nada na mochila: confirmação comum", () => {
    expect(addedMessage("Espada longa", 1, undefined)).toBe("Espada longa adicionado ao inventário.");
    expect(addedMessage("Flechas (20)", 3, undefined)).toBe("3× Flechas (20) adicionado ao inventário.");
  });

  it("empilhável: diz que já estava na mochila e a quantidade final", () => {
    const owned = ownershipOf([view("rations", 2)], rations);
    expect(addedMessage("Rações de viagem (1 dia)", 1, owned)).toBe("Rações de viagem (1 dia) já estava na mochila: agora são 3.");
  });

  it("não empilhável: avisa que é outra cópia e que não empilha", () => {
    const owned = ownershipOf([view("hempen-rope", 1)], rope);
    expect(addedMessage("Corda de cânhamo", 1, owned)).toBe("Você já tem 1 Corda de cânhamo; adicionada outra cópia (este item não empilha).");
    const two = ownershipOf([view("hempen-rope", 1), view("hempen-rope", 1)], rope);
    expect(addedMessage("Corda de cânhamo", 3, two)).toBe("Você já tem 2× Corda de cânhamo; adicionada outra cópia com 3 unidades (este item não empilha).");
  });

  it("empilhável com a cópia equipada: diz que vai como item separado", () => {
    const owned = ownershipOf([view("rations", 2, { equippedState: "equipped" })], rations);
    expect(addedMessage("Rações de viagem (1 dia)", 1, owned)).toBe("Você já tem 2× Rações de viagem (1 dia); adicionada outra cópia (a que você tem está equipada ou com nome próprio).");
  });
});
