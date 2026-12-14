import { act } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { click, fireEvent, mount } from "@components/ui/testUtils";
import { createApplicationRuntime } from "./bootstrap";
import { adoptExpandedCreatureIntoCampaign, AppRouter, connectionFor, DataManagementRoute } from "./router";
import { ok } from "@domain/contracts/errors";
import type { CreatureRecord } from "@domain/campaign/creatures";
import { fixtureRulesetRef, minimalCharacter } from "@domain/contracts/fixtures";
import { asAccountId, asEntityId, asUuid } from "@domain/contracts/ids";
import type { CreatureStatBlock } from "@domain/creatures";
import { IndexedDbCharacterRepository, openDatabase } from "@infrastructure/persistence/indexeddb";
import { asIsoTimestamp } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { applyCreationDecision } from "@domain/character/creation";

// A composição do router não testa a implementação WebGL do preview de Configurações;
// os testes de dice3d cobrem esse contrato separadamente. O mock é local a este arquivo,
// preservando o setup global e deixando falhas reais de WebGL visíveis fora da composição.
vi.mock("@features/dice3d", () => ({ Dice3D: () => null }));

async function mountRoute(node: Parameters<typeof mount>[0]) {
  const mounted = await mount(node);
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  return mounted;
}

describe("AppRouter", () => {
  it("mantém pending e erro distintos no indicador de sincronização", () => {
    expect(connectionFor("synced", true)).toBe("live");
    expect(connectionFor("offline", true)).toBe("down");
    expect(connectionFor("pending", true)).toBe("pending");
    expect(connectionFor("error", true)).toBe("error");
    expect(connectionFor("error", false)).toBeUndefined();
  });

  it("expõe fallback acessível durante o carregamento lazy de uma rota", async () => {
    const runtime = await createApplicationRuntime();
    try {
      const markup = renderToStaticMarkup(<AppRouter initialPath="/compendium" navigate={() => undefined} registry={runtime.registry} diceOverlayController={runtime.diceOverlayController} />);
      expect(markup).toContain('aria-busy="true"');
      expect(markup).toContain("Carregando destino");
    } finally {
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("keeps a deep utility route when mounted without an initial path", async () => {
    const originalUrl = window.location.href;
    window.history.replaceState({}, "", "/settings");

    try {
      const firstMount = await mountRoute(<AppRouter navigate={() => undefined} />);
      expect(firstMount.container.textContent).toContain("Configurações");
      await firstMount.unmount();

      const reloadMount = await mountRoute(<AppRouter navigate={() => undefined} />);
      expect(reloadMount.container.textContent).toContain("Configurações");
      expect(reloadMount.container.textContent).not.toContain("Abra sua mesa");
      expect(reloadMount.container.textContent).toContain("Backup e recuperação");
      await click([...reloadMount.container.querySelectorAll("button")].find((button) => button.textContent?.includes("Abrir backup")) as HTMLElement);
      expect(window.location.pathname).toBe("/data");
      await reloadMount.unmount();
    } finally {
      window.history.replaceState({}, "", originalUrl);
    }
  });

  it("limpa uma prévia inválida e atualiza recovery após importar", async () => {
    const validJson = readFileSync(resolve(process.cwd(), "Testes/evidencias/backup-campanha-qa.json"), "utf8");
    let recoveryCalls = 0;
    const recovery = [{ id: "recovery-old", sourceStore: "campaigns", recordedAt: "agora", raw: null }];
    const refreshedRecovery = [{ id: "recovery-new", sourceStore: "campaigns", recordedAt: "agora", raw: null }];
    const service = {
      listRecovery: vi.fn(async () => ({ ok: true as const, value: recoveryCalls++ === 0 ? recovery : refreshedRecovery })),
      import: vi.fn(async () => ({ ok: true as const, value: { imported: 1, copied: 0, replaced: 0, recovery: [] } })),
    };
    const integration = {
      service,
      previewImport: vi.fn(async () => ({ ok: true as const, value: {
        kind: "campaign" as const,
        rootName: "Campanha QA",
        schemaVersion: 1 as const,
        rulesetRefs: [],
        counts: { campaigns: 1 },
        conflicts: [],
        warnings: [],
        estimatedBytes: validJson.length,
      } })),
    };
    const mounted = await mountRoute(<DataManagementRoute registry={{ dataManagement: integration } as never} character={undefined} campaign={undefined} />);
    try {
      const input = mounted.container.querySelector('input[type="file"]') as HTMLInputElement;
      const changeFile = async (file: File) => {
        Object.defineProperty(input, "files", { configurable: true, value: [file] });
        await fireEvent(input, new Event("change", { bubbles: true }));
      };
      await changeFile(new File([validJson], "valid.json", { type: "application/json" }));
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("Prévia da importação"));
      await changeFile(new File(["não é JSON"], "invalid.json", { type: "application/json" }));
      await vi.waitFor(() => expect(mounted.container.textContent).not.toContain("Prévia da importação"));
      expect(mounted.container.textContent).toContain("JSON inválido");

      await changeFile(new File([validJson], "valid-again.json", { type: "application/json" }));
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("Prévia da importação"));
      await click([...mounted.container.querySelectorAll("button")].find((button) => button.textContent?.includes("Confirmar importação")) as HTMLElement);
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("recovery-new"));
      expect(service.import).toHaveBeenCalledOnce();
      expect(service.listRecovery).toHaveBeenCalledTimes(2);
    } finally {
      await mounted.unmount();
    }
  });

  it("cancels character creation back to the character selection", async () => {
    const runtime = await createApplicationRuntime();
    const originalUrl = window.location.href;
    const mounted = await mountRoute(<AppRouter initialPath="/character/create" navigate={() => undefined} registry={runtime.registry} pack={runtime.pack} createDraft={runtime.createDraft} diceOverlayController={runtime.diceOverlayController} />);
    try {
      const cancel = [...mounted.container.querySelectorAll("button")].find((button) => button.textContent === "Cancelar");
      expect(cancel).toBeTruthy();
      await click(cancel!);
      expect(window.location.pathname).toBe("/character");
    } finally {
      window.history.replaceState({}, "", originalUrl);
      await mounted.unmount();
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("lists and resumes a saved character draft", async () => {
    const runtime = await createApplicationRuntime();
    const named = applyCreationDecision(runtime.createDraft(), { kind: "identity", name: "Artemis" });
    if (!named.ok) throw new Error(named.error.message);
    expect((await runtime.services.character.saveDraft(named.value)).ok).toBe(true);
    const originalUrl = window.location.href;
    const mounted = await mountRoute(<AppRouter initialPath="/character" navigate={() => undefined} registry={runtime.registry} pack={runtime.pack} createDraft={runtime.createDraft} diceOverlayController={runtime.diceOverlayController} />);
    try {
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("Rascunhos"));
      const resume = [...mounted.container.querySelectorAll("button")].find((button) => button.textContent === "Retomar rascunho");
      expect(resume).toBeTruthy();
      await click(resume!);
      await act(async () => { await vi.dynamicImportSettled(); });
      expect(window.location.pathname).toBe(`/character/create/${named.value.id}`);
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("Criação de personagem"));
      expect(mounted.container.textContent).toContain("Artemis");
    } finally {
      window.history.replaceState({}, "", originalUrl);
      await mounted.unmount();
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("oferece cópia de rascunho usado sem substituir ficha existente", async () => {
    const runtime = await createApplicationRuntime();
    const named = applyCreationDecision(runtime.createDraft(), { kind: "identity", name: "Rascunho preservado" });
    if (!named.ok) throw new Error(named.error.message);
    await runtime.services.character.saveDraft(named.value);
    const existing = { ...minimalCharacter, id: named.value.id, name: "Ficha já editada", ownerUid: "outra-conta" };
    await runtime.services.character.saveCharacter(existing, asRevision(0));
    const originalUrl = window.location.href;
    const mounted = await mountRoute(<AppRouter initialPath={`/character/create/${named.value.id}`} navigate={() => undefined} registry={runtime.registry} pack={runtime.pack} createDraft={runtime.createDraft} />);
    try {
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("Este rascunho já foi usado"));
      expect(mounted.container.textContent).not.toContain("Abrir ficha existente");
      expect(mounted.container.textContent).not.toContain(existing.name);
      await click([...mounted.container.querySelectorAll("button")].find((button) => button.textContent === "Criar uma nova ficha deste rascunho")!);
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("Criação de personagem"));
      expect(window.location.pathname).not.toBe(`/character/create/${named.value.id}`);
      const drafts = await runtime.services.character.listDrafts();
      if (!drafts.ok) throw new Error(drafts.error.message);
      expect(drafts.value.filter((entry) => entry.partial.name === "Rascunho preservado")).toHaveLength(2);
      const loaded = await runtime.services.character.get(existing.id);
      expect(loaded.ok && loaded.value.name).toBe(existing.name);
    } finally {
      window.history.replaceState({}, "", originalUrl);
      await mounted.unmount();
      runtime.services.character.dispose(); runtime.services.campaign.dispose(); runtime.services.settings.dispose(); runtime.services.dice.dispose(); runtime.database.close();
    }
  });

  it("persists creation progress automatically across a reload", async () => {
    const runtime = await createApplicationRuntime();
    const originalUrl = window.location.href;
    const creation = await mountRoute(<AppRouter initialPath="/character/create" navigate={() => undefined} registry={runtime.registry} pack={runtime.pack} createDraft={runtime.createDraft} diceOverlayController={runtime.diceOverlayController} />);
    try {
      const name = creation.container.querySelector("input") as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(name, "Artemis");
      await fireEvent(name, new Event("input", { bubbles: true }));
      await vi.waitFor(async () => {
        const drafts = await runtime.services.character.listDrafts();
        expect(drafts.ok && drafts.value[0]?.partial.name).toBe("Artemis");
      });
      await vi.waitFor(() => expect(window.location.pathname).toMatch(/^\/character\/create\/[\w-]+$/));
    } finally {
      await creation.unmount();
    }
    const reloaded = await mountRoute(<AppRouter initialPath={window.location.pathname} navigate={() => undefined} registry={runtime.registry} pack={runtime.pack} createDraft={runtime.createDraft} diceOverlayController={runtime.diceOverlayController} />);
    try {
      await vi.waitFor(() => expect(reloaded.container.textContent).toContain("Criação de personagem"));
      expect(reloaded.container.textContent).toContain("Artemis");
    } finally {
      window.history.replaceState({}, "", originalUrl);
      await reloaded.unmount();
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("mounts the account surface and keeps local mode explicit when Firebase is absent", async () => {
    const runtime = await createApplicationRuntime({ authAvailability: { available: false, missingKeys: ["VITE_FIREBASE_API_KEY"] } });
    const mounted = await mountRoute(<AppRouter initialPath="/account" navigate={() => undefined} registry={runtime.registry} diceOverlayController={runtime.diceOverlayController} />);
    try {
      expect(mounted.container.textContent).toContain("Conta");
      expect(mounted.container.textContent).toContain("Firebase Authentication ainda não está disponível");
    } finally {
      await mounted.unmount();
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("guards the main creature catalog with the account role", async () => {
    const runtime = await createApplicationRuntime({ database: { name: `router-account-creatures-${Date.now()}` } });
    const membership = runtime.registry.membership!;
    const actorId = membership.localActor()!.accountId;
    const originalUrl = window.location.href;
    try {
      await membership.ensureAccount({ actorId, preferredCampaignRole: "player" });
      const player = await mountRoute(<AppRouter initialPath="/creatures" navigate={() => undefined} registry={runtime.registry} diceOverlayController={runtime.diceOverlayController} />);
      try {
        await vi.waitFor(() => expect(player.container.textContent).toContain("disponível apenas para contas do tipo mestre"));
        expect([...player.container.querySelectorAll('[aria-label="Destinos principais"] button')].some((button) => button.textContent?.includes("Criaturas"))).toBe(false);
        expect(player.container.querySelector('[aria-labelledby="creature-catalog-title"]')).toBeNull();
        expect(player.container.querySelector('[aria-labelledby="expanded-creature-catalog-title"]')).toBeNull();
      } finally {
        await player.unmount();
      }

      await membership.ensureAccount({ actorId, preferredCampaignRole: "master" });
      const master = await mountRoute(<AppRouter initialPath="/creatures" navigate={() => undefined} registry={runtime.registry} diceOverlayController={runtime.diceOverlayController} />);
      try {
        await vi.waitFor(() => expect(master.container.querySelector('[aria-labelledby="expanded-creature-catalog-title"]')).toBeTruthy());
        expect([...master.container.querySelectorAll('[aria-label="Destinos principais"] button')].some((button) => button.textContent?.includes("Criaturas"))).toBe(false);
        expect(window.location.pathname).toBe("/journey/creatures");
        expect([...master.container.querySelectorAll('[role="tab"]')].some((tab) => tab.textContent === "Criaturas")).toBe(true);
        expect(master.container.textContent).toContain("Criar e revisar criaturas da campanha");
      } finally {
        await master.unmount();
      }
    } finally {
      window.history.replaceState({}, "", originalUrl);
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("bloqueia a ficha de outro proprietário fora do mestre da campanha", async () => {
    const runtime = await createApplicationRuntime({ database: { name: `router-character-owner-${Date.now()}` } });
    const foreign = { ...minimalCharacter, id: asUuid("00000000-0000-4000-8000-00000000ca88"), ownerUid: asAccountId("outra-conta"), name: "Ficha privada" };
    expect((await runtime.services.character.saveCharacter(foreign, asRevision(0))).ok).toBe(true);
    const originalUrl = window.location.href;
    await runtime.services.character.select(foreign.id);
    const selected = runtime.services.character.store.getSnapshot();
    const mounted = await mountRoute(<AppRouter initialPath={`/character/${foreign.id}/creatures`} navigate={() => undefined} registry={runtime.registry} pack={runtime.pack} character={{ value: selected.value, status: selected.status }} diceOverlayController={runtime.diceOverlayController} />);
    try {
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("Esta ficha pertence a outra pessoa"));
      expect(mounted.container.textContent).not.toContain("Gerenciar bestas");
    } finally {
      window.history.replaceState({}, "", originalUrl);
      await mounted.unmount();
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("mostra criaturas ampliadas só dentro de Criaturas em Regras e preserva o livro offline", async () => {
    const fetcher = vi.fn(async () => new Response("offline", { status: 503 }));
    vi.stubGlobal("fetch", fetcher);
    const runtime = await createApplicationRuntime({ database: { name: `router-expanded-compendium-${Date.now()}` } });
    const originalUrl = window.location.href;
    try {
      const mounted = await mountRoute(<AppRouter initialPath="/compendium" navigate={() => undefined} registry={runtime.registry} diceOverlayController={runtime.diceOverlayController} />);
      try {
        await vi.waitFor(() => expect(mounted.container.querySelector("#compendium-rules-panel")).not.toBeNull());
        // Fora de Criaturas não há seção solta nem download do índice ampliado.
        expect(mounted.container.querySelector("#compendium-expanded-title")).toBeNull();
        expect(fetcher.mock.calls.some((call) => String((call as readonly unknown[])[0]).includes("/corpus/creatures/"))).toBe(false);
        const creatures = await vi.waitFor(() => {
          const button = [...mounted.container.querySelectorAll<HTMLButtonElement>("#compendium-category-grid button")].find((item) => item.textContent?.includes("Criaturas") && !item.disabled);
          expect(button).toBeTruthy();
          return button!;
        });
        await act(async () => { creatures.click(); });
        await vi.waitFor(() => expect(mounted.container.querySelector("#compendium-expanded-title")?.textContent).toBe("Ampliadas"));
        expect(mounted.container.querySelector("#compendium-book-creatures")?.textContent).toBe("Do livro");
        await vi.waitFor(() => expect(fetcher.mock.calls.some((call) => String((call as readonly unknown[])[0]).includes("/corpus/creatures/"))).toBe(true));
        expect(mounted.container.querySelector("ul[aria-label='Criaturas do livro'] li")).not.toBeNull();
      } finally {
        await mounted.unmount();
      }
    } finally {
      window.history.replaceState({}, "", originalUrl);
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
      vi.unstubAllGlobals();
    }
  });

  it("adota o bloco ampliado completo e rejeita duplicata antes de salvar", async () => {
    const creature = {
      id: asEntityId("expanded.test-beast"),
      name: "Besta Expandida de Teste",
      creatureType: "beast" as const,
      size: "medium" as const,
      armorClass: 13,
      hitPoints: { average: 11, hitDice: "2d8+2" },
      speeds: { walkCm: 900 as never },
      abilityScores: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
      challengeRating: { numerator: 1, denominator: 4 },
      sourceRefs: [],
    } satisfies CreatureStatBlock;
    const campaignId = asUuid("00000000-0000-4000-8000-00000000ca77");
    const create = vi.fn(async () => ok({} as CreatureRecord));
    const service = { create };
    const adopted = await adoptExpandedCreatureIntoCampaign({ service, campaignId, existing: [creature], creature });
    expect(adopted.ok).toBe(true);
    expect(create).toHaveBeenCalledWith(campaignId, expect.objectContaining({ kind: "animal", statBlock: creature, hitPoints: "11 (2d8+2)", armorClass: "13" }));

    const duplicate = await adoptExpandedCreatureIntoCampaign({ service, campaignId, existing: [creature, { ...creature }], creature });
    expect(duplicate.ok).toBe(false);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("conecta conta às rotas reais de colaboração e configurações", async () => {
    const runtime = await createApplicationRuntime({ authAvailability: { available: false, missingKeys: ["VITE_FIREBASE_API_KEY"] } });
    const originalUrl = window.location.href;
    const mounted = await mountRoute(<AppRouter initialPath="/account" navigate={() => undefined} registry={runtime.registry} diceOverlayController={runtime.diceOverlayController} />);
    try {
      const collaboration = [...mounted.container.querySelectorAll("button")].find((button) => button.textContent?.includes("Abrir colaboração"));
      expect(collaboration).toBeTruthy();
      await click(collaboration!);
      expect(window.location.pathname).toBe("/journey/participants");
    } finally {
      window.history.replaceState({}, "", originalUrl);
      await mounted.unmount();
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("wires compendium search and detail through the real route composition", async () => {
    const runtime = await createApplicationRuntime();
    const mounted = await mountRoute(<AppRouter initialPath="/compendium" navigate={() => undefined} registry={runtime.registry} diceOverlayController={runtime.diceOverlayController} />);
    try {
      const input = mounted.container.querySelector('#compendium-rules-panel input:not([type="checkbox"])') as HTMLInputElement | null;
      expect(input).toBeTruthy();
      if (!input) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      await act(async () => {
        setter?.call(input, "adaga");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });

      expect(input.value).toBe("adaga");
      const searchButton = mounted.container.querySelector('#compendium-rules-panel button[aria-label="Buscar"], #compendium-rules-panel button[aria-label="Buscando"]') as HTMLButtonElement | null;
      expect(searchButton).not.toBeNull();
      await click(searchButton as HTMLButtonElement);
      await vi.waitFor(() => expect([...mounted.container.querySelectorAll("#compendium-rules-panel section[aria-labelledby=\"compendium-results-title\"] button")].find((button) => button.textContent?.includes("Adaga"))).toBeDefined());
      const result = [...mounted.container.querySelectorAll("#compendium-rules-panel section[aria-labelledby=\"compendium-results-title\"] button")]
        .find((button) => button.textContent?.includes("Adaga")) as HTMLButtonElement | undefined;
      expect(result).toBeDefined();
      await act(async () => result?.click());
      expect(mounted.container.querySelector("#compendium-detail-title")?.textContent).toBe("Adaga");
      expect(mounted.container.textContent).toContain("Fonte ·");
    } finally {
      await mounted.unmount();
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("opens a static attribute detail with its local source", async () => {
    const runtime = await createApplicationRuntime();
    const mounted = await mountRoute(<AppRouter initialPath="/compendium" navigate={() => undefined} registry={runtime.registry} diceOverlayController={runtime.diceOverlayController} />);
    try {
      const input = mounted.container.querySelector('#compendium-rules-panel input:not([type="checkbox"])') as HTMLInputElement | null;
      expect(input).toBeTruthy();
      if (!input) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      await act(async () => {
        setter?.call(input, "força");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      const searchButton = mounted.container.querySelector('#compendium-rules-panel button[aria-label="Buscar"], #compendium-rules-panel button[aria-label="Buscando"]') as HTMLButtonElement | null;
      expect(searchButton).not.toBeNull();
      await click(searchButton as HTMLButtonElement);
      await vi.waitFor(() => expect([...mounted.container.querySelectorAll("#compendium-rules-panel section[aria-labelledby=\"compendium-results-title\"] button")].find((button) => button.textContent?.includes("Força"))).toBeDefined());
      const result = [...mounted.container.querySelectorAll("#compendium-rules-panel section[aria-labelledby=\"compendium-results-title\"] button")]
        .find((button) => button.textContent?.includes("Força")) as HTMLButtonElement | undefined;
      expect(result).toBeDefined();
      await act(async () => result?.click());
      expect(mounted.container.querySelector("#compendium-detail-title")?.textContent).toBe("Força");
      expect(mounted.container.textContent).toContain("Capítulo 1");
    } finally {
      await mounted.unmount();
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("keeps the compendium locked during a lazy failure and retries before category recovery", async () => {
    const runtime = await createApplicationRuntime();
    const originalLoadCatalog = runtime.registry.compendium.loadCatalog;
    let attempts = 0;
    const loadCatalog = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("catálogo lazy indisponível");
      await originalLoadCatalog();
    });
    (runtime.registry.compendium as unknown as { loadCatalog: () => Promise<void> }).loadCatalog = loadCatalog;
    const mounted = await mountRoute(<AppRouter initialPath="/compendium" navigate={() => undefined} registry={runtime.registry} diceOverlayController={runtime.diceOverlayController} />);
    try {
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("catálogo lazy indisponível"));
      const input = mounted.container.querySelector('#compendium-rules-panel input:not([type="checkbox"])') as HTMLInputElement | null;
      expect(input).toBeTruthy();
      if (!input) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      await act(async () => {
        setter?.call(input, "força");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await click(mounted.container.querySelector('#compendium-rules-panel button[aria-label="Buscar"], #compendium-rules-panel button[aria-label="Buscando"]') as HTMLButtonElement);
      expect([...mounted.container.querySelectorAll('#compendium-rules-panel section[aria-labelledby="compendium-results-title"] button')].find((button) => button.textContent?.includes("Força"))).toBeUndefined();

      const raceCategory = [...mounted.container.querySelectorAll("section[aria-labelledby=\"compendium-categories-title\"] button")].find((button) => button.textContent?.includes("Raças"));
      expect(raceCategory).toBeDefined();
      await click(raceCategory as HTMLButtonElement);
      await vi.waitFor(() => expect(loadCatalog).toHaveBeenCalledTimes(2));

      await click([...mounted.container.querySelectorAll("section[aria-labelledby=\"compendium-categories-title\"] button")].find((button) => button.textContent?.includes("Raças")) as HTMLButtonElement);
      await act(async () => {
        setter?.call(input, "força");
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await click(mounted.container.querySelector('#compendium-rules-panel button[aria-label="Buscar"], #compendium-rules-panel button[aria-label="Buscando"]') as HTMLButtonElement);
      await vi.waitFor(() => expect([...mounted.container.querySelectorAll('#compendium-rules-panel section[aria-labelledby="compendium-results-title"] button')].find((button) => button.textContent?.includes("Força"))).toBeDefined());
      const result = [...mounted.container.querySelectorAll('#compendium-rules-panel section[aria-labelledby="compendium-results-title"] button')].find((button) => button.textContent?.includes("Força")) as HTMLButtonElement;
      await click(result);
      expect(mounted.container.querySelector("#compendium-detail-title")?.textContent).toBe("Força");
    } finally {
      await mounted.unmount();
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("oferece as bestas vistas na Forma Selvagem só para druida nível 2 e redireciona a rota antiga", async () => {
    const runtime = await createApplicationRuntime({ database: { name: `router-creatures-${Date.now()}` } });
    const characters = [
      { ...minimalCharacter, id: asUuid("00000000-0000-4000-8000-000000000051"), name: "Druida dois", classes: [{ classId: asEntityId("druid"), level: 2, choices: [] }] },
      { ...minimalCharacter, id: asUuid("00000000-0000-4000-8000-000000000052"), name: "Druida um", classes: [{ classId: asEntityId("druid"), level: 1, choices: [] }] },
      { ...minimalCharacter, id: asUuid("00000000-0000-4000-8000-000000000053"), name: "Guerreiro", classes: [{ classId: asEntityId("fighter"), level: 10, choices: [] }] },
    ];
    for (const character of characters) expect(await runtime.services.character.saveCharacter(character, asRevision(0))).toMatchObject({ ok: true });
    const originalUrl = window.location.href;
    try {
      const druidTwo = characters[0]!;
      await runtime.services.character.select(druidTwo.id);
      const selected = runtime.services.character.store.getSnapshot();
      const sheet = await mountRoute(<AppRouter initialPath={`/character/${druidTwo.id}`} navigate={() => undefined} registry={runtime.registry} pack={runtime.pack} character={{ value: selected.value, status: selected.status }} diceOverlayController={runtime.diceOverlayController} />);
      await vi.waitFor(() => expect(sheet.container.querySelector('button[aria-label^="Bestas vistas"]')).not.toBeNull());
      // A seção "Criaturas" de baixo saiu: a gestão de bestas fica no próprio cabeçalho da Forma Selvagem.
      expect([...sheet.container.querySelectorAll("h2")].some((heading) => heading.textContent === "Criaturas")).toBe(false);
      await click(sheet.container.querySelector('button[aria-label^="Bestas vistas"]') as HTMLElement);
      await vi.waitFor(() => expect(document.body.textContent).toContain("Bestas vistas"));
      expect(document.body.textContent).toContain("Livro");
      await click(document.querySelector('[role="dialog"] button[aria-label="Fechar"]') as HTMLElement);
      await sheet.unmount();

      for (const restricted of characters.slice(1)) {
        await runtime.services.character.select(restricted.id);
        const snapshot = runtime.services.character.store.getSnapshot();
        const restrictedSheet = await mountRoute(<AppRouter initialPath={`/character/${restricted.id}`} navigate={() => undefined} registry={runtime.registry} pack={runtime.pack} character={{ value: snapshot.value, status: snapshot.status }} diceOverlayController={runtime.diceOverlayController} />);
        try {
          await vi.waitFor(() => expect(restrictedSheet.container.querySelector("h1, h2")).not.toBeNull());
          expect(restrictedSheet.container.querySelector('button[aria-label^="Bestas vistas"]')).toBeNull();
        } finally {
          await restrictedSheet.unmount();
        }
      }

      // Link antigo da gestão de bestas: volta para a ficha, onde a Forma Selvagem concentra o assunto.
      const legacy = await mountRoute(<AppRouter initialPath={`/character/${druidTwo.id}/creatures`} navigate={() => undefined} registry={runtime.registry} pack={runtime.pack} character={{ value: selected.value, status: selected.status }} diceOverlayController={runtime.diceOverlayController} />);
      try {
        await vi.waitFor(() => expect(window.location.pathname).toBe(`/character/${druidTwo.id}`));
      } finally {
        await legacy.unmount();
      }
    } finally {
      window.history.replaceState({}, "", originalUrl);
      runtime.services.character.dispose();
    }
  });

  it("deriva metadata do pack e expõe Consumir para item consumível na ficha", async () => {
    const name = `router-inventory-${Date.now()}`;
    const opened = await openDatabase({ name });
    if (!opened.ok) throw new Error(opened.error.message);
    const character = {
      ...minimalCharacter,
      inventory: [{ id: asUuid("33333333-3333-4333-8333-333333333333"), equipmentRef: { rulesetId: fixtureRulesetRef.id, entityId: asEntityId("healing-potion") }, quantity: 1, equippedState: "carried" as const, notes: "" }],
    };
    const repository = new IndexedDbCharacterRepository(opened.value, { now: () => asIsoTimestamp("2026-09-12T12:00:00.000Z") });
    expect(await repository.save(character, asRevision(0))).toMatchObject({ ok: true });
    opened.value.close();

    const runtime = await createApplicationRuntime({ database: { name }, settingsStorage: {
      get length() { return 0; }, clear() {}, getItem() { return null; }, key() { return null; }, removeItem() {}, setItem() {},
    } });
    await runtime.services.character.select(character.id);
    const snapshot = runtime.services.character.store.getSnapshot();
    const mounted = await mountRoute(<AppRouter initialPath={`/character/${character.id}`} navigate={() => undefined} registry={runtime.registry} pack={runtime.pack} character={{ value: snapshot.value, status: snapshot.status }} diceOverlayController={runtime.diceOverlayController} />);
    try {
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("Poção de cura"));
      await vi.waitFor(() => expect(mounted.container.textContent).toContain("Consumir"));
    } finally {
      await mounted.unmount();
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });
});
