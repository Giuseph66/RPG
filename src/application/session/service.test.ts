import { beforeEach, describe, expect, it } from "vitest";

import { asAccountId, asCommandId, asIsoTimestamp, asUuid, type AccountId } from "@domain/contracts/ids";
import { appError, err, type AppError, type Result } from "@domain/contracts/errors";
import { asRevision } from "@domain/contracts/versioning";
import { createSyncOutboxService, type SyncOutboxService } from "@application/sync";
import { IndexedDbOutboxRepository } from "@infrastructure/persistence/indexeddb/outbox-repository";
import { IndexedDbSessionRepository } from "@infrastructure/persistence/indexeddb/session-repository";
import { IndexedDbUnitOfWork } from "@infrastructure/persistence/indexeddb/unit-of-work";
import { openDatabase } from "@infrastructure/persistence/indexeddb/open-database";

import { createSessionService } from "./service";

const now = asIsoTimestamp("2026-09-12T15:30:00.000Z");
const master = asAccountId("master-1");
const player = asAccountId("player-1");
const campaignId = asUuid("10000000-0000-4000-8000-000000000001");
const characterId = asUuid("20000000-0000-4000-8000-000000000001");
let sequence = 0;

const clock = { now: () => now };
const authorization = {
  getCampaignRole: async (_campaign: typeof campaignId, account: AccountId) => account === master ? { ok: true as const, value: "master" as const } : { ok: true as const, value: "player" as const },
};
const ids = {
  uuid: () => asUuid(`30000000-0000-4000-8000-${String(++sequence).padStart(12, "0")}`),
  commandId: () => asCommandId(`session-command-${++sequence}`),
};

