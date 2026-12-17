/**
 * Itens avulsos da campanha.
 *
 * O jogador sugere (`submitProposal`) e o mestre revisa (`reviewProposal`). Aprovar cria, na mesma
 * transação local, o `CampaignItem` que todos os participantes enxergam. O mestre também pode
 * cadastrar (`createItem`) e ajustar (`updateItem`) itens diretamente, sem passar por sugestão.
 * Cada gravação entra na outbox para chegar às outras contas.
 */

import {
  ITEM_LIMITS,
  ITEM_PROPOSAL_ID_PREFIX,
  ITEM_SCHEMA_VERSION,
  customItemId,
  validateItemDraft,
  type CampaignItem,
  type ItemDraft,
  type ItemProposal,
} from "@domain/campaign/items";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { type AccountId, type RulesetId, type Uuid } from "@domain/contracts/ids";
import { asRevision, type Revision } from "@domain/contracts/versioning";
import { type Clock } from "@application/ports/clock";
import { type IdGenerator } from "@application/ports/id-generator";
import { type JourneyVisibilityKind, type JourneyVisibilityRepository } from "@application/ports/journey-visibility-repository";
import { type TransactionContext, type UnitOfWork } from "@application/ports/unit-of-work";
import { toJsonSnapshot, type SyncOutboxService } from "@application/sync";

