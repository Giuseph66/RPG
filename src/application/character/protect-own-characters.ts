import { type CharacterRepository } from "@application/ports/character-repository";
import { type OutboxRepository } from "@application/ports/outbox-repository";
import { type Clock } from "@application/ports/clock";
import { type MembershipRepository } from "@application/membership/ports";
import { createPendingSyncOperation, toJsonSnapshot } from "@application/sync";
import { type SyncOperation } from "@domain/contracts/cloud-sync";
import { type Character } from "@domain/contracts/character";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { asCommandId, type AccountId, type Uuid } from "@domain/contracts/ids";
import { asRevision, type Revision } from "@domain/contracts/versioning";

import { asPrivateCopy, isOwnCharacter } from "./private-copy";

export interface ProtectOwnCharactersOptions {
  readonly characters: CharacterRepository;
  readonly memberships: Pick<MembershipRepository, "getMembership">;
  readonly outbox: OutboxRepository;
  readonly ownerUid: AccountId;
  readonly clock: Clock;
  /** Histórico da fila deste aparelho: mostra quando a cópia pessoal foi apagada e nunca recriada. */
  readonly history?: () => Promise<Result<readonly SyncOperation[], AppError>>;
}

/** Fichas cuja última operação sobre a cópia pessoal desta conta, neste aparelho, foi apagá-la. */
function droppedPrivateCopies(history: readonly SyncOperation[], ownerUid: AccountId): ReadonlySet<string> {
  const latest = new Map<string, SyncOperation>();
  for (const operation of history) {
    if (operation.aggregateType !== "character" || operation.scope?.campaignId !== undefined || operation.scope?.ownerUid !== ownerUid) continue;
    const previous = latest.get(String(operation.aggregateId));
    if (!previous || operation.createdAt >= previous.createdAt) latest.set(String(operation.aggregateId), operation);
  }
  return new Set([...latest].filter(([, operation]) => operation.mutation === "delete").map(([id]) => id));
}

export interface ProtectOwnCharactersReport {
  /** Fichas que saíram de uma mesa em que o acesso foi revogado e voltaram para a conta. */
  readonly released: readonly Uuid[];
  /** Cópias pessoais enviadas para a fila nesta passada. */
  readonly copied: number;
}

/**
 * Cuida das fichas desta conta que estão (ou estavam) numa mesa. Roda depois de cada leitura da nuvem:
 *
 * - **Acesso revogado:** a ficha continua neste aparelho, sai da mesa e volta para a conta pessoal. É o que
 *   recupera fichas que ficaram presas numa mesa da qual o jogador foi tirado.
 * - **Vinculada a uma mesa:** garante a cópia pessoal (fichas vinculadas antes de o app passar a mantê-la).
 * - **Tirada da mesa sem cópia:** se este aparelho apagou a cópia pessoal ao vincular (app antigo) e nunca a
 *   recriou, a ficha local volta para a conta.
 *
 * Cada revisão é copiada no máximo uma vez, então repetir a passada não enche a fila.
 */
