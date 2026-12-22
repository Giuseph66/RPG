import { type AccountId, isUuid, type Uuid } from "@domain/contracts/ids";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { asRevision, type Revision } from "@domain/contracts/versioning";
import { defaultSessionTitle, nextCombatNumber, SESSION_SCHEMA_VERSION, type CampaignSession, type EncounterState, type SessionAttendance, type SessionCombat } from "@domain/session";
import { changedFieldsOf, type SyncOutboxService, toJsonSnapshot } from "@application/sync";
import { type Clock } from "@application/ports/clock";
import { type IdGenerator } from "@application/ports/id-generator";
import { type SessionRepository } from "@application/ports/session-repository";
import { type TransactionContext, type UnitOfWork } from "@application/ports/unit-of-work";

import { type SessionAuthorizationPort } from "./authorization";
import { type LocalIdentity } from "@application/membership";

function sessionAggregateId(session: Pick<CampaignSession, "campaignId" | "id">): Uuid {
  // SyncOperation deletes cannot carry a payload. Keep the campaign scope in
  // the opaque aggregate ID so the remote adapter can address the document.
  return `${session.campaignId}/${session.id}` as Uuid;
}

export interface SessionServiceOptions {
  readonly repository: SessionRepository;
  readonly authorization: SessionAuthorizationPort;
  readonly unitOfWork?: UnitOfWork;
  readonly syncOutbox?: SyncOutboxService;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
  readonly localIdentity?: LocalIdentity;
  /** Opcional: materializa o dono local ao criar uma sessão recém-criada. */
  readonly ensureLocalOwner?: (campaignId: Uuid, accountId: AccountId) => Promise<Result<unknown, AppError>>;
}

export interface CreateSessionInput {
  readonly campaignId: Uuid;
  readonly accountId: AccountId;
  readonly number: number;
  readonly title?: string;
  readonly notes?: string;
  readonly attendance?: readonly SessionAttendance[];
}

/** Campos que o mestre edita direto na tela; só os presentes são alterados. */
export interface SessionDetailsPatch {
  readonly number?: number;
  /** Vazio volta ao nome padrão ("Sessão N"). */
  readonly title?: string;
  /** Anotações do mestre: não aparecem na tela dos jogadores. */
  readonly notes?: string;
  /** Resumo que os jogadores leem. É a única parte escrita da sessão que a tela deles mostra. */
  readonly summary?: string;
}

/** Texto de onde cada edição partiu, para o serviço recusar sobrescrever o que outro aparelho gravou. */
export interface SessionTextBase {
  readonly notes?: string;
  readonly summary?: string;
}

export interface SessionService {
  /**
   * Salvamento automático da tela de sessões. `base` é o texto de onde a edição partiu: se o gravado já é outro
   * (outro aparelho), devolve conflito em vez de sobrescrever.
   */
  updateDetails(id: Uuid, accountId: AccountId, patch: SessionDetailsPatch, base?: SessionTextBase): Promise<Result<CampaignSession, AppError>>;
  create(input: CreateSessionInput): Promise<Result<CampaignSession, AppError>>;
  start(id: Uuid, accountId: AccountId, expectedRevision?: Revision): Promise<Result<CampaignSession, AppError>>;
  end(id: Uuid, accountId: AccountId, summary?: string, expectedRevision?: Revision): Promise<Result<CampaignSession, AppError>>;
  updateNotes(id: Uuid, accountId: AccountId, notes: string, expectedRevision?: Revision): Promise<Result<CampaignSession, AppError>>;
  setAttendance(id: Uuid, accountId: AccountId, attendance: readonly SessionAttendance[], expectedRevision?: Revision): Promise<Result<CampaignSession, AppError>>;
  /** Volta uma sessão encerrada para "em andamento", com anotações e combates como estavam. */
  reopen(id: Uuid, accountId: AccountId): Promise<Result<CampaignSession, AppError>>;
  /** Encerra o combate atual e o guarda no histórico da sessão (vazio, só o descarta). */
  finishCombat(id: Uuid, accountId: AccountId): Promise<Result<CampaignSession, AppError>>;
  /** Dá nome a um combate do histórico; vazio volta ao padrão "Combate N". */
  renameCombat(id: Uuid, accountId: AccountId, combatId: Uuid, name: string): Promise<Result<CampaignSession, AppError>>;
  /** Libera ou esconde um combate dos jogadores. `combatId` ausente = o combate de agora. */
  setCombatVisibility(id: Uuid, accountId: AccountId, combatId: Uuid | undefined, visible: boolean): Promise<Result<CampaignSession, AppError>>;
  /** Tira um combate do histórico e o devolve como combate atual, com iniciativas e ordem como ficaram. */
  reopenCombat(id: Uuid, accountId: AccountId, combatId: Uuid): Promise<Result<CampaignSession, AppError>>;
  setEncounter(id: Uuid, accountId: AccountId, encounter: EncounterState | undefined, expectedRevision?: Revision): Promise<Result<CampaignSession, AppError>>;
  get(id: Uuid): Promise<Result<CampaignSession, AppError>>;
  list(campaignId: Uuid): Promise<Result<readonly CampaignSession[], AppError>>;
  delete(id: Uuid, accountId: AccountId): Promise<Result<void, AppError>>;
  localActor(): LocalIdentity | undefined;
}

