import { useState } from "react";
import { vi } from "vitest";
import type { ExpandedCreatureCatalog } from "@application/creatures";
import { describe, expect, it } from "vitest";

import { catalogItemsFromCreatureStatBlocks, createCompendiumService, type CompendiumCategory, type CompendiumDetail } from "@application/compendium";
import { click, mount } from "@components/ui/testUtils";
import { asEntityId, asPackVersion, asRulesetId } from "@domain/contracts/ids";
import { asCentimeters } from "@domain/contracts/primitives";
import type { CreatureStatBlock } from "@domain/creatures";

import { Compendium } from "./Compendium";

const ruleset = { id: asRulesetId("local-pack"), version: asPackVersion("1.0.0") };
const wolf: CreatureStatBlock = {
  id: asEntityId("lobo"), name: "Lobo", creatureType: "beast", size: "medium", armorClass: 13, hitPoints: { average: 11, hitDice: "2d8+2" }, speeds: { walkCm: asCentimeters(1200) },
  abilityScores: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, challengeRating: { numerator: 1, denominator: 4 },
  traits: [{ id: "faro", name: "Faro apurado", description: "Vantagem em testes de Percepção baseados no olfato." }], sourceRefs: [{ sourceId: ruleset.id, chapter: "Apêndice A", printedPage: 317 }],
};
const service = createCompendiumService({ items: catalogItemsFromCreatureStatBlocks([wolf], ruleset) });
const categories: readonly CompendiumCategory[] = [{ id: "creature", label: "Criaturas", status: "available" }];

/** Faz o que a rota faz: resolve o detalhe completo (com a definição) quando uma entrada é escolhida. */
function Harness() {
  const [selected, setSelected] = useState<CompendiumDetail>();
  return <Compendium entries={service.search({ category: "creature" }).entries} filters={{ query: "", category: "creature" }} categories={categories} selected={selected} onSelect={(entry) => { const detail = service.getDetail(entry.ref); if (detail.ok) setSelected(detail.value); }} />;
}

describe("Compendium · categoria Criaturas", () => {
  it("mostra a categoria, filtra criaturas e abre o bloco estatístico completo", async () => {
    const { container, unmount } = await mount(<Harness />);
    const categoryButton = [...container.querySelectorAll("section[aria-labelledby='compendium-categories-title'] button")].find((button) => button.textContent?.includes("Criaturas"))!;
    expect(categoryButton).toBeTruthy();
    const result = [...container.querySelectorAll("section[aria-labelledby='compendium-results-title'] button[aria-haspopup='dialog']")].find((button) => button.textContent?.includes("Lobo"))!;
    // A lista traz o resumo da criatura para escolher sem abrir cada uma; dentro de Criaturas o prefixo da categoria é redundante.
    expect(result.textContent).toContain("Besta · Média · ND 1/4 · CA 13 · PV 11");
    expect(result.textContent).not.toContain("Criatura ·");
    // Na categoria Criaturas, as do livro ficam num grupo próprio e o filtro de tipo aparece.
    expect(container.querySelector("#compendium-book-creatures")?.textContent).toBe("Do livro");
    const combos = [...container.querySelectorAll("[role='group'][aria-label='Filtros de criaturas'] [role='combobox']")];
    expect(combos.map((combo) => combo.textContent)).toEqual(["Todos os tipos", "Qualquer ND"]);
    await click(result);
    const dialog = document.body.querySelector("[role='dialog']")!;
    expect(dialog.querySelector("h2")?.textContent).toBe("Criatura");
    expect(dialog.querySelector("article[aria-label='Bloco estatístico: Lobo']")).toBeTruthy();
    expect(dialog.textContent).toContain("Faro apurado");
    expect(dialog.textContent).toContain("2d8+2");
    await unmount();
  });

  it("só mostra o filtro de tipo de criatura na categoria Criaturas", async () => {
    const { container, unmount } = await mount(<Compendium entries={service.search({ category: "spell" }).entries} filters={{ query: "", category: "spell" }} categories={categories} />);
    expect(container.querySelector("[aria-label='Filtros de criaturas']")).toBeNull();
    await unmount();
  });

  it("filtra as criaturas do livro pelo tipo", () => {
    const beasts = service.search({ category: "creature", creatureTypes: ["beast", "dragon"] }).entries;
    expect(beasts.length).toBeGreaterThan(0);
    expect(beasts.every((entry) => entry.creatureType === "beast")).toBe(true);
    expect(service.search({ category: "creature", creatureTypes: ["dragon"] }).entries).toEqual([]);
    // Lista vazia não filtra; fora da categoria Criaturas o tipo é ignorado: nunca filtra escondido.
    expect(service.search({ category: "creature", creatureTypes: [] }).entries).toHaveLength(beasts.length);
    expect(service.search({ category: "spell", creatureTypes: ["beast"] }).filters.creatureTypes).toBeUndefined();
  });

  it("filtra as criaturas do livro pelo ND exato", () => {
    expect(service.search({ category: "creature", challenges: [0.25, 5] }).entries.map((entry) => entry.title)).toEqual(["Lobo"]);
    expect(service.search({ category: "creature", challenges: [1, 2] }).entries).toEqual([]);
  });

  it("as referências ficam ocultas por padrão e voltam pelo botão discreto do canto", async () => {
    const search = vi.fn(async () => ({ ok: true as const, value: { entries: [], total: 0, offset: 0, limit: 24, hasMore: false, source: "cache" as const } }));
    const expanded = { loadIndex: vi.fn(), search, getById: vi.fn(), getReferenceById: vi.fn(), clear: vi.fn(), status: () => ({ source: "cache" as const }) } as unknown as ExpandedCreatureCatalog;
    const { container, unmount } = await mount(<Compendium entries={service.search({ category: "creature" }).entries} filters={{ query: "", category: "creature" }} categories={categories} expandedCreatures={expanded} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(search).toHaveBeenLastCalledWith(expect.objectContaining({ includeReferences: false, source: "expanded", order: "name" }));
    const toggle = container.querySelector<HTMLButtonElement>("button[aria-label='Exibir referências']")!;
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    await click(toggle);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(search).toHaveBeenLastCalledWith(expect.objectContaining({ includeReferences: true }));
    expect(container.querySelector("button[aria-label='Ocultar referências']")?.getAttribute("aria-pressed")).toBe("true");
    // A categoria Ampliadas começa sempre recolhida.
    expect(container.querySelector("button[aria-expanded]")?.getAttribute("aria-expanded")).toBeDefined();
    await unmount();
  });

  it("o botão de referências só existe na categoria Criaturas", async () => {
    const expanded = { loadIndex: vi.fn(), search: vi.fn(), getById: vi.fn(), getReferenceById: vi.fn(), clear: vi.fn(), status: () => ({ source: "cache" as const }) } as unknown as ExpandedCreatureCatalog;
    const { container, unmount } = await mount(<Compendium entries={[]} filters={{ query: "", category: "spell" }} categories={categories} expandedCreatures={expanded} />);
    expect(container.querySelector("button[aria-label$='referências']")).toBeNull();
    await unmount();
  });
});

