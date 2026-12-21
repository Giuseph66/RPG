/**
 * Marcadores do Elenco: etiquetas pessoais (ou da mesa) para agrupar criaturas.
 *
 * Um documento por marcador; só o dono escreve. Cada gravação vai pela outbox em
 * `campaigns/{id}/markers`. O alcance (`self`/`master`/`table`) decide quem lê na nuvem.
 */

import {
  MARKERS_PER_ACCOUNT_MAX,
  MARKER_SCHEMA_VERSION,
  toggleMarkerCreature,
  validateMarkerContent,
  type CreatureMarker,
  type MarkerContent,
} from "@domain/campaign/creatures/markers";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { type AccountId, type Uuid } from "@domain/contracts/ids";
import { asRevision, type Revision } from "@domain/contracts/versioning";
import { type Clock } from "@application/ports/clock";
import { type IdGenerator } from "@application/ports/id-generator";
import { type JourneyVisibilityRepository } from "@application/ports/journey-visibility-repository";
import { type TransactionContext, type UnitOfWork } from "@application/ports/unit-of-work";
import { toJsonSnapshot, type SyncOutboxService } from "@application/sync";

export interface MarkerServiceOptions {
  readonly repository: JourneyVisibilityRepository;
  readonly unitOfWork?: UnitOfWork;
  readonly syncOutbox?: SyncOutboxService;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
}

export interface MarkerService {
  /** Tudo o que este aparelho tem da campanha; a tela separa por dono/alcance (`groupMarkers`). */
  list(campaignId: Uuid): Promise<Result<readonly CreatureMarker[], AppError>>;
  create(input: { readonly campaignId: Uuid; readonly accountId: AccountId; readonly isMaster: boolean; readonly content: MarkerContent }): Promise<Result<CreatureMarker, AppError>>;
  /** Só o dono. */
  update(input: { readonly id: Uuid; readonly accountId: AccountId; readonly isMaster: boolean; readonly content: MarkerContent }): Promise<Result<CreatureMarker, AppError>>;
  /** Põe ou tira a criatura do marcador. Só o dono. */
  toggleCreature(input: { readonly id: Uuid; readonly accountId: AccountId; readonly creatureId: Uuid }): Promise<Result<CreatureMarker, AppError>>;
  /** Só o dono. */
  remove(input: { readonly id: Uuid; readonly accountId: AccountId }): Promise<Result<void, AppError>>;
}

export function createMarkerService(options: MarkerServiceOptions): MarkerService {
  const { repository, unitOfWork, syncOutbox, clock, idGenerator } = options;

  function run<T>(fn: (context?: TransactionContext) => Promise<Result<T, AppError>>): Promise<Result<T, AppError>> {
    return unitOfWork ? unitOfWork.run((context) => fn(context)) : fn();
  }

  async function enqueue(campaignId: Uuid, id: string, baseRevision: Revision, payload: CreatureMarker | undefined, context?: TransactionContext): Promise<Result<void, AppError>> {
    if (!syncOutbox) return ok(undefined);
    const snapshot = payload === undefined ? undefined : toJsonSnapshot(payload);
    if (payload !== undefined && snapshot === undefined) return err(appError.validation("marker", "Marcador contém dados não serializáveis."));
    const queued = await syncOutbox.enqueue({
      operationId: idGenerator.commandId(),
      aggregateType: "marker",
      aggregateId: id as Uuid,
      mutation: payload === undefined ? "delete" : "upsert",
      baseRevision,
      scope: { campaignId },
      ...(snapshot === undefined ? {} : { payload: snapshot }),
      createdAt: clock.now(),
    }, context);
    return queued.ok ? ok(undefined) : err(queued.error);
  }

  /** Marcador existente que pertence à conta; qualquer outra coisa é recusada. */
  async function owned(id: Uuid, accountId: AccountId, context?: TransactionContext): Promise<Result<CreatureMarker, AppError>> {
    const found = await repository.get("marker", id, context);
    if (!found.ok) return found;
    if (!found.value) return err(appError.notFound("marker", id));
    if (found.value.accountId !== accountId) return err(appError.validation("accountId", "Só quem criou o marcador pode alterá-lo."));
    return ok(found.value);
  }

  async function persist(next: CreatureMarker, context?: TransactionContext): Promise<Result<CreatureMarker, AppError>> {
    const base = next.revision;
    const saved = await repository.save("marker", next, base, context);
    if (!saved.ok) return saved;
    const queued = await enqueue(next.campaignId, next.id, base, saved.value, context);
    return queued.ok ? saved : queued;
  }

  return {
    list: (campaignId) => repository.list("marker", campaignId),

    create(input) {
      const valid = validateMarkerContent(input.content, input.isMaster);
      if (!valid.ok) return Promise.resolve(valid);
      return run(async (context) => {
        const listed = await repository.list("marker", input.campaignId, context);
        if (!listed.ok) return listed;
        if (listed.value.filter((marker) => marker.accountId === input.accountId).length >= MARKERS_PER_ACCOUNT_MAX) {
          return err(appError.validation("markers", `Você pode ter até ${MARKERS_PER_ACCOUNT_MAX} marcadores nesta jornada.`));
        }
        const now = clock.now();
        return persist({
          id: idGenerator.uuid(),
          campaignId: input.campaignId,
          accountId: input.accountId,
          scope: valid.value.scope,
          name: valid.value.name,
          color: valid.value.color,
          creatureIds: [],
          visibleTo: valid.value.visibleTo ?? [],
          schemaVersion: MARKER_SCHEMA_VERSION,
          revision: asRevision(0),
          createdAt: now,
          updatedAt: now,
        }, context);
      });
    },

    update(input) {
      const valid = validateMarkerContent(input.content, input.isMaster);
      if (!valid.ok) return Promise.resolve(valid);
      return run(async (context) => {
        const current = await owned(input.id, input.accountId, context);
        if (!current.ok) return current;
        const now = clock.now();
        // Quem perde o acesso sai da consulta dele (a lista é por "visibleTo"): não precisa recriar o marcador.
        return persist({ ...current.value, ...valid.value, updatedAt: now }, context);
      });
    },

    toggleCreature(input) {
      return run(async (context) => {
        const current = await owned(input.id, input.accountId, context);
        if (!current.ok) return current;
        const creatureIds = toggleMarkerCreature(current.value, input.creatureId);
        if (!creatureIds.ok) return creatureIds;
        return persist({ ...current.value, creatureIds: creatureIds.value, updatedAt: clock.now() }, context);
      });
    },

    remove(input) {
      return run(async (context) => {
        const current = await owned(input.id, input.accountId, context);
        if (!current.ok) return current;
        const removed = await repository.delete("marker", current.value.id, current.value.revision, context);
        if (!removed.ok) return removed;
        return enqueue(current.value.campaignId, current.value.id, current.value.revision, undefined, context);
      });
    },
  };
}
