import { describe, expect, it } from "vitest";

import { emptyItemDraft, isCampaignItem, isCustomEquipmentId, isItemProposal, type ItemDraft } from "@domain/campaign/items";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { asAccountId, asCommandId, asIsoTimestamp, asRulesetId, asUuid, type Uuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { type JourneyVisibilityKind, type JourneyVisibilityRepository } from "@application/ports/journey-visibility-repository";
import { type TransactionContext, type UnitOfWork } from "@application/ports/unit-of-work";
import { type NewSyncOperation, type SyncOutboxService } from "@application/sync";

import { createItemService } from "./item-service";

const campaignId = asUuid("00000000-0000-4000-8000-00000000ca01");
const master = asAccountId("master-1");
const ana = asAccountId("player-ana");
const bia = asAccountId("player-bia");
const amulet: ItemDraft = { ...emptyItemDraft("adventuring-gear"), name: "Amuleto do Corvo", description: "Osso entalhado.", weightGrams: 100, valueCp: 5000, bonuses: [{ kind: "armor-class", amount: 1 }] };

type Row = { id: string; campaignId: string; revision: number };

function memoryRepository(): JourneyVisibilityRepository & { readonly stores: Record<JourneyVisibilityKind, Map<string, Row>> } {
  const stores = Object.fromEntries((["creature", "sighting", "guess", "proposal", "item-proposal", "campaign-item"] as const).map((kind) => [kind, new Map<string, Row>()])) as Record<JourneyVisibilityKind, Map<string, Row>>;
  return {
    stores,
    async list(kind, id) { return ok([...stores[kind].values()].filter((item) => item.campaignId === id) as never); },
    async get(kind, id) { return ok(stores[kind].get(id) as never); },
    async save(kind, record, expected) {
      const current = stores[kind].get(record.id)?.revision ?? 0;
      if (current !== expected) return err(appError.conflict(expected, asRevision(current)));
      const next = { ...record, revision: asRevision(expected + 1) };
      stores[kind].set(record.id, next as never);
      return ok(next as never);
    },
    async delete(kind, id, expected) {
      const current = stores[kind].get(id)?.revision ?? 0;
      if (current !== expected) return err(appError.conflict(expected, asRevision(current)));
      stores[kind].delete(id);
      return ok(undefined);
    },
  };
}

function setup() {
  const repository = memoryRepository();
  const queued: NewSyncOperation[] = [];
  let failItemEnqueue = false;
  const outbox: SyncOutboxService = {
    async enqueue(operation) {
      if (failItemEnqueue && operation.aggregateType === "item-proposal") return err(appError.storageUnavailable("outbox indisponível"));
      queued.push(operation);
      return ok(operation as never);
    },
  };
  // Transação simples: se a operação falhar, desfaz o que ela gravou e enfileirou.
  const unitOfWork: UnitOfWork = {
    async run<T>(operation: (context: TransactionContext) => Promise<Result<T, AppError>>) {
      const before = Object.fromEntries(Object.entries(repository.stores).map(([kind, store]) => [kind, new Map(store)])) as typeof repository.stores;
      const queuedLength = queued.length;
      const result = await operation({ kind: "rpg-transaction" });
      if (!result.ok) {
        for (const kind of Object.keys(repository.stores) as JourneyVisibilityKind[]) {
          repository.stores[kind].clear();
          for (const [id, record] of before[kind]) repository.stores[kind].set(id, record);
        }
        queued.splice(queuedLength);
      }
      return result;
    },
  };
  let sequence = 0;
  const service = createItemService({
    repository,
    syncOutbox: outbox,
    unitOfWork,
    rulesetId: () => asRulesetId("phb-ptbr-local-2017"),
    clock: { now: () => asIsoTimestamp("2026-12-17T12:00:00.000Z") },
    idGenerator: { uuid: () => asUuid(`00000000-0000-4000-8000-${String(++sequence).padStart(12, "0")}`) as Uuid, commandId: () => asCommandId(`cmd-${++sequence}`) },
  });
  return { repository, queued, service, failItemEnqueue: () => { failItemEnqueue = true; } };
}

describe("ItemService", () => {
  it("o jogador envia uma sugestão pendente, privada do autor, e ela vai para a outbox", async () => {
    const { service, queued, repository } = setup();
    const proposal = await service.submitProposal({ campaignId, proposedBy: ana, draft: amulet, note: "  Achado no tesouro.  " });
    expect(proposal.ok).toBe(true);
    if (!proposal.ok) return;
    expect(proposal.value).toMatchObject({ status: "pending", proposedBy: ana, note: "Achado no tesouro." });
    expect(isItemProposal(proposal.value)).toBe(true);
    expect(repository.stores["campaign-item"].size).toBe(0);
    expect(queued.map((item) => item.aggregateType)).toEqual(["item-proposal"]);
    expect(queued[0]!.scope).toEqual({ campaignId });
    // Cada jogador só vê as próprias sugestões; o mestre vê todas.
    await service.submitProposal({ campaignId, proposedBy: bia, draft: { ...amulet, name: "Anel de Prata" } });
    expect((await service.listProposals(campaignId, { accountId: ana, scope: "own" }))).toMatchObject({ ok: true, value: [{ proposedBy: ana }] });
    const all = await service.listProposals(campaignId, { accountId: master, scope: "all" });
    expect(all.ok && all.value).toHaveLength(2);
  });

  it("recusa rascunho inválido, observação longa e nome repetido", async () => {
    const { service } = setup();
    expect(await service.submitProposal({ campaignId, proposedBy: ana, draft: { ...amulet, name: "A" } })).toMatchObject({ ok: false, error: { field: "name" } });
    expect(await service.submitProposal({ campaignId, proposedBy: ana, draft: amulet, note: "x".repeat(501) })).toMatchObject({ ok: false, error: { field: "note" } });
    expect((await service.submitProposal({ campaignId, proposedBy: ana, draft: amulet })).ok).toBe(true);
    expect(await service.submitProposal({ campaignId, proposedBy: ana, draft: { ...amulet, name: "  amuleto  DO corvo" } })).toMatchObject({ ok: false, error: { field: "name" } });
  });

  it("só o mestre aprova, e aprovar cria o item da campanha na mesma transação", async () => {
    const { service, queued, repository } = setup();
    const submitted = await service.submitProposal({ campaignId, proposedBy: ana, draft: amulet });
    if (!submitted.ok) throw new Error("submit");
    const base = { campaignId, proposalId: submitted.value.id, expectedRevision: submitted.value.revision, reviewedBy: master, decision: "approve" as const };
    expect(await service.reviewProposal({ ...base, reviewerRole: "player" })).toMatchObject({ ok: false, error: { field: "reviewerRole" } });
    const reviewed = await service.reviewProposal({ ...base, reviewerRole: "owner", reviewedDraft: { ...amulet, name: "Amuleto do Corvo Negro", valueCp: 9000 }, reviewNote: "Ajustei o preço." });
    expect(reviewed.ok).toBe(true);
    if (!reviewed.ok) return;
    expect(reviewed.value.proposal).toMatchObject({ status: "approved", reviewedBy: master, reviewNote: "Ajustei o preço.", draft: { name: "Amuleto do Corvo" }, reviewedDraft: { name: "Amuleto do Corvo Negro" } });
    expect(reviewed.value.item).toBeDefined();
    const item = reviewed.value.item!;
    expect(isCampaignItem(item)).toBe(true);
    expect(isCustomEquipmentId(item.id)).toBe(true);
    expect(item).toMatchObject({ createdBy: master, proposalId: submitted.value.id, draft: { name: "Amuleto do Corvo Negro", valueCp: 9000 } });
    expect(reviewed.value.proposal.itemId).toBe(item.id);
    expect(repository.stores["campaign-item"].size).toBe(1);
    expect(queued.map((operation) => operation.aggregateType)).toEqual(["item-proposal", "campaign-item", "item-proposal"]);
    // Repetir a mesma decisão é idempotente; decisão contrária não.
    expect(await service.reviewProposal({ ...base, reviewerRole: "owner" })).toMatchObject({ ok: true });
    expect(repository.stores["campaign-item"].size).toBe(1);
    expect(await service.reviewProposal({ ...base, reviewerRole: "owner", decision: "reject" })).toMatchObject({ ok: false, error: { field: "decision" } });
  });

  it("recusar não cria item e guarda a nota do mestre", async () => {
    const { service, repository } = setup();
    const submitted = await service.submitProposal({ campaignId, proposedBy: ana, draft: amulet });
    if (!submitted.ok) throw new Error("submit");
    const reviewed = await service.reviewProposal({ campaignId, proposalId: submitted.value.id, expectedRevision: submitted.value.revision, reviewedBy: master, reviewerRole: "owner", decision: "reject", reviewNote: "Forte demais." });
    expect(reviewed).toMatchObject({ ok: true, value: { proposal: { status: "rejected", reviewNote: "Forte demais." } } });
    expect(repository.stores["campaign-item"].size).toBe(0);
    expect(await service.reviewProposal({ campaignId, proposalId: submitted.value.id, expectedRevision: submitted.value.revision, reviewedBy: master, reviewerRole: "owner", decision: "reject", reviewedDraft: amulet })).toMatchObject({ ok: false });
  });

  it("detecta conflito de revisão e não cria item duplicado com o mesmo nome", async () => {
    const { service, repository } = setup();
    const first = await service.submitProposal({ campaignId, proposedBy: ana, draft: amulet });
    if (!first.ok) throw new Error("submit");
    const stale = await service.reviewProposal({ campaignId, proposalId: first.value.id, expectedRevision: asRevision(7), reviewedBy: master, reviewerRole: "owner", decision: "approve" });
    expect(stale).toMatchObject({ ok: false, error: { code: "conflict" } });
    expect((await service.createItem({ campaignId, createdBy: master, draft: { ...amulet, name: "Anel de Prata" } })).ok).toBe(true);
    const second = await service.submitProposal({ campaignId, proposedBy: bia, draft: { ...amulet, name: "Amuleto do Corvo" } });
    if (!second.ok) throw new Error("submit second");
    const duplicate = await service.reviewProposal({ campaignId, proposalId: second.value.id, expectedRevision: second.value.revision, reviewedBy: master, reviewerRole: "owner", decision: "approve", reviewedDraft: { ...amulet, name: "ANEL de prata" } });
    expect(duplicate).toMatchObject({ ok: false, error: { field: "reviewedDraft" } });
    expect(repository.stores["campaign-item"].size).toBe(1);
  });

  it("desfaz a aprovação inteira se a outbox da sugestão falhar", async () => {
    const { service, repository, failItemEnqueue } = setup();
    const submitted = await service.submitProposal({ campaignId, proposedBy: ana, draft: amulet });
    if (!submitted.ok) throw new Error("submit");
    failItemEnqueue();
    const reviewed = await service.reviewProposal({ campaignId, proposalId: submitted.value.id, expectedRevision: submitted.value.revision, reviewedBy: master, reviewerRole: "owner", decision: "approve" });
    expect(reviewed.ok).toBe(false);
    expect(repository.stores["campaign-item"].size).toBe(0);
    expect(repository.stores["item-proposal"].get(submitted.value.id)).toMatchObject({ status: "pending" });
  });

  it("o mestre cadastra e ajusta itens direto, sem sugestão", async () => {
    const { service, queued } = setup();
    const created = await service.createItem({ campaignId, createdBy: master, draft: amulet });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(queued.map((operation) => operation.aggregateType)).toEqual(["campaign-item"]);
    const updated = await service.updateItem(created.value, { ...amulet, valueCp: 123 });
    expect(updated).toMatchObject({ ok: true, value: { draft: { valueCp: 123 }, revision: 2 } });
    expect(await service.updateItem(updated.ok ? updated.value : created.value, { ...amulet, name: "" })).toMatchObject({ ok: false });
    const listed = await service.listItems(campaignId);
    expect(listed.ok && listed.value).toHaveLength(1);
  });

  it("desativa, reativa e exclui um item aprovado, avisando a nuvem", async () => {
    const { service, queued, repository } = setup();
    const created = await service.createItem({ campaignId, createdBy: master, draft: amulet });
    if (!created.ok) throw new Error("create");
    const off = await service.setItemDisabled(created.value, true);
    expect(off).toMatchObject({ ok: true, value: { disabled: true, revision: 2 } });
    if (!off.ok) return;
    const on = await service.setItemDisabled(off.value, false);
    expect(on).toMatchObject({ ok: true, value: { disabled: false, revision: 3 } });
    if (!on.ok) return;
    // Excluir com uma versão antiga não apaga nada.
    expect((await service.deleteItem(created.value)).ok).toBe(false);
    expect(repository.stores["campaign-item"].size).toBe(1);
    expect((await service.deleteItem(on.value)).ok).toBe(true);
    expect(repository.stores["campaign-item"].size).toBe(0);
    expect(queued.at(-1)).toMatchObject({ aggregateType: "campaign-item", mutation: "delete", baseRevision: 3, scope: { campaignId } });
    // O nome fica livre para um item novo.
    expect((await service.createItem({ campaignId, createdBy: master, draft: amulet })).ok).toBe(true);
  });
});