export async function protectOwnCharacters(options: ProtectOwnCharactersOptions): Promise<Result<ProtectOwnCharactersReport, AppError>> {
  const listed = await options.characters.list();
  if (!listed.ok) return listed;
  const released: Uuid[] = [];
  let copied = 0;

  // Revisões que este aparelho já mandou (ou vai mandar) para a conta pela gravação normal da ficha.
  function alreadyCopied(character: Character, past: readonly SyncOperation[]): boolean {
    return past.some((operation) => operation.aggregateType === "character" && operation.mutation === "upsert" && String(operation.aggregateId) === String(character.id) &&
      operation.scope?.campaignId === undefined && operation.scope?.ownerUid === options.ownerUid && operation.status !== "failed" &&
      Number((operation.payload as { readonly revision?: unknown } | undefined)?.revision ?? -1) >= character.revision);
  }

  async function queueCopy(character: Character, baseRevision: Revision): Promise<Result<void, AppError>> {
    if (alreadyCopied(character, sent)) return ok(undefined);
    const operationId = asCommandId(`character-private-copy:${options.ownerUid}:${character.id}:${character.revision}`);
    const existing = await options.outbox.get(operationId);
    if (existing.ok) return ok(undefined);
    if (existing.error.code !== "not-found") return existing;
    const payload = toJsonSnapshot(asPrivateCopy(character, options.ownerUid));
    if (payload === undefined) return err(appError.validation("character", "A ficha contém dados que não podem ser sincronizados."));
    const operation = createPendingSyncOperation({
      operationId,
      aggregateType: "character",
      aggregateId: character.id,
      mutation: "upsert",
      baseRevision,
      scope: { ownerUid: options.ownerUid },
      payload,
      createdAt: options.clock.now(),
    });
    if (!operation.ok) return operation;
    const queued = await options.outbox.enqueue(operation.value);
    if (!queued.ok) return queued;
    copied += 1;
    return ok(undefined);
  }

  const history = options.history ? await options.history() : ok([] as readonly SyncOperation[]);
  if (!history.ok) return history;
  const dropped = droppedPrivateCopies(history.value, options.ownerUid);
  const sent = history.value;

  // Cópias de garantia que falharam só por repetirem uma revisão já gravada: dá baixa, para não ficarem como erro.
  for (const operation of sent) {
    if (operation.status !== "failed" || !String(operation.operationId).startsWith("character-private-copy:")) continue;
    const revision = Number((operation.payload as { readonly revision?: unknown } | undefined)?.revision ?? Number.NaN);
    const covered = sent.some((other) => other !== operation && other.status === "acked" && other.mutation === "upsert" && other.aggregateType === "character" &&
      String(other.aggregateId) === String(operation.aggregateId) && other.scope?.campaignId === undefined && other.scope?.ownerUid === options.ownerUid &&
      Number((other.payload as { readonly revision?: unknown } | undefined)?.revision ?? -1) >= revision);
    if (!covered) continue;
    const started = await options.outbox.markSyncing(operation.operationId);
    if (!started.ok) return started;
    const done = await options.outbox.markAcked(operation.operationId);
    if (!done.ok) return done;
  }

  // Conflitos de ficha de antes da mescla por campo: se uma gravação posterior da mesma ficha já subiu, ela leva o
  // estado inteiro que a pessoa manteve. Sem dar baixa, o aparelho mostraria erro de sincronização para sempre.
  const destination = (operation: SyncOperation) => operation.scope?.campaignId ?? (operation.payload as { readonly campaignId?: unknown } | undefined)?.campaignId;
  const queueOwner = (operation: SyncOperation) => (operation as SyncOperation & { readonly ownerUid?: unknown }).ownerUid;
  for (const operation of sent) {
    if (operation.status !== "conflict" || operation.aggregateType !== "character" || operation.mutation !== "upsert" || queueOwner(operation) !== options.ownerUid) continue;
    const superseded = sent.some((other) => other.status === "acked" && other.aggregateType === "character" && other.mutation === "upsert" && queueOwner(other) === options.ownerUid &&
      String(other.aggregateId) === String(operation.aggregateId) && destination(other) === destination(operation) && other.baseRevision > operation.baseRevision && other.createdAt > operation.createdAt);
    if (!superseded) continue;
    const started = await options.outbox.markSyncing(operation.operationId);
    if (!started.ok) return started;
    const done = await options.outbox.markAcked(operation.operationId);
    if (!done.ok) return done;
  }

  for (const summary of listed.value) {
    const lost = dropped.has(String(summary.id));
    if ((summary.campaignId === undefined && !lost) || !isOwnCharacter(summary, options.ownerUid)) continue;
    const loaded = await options.characters.get(summary.id);
    if (!loaded.ok) return loaded;
    const character = loaded.value;
    if (!isOwnCharacter(character, options.ownerUid)) continue;
    if (character.campaignId === undefined) {
      // Saiu da mesa (o mestre desvinculou) sem a cópia pessoal que o app antigo apagou: sobe de novo.
      if (lost) {
        const queued = await queueCopy(character, character.revision);
        if (!queued.ok) return queued;
      }
      continue;
    }

    const membership = await options.memberships.getMembership(character.campaignId, options.ownerUid);
    const revoked = membership.ok && membership.value.role === "player" && membership.value.status === "revoked";
    if (!revoked) {
      const queued = await queueCopy(character, character.revision);
      if (!queued.ok) return queued;
      continue;
    }

    const freed = asPrivateCopy(character, options.ownerUid);
    const saved = await options.characters.save(freed, character.revision);
    if (!saved.ok) return saved;
    released.push(character.id);
    // A cópia pessoal remota, se existir, está na revisão anterior à gravação acima (ou antes dela).
    const queued = await queueCopy({ ...freed, revision: asRevision(saved.value) }, character.revision);
    if (!queued.ok) return queued;
  }
  return ok({ released, copied });
}