export interface ItemServiceOptions {
  readonly repository: JourneyVisibilityRepository;
  readonly unitOfWork?: UnitOfWork;
  readonly syncOutbox?: SyncOutboxService;
  /** Pack de regras em que os itens vivem; vira o `rulesetId` das referências do inventário. */
  readonly rulesetId: () => RulesetId;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

export interface ItemProposalInput {
  readonly campaignId: Uuid;
  readonly proposedBy: AccountId;
  readonly draft: ItemDraft;
  readonly note?: string;
}

export interface ItemProposalListFilter {
  readonly accountId: AccountId;
  readonly scope: "own" | "all";
}

export interface ItemProposalReviewInput {
  readonly campaignId: Uuid;
  readonly proposalId: string;
  readonly expectedRevision: Revision;
  readonly reviewedBy: AccountId;
  readonly reviewerRole: "owner" | "player";
  readonly decision: "approve" | "reject";
  readonly reviewNote?: string;
  /** Versão final ajustada pelo mestre; o rascunho enviado permanece preservado. */
  readonly reviewedDraft?: ItemDraft;
}

export interface ItemProposalReviewResult {
  readonly proposal: ItemProposal;
  readonly item?: CampaignItem;
}

export interface ItemCreateInput {
  readonly campaignId: Uuid;
  readonly createdBy: AccountId;
  readonly draft: ItemDraft;
}

export interface ItemService {
  listItems(campaignId: Uuid): Promise<Result<readonly CampaignItem[], AppError>>;
  /** Cadastro direto do mestre: o item já nasce aprovado. */
  createItem(input: ItemCreateInput): Promise<Result<CampaignItem, AppError>>;
  /** Ajuste do mestre num item aprovado. Fichas que já o usam passam a ver a versão nova. */
  updateItem(item: CampaignItem, draft: ItemDraft): Promise<Result<CampaignItem, AppError>>;
  /** Desativar tira o item da busca e de Regras sem mexer nas fichas; reativar o devolve. */
  setItemDisabled(item: CampaignItem, disabled: boolean): Promise<Result<CampaignItem, AppError>>;
  /** Apaga o item da campanha. Fichas que o tinham passam a mostrá-lo como indisponível, sem efeito. */
  deleteItem(item: CampaignItem): Promise<Result<void, AppError>>;
  submitProposal(input: ItemProposalInput): Promise<Result<ItemProposal, AppError>>;
  listProposals(campaignId: Uuid, filter: ItemProposalListFilter): Promise<Result<readonly ItemProposal[], AppError>>;
  reviewProposal(input: ItemProposalReviewInput): Promise<Result<ItemProposalReviewResult, AppError>>;
}

function normalizeName(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim().replace(/\s+/g, " ");
}

function failure(field: string, message: string): Result<never, AppError> {
  return err(appError.validation(field, message));
}

export function createItemService(options: ItemServiceOptions): ItemService {
  const { repository, unitOfWork, syncOutbox, clock, idGenerator } = options;

  function run<T>(fn: (context?: TransactionContext) => Promise<Result<T, AppError>>): Promise<Result<T, AppError>> {
    return unitOfWork ? unitOfWork.run((context) => fn(context)) : fn();
  }

  async function enqueue(kind: JourneyVisibilityKind, campaignId: Uuid, id: string, baseRevision: Revision, payload: unknown, context?: TransactionContext): Promise<Result<void, AppError>> {
    if (!syncOutbox) return ok(undefined);
    const snapshot = payload === undefined ? undefined : toJsonSnapshot(payload);
    if (payload !== undefined && snapshot === undefined) return err(appError.validation(kind, "Registro de item contém dados não serializáveis."));
    const queued = await syncOutbox.enqueue({
      operationId: idGenerator.commandId(),
      aggregateType: kind,
      aggregateId: id as Uuid,
      mutation: payload === undefined ? "delete" : "upsert",
      baseRevision,
      scope: { campaignId },
      ...(snapshot === undefined ? {} : { payload: snapshot }),
      createdAt: clock.now(),
    }, context);
    return queued.ok ? ok(undefined) : err(queued.error);
  }

  async function persistItem(item: CampaignItem, context?: TransactionContext): Promise<Result<CampaignItem, AppError>> {
    const base = item.revision;
    const saved = await repository.save("campaign-item", item, base, context);
    if (!saved.ok) return saved;
    const queued = await enqueue("campaign-item", item.campaignId, item.id, base, saved.value, context);
    return queued.ok ? saved : queued;
  }

  function duplicateName(items: readonly CampaignItem[], name: string, ignoreId?: string): CampaignItem | undefined {
    const wanted = normalizeName(name);
    return items.find((item) => item.id !== ignoreId && normalizeName(item.draft.name) === wanted);
  }

  function newItem(campaignId: Uuid, createdBy: AccountId, draft: ItemDraft, proposalId?: string): CampaignItem {
    const now = clock.now();
    return {
      id: customItemId(idGenerator.uuid()),
      campaignId,
      schemaVersion: ITEM_SCHEMA_VERSION,
      revision: asRevision(0),
      createdBy,
      rulesetId: options.rulesetId(),
      ...(proposalId ? { proposalId } : {}),
      draft,
      createdAt: now,
      updatedAt: now,
    };
  }

  return {
    listItems: (campaignId) => repository.list("campaign-item", campaignId),

    async createItem(input) {
      const valid = validateItemDraft(input.draft);
      if (!valid.ok) return valid;
      return run(async (context) => {
        const listed = await repository.list("campaign-item", input.campaignId, context);
        if (!listed.ok) return listed;
        const duplicate = duplicateName(listed.value, valid.value.name);
        if (duplicate) return failure("name", `${duplicate.draft.name} já existe entre os itens desta campanha.`);
        return persistItem(newItem(input.campaignId, input.createdBy, valid.value), context);
      });
    },

    async updateItem(item, draft) {
      const valid = validateItemDraft(draft);
      if (!valid.ok) return valid;
      return run(async (context) => {
        const listed = await repository.list("campaign-item", item.campaignId, context);
        if (!listed.ok) return listed;
        const duplicate = duplicateName(listed.value, valid.value.name, item.id);
        if (duplicate) return failure("name", `${duplicate.draft.name} já existe entre os itens desta campanha.`);
        return persistItem({ ...item, draft: valid.value }, context);
      });
    },

    async setItemDisabled(item, disabled) {
      return run((context) => persistItem({ ...item, disabled }, context));
    },

    async deleteItem(item) {
      return run(async (context) => {
        const removed = await repository.delete("campaign-item", item.id, item.revision, context);
        if (!removed.ok) return removed;
        return enqueue("campaign-item", item.campaignId, item.id, item.revision, undefined, context);
      });
    },

    async submitProposal(input) {
      const valid = validateItemDraft(input.draft);
      if (!valid.ok) return valid;
      const note = (input.note ?? "").trim();
      if (note.length > ITEM_LIMITS.note) return failure("note", `A observação aceita até ${ITEM_LIMITS.note} caracteres.`);
      const now = clock.now();
      const proposal: ItemProposal = {
        id: `${ITEM_PROPOSAL_ID_PREFIX}${idGenerator.uuid()}`,
        campaignId: input.campaignId,
        schemaVersion: ITEM_SCHEMA_VERSION,
        revision: asRevision(0),
        proposedBy: input.proposedBy,
        status: "pending",
        draft: valid.value,
        note,
        createdAt: now,
        updatedAt: now,
      };
      return run(async (context) => {
        // Evita repetir uma sugestão que o mestre já aprovou ou que ainda aguarda decisão.
        const [items, proposals] = await Promise.all([
          repository.list("campaign-item", input.campaignId, context),
          repository.list("item-proposal", input.campaignId, context),
        ]);
        if (!items.ok) return items;
        if (!proposals.ok) return proposals;
        const existing = duplicateName(items.value, valid.value.name);
        if (existing) return failure("name", `${existing.draft.name} já existe entre os itens desta campanha.`);
        const wanted = normalizeName(valid.value.name);
        const waiting = proposals.value.find((item) => item.proposedBy === input.proposedBy && item.status === "pending" && normalizeName(item.draft.name) === wanted);
        if (waiting) return failure("name", "Você já enviou uma sugestão com esse nome, e ela aguarda o mestre.");
        const saved = await repository.save("item-proposal", proposal, asRevision(0), context);
        if (!saved.ok) return saved;
        const queued = await enqueue("item-proposal", input.campaignId, proposal.id, asRevision(0), saved.value, context);
        return queued.ok ? saved : queued;
      });
    },

    async listProposals(campaignId, filter) {
      const listed = await repository.list("item-proposal", campaignId);
      return listed.ok ? ok(listed.value.filter((proposal) => filter.scope === "all" || proposal.proposedBy === filter.accountId)) : listed;
    },

    async reviewProposal(input) {
      if (input.reviewerRole !== "owner") return failure("reviewerRole", "Somente o mestre pode revisar uma sugestão.");
      if (input.reviewNote !== undefined && (typeof input.reviewNote !== "string" || input.reviewNote.length > ITEM_LIMITS.note)) return failure("reviewNote", `A nota de revisão aceita até ${ITEM_LIMITS.note} caracteres.`);
      if (input.decision === "reject" && input.reviewedDraft !== undefined) return failure("reviewedDraft", "Só uma sugestão aprovada recebe versão revisada.");
      let reviewedDraft: ItemDraft | undefined;
      if (input.reviewedDraft !== undefined) {
        const valid = validateItemDraft(input.reviewedDraft);
        if (!valid.ok) return valid;
        reviewedDraft = valid.value;
      }
      if (input.decision === "approve" && !unitOfWork) return err(appError.validation("unitOfWork", "A aprovação precisa de uma transação para salvar sugestão e item atomicamente."));
      return run(async (context) => {
        const currentResult = await repository.get("item-proposal", input.proposalId, context);
        if (!currentResult.ok) return currentResult;
        const current = currentResult.value;
        if (!current || current.campaignId !== input.campaignId) return err(appError.notFound("item-proposal", input.proposalId));
        if (current.status !== "pending") {
          if (current.status !== (input.decision === "approve" ? "approved" : "rejected")) return failure("decision", "Esta sugestão já recebeu uma decisão diferente.");
          const item = current.itemId ? await repository.get("campaign-item", current.itemId, context) : undefined;
          if (item && !item.ok) return item;
          return ok({ proposal: current, ...(item?.ok && item.value ? { item: item.value } : {}) });
        }
        if (current.revision !== input.expectedRevision) return err(appError.conflict(input.expectedRevision, current.revision));
        let item: CampaignItem | undefined;
        if (input.decision === "approve") {
          const finalDraft = reviewedDraft ?? current.draft;
          const listed = await repository.list("campaign-item", input.campaignId, context);
          if (!listed.ok) return listed;
          const duplicate = duplicateName(listed.value, finalDraft.name);
          if (duplicate) return failure("reviewedDraft", `${duplicate.draft.name} já existe entre os itens desta campanha.`);
          const persisted = await persistItem(newItem(input.campaignId, input.reviewedBy, finalDraft, current.id), context);
          if (!persisted.ok) return persisted;
          item = persisted.value;
        }
        const now = clock.now();
        const next: ItemProposal = {
          ...current,
          status: input.decision === "approve" ? "approved" : "rejected",
          reviewedBy: input.reviewedBy,
          reviewedAt: now,
          ...(input.reviewNote === undefined || !input.reviewNote.trim() ? {} : { reviewNote: input.reviewNote.trim() }),
          ...(reviewedDraft === undefined ? {} : { reviewedDraft }),
          ...(item ? { itemId: item.id } : {}),
          updatedAt: now,
        };
        const saved = await repository.save("item-proposal", next, input.expectedRevision, context);
        if (!saved.ok) return saved;
        const queued = await enqueue("item-proposal", input.campaignId, next.id, input.expectedRevision, saved.value, context);
        return queued.ok ? ok({ proposal: saved.value, ...(item ? { item } : {}) }) : queued;
      });
    },
  };
}
