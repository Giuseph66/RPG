import { describe, expect, it, vi } from "vitest";
import { mount, fireEvent } from "@components/ui/testUtils";
import type { CreatureStatBlock } from "@domain/creatures";
import { asCentimeters } from "@domain/contracts/primitives";
import type { CreatureCatalogResult, CreatureIndexEntry, ExpandedCreatureCatalog } from "@application/creatures";
import { ExpandedCreatureCatalog as ExpandedCreatureCatalogView } from "./ExpandedCreatureCatalog";

const wolf: CreatureStatBlock = {
  id: "wolf" as CreatureStatBlock["id"], name: "Lobo expandido", creatureType: "beast", size: "medium", armorClass: 13,
  hitPoints: { average: 11 }, speeds: { walkCm: asCentimeters(1200) }, abilityScores: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
  challengeRating: { numerator: 1, denominator: 4 }, sourceRefs: [{ sourceId: "test" as never, chapter: "Teste" }],
};

function catalog(overrides: Partial<ExpandedCreatureCatalog> = {}): ExpandedCreatureCatalog {
  return {
    loadIndex: vi.fn(async () => ({ ok: true as const, value: { schemaVersion: 1, entries: [], chunks: [] } })),
    search: vi.fn(async () => ({ ok: true as const, value: { entries: [{ id: "wolf", name: wolf.name, creatureType: "beast" as const, size: "medium" as const, challengeRating: wolf.challengeRating, hitPoints: 11, armorClass: 13, sourceId: "test", source: "expanded" as const, image: { src: "https://images.example/wolf.webp", origin: "remote" as const } }], total: 1, offset: 0, limit: 48, hasMore: false, source: "cache" as const } })),
    getById: vi.fn(async () => ({ ok: true as const, value: wolf })),
    getReferenceById: vi.fn(async () => ({ ok: false as const, error: { code: "not-found" as const, message: "reference not configured" } })),
    clear: vi.fn(),
    status: () => ({ source: "cache" as const }),
    ...overrides,
  };
}

