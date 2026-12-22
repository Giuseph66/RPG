import { describe, expect, it, vi } from "vitest";

import { fireEvent, keyDown, mount } from "@components/ui/testUtils";
import type { InventoryItem } from "@domain/contracts/character";
import { asGrams, type Currency } from "@domain/contracts/primitives";

import { Inventory } from "./Inventory";
import type { InventoryItemView } from "./types";

const currency: Currency = { cp: 12, sp: 3, ep: 0, gp: 7, pp: 0 };

function item(id: string, quantity: number, equippedState: InventoryItem["equippedState"] = "carried"): InventoryItemView {
  return {
    item: {
      id: id as InventoryItem["id"],
      equipmentRef: { rulesetId: "phb" as never, entityId: id as never },
      quantity,
      equippedState,
      notes: "",
    },
    name: id === "sword" ? "Espada longa" : "Corda de cânhamo",
    category: id === "sword" ? "weapon" : "adventuring-gear",
    unitWeightGrams: id === "sword" ? 1500 : 500,
    unitValueCp: id === "sword" ? 1500 : 100,
    properties: id === "sword" ? ["versatile"] : [],
  };
}

describe("Inventory", () => {
  it("só leitura: mostra itens e moedas sem nenhum controle", async () => {
    const { container, unmount } = await mount(<Inventory readOnly items={[item("sword", 2, "equipped")]} currency={currency} catalog={[]} onIntent={vi.fn()} />);
    expect(container.textContent).toContain("Espada longa");
    expect(container.textContent).toContain("Equipado");
    expect(container.querySelectorAll("button, input")).toHaveLength(0);
    await unmount();
  });

  it("rejects zero and fractional quantities while retaining an explicit error", async () => {
    const onIntent = vi.fn();
    const { container, unmount } = await mount(<Inventory items={[item("sword", 1)]} currency={currency} onIntent={onIntent} />);
    const quantity = container.querySelector('input[aria-label="Quantidade de Espada longa"]') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setValue?.call(quantity, "0");
    await fireEvent(quantity, new Event("input", { bubbles: true }));
    expect(onIntent).not.toHaveBeenCalled();
    expect(container.textContent).toContain("inteiro maior que zero");
    setValue?.call(quantity, "1.5");
    await fireEvent(quantity, new Event("input", { bubbles: true }));
    expect(onIntent).not.toHaveBeenCalled();
    await unmount();
  });

  it("deixa apagar o campo de quantidade e digitar de novo sem ficar preso ao valor anterior", async () => {
    const onIntent = vi.fn();
    const { container, unmount } = await mount(<Inventory items={[item("sword", 3)]} currency={currency} onIntent={onIntent} />);
    const quantity = container.querySelector('input[aria-label="Quantidade de Espada longa"]') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    await fireEvent(quantity, new FocusEvent("focusin", { bubbles: true }));
    setValue?.call(quantity, "");
    await fireEvent(quantity, new Event("input", { bubbles: true }));
    expect(quantity.value).toBe("");
    expect(onIntent).not.toHaveBeenCalled();
    setValue?.call(quantity, "5");
    await fireEvent(quantity, new Event("input", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledWith(expect.objectContaining({ kind: "set-quantity", quantity: 5 }));
    // Este teste não atualiza `items`: ao sair, o texto volta ao valor salvo (3), como esperado.
    await fireEvent(quantity, new FocusEvent("focusout", { bubbles: true }));
    expect(quantity.value).toBe("3");
    await unmount();
  });

  it("campo de moeda apagado vira 0 só ao sair, e o valor digitado é mantido", async () => {
    const onIntent = vi.fn();
    const { container, unmount } = await mount(<Inventory items={[]} currency={currency} onIntent={onIntent} />);
    const copper = container.querySelector('input[aria-label="Quantidade de moedas Cobre"]') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    await fireEvent(copper, new FocusEvent("focusin", { bubbles: true }));
    setValue?.call(copper, "");
    await fireEvent(copper, new Event("input", { bubbles: true }));
    expect(onIntent).not.toHaveBeenCalled();
    setValue?.call(copper, "10");
    await fireEvent(copper, new Event("input", { bubbles: true }));
    expect(onIntent).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "set-currency", denomination: "cp", amount: 10 }));
    // Sem o pai atualizar `currency`, o texto volta ao valor salvo (12) ao sair.
    await fireEvent(copper, new FocusEvent("focusout", { bubbles: true }));
    expect(copper.value).toBe("12");
    expect(onIntent).toHaveBeenCalledTimes(1);

    // Saindo com o campo vazio: vira 0 e o texto mostra 0.
    await fireEvent(copper, new FocusEvent("focusin", { bubbles: true }));
    setValue?.call(copper, "");
    await fireEvent(copper, new Event("input", { bubbles: true }));
    await fireEvent(copper, new FocusEvent("focusout", { bubbles: true }));
    expect(onIntent).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "set-currency", denomination: "cp", amount: 0 }));
    await unmount();
  });

  it("os botões + e − ajustam a quantidade e o − com 1 unidade remove o item", async () => {
    const onIntent = vi.fn();
    const { container, unmount } = await mount(<Inventory items={[item("sword", 3)]} currency={currency} onIntent={onIntent} />);
    const click = async (label: string) => fireEvent(container.querySelector(`button[aria-label="${label}"]`) as HTMLElement, new MouseEvent("click", { bubbles: true }));
    await click("Aumentar quantidade de Espada longa");
    expect(onIntent).toHaveBeenLastCalledWith({ kind: "set-quantity", itemId: "sword", quantity: 4 });
    await click("Diminuir quantidade de Espada longa");
    expect(onIntent).toHaveBeenLastCalledWith({ kind: "set-quantity", itemId: "sword", quantity: 2 });
    await unmount();
    const single = await mount(<Inventory items={[item("sword", 1)]} currency={currency} onIntent={onIntent} />);
    const minus = single.container.querySelector('button[aria-label="Diminuir quantidade de Espada longa (remove o item)"]') as HTMLElement;
    const callsBefore = onIntent.mock.calls.length;
    await fireEvent(minus, new MouseEvent("click", { bubbles: true }));
    // Remover pede confirmação: um clique sem querer não apaga nada.
    expect(onIntent).toHaveBeenCalledTimes(callsBefore);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Remover item");
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Espada longa");
    await fireEvent(Array.from(document.querySelectorAll('[role="dialog"] button')).find((button) => button.textContent === "Cancelar")!, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledTimes(callsBefore);
    await fireEvent(minus, new MouseEvent("click", { bubbles: true }));
    await fireEvent(Array.from(document.querySelectorAll('[role="dialog"] button')).find((button) => button.textContent === "Remover item")!, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).toHaveBeenLastCalledWith({ kind: "remove", itemId: "sword", equipped: false });
    await single.unmount();
  });

  it("emits equip and unequip intents and keeps the equipped indicator visible", async () => {
    const onIntent = vi.fn();
    const { container, unmount } = await mount(<Inventory items={[item("sword", 1)]} currency={currency} onIntent={onIntent} />);
    const equip = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Equipar")) as HTMLButtonElement;
    await fireEvent(equip, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledWith({ kind: "equip", itemId: "sword" });
    expect(equip.getAttribute("aria-pressed")).toBe("false");
    await unmount();
  });

  it("shows the effect of removing an equipped instance and includes that context in the intent", async () => {
    const onIntent = vi.fn();
    const { container, unmount } = await mount(<Inventory items={[item("sword", 1, "equipped")]} currency={currency} onIntent={onIntent} />);
    expect(container.textContent).toContain("Equipado");
    const remove = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Remover")) as HTMLButtonElement;
    await fireEvent(remove, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("efeitos deixam de valer na ficha");
    await fireEvent(Array.from(document.querySelectorAll('[role="dialog"] button')).find((button) => button.textContent === "Remover item")!, new MouseEvent("click", { bubbles: true }));
    expect(container.textContent).toContain("fará seus efeitos deixarem de contribuir");
    expect(onIntent).toHaveBeenCalledWith({ kind: "remove", itemId: "sword", equipped: true });
    await unmount();
  });

  it("shows Consumir only for eligible consumables and emits the dedicated intent", async () => {
    const onIntent = vi.fn();
    const potion = { ...item("potion", 2), consumable: { consumeOnUse: true, effectDescription: "recupera PV conforme a definição" } };
    const { container, unmount } = await mount(<Inventory items={[potion, item("sword", 1)]} currency={currency} onIntent={onIntent} />);
    const consume = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Consumir")) as HTMLButtonElement;
    expect(consume).toBeTruthy();
    await fireEvent(consume, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledWith({ kind: "consume", itemId: potion.item.id, equipmentRef: potion.item.equipmentRef });
    expect(container.textContent).toContain("recupera PV conforme a definição");
    expect(Array.from(container.querySelectorAll("button")).filter((button) => button.textContent?.includes("Consumir"))).toHaveLength(1);
    await unmount();
  });

  it("preserves source order and stable row ids", async () => {
    const { container, unmount } = await mount(<Inventory items={[item("sword", 1), item("rope", 2)]} currency={currency} />);
    const rows = Array.from(container.querySelectorAll("tbody tr"));
    expect(rows.map((row) => row.getAttribute("data-item-id"))).toEqual(["sword", "rope"]);
    expect(rows[0]?.textContent).toContain("Espada longa");
    expect(rows[1]?.textContent).toContain("Corda de cânhamo");
    await unmount();
  });

  it("renders injected CA, active properties, proficiency and explanations without deriving them", async () => {
    const { container, unmount } = await mount(<Inventory items={[item("sword", 1, "equipped")]} currency={currency} impact={{ armorClass: { value: 15, contributions: [{ sourceRef: { sourceId: "phb" as never, chapter: "teste" }, amount: 10, description: "base" }] }, properties: ["versatile"], weightGrams: asGrams(1500), encumbrance: undefined, explanations: [{ description: "Espada ativa concede o efeito." }], equipped: [{ item: item("sword", 1, "equipped").item, equipmentRef: { rulesetId: "phb" as never, entityId: "sword" as never }, category: "weapon", properties: ["versatile"], proficiency: { proficient: true, description: "Proficiência da ficha." } }] }} />);
    expect(container.textContent).toContain("15");
    expect(container.textContent).toContain("Versátil");
    expect(container.textContent).toContain("Proficiente");
    expect(container.textContent).toContain("Espada ativa concede o efeito.");
    await unmount();
  });

  it("keeps action controls keyboard reachable", async () => {
    const onIntent = vi.fn();
    const { container, unmount } = await mount(<Inventory items={[item("sword", 1)]} currency={currency} onIntent={onIntent} />);
    const button = Array.from(container.querySelectorAll("button")).find((candidate) => candidate.textContent?.includes("Equipar")) as HTMLButtonElement;
    button.focus();
    expect(document.activeElement).toBe(button);
    await keyDown(button, "Enter");
    expect(button.getAttribute("aria-disabled")).toBeNull();
    await unmount();
  });

  it("renders empty, loading and error states", async () => {
    const empty = await mount(<Inventory items={[]} currency={currency} />);
    expect(empty.container.textContent).toContain("Inventário vazio");
    await empty.unmount();
    const loading = await mount(<Inventory items={[]} currency={currency} status="loading" />);
    expect(loading.container.textContent).toContain("Carregando inventário");
    await loading.unmount();
    const error = await mount(<Inventory items={[]} currency={currency} status="error" error={new Error("Falha de gravação")} />);
    expect(error.container.textContent).toContain("Falha de gravação");
    await error.unmount();
  });

  it("mostra a carga contra a capacidade e destaca em vermelho quando excede", async () => {
    const { container, rerender, unmount } = await mount(<Inventory items={[item("sword", 1)]} currency={currency} carrying={{ totalGrams: 1500, capacityGrams: 105000, encumberedGrams: 35000, strengthScore: 14 }} />);
    expect(container.textContent).toContain("1,5 kg");
    expect(container.textContent).toContain("105 kg");
    expect(container.querySelector('[role="meter"]')?.getAttribute("aria-valuetext")).toBe("1,5 kg de 105 kg");
    expect(container.textContent).not.toContain("Acima da capacidade");
    await rerender(<Inventory items={[item("sword", 1)]} currency={currency} carrying={{ totalGrams: 132500, capacityGrams: 105000, strengthScore: 14 }} />);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Acima da capacidade em 27,5 kg");
    await rerender(<Inventory items={[item("sword", 1)]} currency={currency} carrying={{ totalGrams: 40000, capacityGrams: 105000, encumberedGrams: 35000, heavilyEncumberedGrams: 70000, strengthScore: 14 }} />);
    expect(container.textContent).toContain("Sobrecarga: deslocamento −3 m.");
    await rerender(<Inventory items={[item("sword", 1)]} currency={currency} carrying={{ totalGrams: 80000, capacityGrams: 105000, encumberedGrams: 35000, heavilyEncumberedGrams: 70000, strengthScore: 14 }} />);
    expect(container.textContent).toContain("Sobrecarga pesada");
    await unmount();
  });

  it("oferece cadastrar item avulso quando a busca não acha nada e leva o termo para o modal", async () => {
    const onIntent = vi.fn();
    const onSubmit = vi.fn(async () => ({ ok: true as const, value: undefined }));
    const catalog = [{ equipmentRef: { rulesetId: "phb" as never, entityId: "holy-symbol" as never }, name: "Símbolo sagrado", category: "focus" }];
    const customItems = { mode: "propose" as const, onSubmit, proposals: [{ id: "p1", name: "Amuleto do Corvo", status: "pending" as const }] };
    const { container, unmount } = await mount(<Inventory items={[]} currency={currency} onIntent={onIntent} catalog={catalog} customItems={customItems} />);
    [...container.querySelectorAll("button")].find((candidate) => candidate.textContent === "Adicionar item")!.click();
    await Promise.resolve();
    const search = document.querySelector('[role="dialog"] input[type="search"]') as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(search, "amuleto");
    await fireEvent(search, new Event("input", { bubbles: true }));
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("Esse item não existe no catálogo");
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("Minhas sugestões (1)");
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("Aguardando o mestre");
    const register = [...document.querySelectorAll('[role="dialog"] button')].find((candidate) => candidate.textContent === "Cadastrar item avulso") as HTMLButtonElement;
    await fireEvent(register, new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
    const dialogs = [...document.querySelectorAll('[role="dialog"]')];
    const form = dialogs[dialogs.length - 1] as HTMLElement;
    expect(form.textContent).toContain("apenas uma sugestão");
    expect((form.querySelector('input[maxlength="80"]') as HTMLInputElement).value).toBe("amuleto");
    await unmount();
  });

  it("lista as sugestões aguardando o mestre à parte: sem quantidade, peso, equipar e fora do total", async () => {
    const pendingItems = [{ id: "item-proposal__1", name: "Amuleto do Corvo", category: "adventuring-gear", summary: "+1 na CA", description: "Osso entalhado." }];
    const { container, unmount } = await mount(<Inventory items={[item("rope", 2)]} currency={currency} onIntent={vi.fn()} pendingItems={pendingItems} />);
    const section = container.querySelector('[aria-labelledby="inventory-pending-title"]') as HTMLElement;
    expect(section.textContent).toContain("Aguardando o mestre");
    expect(section.textContent).toContain("Amuleto do Corvo");
    expect(section.textContent).toContain("+1 na CA");
    expect(section.textContent).toContain("Ainda não contam no peso");
    expect(section.querySelectorAll("button, input")).toHaveLength(0);
    // Não entra na contagem do cabeçalho nem na tabela de itens.
    expect(container.querySelector(".heroStats, [class*=heroStats]")?.textContent).toContain("1 item");
    expect(container.querySelector("table")?.textContent).not.toContain("Amuleto do Corvo");
    await unmount();
  });

  it("mostra a lista de sugestões mesmo com o inventário vazio, e some quando não há nenhuma", async () => {
    const pendingItems = [{ id: "p", name: "Anel de Prata" }];
    const first = await mount(<Inventory items={[]} currency={currency} onIntent={vi.fn()} pendingItems={pendingItems} />);
    expect(first.container.textContent).toContain("Anel de Prata");
    await first.unmount();
    const second = await mount(<Inventory items={[]} currency={currency} onIntent={vi.fn()} />);
    expect(second.container.querySelector('[aria-labelledby="inventory-pending-title"]')).toBeNull();
    await second.unmount();
  });

  it("item desativado pelo mestre aparece como inativo: sem equipar nem consumir, mas removível", async () => {
    const inactive = { ...item("sword", 1, "equipped"), name: "Amuleto do Corvo", inactive: true, consumable: { consumeOnUse: true, effectDescription: "x" } };
    const { container, unmount } = await mount(<Inventory items={[inactive]} currency={currency} onIntent={vi.fn()} />);
    const row = container.querySelector("tbody tr")!;
    expect(row.textContent).toContain("Inativo");
    expect(row.textContent).toContain("não pesa nem dá bônus");
    expect(row.textContent).not.toContain("Equipado");
    const labels = [...row.querySelectorAll("button")].map((button) => button.textContent ?? "");
    expect(labels.some((label) => label.includes("Equipar") || label.includes("Desequipar") || label.includes("Consumir"))).toBe(false);
    expect(labels.some((label) => label.includes("Remover"))).toBe(true);
    await unmount();
  });

  it("deixa equipar item com bônus e mostra o resumo do que ele concede", async () => {
    const onIntent = vi.fn();
    const view = { ...item("rope", 1), name: "Amuleto do Corvo", category: "adventuring-gear", canEquip: true, bonusSummary: "Equipamento de aventura · +1 na CA" };
    const { container, unmount } = await mount(<Inventory items={[view]} currency={currency} onIntent={onIntent} />);
    expect(container.textContent).toContain("+1 na CA");
    const equip = [...container.querySelectorAll("button")].find((candidate) => candidate.textContent?.includes("Equipar"));
    expect(equip).toBeTruthy();
    await unmount();
  });

  it("adiciona itens do catálogo pelo modal de busca", async () => {
    const onIntent = vi.fn();
    const catalog = [
      { equipmentRef: { rulesetId: "phb" as never, entityId: "hempen-rope" as never }, name: "Corda de cânhamo", category: "adventuring-gear", unitWeightGrams: 5000 },
      { equipmentRef: { rulesetId: "phb" as never, entityId: "longsword" as never }, name: "Espada longa", category: "weapon", unitWeightGrams: 1500 },
    ];
    const { container, unmount } = await mount(<Inventory items={[]} currency={currency} onIntent={onIntent} catalog={catalog} />);
    const open = [...container.querySelectorAll("button")].find((button) => button.textContent === "Adicionar item") as HTMLElement;
    open.click();
    await Promise.resolve();
    const search = document.querySelector('[role="dialog"] input[type="search"]') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setValue?.call(search, "espada");
    await fireEvent(search, new Event("input", { bubbles: true }));
    const options = [...document.querySelectorAll('[role="dialog"] li button')];
    expect(options).toHaveLength(1);
    (options[0] as HTMLElement).click();
    await Promise.resolve();
    expect(onIntent).toHaveBeenCalledWith({ kind: "add", equipmentRef: catalog[1]!.equipmentRef, quantity: 1 });
    // Ao adicionar, o modal fecha e a próxima adição começa com a busca limpa.
    await Promise.resolve();
    open.click();
    await Promise.resolve();
    const reopened = document.querySelector('[role="dialog"] input[type="search"]') as HTMLInputElement;
    expect(reopened.value).toBe("");
    await unmount();
  });

  it("busca tolerante no modal: sem acento, maiúsculas, plural ou ordem das palavras", async () => {
    const catalog = [
      { equipmentRef: { rulesetId: "phb" as never, entityId: "rations" as never }, name: "Rações de viagem (1 dia)", category: "consumable" },
      { equipmentRef: { rulesetId: "phb" as never, entityId: "hempen-rope" as never }, name: "Corda de cânhamo", category: "adventuring-gear" },
      { equipmentRef: { rulesetId: "phb" as never, entityId: "leather" as never }, name: "Armadura de couro", category: "armor" },
    ];
    const { container, unmount } = await mount(<Inventory items={[]} currency={currency} onIntent={vi.fn()} catalog={catalog} />);
    const open = [...container.querySelectorAll("button")].find((button) => button.textContent === "Adicionar item") as HTMLElement;
    open.click();
    await Promise.resolve();
    const search = document.querySelector('[role="dialog"] input[type="search"]') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    const namesFor = async (text: string) => {
      setValue?.call(search, text);
      await fireEvent(search, new Event("input", { bubbles: true }));
      return [...document.querySelectorAll('[role="dialog"] li button')].map((button) => button.querySelector("span")?.textContent?.trim() ?? "");
    };
    expect(await namesFor("racao")).toEqual(["Rações de viagem (1 dia)"]);
    expect(await namesFor("RAÇÃO")).toEqual(["Rações de viagem (1 dia)"]);
    expect(await namesFor("racoes")).toEqual(["Rações de viagem (1 dia)"]);
    expect(await namesFor("de couro armadura")).toEqual(["Armadura de couro"]);
    expect(await namesFor("corda canhamo")).toEqual(["Corda de cânhamo"]);
    expect(await namesFor("amuleto")).toEqual([]);
    await unmount();
  });

  it("mostra o selo 'Já na mochila' e avisa o que acontece ao adicionar um item já possuído", async () => {
    const onIntent = vi.fn();
    const catalog = [
      { equipmentRef: { rulesetId: "phb" as never, entityId: "rations" as never }, name: "Rações de viagem (1 dia)", category: "consumable", stackable: true },
      { equipmentRef: { rulesetId: "phb" as never, entityId: "hempen-rope" as never }, name: "Corda de cânhamo", category: "adventuring-gear", stackable: false },
    ];
    const items = [
      { ...item("rations", 2), name: "Rações de viagem (1 dia)", category: "consumable" },
      item("hempen-rope", 1),
    ];
    const { container, unmount } = await mount(<Inventory items={items} currency={currency} onIntent={onIntent} catalog={catalog} />);
    const open = [...container.querySelectorAll("button")].find((button) => button.textContent === "Adicionar item") as HTMLElement;
    open.click();
    await Promise.resolve();
    const search = document.querySelector('[role="dialog"] input[type="search"]') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setValue?.call(search, "racao");
    await fireEvent(search, new Event("input", { bubbles: true }));
    const rationOption = document.querySelector('[role="dialog"] li button') as HTMLElement;
    expect(rationOption.textContent).toContain("Já na mochila ×2");
    rationOption.click();
    await Promise.resolve();
    expect(onIntent).toHaveBeenLastCalledWith({ kind: "add", equipmentRef: catalog[0]!.equipmentRef, quantity: 1 });
    expect(container.textContent).toContain("Rações de viagem (1 dia) já estava na mochila: agora são 3.");

    open.click();
    await Promise.resolve();
    const again = document.querySelector('[role="dialog"] input[type="search"]') as HTMLInputElement;
    setValue?.call(again, "corda");
    await fireEvent(again, new Event("input", { bubbles: true }));
    const ropeOption = document.querySelector('[role="dialog"] li button') as HTMLElement;
    expect(ropeOption.textContent).toContain("Já na mochila ×1");
    ropeOption.click();
    await Promise.resolve();
    expect(onIntent).toHaveBeenLastCalledWith({ kind: "add", equipmentRef: catalog[1]!.equipmentRef, quantity: 1 });
    expect(container.textContent).toContain("Você já tem 1 Corda de cânhamo; adicionada outra cópia (este item não empilha).");
    await unmount();
  });
});