function authorizationError(campaignId: Uuid, accountId: AccountId): AppError {
  return {
    code: "membership-forbidden",
    campaignId,
    accountId,
    message: "Somente o mestre da campanha pode alterar sessões.",
  };
}

function validateAttendance(attendance: readonly SessionAttendance[]): Result<readonly SessionAttendance[], AppError> {
  const seen = new Set<string>();
  for (const item of attendance) {
    if (!item.characterId || !item.playerId || typeof item.present !== "boolean") {
      return err(appError.validation("attendance", "Presença de sessão inválida."));
    }
    if (seen.has(item.characterId)) {
      return err(appError.validation("attendance", "Cada personagem pode aparecer uma vez na presença."));
    }
    seen.add(item.characterId);
  }
  return ok(attendance.map((item) => ({ ...item })));
}

function validateEncounter(encounter: EncounterState | undefined): Result<EncounterState | undefined, AppError> {
  if (encounter === undefined) return ok(undefined);
  if (!Number.isInteger(encounter.round) || encounter.round < 1 || !Array.isArray(encounter.combatants)) {
    return err(appError.validation("encounter", "Rodada ou lista do encontro inválida."));
  }
  const keys = new Set<string>();
  const combatants: EncounterState["combatants"][number][] = [];
  for (const item of encounter.combatants) {
    if ((item.entityType !== "character" && item.entityType !== "npc") || !isUuid(String(item.entityId)) || !Number.isInteger(item.initiative)) {
      return err(appError.validation("encounter", "Participante ou iniciativa inválida."));
    }
    const key = item.entityType + ":" + item.entityId;
    if (keys.has(key)) return err(appError.validation("encounter", "O mesmo participante não pode entrar duas vezes no encontro."));
    keys.add(key);
    combatants.push({ entityType: item.entityType, entityId: item.entityId, initiative: item.waiting ? 0 : item.initiative, ...(item.waiting ? { waiting: true as const } : {}) });
  }
  if (encounter.activeCombatantKey && !keys.has(encounter.activeCombatantKey)) {
    return err(appError.validation("encounter", "O turno atual precisa pertencer a um participante do encontro."));
  }
  if (encounter.number !== undefined && (!Number.isInteger(encounter.number) || encounter.number < 1)) return err(appError.validation("encounter", "Número do combate inválido."));
  const name = typeof encounter.name === "string" ? encounter.name.trim().slice(0, MAX_COMBAT_NAME) : "";
  return ok({ round: encounter.round, ...(encounter.visible === true ? { visible: true } : {}), ...(encounter.activeCombatantKey ? { activeCombatantKey: encounter.activeCombatantKey } : {}), ...(encounter.number === undefined ? {} : { number: encounter.number }), ...(name ? { name } : {}), combatants });
}

const MAX_COMBAT_NAME = 80;

function withUpdatedAt(session: CampaignSession, patch: Partial<CampaignSession>, clock: Clock): CampaignSession {
  return { ...session, ...patch, updatedAt: clock.now() };
}