async function db(): Promise<IDBDatabase> {
  const result = await openDatabase({ name: `rpg-session-${sequence++}` });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function unwrap<T>(result: Result<T, AppError>): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe("SessionService", () => {
  let database: IDBDatabase;

  beforeEach(async () => { database = await db(); });

  it("cria, inicia, encerra e salva presença offline com snapshots pending", async () => {
    const repository = new IndexedDbSessionRepository(database, clock);
    const outbox = new IndexedDbOutboxRepository(database, clock);
    const service = createSessionService({
      repository, authorization, clock, idGenerator: ids,
      unitOfWork: new IndexedDbUnitOfWork(database), syncOutbox: createSyncOutboxService(outbox),
    });
    const created = await service.create({ campaignId, accountId: master, number: 1, title: "A entrada", attendance: [{ characterId, playerId: player, present: true }] });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.status).toBe("planned");
    const started = await service.start(created.value.id, master);
    expect(started.ok && started.value.status).toBe("active");
    const ended = await service.end(created.value.id, master, "Resumo final");
    expect(ended.ok && ended.value.status).toBe("ended");
    expect(unwrap(await service.list(campaignId))).toHaveLength(1);
    const pending = unwrap(await outbox.listPending());
    expect(pending.length).toBe(3);
    expect(pending.at(-1)).toMatchObject({ aggregateType: "session", mutation: "upsert", baseRevision: 2 });
    expect(pending.at(-1)?.aggregateId).toBe(`${campaignId}/${created.value.id}`);
    expect(pending.at(-1)?.payload).toMatchObject({ summary: "Resumo final", status: "ended" });
  });

  it("edita número, nome e anotações; recusa número inválido e não sobrescreve anotação mudada em outro lugar", async () => {
    const service = createSessionService({ repository: new IndexedDbSessionRepository(database, clock), authorization, clock, idGenerator: ids });
    const { id } = unwrap(await service.create({ campaignId, accountId: master, number: 1 }));
    // Sem nome próprio, o título padrão acompanha o número.
    expect(unwrap(await service.updateDetails(id, master, { number: 4 }))).toMatchObject({ number: 4, title: "Sessão 4" });
    expect(unwrap(await service.updateDetails(id, master, { title: "  A ponte  ", notes: "Início" }, { notes: "" }))).toMatchObject({ number: 4, title: "A ponte", notes: "Início" });
    expect(unwrap(await service.updateDetails(id, master, { title: "" }))).toMatchObject({ title: "Sessão 4" });
    expect(await service.updateDetails(id, master, { number: 0 })).toMatchObject({ ok: false, error: { code: "validation-error" } });
    expect(await service.updateDetails(id, master, { notes: "Texto velho" }, { notes: "" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect(await service.updateDetails(id, player, { notes: "x" })).toMatchObject({ ok: false, error: { code: "membership-forbidden" } });
    // O resumo dos jogadores é outro texto, com a mesma proteção contra sobrescrever o que outro aparelho gravou.
    expect(unwrap(await service.updateDetails(id, master, { summary: "Atravessaram a ponte." }, { summary: "" }))).toMatchObject({ notes: "Início", summary: "Atravessaram a ponte." });
    expect(await service.updateDetails(id, master, { summary: "Outro" }, { summary: "" })).toMatchObject({ ok: false, error: { code: "conflict" } });
    unwrap(await service.start(id, master));
    // Encerrar não copia as anotações do mestre para o texto que os jogadores leem.
    expect(unwrap(await service.end(id, master))).toMatchObject({ status: "ended", notes: "Início", summary: "Atravessaram a ponte." });
    expect(unwrap(await service.updateDetails(id, master, { notes: "Início e fim" }, { notes: "Início" }))).toMatchObject({ status: "ended", notes: "Início e fim", summary: "Atravessaram a ponte." });
  });

  it("guarda cada combate no histórico, e reabrir devolve a sessão com tudo", async () => {
    const service = createSessionService({ repository: new IndexedDbSessionRepository(database, clock), authorization, clock, idGenerator: ids });
    const { id } = unwrap(await service.create({ campaignId, accountId: master, number: 1 }));
    unwrap(await service.start(id, master));
    expect(await service.reopen(id, master)).toMatchObject({ ok: false, error: { code: "validation-error" } });
    const fight = (round: number) => ({ round, combatants: [{ entityType: "character" as const, entityId: characterId, initiative: 7, waiting: true as const }] });
    expect(unwrap(await service.setEncounter(id, master, fight(1))).encounter).toMatchObject({ startedAt: now, combatants: [{ initiative: 0, waiting: true }] });
    unwrap(await service.setEncounter(id, master, fight(3)));
    expect(unwrap(await service.finishCombat(id, master))).toMatchObject({ encounter: undefined, combats: [{ round: 3, startedAt: now, endedAt: now }] });
    // Combate sem ninguém não vira histórico.
    unwrap(await service.setEncounter(id, master, { round: 1, combatants: [] }));
    expect(unwrap(await service.finishCombat(id, master)).combats).toHaveLength(1);
    // Encerrar a sessão no meio da luta guarda a luta.
    unwrap(await service.setEncounter(id, master, fight(2)));
    expect(unwrap(await service.end(id, master, "")).combats).toHaveLength(2);
    const reopened = unwrap(await service.reopen(id, master));
    expect(reopened).toMatchObject({ status: "active", endedAt: undefined, encounter: undefined });
    // Reabrir um combate antigo: volta como combate atual, com a ordem como ficou, e sai do histórico.
    const [first, second] = reopened.combats!;
    expect(await service.reopenCombat(id, master, asUuid("99999999-9999-4999-8999-999999999999"))).toMatchObject({ ok: false, error: { code: "not-found" } });
    const again = unwrap(await service.reopenCombat(id, master, first!.id));
    expect(again).toMatchObject({ encounter: { round: 3, combatants: [{ entityId: characterId }] }, combats: [{ id: second!.id }] });
    expect(again.encounter).not.toHaveProperty("endedAt");
    // Só um combate por vez, e só com a sessão em andamento.
    expect(await service.reopenCombat(id, master, second!.id)).toMatchObject({ ok: false, error: { code: "validation-error" } });
    unwrap(await service.finishCombat(id, master));
    expect(unwrap(await service.list(campaignId))[0]!.combats).toHaveLength(2);
    unwrap(await service.end(id, master));
    expect(await service.reopenCombat(id, master, first!.id)).toMatchObject({ ok: false, error: { code: "validation-error" } });
    expect(await service.reopenCombat(id, player, first!.id)).toMatchObject({ ok: false, error: { code: "membership-forbidden" } });
    unwrap(await service.reopen(id, master));
    expect(unwrap(await service.list(campaignId))[0]!.combats).toHaveLength(2);
  });

  it("dá nome aos combates, mantém a numeração ao reabrir e volta ao padrão com o nome vazio", async () => {
    const service = createSessionService({ repository: new IndexedDbSessionRepository(database, clock), authorization, clock, idGenerator: ids });
    const { id } = unwrap(await service.create({ campaignId, accountId: master, number: 1 }));
    unwrap(await service.start(id, master));
    const fight = (extra: object = {}) => ({ round: 1, combatants: [{ entityType: "character" as const, entityId: characterId, initiative: 5 }], ...extra });
    // O primeiro combate recebe o número 1 sozinho e nasce sem nome (vale o padrão "Combate 1").
    const first = unwrap(await service.setEncounter(id, master, fight()));
    expect(first.encounter).toMatchObject({ number: 1 });
    expect(first.encounter).not.toHaveProperty("name");
    expect(unwrap(await service.setEncounter(id, master, fight({ number: 1, name: "  Emboscada na ponte  " }))).encounter).toMatchObject({ number: 1, name: "Emboscada na ponte" });
    expect(unwrap(await service.finishCombat(id, master)).combats).toMatchObject([{ number: 1, name: "Emboscada na ponte" }]);
    unwrap(await service.setEncounter(id, master, fight()));
    const two = unwrap(await service.finishCombat(id, master));
    expect(two.combats).toMatchObject([{ number: 1 }, { number: 2 }]);
    const [one, second] = two.combats!;
    // Renomear um combate do histórico; nome vazio volta ao padrão.
    expect(unwrap(await service.renameCombat(id, master, second!.id, "  Chefão da torre "))).toMatchObject({ combats: [{ name: "Emboscada na ponte" }, { name: "Chefão da torre", number: 2 }] });
    const reset = unwrap(await service.renameCombat(id, master, second!.id, "   "));
    expect(reset.combats![1]).not.toHaveProperty("name");
    expect(await service.renameCombat(id, master, asUuid("99999999-9999-4999-8999-999999999999"), "x")).toMatchObject({ ok: false, error: { code: "not-found" } });
    expect(await service.renameCombat(id, player, second!.id, "x")).toMatchObject({ ok: false, error: { code: "membership-forbidden" } });
    // Reabrir o 1 devolve nome e número; o próximo combate novo não repete um número já usado.
    expect(unwrap(await service.reopenCombat(id, master, one!.id)).encounter).toMatchObject({ number: 1, name: "Emboscada na ponte" });
    unwrap(await service.finishCombat(id, master));
    expect(unwrap(await service.setEncounter(id, master, fight())).encounter).toMatchObject({ number: 3 });
    // Encerrar a sessão no meio da luta guarda nome e número.
    unwrap(await service.setEncounter(id, master, fight({ number: 3, name: "Fuga" })));
    expect(unwrap(await service.end(id, master)).combats!.at(-1)).toMatchObject({ number: 3, name: "Fuga" });
    // Nome gigante é cortado; número inválido é recusado.
    unwrap(await service.reopen(id, master));
    expect(unwrap(await service.setEncounter(id, master, fight({ name: "x".repeat(200) }))).encounter!.name).toHaveLength(80);
    expect(await service.setEncounter(id, master, fight({ number: 0 }))).toMatchObject({ ok: false, error: { code: "validation-error" } });
  });

  it("rejeita jogador antes de qualquer escrita local", async () => {
    const repository = new IndexedDbSessionRepository(database, clock);
    const service = createSessionService({ repository, authorization, clock, idGenerator: ids });
    const result = await service.create({ campaignId, accountId: player, number: 1 });
    expect(result).toMatchObject({ ok: false, error: { code: "membership-forbidden" } });
    expect(unwrap(await service.list(campaignId))).toHaveLength(0);
  });

  it("persiste a ordem da iniciativa apenas por ação do mestre", async () => {
    const repository = new IndexedDbSessionRepository(database, clock);
    const service = createSessionService({ repository, authorization, clock, idGenerator: ids });
    const created = unwrap(await service.create({ campaignId, accountId: master, number: 2 }));
    unwrap(await service.start(created.id, master));
    const npcId = asUuid("40000000-0000-4000-8000-000000000001");
    const encounter = {
      round: 2,
      activeCombatantKey: "character:" + characterId,
      combatants: [
        { entityType: "character" as const, entityId: characterId, initiative: 14 },
        { entityType: "npc" as const, entityId: npcId, initiative: 11 },
      ],
    };
    const updated = await service.setEncounter(created.id, master, encounter);
    expect(updated.ok && updated.value.encounter).toMatchObject(encounter);
    expect(await service.setEncounter(created.id, player, undefined)).toMatchObject({ ok: false, error: { code: "membership-forbidden" } });
    expect(unwrap(await service.get(created.id)).encounter).toMatchObject(encounter);
  });

  it("rejeita participantes repetidos na ordem do encontro", async () => {
    const repository = new IndexedDbSessionRepository(database, clock);
    const service = createSessionService({ repository, authorization, clock, idGenerator: ids });
    const created = unwrap(await service.create({ campaignId, accountId: master, number: 3 }));
    const duplicated = { round: 1, combatants: [
      { entityType: "character" as const, entityId: characterId, initiative: 12 },
      { entityType: "character" as const, entityId: characterId, initiative: 8 },
    ] };
    expect(await service.setEncounter(created.id, master, duplicated)).toMatchObject({ ok: false, error: { code: "validation-error", field: "encounter" } });
  });

  it("materializa o dono local ao criar sessão de campanha recém-criada", async () => {
    const repository = new IndexedDbSessionRepository(database, clock);
    const local = asAccountId("local-device-1");
    let ownerCalls = 0;
    const service = createSessionService({
      repository,
      authorization: { getCampaignRole: async () => ({ ok: true as const, value: "master" as const }) },
      clock,
      idGenerator: ids,
      localIdentity: { source: "local", accountId: local, email: null, displayName: "Jogador local" },
      ensureLocalOwner: async () => { ownerCalls += 1; return { ok: true as const, value: {} }; },
    });
    const result = await service.create({ campaignId, accountId: local, number: 1 });
    expect(result.ok).toBe(true);
    expect(ownerCalls).toBe(1);
  });

  it("aborta sessão e outbox quando o enqueue falha", async () => {
    const repository = new IndexedDbSessionRepository(database, clock);
    const failing: SyncOutboxService = { enqueue: async () => err(appError.storageUnavailable("outbox indisponível")) };
    const service = createSessionService({ repository, authorization, clock, idGenerator: ids, unitOfWork: new IndexedDbUnitOfWork(database), syncOutbox: failing });
    const result = await service.create({ campaignId, accountId: master, number: 1 });
    expect(result.ok).toBe(false);
    expect(unwrap(await service.list(campaignId))).toHaveLength(0);
  });

  it("protege replay por CAS e mantém fila local sem confirmação remota", async () => {
    const repository = new IndexedDbSessionRepository(database, clock);
    const outboxRepository = new IndexedDbOutboxRepository(database, clock);
    const service = createSessionService({ repository, authorization, clock, idGenerator: ids, syncOutbox: createSyncOutboxService(outboxRepository), unitOfWork: new IndexedDbUnitOfWork(database) });
    const created = unwrap(await service.create({ campaignId, accountId: master, number: 1 }));
    const stale = await repository.save({ ...created, title: "replay" }, asRevision(0));
    expect(stale).toMatchObject({ ok: false, error: { code: "conflict", expectedRevision: 0, actualRevision: 1 } });
    expect(unwrap(await outboxRepository.listPending())).toHaveLength(1);
  });
});
