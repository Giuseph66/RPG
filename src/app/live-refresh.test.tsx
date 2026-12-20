import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { click, fireEvent, mount } from "@components/ui/testUtils";
import { createCampaign, createJournalEntry } from "@domain/campaign/journal";
import { ok } from "@domain/contracts/errors";
import { fixtureRulesetRef, minimalCharacter } from "@domain/contracts/fixtures";
import { asAccountId, asIsoTimestamp, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { IndexedDbCampaignRepository, openDatabase } from "@infrastructure/persistence/indexeddb";

import { createApplicationRuntime } from "./bootstrap";
import { AppRouter } from "./router";

vi.mock("@features/dice3d", () => ({ Dice3D: () => null }));

const campaignId = asUuid("00000000-0000-4000-8000-0000000000c9");
const now = asIsoTimestamp("2026-12-19T20:00:00.000Z");

/**
 * Mesa aberta numa rota, com a releitura do papel travada à vontade: `refresh()` imita o sync trazendo uma
 * mudança do mestre, exatamente o momento em que as telas eram desmontadas.
 */
const otherCampaignId = asUuid("00000000-0000-4000-8000-0000000000d7");

async function openTable(name: string, role: "master" | "player", path: string | ((otherCampaign: string) => string)) {
  const db = await openDatabase({ name });
  if (!db.ok) throw new Error(db.error.message);
  const campaign = createCampaign({ id: campaignId, name: "Mesa viva", description: "", rulesetRef: fixtureRulesetRef, createdAt: now });
  if (!campaign.ok) throw new Error(campaign.error.message);
  const repository = new IndexedDbCampaignRepository(db.value, { now: () => now });
  expect((await repository.save(campaign.value, asRevision(0))).ok).toBe(true);
  const other = createCampaign({ id: otherCampaignId, name: "Outra mesa", description: "", rulesetRef: fixtureRulesetRef, createdAt: now });
  if (!other.ok) throw new Error(other.error.message);
  expect((await repository.save(other.value, asRevision(0))).ok).toBe(true);
  const runtime = await createApplicationRuntime({ database: { name } });
  const actorId = runtime.membership.localActor()!.accountId;
  let hold = false;
  const wait = () => hold ? new Promise<never>(() => undefined) : Promise.resolve();
  const overrides: Record<PropertyKey, unknown> = {
    listReceivedInvitations: async () => ok([]),
    listMemberships: async (input: { readonly campaignId: string }) => { await wait(); return ok([{ campaignId: input.campaignId, accountId: actorId, role: input.campaignId === String(campaignId) ? role : "master", status: "active" as const, revision: asRevision(1), createdAt: now, updatedAt: now }]); },
    getAccount: async () => { await wait(); return ok({ id: actorId, email: null, preferredCampaignRole: role, schemaVersion: 1 as never, createdAt: now, updatedAt: now }); },
  };
  // Só o papel é simulado; o restante continua sendo o serviço real do aparelho.
  const membership = new Proxy(runtime.registry.membership!, { get(target, key) {
    const value = overrides[key] ?? Reflect.get(target, key);
    return typeof value === "function" ? value.bind(target) : value;
  } });
  const registry = { ...runtime.registry, membership };
  const originalUrl = window.location.href;
  const view = (syncHydration: object) => {
    const snapshot = runtime.services.campaign.store.getSnapshot();
    const character = runtime.services.character.store.getSnapshot();
    return <AppRouter initialPath={typeof path === "function" ? path(String(otherCampaignId)) : path} navigate={() => undefined} registry={registry} pack={runtime.pack} campaign={{ value: snapshot.value, status: snapshot.status }} character={{ value: character.value, status: character.status }} syncState="synced" syncHydration={syncHydration} diceOverlayController={runtime.diceOverlayController} />;
  };
  const mounted = await mount(view({}));
  await act(async () => { await vi.dynamicImportSettled(); });
  return {
    container: mounted.container,
    runtime,
    repository,
    actorId,
    refresh: async (options: { readonly holdRole: boolean }) => { hold = options.holdRole; await mounted.rerender(view({})); },
    close: async () => {
      await mounted.unmount();
      window.history.replaceState({}, "", originalUrl);
      for (const service of [runtime.services.character, runtime.services.campaign, runtime.services.settings, runtime.services.dice]) service.dispose();
      runtime.database.close();
      db.value.close();
    },
  };
}

async function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(input, value);
  await fireEvent(input, new Event("input", { bubbles: true }));
}

