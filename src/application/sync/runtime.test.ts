import { describe, expect, it, vi } from "vitest";

import { type AuthPort, type AuthSession } from "@application/ports/auth-port";
import { type Clock } from "@application/ports/clock";
import { type OutboxRepository } from "@application/ports/outbox-repository";
import { type RemoteSyncAdapter } from "@application/ports/remote-sync-adapter";
import { asIsoTimestamp } from "@domain/contracts/ids";
import { appError } from "@domain/contracts/errors";
import { createSessionGatedOutboxRepository } from "./index";
import { createSyncRuntime, type SyncRuntimeEventTarget } from "./runtime";

const clock: Clock = { now: () => asIsoTimestamp("2026-09-12T12:00:00.000Z") };

class FakeAuth implements AuthPort {
  private session: AuthSession | null = null;
  private readonly listeners = new Set<(session: AuthSession | null) => void>();

  currentSession(): AuthSession | null { return this.session; }
  observeSession(listener: (session: AuthSession | null) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  setSession(session: AuthSession | null): void {
    this.session = session;
    for (const listener of this.listeners) listener(session);
  }
  registerWithEmailAndPassword = vi.fn();
  signInWithEmailAndPassword = vi.fn();
  signOut = vi.fn();
}

function events(): SyncRuntimeEventTarget & { emit(type: "online" | "offline"): void } {
  const handlers = new Map<string, Set<() => void>>();
  return {
    addEventListener(type, listener) { const set = handlers.get(type) ?? new Set(); set.add(listener); handlers.set(type, set); },
    removeEventListener(type, listener) { handlers.get(type)?.delete(listener); },
    emit(type) { for (const listener of handlers.get(type) ?? []) listener(); },
  };
}

function emptyOutbox(): OutboxRepository {
  return {
    enqueue: vi.fn(async (operation) => ({ ok: true as const, value: operation })),
    get: vi.fn(),
    listPending: vi.fn(async () => ({ ok: true as const, value: [] })),
    markSyncing: vi.fn(),
    markAcked: vi.fn(),
    markConflict: vi.fn(),
    markFailed: vi.fn(),
  } as unknown as OutboxRepository;
}

const session = (uid: string): AuthSession => ({ uid, email: `${uid}@example.test` });

describe("SyncRuntime", () => {
  it("fica signed-out e não enfileira operação cloud sem sessão", async () => {
    const auth = new FakeAuth();
    const raw = emptyOutbox();
    const gated = createSessionGatedOutboxRepository(raw, auth);
    const operation = { operationId: "op", aggregateType: "campaign", aggregateId: "campaign", mutation: "delete", baseRevision: 0, createdAt: clock.now() } as never;

    await gated.enqueue(operation);
    expect(raw.enqueue).not.toHaveBeenCalled();
    auth.setSession(session("owner"));
    await gated.enqueue(operation);
    expect(raw.enqueue).toHaveBeenCalledWith(expect.objectContaining({ ownerUid: "owner" }), undefined);
    auth.setSession(null);
    const runtime = createSyncRuntime({ auth, outbox: raw, clock, createAdapter: vi.fn(() => undefined), isOnline: () => true });
    expect(runtime.snapshot.state).toBe("signed-out");
    expect(runtime.snapshot.uid).toBeUndefined();
    runtime.dispose();
  });

  it("cria worker no login, drena pendências e troca o escopo no logout/login", async () => {
    const auth = new FakeAuth();
    const outbox = emptyOutbox();
    const adapters: string[] = [];
    const adapter = (uid: string): RemoteSyncAdapter => ({
      isAvailable: () => true,
      apply: vi.fn(),
    });
    const createAdapter = vi.fn((uid: string) => { adapters.push(uid); return adapter(uid); });
    const runtime = createSyncRuntime({ auth, outbox, clock, createAdapter, isOnline: () => true });

    auth.setSession(session("master"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(createAdapter).toHaveBeenCalledWith("master");
    expect(outbox.listPending).toHaveBeenCalled();
    expect(runtime.snapshot.state).toBe("ready");

    auth.setSession(null);
    expect(runtime.snapshot.state).toBe("signed-out");
    auth.setSession(session("player"));
    expect(runtime.snapshot.uid).toBe("player");
    expect(adapters).toEqual(["master", "player"]);
    runtime.dispose();
  });

  it("conta salva e não confirmada não fala com a nuvem; ao confirmar, sincroniza", () => {
    const auth = new FakeAuth();
    auth.setSession({ ...session("a"), access: "recovering" });
    const createAdapter = vi.fn(() => undefined);
    const runtime = createSyncRuntime({ auth, outbox: emptyOutbox(), clock, createAdapter, isOnline: () => true, events: events() });
    expect(runtime.snapshot).toMatchObject({ state: "offline", uid: "a" });
    expect(createAdapter).not.toHaveBeenCalled();
    auth.setSession(session("a"));
    expect(createAdapter).toHaveBeenCalledWith("a");
    runtime.dispose();
  });

  it("pausa offline, retoma no evento online e remove handlers ao encerrar", async () => {
    const auth = new FakeAuth();
    const target = events();
    let online = false;
    const createAdapter = vi.fn((): RemoteSyncAdapter => ({ isAvailable: () => true, apply: vi.fn() }));
    const runtime = createSyncRuntime({ auth, outbox: emptyOutbox(), clock, createAdapter, isOnline: () => online, events: target });
    auth.setSession(session("uid"));
    expect(runtime.snapshot.state).toBe("offline");
    online = true;
    target.emit("online");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(createAdapter).toHaveBeenCalledTimes(1);
    expect(runtime.snapshot.state).toBe("ready");
    online = false;
    target.emit("offline");
    expect(runtime.snapshot.state).toBe("offline");
    runtime.dispose();
    target.emit("online");
    expect(createAdapter).toHaveBeenCalledTimes(1);
  });

  it("puxa após login, reage ao listener remoto e encerra listener no logout", async () => {
    const auth = new FakeAuth();
    const outbox = emptyOutbox();
    let notifyRemote: (() => void) | undefined;
    const stopRemote = vi.fn();
    const adapter: RemoteSyncAdapter = {
      isAvailable: () => true,
      apply: vi.fn(async () => ({ ok: true as const, value: { kind: "acked" as const, remoteRevision: 1 as never } })),
      pull: vi.fn(async () => ({ ok: true as const, value: { records: [] } })),
      subscribe: vi.fn((listener: () => void) => { notifyRemote = listener; return stopRemote; }),
    };
    const hydration = {
      hydrate: vi.fn(async () => ({ ok: true as const, value: { received: 0, applied: 0, skipped: 0, conflicts: [] } })),
    };
    const runtime = createSyncRuntime({ auth, outbox, clock, createAdapter: () => adapter, hydration, isOnline: () => true });
    auth.setSession(session("player"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(adapter.pull).toHaveBeenCalledTimes(1);
    expect(hydration.hydrate).toHaveBeenCalledWith(expect.objectContaining({ ownerUid: "player", pull: { records: [] } }));
    notifyRemote?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(adapter.pull).toHaveBeenCalledTimes(2);
    auth.setSession(null);
    expect(stopRemote).toHaveBeenCalledTimes(1);
    runtime.dispose();
  });

  it("tempo real: hidrata o update do listener sem reler o remoto e gravação local só envia", async () => {
    const auth = new FakeAuth();
    const outbox = emptyOutbox();
    let notifyRemote: ((update?: { readonly records: readonly never[] }) => void) | undefined;
    const adapter: RemoteSyncAdapter = {
      isAvailable: () => true,
      apply: vi.fn(),
      pull: vi.fn(async () => ({ ok: true as const, value: { records: [] } })),
      subscribe: vi.fn((listener) => { notifyRemote = listener; return () => undefined; }),
    };
    const hydration = {
      hydrate: vi.fn(async () => ({ ok: true as const, value: { received: 1, applied: 1, skipped: 0, conflicts: [], touched: ["sighting:k1__player"] } })),
    };
    const runtime = createSyncRuntime({ auth, outbox, clock, createAdapter: () => adapter, hydration, isOnline: () => true });
    auth.setSession(session("player"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(adapter.pull).toHaveBeenCalledTimes(1);
    const update = { records: [] };
    notifyRemote?.(update);
    await vi.waitFor(() => expect(hydration.hydrate).toHaveBeenCalledWith(expect.objectContaining({ pull: update })));
    await vi.waitFor(() => expect(runtime.snapshot.lastHydration?.touched).toEqual(["sighting:k1__player"]));
    runtime.notifyPending();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(adapter.pull).toHaveBeenCalledTimes(1);
    expect(outbox.listPending).toHaveBeenCalled();
    runtime.dispose();
  });

  it("expõe erro de hidratação em tempo real em vez de manter o cabeçalho como sincronizado", async () => {
    const auth = new FakeAuth();
    const outbox = emptyOutbox();
    let notifyRemote: (() => void) | undefined;
    const adapter: RemoteSyncAdapter = {
      isAvailable: () => true,
      apply: vi.fn(),
      pull: vi.fn(async () => ({ ok: true as const, value: { records: [] } })),
      subscribe: vi.fn((listener) => { notifyRemote = listener; return () => undefined; }),
    };
    const hydration = { hydrate: vi.fn(async () => ({ ok: false as const, error: appError.storageUnavailable("Permissão negada no registro remoto.") })) };
    const runtime = createSyncRuntime({ auth, outbox, clock, createAdapter: () => adapter, hydration, isOnline: () => true });
    auth.setSession(session("player"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    notifyRemote?.();
    await vi.waitFor(() => expect(runtime.snapshot.state).toBe("error"));
    expect(runtime.snapshot.lastError?.message).toBe("Permissão negada no registro remoto.");
    runtime.dispose();
  });

  it("envia a fila mesmo quando a leitura remota falha", async () => {
    const auth = new FakeAuth();
    const outbox = emptyOutbox();
    const operation = {
      operationId: "character-backfill",
      ownerUid: "player",
      aggregateType: "character",
      aggregateId: "character-1",
      mutation: "upsert",
      baseRevision: 0,
      payload: { id: "character-1" },
      status: "pending",
      attempts: 0,
      createdAt: clock.now(),
      updatedAt: clock.now(),
    } as never;
    outbox.listPending = vi.fn(async () => ({ ok: true as const, value: [operation] }));
    outbox.markSyncing = vi.fn(async () => ({ ok: true as const, value: operation }));
    outbox.markAcked = vi.fn(async () => ({ ok: true as const, value: operation }));
    const apply = vi.fn(async () => ({ ok: true as const, value: { kind: "acked" as const, remoteRevision: 1 as never } }));
    const adapter: RemoteSyncAdapter = {
      isAvailable: () => true,
      apply,
      pull: vi.fn(async () => ({ ok: false as const, error: { code: "remote-error", message: "Índice ausente", retryable: false } as never })),
    };
    const hydration = { hydrate: vi.fn() };
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const runtime = createSyncRuntime({ auth, outbox, clock, createAdapter: () => adapter, hydration, isOnline: () => true });

    auth.setSession(session("player"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ operationId: "character-backfill" }));
    expect(runtime.snapshot.state).toBe("error");
    expect(runtime.snapshot.lastError?.message).toBe("Índice ausente");
    expect(errorLog).toHaveBeenCalledWith("[sync] Leitura remota falhou", expect.objectContaining({ message: "Índice ausente" }));
    errorLog.mockRestore();
    runtime.dispose();
  });

  it("sinaliza pull parcial depois de hidratar e não anuncia sincronização completa", async () => {
    const auth = new FakeAuth();
    const outbox = emptyOutbox();
    const adapter: RemoteSyncAdapter = {
      isAvailable: () => true,
      apply: vi.fn(),
      pull: vi.fn(async () => ({ ok: true as const, value: {
        records: [],
        partial: { deniedCollections: ["c1:creature"], message: "Coleção recusada; snapshot local preservado." },
      } })),
    };
    const hydration = { hydrate: vi.fn(async () => ({ ok: true as const, value: { received: 0, applied: 0, skipped: 0, conflicts: [] } })) };
    const runtime = createSyncRuntime({ auth, outbox, clock, createAdapter: () => adapter, hydration, isOnline: () => true });
    auth.setSession(session("master"));
    await vi.waitFor(() => expect(runtime.snapshot.state).toBe("error"));
    expect(hydration.hydrate).toHaveBeenCalled();
    expect(runtime.snapshot.lastError?.message).toContain("Coleção recusada");
    runtime.dispose();
  });

  it("reaplica a mudança remota que chegou enquanto havia gravação local a caminho", async () => {
    const auth = new FakeAuth();
    const outbox = emptyOutbox();
    let notifyRemote: ((update?: { readonly records: readonly never[] }) => void) | undefined;
    const adapter: RemoteSyncAdapter = {
      isAvailable: () => true,
      apply: vi.fn(),
      pull: vi.fn(async () => ({ ok: true as const, value: { records: [] } })),
      subscribe: vi.fn((listener) => { notifyRemote = listener; return () => undefined; }),
    };
    let blocked = true;
    const hydration = { hydrate: vi.fn(async (input: { readonly pull: unknown }) => {
      const live = "visibleCampaigns" in (input.pull as object) || !blocked;
      return { ok: true as const, value: { received: 1, applied: live && !blocked ? 1 : 0, skipped: 1, conflicts: live && blocked ? [{ aggregateType: "character" as const, aggregateId: "ficha", remoteRevision: 3, message: "pendente" }] : [] } };
    }) };
    const runtime = createSyncRuntime({ auth, outbox, clock, createAdapter: () => adapter, hydration, isOnline: () => true });
    auth.setSession(session("player"));
    await vi.waitFor(() => expect(runtime.snapshot).toMatchObject({ state: "ready", lastHydration: expect.anything() }));
    const initial = runtime.snapshot.lastHydration;
    notifyRemote?.({ records: [], visibleCampaigns: [] } as never);
    await vi.waitFor(() => expect(hydration.hydrate).toHaveBeenCalledTimes(2));
    blocked = false;
    runtime.notifyPending();
    await vi.waitFor(() => expect(hydration.hydrate).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(runtime.snapshot.lastHydration?.applied).toBe(1));
    expect(runtime.snapshot.lastHydration).not.toBe(initial);
    runtime.dispose();
  });

  it("leitura completa sem novidade não troca a última hidratação", async () => {
    const auth = new FakeAuth();
    const adapter: RemoteSyncAdapter = { isAvailable: () => true, apply: vi.fn(), pull: vi.fn(async () => ({ ok: true as const, value: { records: [] } })) };
    const hydration = { hydrate: vi.fn(async () => ({ ok: true as const, value: { received: 0, applied: 0, skipped: 0, conflicts: [] } })) };
    const runtime = createSyncRuntime({ auth, outbox: emptyOutbox(), clock, createAdapter: () => adapter, hydration, isOnline: () => true });
    auth.setSession(session("player"));
    await vi.waitFor(() => expect(runtime.snapshot).toMatchObject({ state: "ready", lastHydration: expect.anything() }));
    const first = runtime.snapshot.lastHydration;
    expect(first).toBeDefined();
    await runtime.run();
    expect(hydration.hydrate).toHaveBeenCalledTimes(2);
    expect(runtime.snapshot.lastHydration).toBe(first);
    runtime.dispose();
  });

  it("agenda sozinho a nova tentativa de um envio que falhou por rede", async () => {
    const auth = new FakeAuth();
    const outbox = emptyOutbox();
    const operation = { operationId: "op", ownerUid: "player", aggregateType: "character", aggregateId: "ficha", mutation: "upsert", baseRevision: 0, payload: {}, status: "pending", attempts: 0, createdAt: clock.now(), updatedAt: clock.now(), dedupeKey: "op" } as never as { status: string };
    const stored: { current?: Record<string, unknown> } = { current: operation as never };
    outbox.listPending = vi.fn(async () => ({ ok: true as const, value: stored.current ? [stored.current] : [] })) as never;
    outbox.markSyncing = vi.fn(async () => ({ ok: true as const, value: stored.current = { ...stored.current, status: "syncing", attempts: 1 } })) as never;
    outbox.markFailed = vi.fn(async (_id, failure) => ({ ok: true as const, value: stored.current = { ...stored.current, status: "failed", nextRetryAt: clock.now(), lastError: failure.message } })) as never;
    outbox.markAcked = vi.fn(async () => { const value = { ...stored.current, status: "acked" }; stored.current = undefined; return { ok: true as const, value }; }) as never;
    const apply = vi.fn()
      .mockResolvedValueOnce({ ok: false, error: { code: "remote-network", message: "sem rede", retryable: true } })
      .mockResolvedValue({ ok: true, value: { kind: "acked", remoteRevision: 1 } });
    const silent = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const runtime = createSyncRuntime({ auth, outbox, clock, createAdapter: () => ({ isAvailable: () => true, apply }), isOnline: () => true });
    auth.setSession(session("player"));
    await vi.waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(apply).toHaveBeenCalledTimes(2), { timeout: 3000 });
    await vi.waitFor(() => expect(runtime.snapshot.state).toBe("ready"));
    runtime.dispose();
    silent.mockRestore();
  });
});
