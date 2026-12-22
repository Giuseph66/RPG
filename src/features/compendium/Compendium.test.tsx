import { describe, expect, it, vi } from "vitest";

import { fireEvent, keyDown, mount } from "@components/ui/testUtils";
import { asEntityId, asPackVersion, asRulesetId } from "@domain/contracts";
import { buildCompendiumIndex, favoriteKey } from "@application/compendium";
import type { CompendiumCatalogItem } from "@application/compendium";

import { Compendium } from "./index";

const ruleset = { id: asRulesetId("local-pack"), version: asPackVersion("1.0.0") };
const item: CompendiumCatalogItem = { entityType: "spell", ruleset, summary: "Resumo", definition: { id: asEntityId("cura"), name: "Cura", tags: ["cura"], sourceRefs: [{ sourceId: ruleset.id, chapter: "Magia", printedPage: 12 }] } as never };
const entries = buildCompendiumIndex([item]);

describe("Compendium", () => {
  it("keeps Regras without a dedicated Criaturas section", async () => {
    const { container, unmount } = await mount(<Compendium entries={[]} filters={{ query: "" }} categories={[]} />);
    expect(container.querySelector('[aria-label="Seções do compêndio"]')).toBeNull();
    await unmount();
  });

  it("keeps the initial view focused without rendering result rows", async () => {
    const { container, unmount } = await mount(<Compendium entries={entries} filters={{ query: "" }} categories={[]} />);
    expect(container.querySelector('[aria-labelledby="compendium-results-title"]')).toBeNull();
    expect(container.textContent).toContain("Escolha uma categoria ou busque por nome, categoria ou tag.");
    expect(container.textContent).not.toContain("Cura");
    await unmount();
  });

  it("collapses and expands category tiles with an accessible control", async () => {
    const { container, unmount } = await mount(<Compendium entries={[]} filters={{ query: "" }} categories={[{ id: "spell", label: "Magia", status: "available" }]} />);
    const toggle = container.querySelector('button[aria-controls="compendium-category-grid"]') as HTMLButtonElement;
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector("#compendium-category-grid")).not.toBeNull();
    await fireEvent(toggle, new MouseEvent("click", { bubbles: true }));
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(container.querySelector("#compendium-category-grid")).toBeNull();
    expect(container.querySelector('[aria-label="Como consultar"]')).toBeNull();
    expect(toggle.getAttribute("aria-label")).toBe("Expandir categorias");
    await unmount();
  });

  it("keeps search filters through selection and exposes source detail", async () => {
    const onFiltersChange = vi.fn();
    const onSelect = vi.fn();
    const { container, unmount } = await mount(<Compendium entries={entries} filters={{ query: "cura" }} categories={[{ id: "spell", label: "Magia", status: "available" }]} onFiltersChange={onFiltersChange} onSelect={onSelect} />);
    const result = container.querySelector('[aria-labelledby="compendium-results-title"] li button') as HTMLButtonElement;
    await fireEvent(result, new MouseEvent("click", { bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith(entries[0]);
    expect(container.textContent).toContain("1 encontrado");
    await unmount();
  });

  it("clears an active category when pressed again", async () => {
    const onFiltersChange = vi.fn();
    const { container, unmount } = await mount(<Compendium entries={[]} filters={{ query: "", category: "spell" }} categories={[{ id: "spell", label: "Magia", status: "available" }]} onFiltersChange={onFiltersChange} />);
    const category = container.querySelector('#compendium-category-grid button[aria-pressed="true"]') as HTMLButtonElement;
    await fireEvent(category, new MouseEvent("click", { bubbles: true }));
    expect(onFiltersChange).toHaveBeenLastCalledWith({ query: "", category: undefined });
    await unmount();
  });

  it("renders pending category, offline warning and orphan favorite", async () => {
    const orphan = { ref: { rulesetId: ruleset.id, rulesetVersion: ruleset.version, entityType: "spell" as const, entityId: "missing" }, key: favoriteKey({ rulesetId: ruleset.id, rulesetVersion: ruleset.version, entityType: "spell", entityId: "missing" }), exists: false };
    const { container, unmount } = await mount(<Compendium entries={[]} filters={{ query: "" }} offline={false} categories={[{ id: "rules", label: "Regras", status: "pending" }]} favorites={[orphan]} />);
    expect(container.textContent).toContain("Conhecimento offline indisponível");
    expect(container.textContent).toContain("Pendente");
    expect(container.textContent).toContain("Favoritos órfãos");
    await unmount();
  });

  it("opens selected result in an accessible dialog with source", async () => {
    const { container, unmount } = await mount(<Compendium entries={entries} filters={{ query: "cura" }} />);
    const result = container.querySelector('[aria-labelledby="compendium-results-title"] li button') as HTMLButtonElement;
    await fireEvent(result, new MouseEvent("click", { bubbles: true }));
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Magia, p. 12");
    await unmount();
  });

  it("keeps modal header favorite control keyboard reachable", async () => {
    const onToggleFavorite = vi.fn();
    const { container, unmount } = await mount(<Compendium entries={entries} filters={{ query: "cura" }} onToggleFavorite={onToggleFavorite} />);
    const result = container.querySelector('[aria-labelledby="compendium-results-title"] li button') as HTMLButtonElement;
    await fireEvent(result, new MouseEvent("click", { bubbles: true }));
    const button = container.querySelector('[aria-label="Favoritar"]') as HTMLButtonElement;
    button.focus();
    await keyDown(button, "Enter");
    await fireEvent(button, new MouseEvent("click", { bubbles: true }));
    expect(onToggleFavorite).toHaveBeenCalled();
    await unmount();
  });

  it("separa itens da jornada dos do livro em Equipamentos, como criaturas do livro e adicionais", async () => {
    const book: CompendiumCatalogItem = { entityType: "equipment", ruleset, summary: "Corda", definition: { id: asEntityId("rope"), name: "Corda de cânhamo", tags: ["equipment"], sourceRefs: [{ sourceId: ruleset.id, chapter: "Equipamento", printedPage: 1 }] } };
    const journey: CompendiumCatalogItem = { entityType: "equipment", ruleset, origin: "campaign", summary: "Equipamento de aventura · +1 na CA", definition: { id: asEntityId("custom.item-a"), name: "Amuleto do Corvo", tags: ["campaign-item", "equipment"], sourceRefs: [{ sourceId: ruleset.id, chapter: "Item da campanha" }] } };
    const mixed = buildCompendiumIndex([book, journey]);
    const { container, unmount } = await mount(<Compendium entries={mixed} filters={{ query: "", category: "equipment" }} categories={[{ id: "equipment", label: "Equipamentos", status: "available" }]} />);
    const groups = [...container.querySelectorAll("section[aria-labelledby]")].map((group) => group.querySelector("h3")?.textContent ?? "");
    expect(groups.some((text) => text.startsWith("Do livro"))).toBe(true);
    expect(groups.some((text) => text.startsWith("Da jornada"))).toBe(true);
    const fromJourney = container.querySelector('[aria-labelledby="compendium-campaign-items"]')!;
    expect(fromJourney.textContent).toContain("Amuleto do Corvo");
    expect(fromJourney.textContent).not.toContain("Corda de cânhamo");
    expect(container.querySelector('[aria-labelledby="compendium-rules-group"]')!.textContent).toContain("Corda de cânhamo");
    // Sem item da jornada nada muda: lista simples, sem grupos.
    await unmount();
    const plain = await mount(<Compendium entries={buildCompendiumIndex([book])} filters={{ query: "", category: "equipment" }} categories={[{ id: "equipment", label: "Equipamentos", status: "available" }]} />);
    expect(plain.container.querySelector('[aria-labelledby="compendium-campaign-items"]')).toBeNull();
    await plain.unmount();
  });

  it("numa busca geral o item da jornada aparece no grupo próprio e o detalhe o identifica", async () => {
    const journey: CompendiumCatalogItem = { entityType: "equipment", ruleset, origin: "campaign", summary: "Arma · +1 no dano", definition: { id: asEntityId("custom.item-b"), name: "Lâmina do Corvo", tags: ["campaign-item"], sourceRefs: [{ sourceId: ruleset.id, chapter: "Item da campanha" }] } };
    const onSelect = vi.fn();
    const index = buildCompendiumIndex([journey]);
    const { container, unmount } = await mount(<Compendium entries={index} filters={{ query: "lâmina" }} categories={[]} onSelect={onSelect} />);
    const group = container.querySelector('[aria-labelledby="compendium-campaign-items"]')!;
    expect(group.querySelector("h3")?.textContent).toContain("Itens da jornada");
    await fireEvent(group.querySelector("li button") as HTMLButtonElement, new MouseEvent("click", { bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith(index[0]);
    await unmount();
  });
});