describe("tela aberta enquanto o mestre atualiza a mesa", () => {
  it("o jogador continua no próprio elenco, com a busca digitada, e nunca vê a tela do mestre", async () => {
    const table = await openTable("live-player-cast", "player", "/journey/npcs");
    try {
      await vi.waitFor(() => expect(table.container.querySelector('[aria-labelledby="player-creatures-title"]')).toBeTruthy());
      const board = table.container.querySelector('[aria-labelledby="player-creatures-title"]');
      await table.refresh({ holdRole: true });
      expect(table.container.querySelector('[aria-labelledby="player-creatures-title"]')).toBe(board);
      expect(table.container.querySelector('[aria-labelledby="creature-board-title"]')).toBeNull();
    } finally { await table.close(); }
  });

  it("o mestre continua na tela de personagens e no Elenco", async () => {
    const party = await openTable("live-master-party", "master", "/character");
    try {
      await vi.waitFor(() => expect(party.container.querySelector('[aria-labelledby="campaign-characters-title"]')).toBeTruthy());
      const page = party.container.querySelector('[aria-labelledby="campaign-characters-title"]');
      await party.refresh({ holdRole: true });
      expect(party.container.querySelector('[aria-labelledby="campaign-characters-title"]')).toBe(page);
      expect(party.container.textContent).not.toContain("Confirmando seu papel");
    } finally { await party.close(); }

    const cast = await openTable("live-master-cast", "master", "/journey/npcs");
    try {
      await vi.waitFor(() => expect(cast.container.querySelector('[aria-labelledby="creature-board-title"]')).toBeTruthy());
      const board = cast.container.querySelector('[aria-labelledby="creature-board-title"]');
      await cast.refresh({ holdRole: true });
      expect(cast.container.querySelector('[aria-labelledby="creature-board-title"]')).toBe(board);
    } finally { await cast.close(); }
  });

  it("o texto que o jogador está escrevendo no diário sobrevive à atualização, e a lista recebe o que chegou", async () => {
    const table = await openTable("live-player-journal", "player", "/journey/journal");
    try {
      await vi.waitFor(() => expect(table.container.querySelector("#journey-journal")).toBeTruthy());
      await vi.waitFor(() => expect(table.container.textContent).toContain("0 registros"));
      await click(table.container.querySelector('#journey-journal button[aria-label^="Cria"]')!);
      const notes = document.querySelector('textarea[aria-label="Notas da sessão"]') as HTMLTextAreaElement;
      await type(notes, "A ponte caiu quando o troll gritou");
      const entry = createJournalEntry({ id: asUuid("00000000-0000-4000-8000-0000000000e1"), campaignId, title: "Veio de outro aparelho", body: "x", linkedEntityIds: [], tags: [], createdAt: now });
      if (!entry.ok) throw new Error(entry.error.message);
      expect((await table.repository.saveJournalEntry({ ...entry.value, authorId: table.actorId })).ok).toBe(true);
      await table.refresh({ holdRole: false });
      await vi.waitFor(() => expect(table.container.textContent).toContain("1 registro"));
      const after = document.querySelector('textarea[aria-label="Notas da sessão"]') as HTMLTextAreaElement;
      expect(after).toBe(notes);
      expect(after.value).toBe("A ponte caiu quando o troll gritou");
    } finally { await table.close(); }
  });

  it("a ficha aberta não volta para \"Carregando\" quando é relida", async () => {
    const table = await openTable("live-sheet", "master", "/journey");
    try {
      const { character } = table.runtime.services;
      expect((await character.saveCharacter({ ...minimalCharacter, campaignId, ownerUid: asAccountId("jogador") }, asRevision(0))).ok).toBe(true);
      await character.select(minimalCharacter.id);
      const seen: string[] = [];
      character.store.subscribe(() => seen.push(character.store.getSnapshot().status));
      await character.hydrate(minimalCharacter.id);
      expect(seen).not.toContain("hydrating");
    } finally { await table.close(); }
  });

  it("o mestre edita as notas da sessão de outra campanha, aberta pela página própria", async () => {
    // Na campanha ativa ele é jogador; na outra é mestre. O papel certo é o da campanha da página.
    const table = await openTable("live-session-other", "player", (other) => `/session/${other}`);
    try {
      const created = await table.runtime.registry.session!.create({ campaignId: otherCampaignId, accountId: table.actorId, number: 1, title: "Abertura" });
      expect(created.ok).toBe(true);
      await table.refresh({ holdRole: false });
      await vi.waitFor(() => expect(table.container.querySelector("textarea")).toBeTruthy());
      const notes = table.container.querySelector("textarea") as HTMLTextAreaElement;
      await vi.waitFor(() => expect(notes.readOnly).toBe(false));
      await type(notes, "O mestre escreve aqui");
      expect(notes.value).toBe("O mestre escreve aqui");
    } finally { await table.close(); }
  });

  it("a revelação do mestre vira aviso, sem desmontar a tela, e o toque abre a criatura com a novidade marcada", async () => {
    localStorage.clear();
    const table = await openTable("live-reveal", "player", "/journey/npcs");
    const service = table.runtime.registry.journey.creatures!;
    const board = () => table.container.querySelector('[aria-labelledby="player-creatures-title"]');
    const stack = () => table.container.querySelector('section[aria-label="Notificações recentes"]');
    try {
      await vi.waitFor(() => expect(board()).toBeTruthy());
      await vi.waitFor(() => expect(Object.keys(localStorage).some((key) => key.startsWith("rpg-companion.reveal-notices"))).toBe(true));
      const before = board();
      expect(stack()).toBeNull();
      const created = await service.create(campaignId, { kind: "enemy", name: "Lobo atroz", appearance: "Vulto enorme", race: "", description: "", hitPoints: "", armorClass: "", abilities: "", notes: "segredo" });
      if (!created.ok) throw new Error(created.error.message);
      expect((await service.save({ ...created.value, reveals: [{ accountId: table.actorId, fields: ["name", "appearance"] }] })).ok).toBe(true);
      await table.refresh({ holdRole: true });
      await vi.waitFor(() => expect(stack()?.textContent).toContain("Lobo atroz"));
      expect(stack()!.textContent).toMatch(/Nova criatura: Nome, Aparência.*\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}:\d{2}/);
      expect(board()).toBe(before);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
      expect(table.container.querySelector('button[aria-label="Notificações: 1 nova"]')).toBeTruthy();

      await click(stack()!.querySelector("article > button")!);
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain("O mestre revelou esta criatura"));
      expect(board()).toBe(before);
      expect(document.querySelector('[data-field="appearance"]')?.textContent).toContain("Novo");
      expect(stack()).toBeNull();
      // Visto: não volta no próximo sync.
      await table.refresh({ holdRole: false });
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
      expect(stack()).toBeNull();

      // Dispensar não perde: a tela guarda e reabre com o mesmo destaque.
      await click(document.querySelector('[role="dialog"] button[aria-label="Fechar"]')!);
      await click(table.container.querySelector('button[aria-label="Notificações"]')!);
      await click([...table.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Abrir tela de notificações"))!);
      const entry = () => [...table.container.querySelectorAll("li button")].find((item) => item.textContent?.includes("Lobo atroz"));
      await vi.waitFor(() => expect(entry()).toBeTruthy());
      await click(entry()!);
      await vi.waitFor(() => expect(document.querySelector('[data-field="appearance"]')?.textContent).toContain("Novo"));
    } finally { await table.close(); localStorage.clear(); }
  });

  it("a revelação que chega com a tela apagada vira notificação do sistema, e o toque nela abre a criatura", async () => {
    localStorage.clear();
    const showNotification = vi.fn(async (_title: string, _options: { readonly data?: unknown; readonly [key: string]: unknown }) => undefined);
    let onMessage: ((event: { data: unknown }) => void) | undefined;
    vi.stubGlobal("Notification", Object.assign(function Notification() {}, { permission: "granted", requestPermission: vi.fn(async () => "granted") }));
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
      getRegistration: async () => ({ showNotification }),
      addEventListener: (_type: string, listener: (event: { data: unknown }) => void) => { onMessage = listener; },
      removeEventListener: () => undefined,
    } });
    const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const table = await openTable("live-reveal-system", "player", "/journey/npcs");
    const service = table.runtime.registry.journey.creatures!;
    try {
      await vi.waitFor(() => expect(Object.keys(localStorage).some((key) => key.startsWith("rpg-companion.reveal-notices"))).toBe(true));
      expect(showNotification).not.toHaveBeenCalled();
      const created = await service.create(campaignId, { kind: "enemy", name: "Lobo atroz", appearance: "Vulto enorme", race: "", description: "", hitPoints: "", armorClass: "", abilities: "", notes: "segredo" });
      if (!created.ok) throw new Error(created.error.message);
      expect((await service.save({ ...created.value, reveals: [{ accountId: table.actorId, fields: ["name", "appearance"] }] })).ok).toBe(true);
      await table.refresh({ holdRole: false });
      await vi.waitFor(() => expect(showNotification).toHaveBeenCalledTimes(1));
      expect(showNotification).toHaveBeenCalledWith("Lobo atroz", expect.objectContaining({ tag: expect.stringMatching(/^reveal-/), silent: false, vibrate: [220], body: expect.stringContaining("Nome, Aparência"), data: expect.objectContaining({ url: "/journey/notices" }) }));
      // Sincronizar de novo sem novidade não repete o aviso.
      await table.refresh({ holdRole: false });
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 80)); });
      expect(showNotification).toHaveBeenCalledTimes(1);
      const data = (showNotification.mock.calls[0]![1] as { data: { creatureId: string; at: string } }).data;
      await act(async () => { onMessage?.({ data: { type: "rpg-notification-click", url: "/journey/notices", ...data } }); });
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')?.textContent).toContain("O mestre revelou esta criatura"));
    } finally {
      hidden.mockRestore();
      Reflect.deleteProperty(navigator, "serviceWorker");
      vi.unstubAllGlobals();
      await table.close();
      localStorage.clear();
    }
  });

  it("o mestre é avisado do que um jogador escreveu, com alerta do sistema, e o toque abre o diário daquele jogador", async () => {
    localStorage.clear();
    const showNotification = vi.fn(async (_title: string, _options: { readonly data?: unknown; readonly [key: string]: unknown }) => undefined);
    let onMessage: ((event: { data: unknown }) => void) | undefined;
    vi.stubGlobal("Notification", Object.assign(function Notification() {}, { permission: "granted", requestPermission: vi.fn(async () => "granted") }));
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
      getRegistration: async () => ({ showNotification }),
      addEventListener: (_type: string, listener: (event: { data: unknown }) => void) => { onMessage = listener; },
      removeEventListener: () => undefined,
    } });
    const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const table = await openTable("live-activity", "master", "/journey");
    try {
      await vi.waitFor(() => expect(Object.keys(localStorage).some((key) => key.startsWith("rpg-companion.activity-notices"))).toBe(true));
      expect(showNotification).not.toHaveBeenCalled();
      const entry = createJournalEntry({ id: asUuid("00000000-0000-4000-8000-0000000000e2"), campaignId, title: "A ponte caiu", body: "x", linkedEntityIds: [], tags: [], createdAt: now });
      if (!entry.ok) throw new Error(entry.error.message);
      expect((await table.repository.saveJournalEntry({ ...entry.value, authorId: asAccountId("player-ana") })).ok).toBe(true);
      await table.refresh({ holdRole: false });
      await vi.waitFor(() => expect(showNotification).toHaveBeenCalledTimes(1));
      const [title, options] = showNotification.mock.calls[0]!;
      expect(title).toContain("Jogador");
      expect(options).toMatchObject({ body: "Escreveu no diário: A ponte caiu", silent: false, data: { activityKey: expect.stringMatching(/^journal:/), url: "/journey/notices" } });
      await table.refresh({ holdRole: false });
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 80)); });
      expect(showNotification).toHaveBeenCalledTimes(1);
      expect(table.container.querySelector('button[aria-label="Notificações: 1 nova"]')).toBeTruthy();
      await act(async () => { onMessage?.({ data: { type: "rpg-notification-click", ...(options.data as object) } }); });
      await vi.waitFor(() => expect(window.location.pathname).toBe("/journey/journal"));
    } finally {
      hidden.mockRestore();
      Reflect.deleteProperty(navigator, "serviceWorker");
      vi.unstubAllGlobals();
      await table.close();
      localStorage.clear();
    }
  });

  it("o mestre tem o sino, sem número enquanto nenhum jogador fez nada", async () => {
    const table = await openTable("live-reveal-master", "master", "/journey/npcs");
    try {
      await vi.waitFor(() => expect(table.container.querySelector('[aria-labelledby="creature-board-title"]')).toBeTruthy());
      expect(table.container.querySelector('button[aria-label="Notificações"]')).toBeTruthy();
      expect(table.container.querySelector('button[aria-label^="Notificações:"]')).toBeNull();
    } finally { await table.close(); }
  });
});
