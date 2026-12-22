import { describe, expect, it } from "vitest";

import { MARKERS_PER_ACCOUNT_MAX } from "@domain/campaign/creatures/markers";
import { appError, err, ok } from "@domain/contracts/errors";
import { asAccountId, asCommandId, asIsoTimestamp, asUuid, type Uuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { type JourneyVisibilityRepository } from "@application/ports/journey-visibility-repository";
import { type NewSyncOperation, type SyncOutboxService } from "@application/sync";

import { createMarkerService } from "./marker-service";

const campaignId = asUuid("00000000-0000-4000-8000-00000000ca01");
const ana = asAccountId("player-ana");
const bia = asAccountId("player-bia");
const mestre = asAccountId("mestre");
const wolf = asUuid("00000000-0000-4000-8000-0000000000c1");

function setup() {
  const store = new Map<string, { id: string; campaignId: string; revision: number }>();
  const queued: NewSyncOperation[] = [];
  const repository = {
    async list(_kind, id) { return ok([...store.values()].filter((item) => item.campaignId === id) as never); },
    async get(_kind, id) { return ok(store.get(id) as never); },
    async save(_kind, record, expected) {
      const current = store.get(record.id)?.revision ?? 0;
      if (current !== expected) return err(appError.conflict(expected, asRevision(current)));
      const next = { ...record, revision: asRevision(expected + 1) };
      store.set(record.id, next);
      return ok(next as never);
    },
    async delete(_kind, id, expected) {
      const current = store.get(id)?.revision ?? 0;
      if (current !== expected) return err(appError.conflict(expected, asRevision(current)));
      store.delete(id);
      return ok(undefined);
    },
  } as JourneyVisibilityRepository;
  const syncOutbox: SyncOutboxService = { async enqueue(operation) { queued.push(operation); return ok(operation as never); } };
  let sequence = 0;
  const service = createMarkerService({
    repository, syncOutbox,
    clock: { now: () => asIsoTimestamp("2026-12-20T12:00:00.000Z") },
    idGenerator: { uuid: () => asUuid(`00000000-0000-4000-8000-${String(++sequence).padStart(12, "0")}`) as Uuid, commandId: () => asCommandId(`cmd-${++sequence}`) },
  });
  return { service, store, queued };
}

const self = { name: "  Mobs   que eu odeio ", color: "red", scope: "master" } as const;
// Jogador não cria "só eu": todo marcador dele fica visível ao mestre.

describe("MarkerService", () => {
  it("cria, normaliza o nome e envia pela outbox na campanha", async () => {
    const { service, queued } = setup();
    const created = await service.create({ campaignId, accountId: ana, isMaster: false, content: self });
    expect(created.ok && created.value.name).toBe("Mobs que eu odeio");
    expect(created.ok && created.value.revision).toBe(1);
    expect(queued.map((op) => [op.aggregateType, op.mutation, op.baseRevision])).toEqual([["marker", "upsert", 0]]);
    expect(queued[0]!.scope).toEqual({ campaignId });
    expect((await service.list(campaignId)).ok).toBe(true);
  });

  it("só o mestre cria 'table'", async () => {
    const { service } = setup();
    expect((await service.create({ campaignId, accountId: ana, isMaster: false, content: { ...self, scope: "table" } })).ok).toBe(false);
    expect((await service.create({ campaignId, accountId: ana, isMaster: false, content: { ...self, scope: "self" } })).ok).toBe(false);
    expect((await service.create({ campaignId, accountId: mestre, isMaster: true, content: { ...self, scope: "table", visibleTo: ["*"] } })).ok).toBe(true);
  });

  it("recusa passar do limite por conta e campanha, sem afetar outras contas", async () => {
    const { service } = setup();
    for (let index = 0; index < MARKERS_PER_ACCOUNT_MAX; index += 1) {
      expect((await service.create({ campaignId, accountId: ana, isMaster: false, content: self })).ok).toBe(true);
    }
    expect((await service.create({ campaignId, accountId: ana, isMaster: false, content: self })).ok).toBe(false);
    expect((await service.create({ campaignId, accountId: bia, isMaster: false, content: self })).ok).toBe(true);
  });

  it("alterna criatura, atualiza e remove; outra conta é recusada", async () => {
    const { service, queued, store } = setup();
    const created = await service.create({ campaignId, accountId: ana, isMaster: false, content: self });
    if (!created.ok) throw new Error("falhou");
    const id = created.value.id;
    const added = await service.toggleCreature({ id, accountId: ana, creatureId: wolf });
    expect(added.ok && added.value.creatureIds).toEqual([wolf]);
    const removedCreature = await service.toggleCreature({ id, accountId: ana, creatureId: wolf });
    expect(removedCreature.ok && removedCreature.value.creatureIds).toEqual([]);
    const renamed = await service.update({ id, accountId: ana, isMaster: false, content: { name: "Culto", color: "violet", scope: "master" } });
    expect(renamed.ok && [renamed.value.name, renamed.value.scope]).toEqual(["Culto", "master"]);

    expect((await service.toggleCreature({ id, accountId: bia, creatureId: wolf })).ok).toBe(false);
    expect((await service.update({ id, accountId: bia, isMaster: false, content: self })).ok).toBe(false);
    expect((await service.remove({ id, accountId: bia })).ok).toBe(false);
    expect(store.has(id)).toBe(true);

    expect((await service.remove({ id, accountId: ana })).ok).toBe(true);
    expect(store.has(id)).toBe(false);
    expect(queued.at(-1)).toMatchObject({ aggregateType: "marker", mutation: "delete", aggregateId: id });
  });
});