describe("ExpandedCreatureCatalog", () => {
  it("searches automatically and loads the full block only after selection", async () => {
    const source = catalog();
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} />);
    expect(mounted.container.textContent).toContain("Lobo expandido");
    expect(mounted.container.querySelector('img[src="https://images.example/wolf.webp"]')?.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(mounted.container.textContent).toContain("Fonte: test");
    expect(mounted.container.textContent).not.toContain("Edição:");
    expect(source.search).toHaveBeenCalled();
    expect(source.getById).not.toHaveBeenCalled();
    expect(mounted.container.querySelector('[data-action="adopt-creature"]')).toBeNull();
    const result = mounted.container.querySelector('button[aria-pressed="false"]')!;
    await fireEvent(result, new MouseEvent("click", { bubbles: true }));
    expect(source.getById).toHaveBeenCalledWith("wolf");
    expect(mounted.container.querySelector('[aria-label="Bloco estatístico: Lobo expandido"]')).not.toBeNull();
    await mounted.unmount();
  });

  it("oculta imagem quebrada e permite tentativa manual e automática ao voltar online", async () => {
    const source = catalog();
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} />);
    const image = mounted.container.querySelector('img[src="https://images.example/wolf.webp"]')!;
    await fireEvent(image, new Event("error"));
    expect(mounted.container.querySelector('img[src="https://images.example/wolf.webp"]')).toBeNull();
    const retry = mounted.container.querySelector('[data-action="retry-creature-image"]')!;
    expect(retry).not.toBeNull();
    await fireEvent(window, new Event("online"));
    expect(mounted.container.querySelector('img[src="https://images.example/wolf.webp"]')).not.toBeNull();
    await mounted.unmount();
  });

  it("limpa a ficha selecionada quando a busca muda", async () => {
    const source = catalog();
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} />);
    const result = mounted.container.querySelector('button[aria-pressed="false"]')!;
    await fireEvent(result, new MouseEvent("click", { bubbles: true }));
    expect(mounted.container.querySelector('[aria-label="Bloco estatístico: Lobo expandido"]')).not.toBeNull();
    const input = mounted.container.querySelector("#expanded-creature-search") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "urso");
    await fireEvent(input, new Event("input", { bubbles: true }));
    expect(mounted.container.querySelector('[aria-label="Bloco estatístico: Lobo expandido"]')).toBeNull();
    await mounted.unmount();
  });

  it("pagina resultados e envia o offset seguinte preservando o total", async () => {
    const makeEntry = (offset: number): CreatureIndexEntry => ({
      id: `creature-${offset}`, name: `Criatura ${offset}`, creatureType: "beast", size: "medium",
      challengeRating: { numerator: 1, denominator: 4 }, sourceId: "test", source: "expanded",
    });
    const source = catalog({
      search: vi.fn(async (filters): Promise<CreatureCatalogResult<{ entries: readonly CreatureIndexEntry[]; total: number; offset: number; limit: number; hasMore: boolean; source: "cache" }>> => {
        const offset = filters?.offset ?? 0;
        return { ok: true, value: { entries: [makeEntry(offset)], total: 240, offset, limit: 48, hasMore: offset + 48 < 240, source: "cache" } };
      }),
    });
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} />);
    expect(mounted.container.textContent).toContain("Criatura 0");
    const next = mounted.container.querySelector('[data-page="next"]')!;
    await fireEvent(next, new MouseEvent("click", { bubbles: true }));
    expect(source.search).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 48, limit: 48 }));
    expect(mounted.container.textContent).toContain("Criatura 48");
    expect(mounted.container.textContent).toContain("240 correspondência(s)");
    await mounted.unmount();
  });

  it("ignora detalhe obsoleto quando cliques rápidos trocam a seleção", async () => {
    const bear: CreatureStatBlock = { ...wolf, id: "bear" as CreatureStatBlock["id"], name: "Urso expandido" };
    const entries: readonly CreatureIndexEntry[] = [
      { id: "wolf", name: wolf.name, creatureType: "beast", size: "medium", challengeRating: wolf.challengeRating, sourceId: "test", source: "expanded" },
      { id: "bear", name: bear.name, creatureType: "beast", size: "medium", challengeRating: bear.challengeRating, sourceId: "test", source: "expanded" },
    ];
    const pending = new Map<string, (result: CreatureCatalogResult<CreatureStatBlock>) => void>();
    const source = catalog({
      search: vi.fn(async () => ({ ok: true as const, value: { entries, total: 2, offset: 0, limit: 48, hasMore: false, source: "cache" as const } })),
      getById: vi.fn((id: string): Promise<CreatureCatalogResult<CreatureStatBlock>> => new Promise((resolve) => pending.set(id, resolve))),
    });
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} />);
    const buttons = [...mounted.container.querySelectorAll('button[aria-pressed="false"]')];
    await fireEvent(buttons[0]!, new MouseEvent("click", { bubbles: true }));
    await fireEvent(buttons[1]!, new MouseEvent("click", { bubbles: true }));
    pending.get("wolf")!({ ok: true, value: wolf });
    await mounted.rerender(<ExpandedCreatureCatalogView catalog={source} />);
    expect(mounted.container.querySelector('[aria-label="Bloco estatístico: Lobo expandido"]')).toBeNull();
    pending.get("bear")!({ ok: true, value: bear });
    await mounted.rerender(<ExpandedCreatureCatalogView catalog={source} />);
    expect(mounted.container.querySelector('[aria-label="Bloco estatístico: Urso expandido"]')).not.toBeNull();
    await mounted.unmount();
  });

  it("exibe adoção somente com callback autorizado e entrega a ficha validada", async () => {
    const source = catalog();
    const onAdopt = vi.fn();
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} onAdopt={onAdopt} />);
    const result = mounted.container.querySelector('button[aria-pressed="false"]')!;
    await fireEvent(result, new MouseEvent("click", { bubbles: true }));
    const adopt = mounted.container.querySelector('[data-action="adopt-creature"]')!;
    expect(adopt).not.toBeNull();
    await fireEvent(adopt, new MouseEvent("click", { bubbles: true }));
    expect(onAdopt).toHaveBeenCalledWith(wolf);
    expect(mounted.container.textContent).toContain("Criatura adotada na campanha.");
    await mounted.unmount();
  });

  it("mostra referência dinâmica sem renderizar ficha nem permitir adoção", async () => {
    const referenceEntry: CreatureIndexEntry = { id: "dynamic", name: "Companheiro escalável", status: "dynamic", sourceId: "test-dynamic", source: "expanded" };
    const source = catalog({
      search: vi.fn(async () => ({ ok: true as const, value: { entries: [referenceEntry], total: 1, offset: 0, limit: 48, hasMore: false, source: "cache" as const } })),
      getReferenceById: vi.fn(async () => ({ ok: true as const, value: { id: "dynamic", name: "Companheiro escalável", sourceId: "test-dynamic", status: "dynamic" as const, reference: { status: "dynamic" as const, description: "Escala pelo nível do personagem.", missingFields: ["hitPoints", "challengeRating"] } } })),
    });
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} onAdopt={vi.fn()} />);
    expect(mounted.container.textContent).toContain("Ficha dinâmica");
    const result = mounted.container.querySelector('button[aria-pressed="false"]')!;
    await fireEvent(result, new MouseEvent("click", { bubbles: true }));
    expect(mounted.container.textContent).toContain("Escala pelo nível do personagem.");
    expect(mounted.container.textContent).toContain("Campos ausentes: hitPoints, challengeRating");
    expect(mounted.container.querySelector('[aria-label="Bloco estatístico: Companheiro escalável"]')).toBeNull();
    expect(mounted.container.querySelector('[data-action="adopt-creature"]')).toBeNull();
    await mounted.unmount();
  });

  it("shows provider errors and does not fabricate a detail", async () => {
    const source = catalog({
      search: vi.fn(async () => ({ ok: false as const, error: { code: "network" as const, message: "offline" } })),
    });
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} />);
    expect(mounted.container.textContent).toContain("offline");
    expect(mounted.container.querySelector("[aria-label='Resultados de criaturas']")?.textContent).toBe("");
    await mounted.unmount();
  });

  it("converte rejeição de busca em erro visível e libera o loading", async () => {
    const source = catalog({ search: vi.fn(async () => { throw new Error("falha de busca"); }) });
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} />);
    expect(mounted.container.textContent).toContain("falha de busca");
    expect(mounted.container.textContent).not.toContain("Carregando índice de criaturas");
    await mounted.unmount();
  });

  it("converte rejeição do detalhe em erro sem prender a ficha em loading", async () => {
    const source = catalog({ getById: vi.fn(async () => { throw new Error("falha do detalhe"); }) });
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} />);
    const result = mounted.container.querySelector('button[aria-pressed="false"]')!;
    await fireEvent(result, new MouseEvent("click", { bubbles: true }));
    expect(mounted.container.textContent).toContain("falha do detalhe");
    expect(mounted.container.textContent).not.toContain("Carregando bloco completo");
    await mounted.unmount();
  });

  it("ignora conclusão de adoção de uma seleção que já foi trocada", async () => {
    const bear: CreatureStatBlock = { ...wolf, id: "bear" as CreatureStatBlock["id"], name: "Urso expandido" };
    const entries: readonly CreatureIndexEntry[] = [
      { id: "wolf", name: wolf.name, creatureType: "beast", size: "medium", challengeRating: wolf.challengeRating, sourceId: "test", source: "expanded" },
      { id: "bear", name: bear.name, creatureType: "beast", size: "medium", challengeRating: bear.challengeRating, sourceId: "test", source: "expanded" },
    ];
    const pendingDetails = new Map<string, (result: CreatureCatalogResult<CreatureStatBlock>) => void>();
    let finishAdoption: (() => void) | undefined;
    const onAdopt = vi.fn(() => new Promise<void>((resolve) => { finishAdoption = resolve; }));
    const source = catalog({
      search: vi.fn(async () => ({ ok: true as const, value: { entries, total: 2, offset: 0, limit: 48, hasMore: false, source: "cache" as const } })),
      getById: vi.fn((id: string): Promise<CreatureCatalogResult<CreatureStatBlock>> => new Promise((resolve) => pendingDetails.set(id, resolve))),
    });
    const mounted = await mount(<ExpandedCreatureCatalogView catalog={source} onAdopt={onAdopt} />);
    const buttons = [...mounted.container.querySelectorAll('button[aria-pressed="false"]')];
    await fireEvent(buttons[0]!, new MouseEvent("click", { bubbles: true }));
    pendingDetails.get("wolf")!({ ok: true, value: wolf });
    await mounted.rerender(<ExpandedCreatureCatalogView catalog={source} onAdopt={onAdopt} />);
    await fireEvent(mounted.container.querySelector('[data-action="adopt-creature"]')!, new MouseEvent("click", { bubbles: true }));
    const secondButton = [...mounted.container.querySelectorAll('button[aria-pressed="false"]')].find((button) => button.textContent?.includes("Urso"));
    await fireEvent(secondButton!, new MouseEvent("click", { bubbles: true }));
    pendingDetails.get("bear")!({ ok: true, value: bear });
    await mounted.rerender(<ExpandedCreatureCatalogView catalog={source} onAdopt={onAdopt} />);
    finishAdoption?.();
    await mounted.rerender(<ExpandedCreatureCatalogView catalog={source} onAdopt={onAdopt} />);
    expect(mounted.container.textContent).not.toContain("Criatura adotada na campanha.");
    expect(mounted.container.textContent).toContain("Urso expandido");
    await mounted.unmount();
  });
});