export function createSessionService(options: SessionServiceOptions): SessionService {
  const { repository, authorization, unitOfWork, syncOutbox, clock, idGenerator } = options;

  async function requireMaster(campaignId: Uuid, accountId: AccountId): Promise<Result<void, AppError>> {
    if (options.localIdentity?.accountId === accountId && options.ensureLocalOwner) {
      const owner = await options.ensureLocalOwner(campaignId, accountId);
      if (!owner.ok) return err(owner.error);
    }
    const role = await authorization.getCampaignRole(campaignId, accountId);
    if (!role.ok) return role;
    return role.value === "master" ? ok(undefined) : err(authorizationError(campaignId, accountId));
  }

  async function persist(
    session: CampaignSession,
    expectedRevision: Revision,
    context?: TransactionContext,
    previous?: CampaignSession,
  ): Promise<Result<CampaignSession, AppError>> {
    const saved = await repository.save(session, expectedRevision, context);
    if (!saved.ok) return saved;
    const persisted: CampaignSession = { ...session, revision: saved.value, updatedAt: clock.now() };
    if (syncOutbox) {
      const payload = toJsonSnapshot(persisted);
      if (payload === undefined) return err(appError.validation("session", "Sessão não é serializável."));
      const queued = await syncOutbox.enqueue({
        operationId: idGenerator.commandId(),
        aggregateType: "session",
        aggregateId: sessionAggregateId(session),
        mutation: "upsert",
        baseRevision: expectedRevision,
        payload,
        ...(previous ? { changedFields: changedFieldsOf(previous, session), ...(previous.notes === session.notes && previous.summary === session.summary ? {} : { textBase: { ...(previous.notes === session.notes ? {} : { notes: previous.notes }), ...(previous.summary === session.summary ? {} : { summary: previous.summary }) } }) } : {}),
        createdAt: clock.now(),
      }, context);
      if (!queued.ok) return err(queued.error);
    }
    return ok(persisted);
  }

  async function remove(
    session: CampaignSession,
    context?: TransactionContext,
  ): Promise<Result<void, AppError>> {
    const deleted = await repository.delete(session.id, session.revision, context);
    if (!deleted.ok) return deleted;
    if (!syncOutbox) return ok(undefined);
    const queued = await syncOutbox.enqueue({
      operationId: idGenerator.commandId(), aggregateType: "session", aggregateId: sessionAggregateId(session),
      mutation: "delete", baseRevision: session.revision, scope: { campaignId: session.campaignId }, createdAt: clock.now(),
    }, context);
    return queued.ok ? ok(undefined) : err(queued.error);
  }

  async function run<T>(fn: (context?: TransactionContext) => Promise<Result<T, AppError>>): Promise<Result<T, AppError>> {
    return unitOfWork ? unitOfWork.run((context) => fn(context)) : fn();
  }

  function archiveCombat(session: CampaignSession): Partial<CampaignSession> {
    const { encounter } = session;
    if (!encounter?.combatants.length) return { encounter: undefined };
    const combat: SessionCombat = { id: idGenerator.uuid(), number: encounter.number ?? nextCombatNumber(session.combats), ...(encounter.name ? { name: encounter.name } : {}), ...(encounter.visible ? { visible: true } : {}), round: encounter.round, combatants: encounter.combatants, ...(encounter.startedAt ? { startedAt: encounter.startedAt } : {}), endedAt: clock.now() };
    return { encounter: undefined, combats: [...(session.combats ?? []), combat] };
  }

  async function mutate(
    id: Uuid,
    accountId: AccountId,
    patch: (current: CampaignSession) => Result<CampaignSession, AppError>,
    expectedRevision?: Revision,
  ): Promise<Result<CampaignSession, AppError>> {
    const current = await repository.get(id);
    if (!current.ok) return current;
    if (expectedRevision !== undefined && current.value.revision !== expectedRevision) return err(appError.conflict(expectedRevision, current.value.revision));
    const allowed = await requireMaster(current.value.campaignId, accountId);
    if (!allowed.ok) return allowed;
    const next = patch(current.value);
    if (!next.ok) return next;
    return run((context) => persist(next.value, current.value.revision, context, current.value));
  }

  return {
    localActor: () => options.localIdentity,
    async create(input) {
      if (!Number.isInteger(input.number) || input.number < 1) {
        return err(appError.validation("number", "Número da sessão deve ser inteiro positivo."));
      }
      const allowed = await requireMaster(input.campaignId, input.accountId);
      if (!allowed.ok) return allowed;
      const attendance = validateAttendance(input.attendance ?? []);
      if (!attendance.ok) return attendance;
      const now = clock.now();
      const session: CampaignSession = {
        id: idGenerator.uuid(), campaignId: input.campaignId, schemaVersion: SESSION_SCHEMA_VERSION,
        revision: asRevision(0), number: input.number,
        title: input.title?.trim() || defaultSessionTitle(input.number),
        notes: input.notes ?? "", summary: "", status: "planned", attendance: attendance.value,
        createdAt: now, updatedAt: now,
      };
      return run((context) => persist(session, asRevision(0), context));
    },
    start: (id, accountId, expectedRevision) => mutate(id, accountId, (current) => {
      if (current.status === "ended") return err(appError.validation("status", "Sessão encerrada não pode ser iniciada novamente."));
      if (current.status === "active") return ok(current);
      return ok(withUpdatedAt(current, { status: "active", startedAt: clock.now() }, clock));
    }, expectedRevision),
    end: (id, accountId, summary, expectedRevision) => mutate(id, accountId, (current) => {
      if (current.status !== "active") return err(appError.validation("status", "Somente sessão ativa pode ser encerrada."));
      return ok(withUpdatedAt(current, { status: "ended", endedAt: clock.now(), summary: summary ?? current.summary, ...archiveCombat(current) }, clock));
    }, expectedRevision),
    reopen: (id, accountId) => mutate(id, accountId, (current) => {
      if (current.status !== "ended") return err(appError.validation("status", "Só dá para reabrir uma sessão encerrada."));
      return ok(withUpdatedAt(current, { status: "active", endedAt: undefined, ...archiveCombat(current) }, clock));
    }),
    reopenCombat: (id, accountId, combatId) => mutate(id, accountId, (current) => {
      if (current.status !== "active") return err(appError.validation("status", "Só dá para reabrir um combate numa sessão em andamento."));
      if (current.encounter?.combatants.length) return err(appError.validation("encounter", "Encerre o combate atual antes de reabrir outro."));
      const combat = current.combats?.find((entry) => entry.id === combatId);
      if (!combat) return err(appError.notFound("combat", combatId));
      const { endedAt: _endedAt, id: _id, ...rest } = combat;
      return ok(withUpdatedAt(current, { encounter: rest, combats: current.combats!.filter((entry) => entry.id !== combatId) }, clock));
    }),
    /** Mostra ou esconde um combate dos jogadores, no histórico ou no combate de agora. */
    setCombatVisibility: (id, accountId, combatId, visible) => mutate(id, accountId, (current) => {
      if (combatId === undefined) {
        if (!current.encounter) return err(appError.notFound("combat", "atual"));
        const { visible: _was, ...rest } = current.encounter;
        return ok(withUpdatedAt(current, { encounter: { ...rest, ...(visible ? { visible: true } : {}) } }, clock));
      }
      const combat = current.combats?.find((entry) => entry.id === combatId);
      if (!combat) return err(appError.notFound("combat", combatId));
      const { visible: _was, ...rest } = combat;
      return ok(withUpdatedAt(current, { combats: current.combats!.map((entry) => entry.id === combatId ? { ...rest, ...(visible ? { visible: true } : {}) } : entry) }, clock));
    }),
    renameCombat: (id, accountId, combatId, name) => mutate(id, accountId, (current) => {
      const combat = current.combats?.find((entry) => entry.id === combatId);
      if (!combat) return err(appError.notFound("combat", combatId));
      const { name: _old, ...rest } = combat;
      const trimmed = name.trim().slice(0, MAX_COMBAT_NAME);
      // Nome vazio volta ao padrão "Combate N".
      return ok(withUpdatedAt(current, { combats: current.combats!.map((entry) => entry.id === combatId ? { ...rest, ...(trimmed ? { name: trimmed } : {}) } : entry) }, clock));
    }),
    finishCombat: (id, accountId) => mutate(id, accountId, (current) => ok(withUpdatedAt(current, archiveCombat(current), clock))),
    updateDetails: (id, accountId, patch, base) => mutate(id, accountId, (current) => {
      if (patch.number !== undefined && (!Number.isInteger(patch.number) || patch.number < 1)) {
        return err(appError.validation("number", "Número da sessão deve ser inteiro positivo."));
      }
      for (const field of ["notes", "summary"] as const) {
        const known = base?.[field];
        if (patch[field] !== undefined && known !== undefined && current[field] !== known && current[field] !== patch[field]) return err(appError.conflict(current.revision, current.revision));
      }
      const number = patch.number ?? current.number;
      // Sessão sem nome próprio acompanha o número novo.
      const title = (patch.title ?? (current.title === defaultSessionTitle(current.number) ? "" : current.title)).trim() || defaultSessionTitle(number);
      return ok(withUpdatedAt(current, { number, title, notes: patch.notes ?? current.notes, summary: patch.summary ?? current.summary }, clock));
    }),
    updateNotes: (id, accountId, notes, expectedRevision) => mutate(id, accountId, (current) => ok(withUpdatedAt(current, { notes }, clock)), expectedRevision),
    setAttendance: (id, accountId, attendance, expectedRevision) => mutate(id, accountId, (current) => {
      const valid = validateAttendance(attendance);
      return valid.ok ? ok(withUpdatedAt(current, { attendance: valid.value }, clock)) : valid;
    }, expectedRevision),
    setEncounter: (id, accountId, encounter, expectedRevision) => mutate(id, accountId, (current) => {
      const valid = validateEncounter(encounter);
      if (!valid.ok) return valid;
      const running = valid.value && { ...valid.value, startedAt: current.encounter?.startedAt ?? clock.now(), number: valid.value.number ?? current.encounter?.number ?? nextCombatNumber(current.combats), ...(current.encounter?.visible || valid.value.visible ? { visible: true } : {}) };
      return ok(withUpdatedAt(current, { encounter: running }, clock));
    }, expectedRevision),
    get: (id) => repository.get(id),
    list: (campaignId) => repository.list(campaignId),
    async delete(id, accountId) {
      const current = await repository.get(id);
      if (!current.ok) return current;
      const allowed = await requireMaster(current.value.campaignId, accountId);
      if (!allowed.ok) return allowed;
      return run((context) => remove(current.value, context));
    },
  };
}
