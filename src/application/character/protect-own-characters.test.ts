import { describe, expect, it } from "vitest";

import { type OutboxRepository } from "@application/ports/outbox-repository";
import { type CharacterRepository } from "@application/ports/character-repository";
import { type MembershipRepository } from "@application/membership/ports";
import { type Character } from "@domain/contracts/character";
import { appError, err, ok } from "@domain/contracts/errors";
import { minimalCharacter } from "@domain/contracts/fixtures";
import { asAccountId, asIsoTimestamp, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { type SyncOperation } from "@domain/contracts/cloud-sync";

import { protectOwnCharacters } from "./protect-own-characters";

const player = asAccountId("player-1");
const campaignId = asUuid("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");

function setup(characters: readonly Character[], membershipStatus: "active" | "revoked" | "none", past: readonly SyncOperation[] = []) {
  const stored = new Map(characters.map((character) => [character.id, character]));
  const operations: SyncOperation[] = [];
  const cleared: string[] = [];
  const repository = {
    async list() { return ok([...stored.values()].map((character) => ({ id: character.id, name: character.name, campaignId: character.campaignId, ownerUid: character.ownerUid }))); },
    async get(id: string) { return ok(stored.get(id as never)!); },
    async save(character: Character, expected: number) {
      const next = { ...character, revision: asRevision(expected + 1) };
      stored.set(character.id, next);
      return ok(next.revision);
    },
  } as unknown as CharacterRepository;
  const memberships = {
    async getMembership() {
      return membershipStatus === "none"
        ? err(appError.notFound("membership", "x"))
        : ok({ campaignId, accountId: player, role: "player" as const, status: membershipStatus, revision: asRevision(3), createdAt: asIsoTimestamp("2026-12-01T00:00:00.000Z"), updatedAt: asIsoTimestamp("2026-12-01T00:00:00.000Z") });
    },
  } as unknown as Pick<MembershipRepository, "getMembership">;
  const outbox = {
    async get(id: string) { const found = operations.find((operation) => operation.operationId === id); return found ? ok(found) : err(appError.notFound("sync-operation", id)); },
    async enqueue(operation: SyncOperation) { operations.push(operation); return ok(operation); },
    async markSyncing(id: string) { cleared.push(`syncing:${id}`); return ok({} as SyncOperation); },
    async markAcked(id: string) { cleared.push(`acked:${id}`); return ok({} as SyncOperation); },
  } as unknown as OutboxRepository;
  const run = () => protectOwnCharacters({ characters: repository, memberships, outbox, ownerUid: player, clock: { now: () => asIsoTimestamp("2026-12-17T12:00:00.000Z") }, history: async () => ok([...past, ...operations]) });
  return { stored, operations, cleared, run };
}

const linked: Character = { ...minimalCharacter, campaignId, ownerUid: player, revision: asRevision(5) };

describe("protectOwnCharacters", () => {
  it("devolve à conta a ficha presa numa mesa revogada, sem perder nada dela", async () => {
    const { stored, operations, run } = setup([linked], "revoked");
    const result = await run();
    expect(result).toMatchObject({ ok: true, value: { released: [linked.id], copied: 1 } });
    const freed = stored.get(linked.id)!;
    expect(freed.campaignId).toBeUndefined();
    expect(freed).toMatchObject({ name: linked.name, inventory: linked.inventory, classes: linked.classes });
    expect(operations).toEqual([expect.objectContaining({ mutation: "upsert", scope: { ownerUid: player }, baseRevision: 5 })]);
    expect(operations[0]!.payload).not.toHaveProperty("campaignId");
    // Rodar de novo não repete nada: a ficha já não está em mesa nenhuma.
    expect(await run()).toMatchObject({ ok: true, value: { released: [], copied: 0 } });
    expect(operations).toHaveLength(1);
  });

  it("com vínculo ativo só garante a cópia pessoal, uma vez por revisão, e não mexe na ficha local", async () => {
    const { stored, operations, run } = setup([linked], "active");
    expect(await run()).toMatchObject({ ok: true, value: { released: [], copied: 1 } });
    expect(await run()).toMatchObject({ ok: true, value: { copied: 0 } });
    expect(stored.get(linked.id)!.campaignId).toBe(campaignId);
    expect(operations).toHaveLength(1);
    expect(operations[0]).toMatchObject({ scope: { ownerUid: player } });
  });

  it("sem registro de vínculo (ex.: campanha apagada) preserva a ficha e a copia para a conta", async () => {
    const { stored, operations, run } = setup([linked], "none");
    expect(await run()).toMatchObject({ ok: true, value: { released: [], copied: 1 } });
    expect(stored.get(linked.id)!.campaignId).toBe(campaignId);
    expect(operations).toHaveLength(1);
  });

  it("nunca toca em ficha de outra conta nem em ficha sem mesa", async () => {
    const others: Character = { ...linked, id: asUuid("cccccccc-cccc-4ccc-8ccc-cccccccccccc"), ownerUid: asAccountId("someone-else") };
    const { campaignId: _campaignId, ...loose } = linked;
    const { operations, run } = setup([others, { ...loose, id: asUuid("dddddddd-dddd-4ddd-8ddd-dddddddddddd") }], "revoked");
    expect(await run()).toMatchObject({ ok: true, value: { released: [], copied: 0 } });
    expect(operations).toHaveLength(0);
  });

  it("recupera a ficha que o mestre desvinculou depois de o app antigo ter apagado a cópia pessoal", async () => {
    const { campaignId: _campaignId, ...rest } = linked;
    const unlinked: Character = rest;
    const dropped = { aggregateType: "character", aggregateId: unlinked.id, mutation: "delete", status: "acked", scope: { ownerUid: player }, createdAt: asIsoTimestamp("2026-12-10T10:00:00.000Z") } as unknown as SyncOperation;
    const { operations, run, stored } = setup([unlinked], "active", [dropped]);
    expect(await run()).toMatchObject({ ok: true, value: { released: [], copied: 1 } });
    expect(operations).toEqual([expect.objectContaining({ mutation: "upsert", scope: { ownerUid: player } })]);
    expect(stored.get(unlinked.id)!.campaignId).toBeUndefined();
    expect(await run()).toMatchObject({ ok: true, value: { copied: 0 } });
    expect(operations).toHaveLength(1);
  });

  it("não ressuscita ficha que este aparelho nunca teve motivo para recriar", async () => {
    const { campaignId: _campaignId, ...rest } = linked;
    const recreated = [
      { aggregateType: "character", aggregateId: rest.id, mutation: "delete", scope: { ownerUid: player }, createdAt: asIsoTimestamp("2026-12-10T10:00:00.000Z") },
      { aggregateType: "character", aggregateId: rest.id, mutation: "upsert", scope: { ownerUid: player }, createdAt: asIsoTimestamp("2026-12-11T10:00:00.000Z") },
    ] as unknown as SyncOperation[];
    for (const past of [[] as SyncOperation[], recreated]) {
      const { operations, run } = setup([rest], "active", past);
      expect(await run()).toMatchObject({ ok: true, value: { copied: 0 } });
      expect(operations).toHaveLength(0);
    }
  });

  it("não repete a cópia de uma revisão que a gravação normal já mandou para a conta", async () => {
    const mirrored = { aggregateType: "character", aggregateId: linked.id, mutation: "upsert", status: "acked", scope: { ownerUid: player }, payload: { revision: 5 }, createdAt: asIsoTimestamp("2026-12-10T10:00:00.000Z") } as unknown as SyncOperation;
    const done = setup([linked], "active", [mirrored]);
    expect(await done.run()).toMatchObject({ ok: true, value: { copied: 0 } });
    expect(done.operations).toHaveLength(0);
    // Se aquela tentativa falhou, ou é de uma revisão antiga, a cópia é enviada.
    for (const past of [{ ...mirrored, status: "failed" }, { ...mirrored, payload: { revision: 4 } }] as unknown as SyncOperation[]) {
      const retry = setup([linked], "active", [past]);
      expect(await retry.run()).toMatchObject({ ok: true, value: { copied: 1 } });
    }
  });

  it("dá baixa nas cópias que falharam por repetir uma revisão já gravada, e só nelas", async () => {
    const op = (operationId: string, status: string, revision: number) => ({ operationId, aggregateType: "character", aggregateId: linked.id, mutation: "upsert", status, scope: { ownerUid: player }, payload: { revision }, createdAt: asIsoTimestamp("2026-12-10T10:00:00.000Z") }) as unknown as SyncOperation;
    const past = [op("cmd-1", "acked", 5), op("character-private-copy:a", "failed", 5), op("character-private-copy:b", "failed", 9), op("cmd-2", "failed", 5)];
    const { run, cleared } = setup([linked], "active", past);
    expect((await run()).ok).toBe(true);
    expect(cleared).toEqual(["syncing:character-private-copy:a", "acked:character-private-copy:a"]);
  });

  it("dá baixa no conflito antigo que uma gravação posterior da mesma ficha já superou", async () => {
    const at = (minute: number) => asIsoTimestamp(`2026-12-16T12:0${minute}:00.000Z`);
    const upsert = (id: string, minute: number, baseRevision: number, status: SyncOperation["status"]) => ({
      operationId: id, ownerUid: player, aggregateType: "character", aggregateId: linked.id, mutation: "upsert", baseRevision: asRevision(baseRevision),
      payload: { id: linked.id, campaignId, revision: baseRevision + 1 }, status, attempts: 1, createdAt: at(minute), updatedAt: at(minute), dedupeKey: id,
    }) as unknown as SyncOperation;
    const { cleared, run } = setup([linked], "active", [upsert("antigo", 1, 2, "conflict"), upsert("depois", 2, 3, "acked"), upsert("atual", 3, 4, "conflict")]);
    expect((await run()).ok).toBe(true);
    expect(cleared).toEqual(["syncing:antigo", "acked:antigo"]);
  });
});
