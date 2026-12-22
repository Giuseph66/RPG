/**
 * Transporte Firestore para a outbox local.
 *
 * A operação é aplicada em uma transação Firestore com CAS. O documento remoto
 * só é escrito quando `remote.revision === operation.baseRevision`; divergências
 * retornam um snapshot serializável para a fila local marcar como conflito.
 * Assets carregam somente metadados. Retratos pequenos são sincronizados em
 * documentos próprios do Firestore, com os bytes codificados em base64.
 */

import { applyChangedFields, mergeText } from "@application/sync/changed-fields";
import {
  type AssetTransferPort,
} from "@application/ports/asset-transfer";
import { MAX_PORTRAIT_BASE64_LENGTH } from "@application/ports/portrait-store";
import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction as firebaseRunTransaction,
  where,
  type DocumentReference,
  type Firestore,
  type Query,
  type Transaction,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";

import {
  type RemoteSyncAdapter,
  type RemoteSyncApplyResult,
  type RemoteSyncError,
  type RemoteSyncPullRecord,
  type RemoteSyncPullResult,
} from "@application/ports/remote-sync-adapter";
import { err, ok, type Result } from "@domain/contracts/errors";
import {
  type JsonValue,
  type CampaignCleanupManifest,
  type SyncConflict,
  type SyncOperation,
} from "@domain/contracts/cloud-sync";
import { asRevision, type Revision } from "@domain/contracts/versioning";
import { asIsoTimestamp } from "@domain/contracts/ids";

type FirestoreData = Record<string, unknown>;
type FirestoreTransaction = Pick<Transaction, "get" | "set" | "delete">;

export interface FirestoreSyncDeps {
  readonly doc: (firestore: Firestore, path: string) => DocumentReference;
  readonly runTransaction: <T>(
    firestore: Firestore,
    updateFunction: (transaction: FirestoreTransaction) => Promise<T>,
  ) => Promise<T>;
  readonly getDoc: (reference: DocumentReference) => Promise<FirestoreDocumentSnapshot>;
  readonly getDocs: (target: unknown) => Promise<FirestoreQuerySnapshot>;
  readonly collection: (firestore: Firestore, path: string) => unknown;
  readonly collectionGroup: (firestore: Firestore, id: string) => unknown;
  readonly query: (target: unknown, ...constraints: readonly unknown[]) => unknown;
  readonly where: (field: string, op: "==" | "array-contains", value: string) => unknown;
  /** `next` recebe o snapshot (consulta ou documento); listeners antigos podem ignorá-lo. */
  readonly onSnapshot: (target: unknown, next: (snapshot?: FirestoreListenSnapshot) => void, error: (cause: unknown) => void, options?: { readonly includeMetadataChanges?: boolean }) => () => void;
}

interface FirestoreDocumentSnapshot {
  exists(): boolean;
  data(): unknown;
  ref?: { readonly path?: string };
}

interface FirestoreQueryDocument extends FirestoreDocumentSnapshot {
  readonly ref: { readonly path: string };
}

interface FirestoreQuerySnapshot {
  readonly docs: readonly FirestoreQueryDocument[];
}

/** Snapshot entregue por um listener: consulta (`docs`) ou documento único (`exists`). */
interface FirestoreListenSnapshot {
  readonly docs?: readonly FirestoreQueryDocument[];
  exists?(): boolean;
  data?(): unknown;
  readonly ref?: { readonly path?: string };
  /** Dados vindos só do cache local ainda não confirmam o que sumiu no servidor. */
  readonly metadata?: { readonly fromCache?: boolean };
  /** Documentos que mudaram desde o snapshot anterior (só em consultas); vazio = só metadados. */
  docChanges?(): readonly unknown[];
}

const LISTENER_RETRY_BASE_MS = 2_000;
const LISTENER_RETRY_MAX_MS = 60_000;

const defaultDeps: FirestoreSyncDeps = {
  doc: (firestore, path) => doc(firestore, path),
  runTransaction: <T>(firestore: Firestore, updateFunction: (transaction: FirestoreTransaction) => Promise<T>) =>
    firebaseRunTransaction(firestore, updateFunction as (transaction: Transaction) => Promise<T>),
  getDoc: (reference) => getDoc(reference),
  getDocs: (target) => getDocs(target as Query),
  collection: (firestore, path) => collection(firestore, path),
  collectionGroup: (firestore, id) => collectionGroup(firestore, id),
  query: (target, ...constraints) => query(target as Query, ...(constraints as Parameters<typeof query>[1][])),
  where: (field, op, value) => where(field, op, value),
  // Só as fontes da campanha pedem metadados: com cache persistente o primeiro snapshot vem do
  // aparelho, e sem eles a confirmação do servidor (quando nada mudou) nunca chegaria. Os demais
  // listeners não podem pedir: cada mudança de metadado dispararia um pull completo.
  onSnapshot: (target, next, error, options) => options?.includeMetadataChanges
    ? onSnapshot(target as Query, { includeMetadataChanges: true }, next as never, error)
    : onSnapshot(target as Query, next as never, error),
};

export interface FirebaseFirestoreSyncAdapterOptions {
  readonly firestore: Firestore | null | undefined;
  readonly ownerUid: string;
  /** Configuração/auth podem desaparecer durante a sessão sem derrubar o modo local. */
  readonly isAvailable?: () => boolean;
  readonly deps?: Partial<FirestoreSyncDeps>;
  /** Necessário para concluir a etapa de bytes da saga de limpeza. */
  readonly assetStorage?: AssetTransferPort;
}

function isRecord(value: unknown): value is FirestoreData {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringField(payload: unknown, key: string): string | undefined {
  if (!isRecord(payload)) return undefined;
  const value = payload[key];
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function accountCreationMatchesRemote(payload: FirestoreData, remote: FirestoreData, ownerUid: string): boolean {
  if (!accountBelongsToOwner(remote, ownerUid)) return false;
  // Account creation is the only path where an already-exists commit can be
  // acknowledged without the original operationId. Mutable profile changes
  // must still surface as a CAS conflict instead of being silently discarded.
  for (const key of ["id", "uid", "email", "displayName", "preferredCampaignRole", "revision", "schemaVersion"] as const) {
    if (key in payload && payload[key] !== remote[key]) return false;
  }
  return true;
}

function accountBelongsToOwner(remote: FirestoreData, ownerUid: string): boolean {
  return stringField(remote, "uid") === ownerUid || stringField(remote, "ownerUid") === ownerUid;
}

/**
 * A criação inicial tem revisão zero no snapshot. Uma edição feita antes do
 * primeiro envio já carrega revisão um e deve continuar sujeita ao CAS.
 */
function isAccountBootstrapOperation(operation: SyncOperation, ownerUid: string): boolean {
  if (operation.aggregateType !== "account" || operation.mutation !== "upsert" || operation.baseRevision !== 0) return false;
  // O snapshot local de `Account` identifica a conta por `id`; `uid` só existe no documento remoto.
  return isRecord(operation.payload) && operation.payload.revision === 0 &&
    (stringField(operation.payload, "uid") ?? stringField(operation.payload, "id")) === ownerUid;
}

function canRecoverAccountBootstrap(operation: SyncOperation, data: FirestoreData, ownerUid: string): boolean {
  if (!isAccountBootstrapOperation(operation, ownerUid) || !accountBelongsToOwner(data, ownerUid)) return false;
  // A remote revision above zero proves that this is an older profile already
  // established by another session. Revision zero still needs an equivalent
  // creation payload; otherwise a concurrent first write must remain a CAS
  // conflict instead of discarding the other profile's fields.
  return remoteRevision(data) > 0 || (isRecord(operation.payload) && accountCreationMatchesRemote(operation.payload, data, ownerUid));
}

function scopeField(operation: SyncOperation, key: "campaignId" | "accountId" | "ownerUid"): string | undefined {
  const value = operation.scope?.[key];
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function operationOwnerUid(operation: SyncOperation): string | undefined {
  const value = (operation as SyncOperation & { readonly ownerUid?: unknown }).ownerUid;
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function pathError(message: string): RemoteSyncError {
  return { code: "remote-error", message, retryable: false };
}

/** Retorna o caminho remoto sem expor tipos do SDK para a aplicação. */
export function firestorePathForOperation(operation: SyncOperation, privateOwnerUid = "unknown"): Result<string, RemoteSyncError> {
  const id = operation.aggregateId;
  const deleting = operation.mutation === "delete";
  switch (operation.aggregateType) {
    case "account":
      return ok(`users/${id}`);
    case "campaign":
      return ok(`campaigns/${id}`);
    case "campaign-cleanup":
      return ok(`campaigns/${id}/_cleanup/${operation.operationId}`);
    case "membership": {
      const campaignId = scopeField(operation, "campaignId") ?? (deleting ? undefined : stringField(operation.payload, "campaignId"));
      const accountId = scopeField(operation, "accountId") ?? (deleting ? undefined : stringField(operation.payload, "accountId") ?? stringField(operation.payload, "uid"));
      return campaignId && accountId
        ? ok(`campaigns/${campaignId}/members/${accountId}`)
        : err(pathError("Membership exige campaignId e accountId no snapshot."));
    }
    case "character": {
      const campaignId = scopeField(operation, "campaignId") ?? (deleting ? undefined : stringField(operation.payload, "campaignId"));
      // Personagens privados têm namespace próprio do usuário, conforme ADR-0007.
      return campaignId
        ? ok(`campaigns/${campaignId}/characters/${id}`)
        : scopeField(operation, "ownerUid")
          ? ok(`users/${scopeField(operation, "ownerUid")}/characters/${id}`)
          : deleting
            ? err(pathError("Delete de personagem exige campaignId ou ownerUid no escopo."))
            : ok(`users/${privateOwnerUid}/characters/${id}`);
    }
    case "journal": {
      const campaignId = scopeField(operation, "campaignId") ?? (deleting ? undefined : stringField(operation.payload, "campaignId"));
      return campaignId
        ? ok(`campaigns/${campaignId}/journals/${id}`)
        : err(pathError("Entrada de diário exige campaignId no snapshot."));
    }
    case "map": {
      const campaignId = scopeField(operation, "campaignId") ?? (deleting ? undefined : stringField(operation.payload, "campaignId"));
      return campaignId
        ? ok(`campaigns/${campaignId}/maps/${id}`)
        : err(pathError("Mapa exige campaignId no snapshot."));
    }
    case "session": {
      const parts = id.split("/");
      const campaignId = scopeField(operation, "campaignId") ?? (deleting ? undefined : stringField(operation.payload, "campaignId"));
      const sessionId = stringField(operation.payload, "id") ?? (parts.length === 2 ? parts[1] : undefined);
      return campaignId && sessionId
        ? ok(`campaigns/${campaignId}/sessions/${sessionId}`)
        : err(pathError("Sessão exige campaignId no escopo e ID no snapshot."));
    }
    case "creature":
    case "sighting":
    case "guess":
    case "marker":
    case "proposal": {
      const campaignId = scopeField(operation, "campaignId") ?? (deleting ? undefined : stringField(operation.payload, "campaignId"));
      const collectionName = operation.aggregateType === "creature" ? "creatures" : operation.aggregateType === "sighting" ? "sightings" : operation.aggregateType === "guess" ? "guesses" : operation.aggregateType === "marker" ? "markers" : "proposals";
      return campaignId && /^[A-Za-z0-9_-]+$/.test(id)
        ? ok(`campaigns/${campaignId}/${collectionName}/${id}`)
        : err(pathError(`${operation.aggregateType} exige campaignId no escopo e ID válido.`));
    }
    case "item-proposal":
    case "campaign-item": {
      const campaignId = scopeField(operation, "campaignId") ?? (deleting ? undefined : stringField(operation.payload, "campaignId"));
      const collectionName = operation.aggregateType === "item-proposal" ? "itemProposals" : "items";
      // Itens da campanha usam `custom.item-<uuid>`: o ponto é permitido, mas "." e ".." nunca chegam aqui.
      return campaignId && /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(id)
        ? ok(`campaigns/${campaignId}/${collectionName}/${id}`)
        : err(pathError(`${operation.aggregateType} exige campaignId no escopo e ID válido.`));
    }
    case "asset":
      return ok(`assets/${id}`);
    case "portrait": {
      if (!/^[A-Za-z0-9_-]+$/.test(id)) return err(pathError("ID de retrato inválido."));
      // Cópia da campanha: os membros (mestre incluso) leem o retrato do jogador daqui.
      const campaignId = scopeField(operation, "campaignId");
      const ownerUid = scopeField(operation, "ownerUid") ?? operationOwnerUid(operation);
      return campaignId
        ? ok(`campaigns/${campaignId}/portraits/${id}`)
        : ownerUid
          ? ok(`users/${ownerUid}/portraits/${id}`)
          : err(pathError("Retrato privado exige ownerUid no escopo ou marcador autoritativo da operação."));
    }
    default:
      return err(pathError(`Tipo de agregado não suportado: ${String(operation.aggregateType)}.`));
  }
}

function toJsonValue(value: unknown): JsonValue | undefined {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (Array.isArray(value)) {
    const values: JsonValue[] = [];
    for (const item of value) {
      const converted = toJsonValue(item);
      if (converted === undefined) return undefined;
      values.push(converted);
    }
    return values;
  }
  if (!isRecord(value)) return undefined;
  const result: Record<string, JsonValue> = {};
  for (const [key, item] of Object.entries(value)) {
    const converted = toJsonValue(item);
    if (converted !== undefined) result[key] = converted;
  }
  return result;
}

function remoteRevision(data: FirestoreData | undefined): Revision {
  const value = data?.revision;
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? asRevision(value) : asRevision(0);
}

function sameSightingContent(left: FirestoreData, right: FirestoreData): boolean {
  const leftRevealed = left.revealed;
  const rightRevealed = right.revealed;
  if (left.kind !== right.kind || !isRecord(leftRevealed) || !isRecord(rightRevealed)) return false;
  const keys = new Set([...Object.keys(leftRevealed), ...Object.keys(rightRevealed)]);
  return [...keys].every((key) => leftRevealed[key] === rightRevealed[key]);
}

function remoteConflict(operation: SyncOperation, data: FirestoreData | undefined): RemoteSyncConflictResult {
  const revision = remoteRevision(data);
  const snapshot = toJsonValue(data);
  const conflict: Omit<SyncConflict, "detectedAt"> = {
    remoteRevision: revision,
    ...(snapshot === undefined ? {} : { remoteSnapshot: snapshot }),
    message: `Conflito remoto em ${operation.aggregateType}/${operation.aggregateId}: revisão ${revision} não corresponde à esperada ${operation.baseRevision}.`,
  };
  return { kind: "conflict", conflict };
}

type RemoteSyncConflictResult = Extract<RemoteSyncApplyResult, { kind: "conflict" }>;

function assetMetadata(payload: FirestoreData, ownerUid: string, assetId: string, scopedCampaignId?: string): FirestoreData {
  // Asset.bytes pertence ao armazenamento local/Cloud Storage. A lista explícita
  // evita que bytes, base64 ou conteúdo arbitrário atravessem para o Firestore.
  const allowed = new Set([
    "id", "mediaType", "contentType", "hash", "sha256", "width", "height", "originalName", "size",
    "storagePath", "path", "ownerUid", "campaignId", "createdAt", "updatedAt", "revision", "schemaVersion",
  ]);
  const campaignId = scopedCampaignId ?? stringField(payload, "campaignId");
  const hash = stringField(payload, "sha256") ?? stringField(payload, "hash");
  const contentType = stringField(payload, "contentType") ?? stringField(payload, "mediaType");
  const storagePath = stringField(payload, "storagePath") ??
    (campaignId ? `campaigns/${campaignId}/assets/${assetId}` : `users/${ownerUid}/assets/${assetId}`);
  const metadata = Object.fromEntries(Object.entries(payload).filter(([key]) => allowed.has(key)));
  return {
    ...metadata,
    id: stringField(payload, "id") ?? assetId,
    ...(campaignId ? { campaignId } : {}),
    ...(hash ? { hash, sha256: hash } : {}),
    ...(contentType ? { contentType, mediaType: contentType } : {}),
    storagePath,
    schemaVersion: typeof payload.schemaVersion === "number" && Number.isInteger(payload.schemaVersion)
      ? payload.schemaVersion
      : 1,
  };
}

/**
 * Dois aparelhos gravaram a mesma ficha (mestre e jogador) ou a mesma sessão (celular e computador do mestre) quase
 * juntos. Sabendo quais campos esta operação mudou, ela é
 * reaplicada sobre a versão da nuvem com uma revisão acima das duas; o listener leva o resultado aos aparelhos.
 * Entrar ou sair da Forma Selvagem muda o significado dos PV, então nesse caso o conflito continua exposto.
 */
function mergedOperation(operation: SyncOperation, data: FirestoreData | undefined): SyncOperation | undefined {
  const payload = operation.payload;
  if ((operation.aggregateType !== "character" && operation.aggregateType !== "session") || operation.mutation !== "upsert" || !operation.changedFields || !data || !isRecord(payload)) return undefined;
  if (stringField(payload, "campaignId") !== stringField(data, "campaignId")) return undefined;
  if (operation.changedFields.includes("transformation") && (payload.transformation === undefined) !== (data.transformation === undefined)) return undefined;
  const localRevision = typeof payload.revision === "number" ? payload.revision : operation.baseRevision + 1;
  const merged = applyChangedFields(data, payload, operation.changedFields);
  for (const [field, base] of Object.entries(operation.textBase ?? {})) {
    const remote = data[field], local = payload[field];
    if (typeof remote === "string" && typeof local === "string") merged[field] = mergeText(remote, base, local);
  }
  return { ...operation, payload: { ...merged, revision: Math.max(remoteRevision(data), localRevision) + 1 } as unknown as JsonValue };
}

function firestoreDocument(operation: SyncOperation, ownerUid: string, existing?: FirestoreData): FirestoreData {
  const payload = isRecord(operation.payload) ? operation.payload : {};
  const base = operation.aggregateType === "asset"
    ? assetMetadata(payload, ownerUid, operation.aggregateId, scopeField(operation, "campaignId"))
    : { ...payload };
  // Membership ownership is the campaign owner's authority, while the actor
  // may be the invited player accepting their own link. Keep that authority
  // stable across both writes; rules separately validate actor permissions.
  // A ficha de campanha continua do jogador quando o mestre ajusta PV ou condições.
  const documentOwnerUid = operation.aggregateType === "membership" || operation.aggregateType === "proposal" || operation.aggregateType === "item-proposal" || operation.aggregateType === "campaign-item" || (operation.aggregateType === "character" && (scopeField(operation, "campaignId") ?? stringField(payload, "campaignId")))
    ? (typeof existing?.ownerUid === "string" ? existing.ownerUid : ownerUid)
    : ownerUid;
  const document: FirestoreData = {
    ...base,
    // JournalEntry e MapRecord são contratos locais e não carregam o envelope
    // Firestore. As regras exigem schemaVersion em todo documento de campanha.
    schemaVersion: typeof base.schemaVersion === "number" && Number.isInteger(base.schemaVersion)
      ? base.schemaVersion
      : 1,
    ownerUid: documentOwnerUid,
    operationId: operation.operationId,
    // Local ISO strings are useful in IndexedDB, but remote authorization and
    // ordering use trusted Firestore timestamps. Preserve the original creation
    // timestamp on updates so rules can enforce immutability.
    createdAt: existing?.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
    revision: operation.aggregateType === "account" && existing === undefined
      ? operation.baseRevision
      : typeof base.revision === "number" && Number.isInteger(base.revision)
        ? base.revision
        : operation.baseRevision + 1,
  };
  if (operation.aggregateType === "account") document.uid = ownerUid;
  if (operation.aggregateType === "membership") {
    document.accountId = stringField(payload, "accountId") ?? stringField(payload, "uid") ?? operation.aggregateId;
    const expiresAt = stringField(payload, "inviteExpiresAt");
    if (expiresAt && !Number.isNaN(Date.parse(expiresAt))) document.inviteExpiresAt = Timestamp.fromDate(new Date(expiresAt));
  }
  return document;
}

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) return String((error as { code: unknown }).code);
  return "unknown";
}

function remoteError(error: unknown): RemoteSyncError {
  const code = errorCode(error).replace(/^firestore\//, "");
  const message = error instanceof Error ? error.message : "Falha ao sincronizar com o Firestore.";
  if (code === "permission-denied" || code === "unauthenticated") {
    return { code: "remote-permission", message, retryable: false, cause: code };
  }
  const retryable = new Set([
    "unavailable", "deadline-exceeded", "aborted", "resource-exhausted",
    "network-request-failed", "failed-precondition",
  ]).has(code);
  return {
    code: retryable ? "remote-network" : "remote-error",
    message,
    retryable,
    cause: code,
  };
}

function isoRemoteValue(value: unknown): JsonValue | undefined {
  if (value && typeof value === "object" && "toDate" in value && typeof (value as { toDate?: unknown }).toDate === "function") {
    const date = (value as { toDate: () => Date }).toDate();
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }
  return toJsonValue(value);
}

function pullPayload(raw: unknown, fallbackId: string): Record<string, JsonValue> | undefined {
  if (!isRecord(raw)) return undefined;
  const result: Record<string, JsonValue> = {};
  for (const [key, value] of Object.entries(raw)) {
    // Transport metadata is removed here; character ownership is restored from the trusted document separately.
    if (key === "ownerUid" || key === "operationId") continue;
    const normalized = isoRemoteValue(value);
    if (normalized !== undefined) result[key] = normalized;
  }
  if (result.id === undefined) result.id = fallbackId;
  return result;
}

function pathParts(path: string): string[] {
  return path.split("/").filter((part) => part.length > 0);
}

function pullRevision(payload: JsonValue): Revision {
  const revision = isRecord(payload) && typeof payload.revision === "number" && Number.isInteger(payload.revision) && payload.revision >= 0
    ? payload.revision
    : 0;
  return asRevision(revision);
}

function pullUpdatedAt(payload: JsonValue): string | undefined {
  const value = isRecord(payload) ? payload.updatedAt : undefined;
  return typeof value === "string" ? value : undefined;
}

function recordFromDoc(type: RemoteSyncPullRecord["aggregateType"], id: string, payload: JsonValue, scope?: RemoteSyncPullRecord["scope"]): RemoteSyncPullRecord {
  return {
    aggregateType: type,
    aggregateId: id,
    ...(scope === undefined ? {} : { scope }),
    revision: pullRevision(payload),
    ...(pullUpdatedAt(payload) === undefined ? {} : { updatedAt: asIsoTimestamp(pullUpdatedAt(payload)!) }),
    payload,
  };
}

function documentId(path: string): string | undefined {
  const parts = pathParts(path);
  return parts.at(-1);
}

function campaignIdFromMemberPath(path: string): string | undefined {
  const parts = pathParts(path);
  return parts.length >= 4 && parts[0] === "campaigns" && parts[2] === "members" ? parts[1] : undefined;
}

const CLEANUP_SEGMENT = /^[A-Za-z0-9_-]+$/;

function stringArray(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || !CLEANUP_SEGMENT.test(item))) return undefined;
  return [...new Set(value)];
}

function cleanupManifest(operation: SyncOperation): Result<CampaignCleanupManifest, RemoteSyncError> {
  if (operation.aggregateType !== "campaign-cleanup" || operation.mutation !== "upsert" || !isRecord(operation.payload)) {
    return err(pathError("Limpeza de campanha exige operação upsert com manifesto."));
  }
  const raw = operation.payload;
  const campaignId = stringField(raw, "campaignId");
  const campaignRevision = raw.campaignRevision;
  const memberAccountIds = stringArray(raw.memberAccountIds);
  const characterIds = stringArray(raw.characterIds);
  const journalIds = stringArray(raw.journalIds);
  const mapIds = stringArray(raw.mapIds);
  const sessionIds = stringArray(raw.sessionIds);
  const optionalIds = (value: unknown) => value === undefined ? [] : stringArray(value);
  const creatureIds = optionalIds(raw.creatureIds);
  const sightingIds = optionalIds(raw.sightingIds);
  const guessIds = optionalIds(raw.guessIds);
  const markerIds = optionalIds(raw.markerIds);
  const proposalIds = optionalIds(raw.proposalIds);
  const itemProposalIds = optionalIds(raw.itemProposalIds);
  const campaignItemIds = optionalIds(raw.campaignItemIds);
  const assets = raw.assets;
  if (
    raw.schemaVersion !== 1 || campaignId === undefined || campaignId !== String(operation.aggregateId) ||
    typeof campaignRevision !== "number" || !Number.isInteger(campaignRevision) || campaignRevision < 0 ||
    memberAccountIds === undefined || characterIds === undefined || journalIds === undefined ||
    mapIds === undefined || sessionIds === undefined || creatureIds === undefined || sightingIds === undefined || guessIds === undefined || markerIds === undefined || proposalIds === undefined || itemProposalIds === undefined || campaignItemIds === undefined || !Array.isArray(assets)
  ) return err(pathError("Manifesto de limpeza de campanha inválido."));

  const normalizedAssets: CampaignCleanupManifest["assets"][number][] = [];
  for (const rawAsset of assets) {
    if (!isRecord(rawAsset)) return err(pathError("Referência de asset inválida no manifesto."));
    const assetId = stringField(rawAsset, "assetId");
    const ownerUid = stringField(rawAsset, "ownerUid");
    const scopedCampaignId = stringField(rawAsset, "campaignId");
    const firestorePath = stringField(rawAsset, "firestorePath");
    const storagePath = stringField(rawAsset, "storagePath");
    const sha256 = stringField(rawAsset, "sha256");
    if (!assetId || !ownerUid || scopedCampaignId !== campaignId || !firestorePath || !storagePath || !sha256 || (rawAsset.shared !== undefined && typeof rawAsset.shared !== "boolean")) {
      return err(pathError("Asset de limpeza não pertence à campanha ou está incompleto."));
    }
    if (!/^assets\/[A-Za-z0-9_-]+$/.test(firestorePath) && !new RegExp(`^campaigns/${campaignId}/assets/[A-Za-z0-9_-]+$`).test(firestorePath)) {
      return err(pathError("Caminho Firestore de asset fora da campanha."));
    }
    const expectedStoragePath = `campaigns/${campaignId}/assets/${assetId}`;
    if (storagePath !== expectedStoragePath || !CLEANUP_SEGMENT.test(assetId) || !CLEANUP_SEGMENT.test(ownerUid) || !/^[a-f0-9]{64}$/.test(sha256)) {
      return err(pathError("Caminho Storage de asset inválido."));
    }
    normalizedAssets.push({ assetId, ownerUid, campaignId, firestorePath, storagePath, sha256, ...(rawAsset.shared === true ? { shared: true } : {}) });
  }
  return ok({ schemaVersion: 1, campaignId, campaignRevision: asRevision(campaignRevision), memberAccountIds, characterIds, journalIds, mapIds, sessionIds, creatureIds, sightingIds, guessIds, markerIds, proposalIds, itemProposalIds, campaignItemIds, assets: normalizedAssets });
}

function cleanupPath(campaignId: string, collectionName: string, id: string): string {
  return `campaigns/${campaignId}/${collectionName}/${id}`;
}

type CampaignAggregate = RemoteSyncPullRecord["aggregateType"];

/** Mantém a maior revisão de cada agregado e ordena de forma estável. */
function uniqueRecords(records: readonly RemoteSyncPullRecord[]): RemoteSyncPullRecord[] {
  const unique = new Map<string, RemoteSyncPullRecord>();
  for (const record of records) {
    const key = `${record.aggregateType}|${record.aggregateId}|${record.scope?.campaignId ?? record.scope?.ownerUid ?? ""}`;
    const previous = unique.get(key);
    if (!previous || record.revision > previous.revision) unique.set(key, record);
  }
  return [...unique.values()].sort((left, right) =>
    left.aggregateType.localeCompare(right.aggregateType) || left.aggregateId.localeCompare(right.aggregateId),
  );
}

/** Converte documentos de uma coleção da campanha no mesmo formato do pull. */
function campaignRecords(aggregateType: CampaignAggregate, docs: readonly FirestoreQueryDocument[], campaignId: string): RemoteSyncPullRecord[] {
  const records: RemoteSyncPullRecord[] = [];
  for (const item of docs) {
    const id = documentId(item.ref.path);
    const payload = id === undefined ? undefined : pullPayload(item.data(), id);
    if (id === undefined || payload === undefined) continue;
    if (aggregateType === "membership") {
      records.push(recordFromDoc("membership", `${campaignId}:${id}`, payload, { campaignId: campaignId as never, accountId: id as never }));
      continue;
    }
    const ownerUid = aggregateType === "character" || aggregateType === "journal" ? stringField(item.data(), "ownerUid") : undefined;
    const ownedPayload = ownerUid
      ? aggregateType === "journal" ? { ...payload, authorId: payload.authorId ?? ownerUid } : { ...payload, ownerUid }
      : payload;
    records.push(recordFromDoc(aggregateType, id, ownedPayload, { campaignId: campaignId as never }));
  }
  return records;
}

/** Adapter injetável; não inicializa Firebase e não toca rede em modo indisponível. */
export class FirebaseFirestoreSyncAdapter implements RemoteSyncAdapter {
  private readonly firestore: Firestore | null | undefined;
  private readonly ownerUid: string;
  private readonly availability: () => boolean;
  private readonly deps: FirestoreSyncDeps;
  private readonly assetStorage?: AssetTransferPort;
  private lastSkippedWarning = "";

  constructor(options: FirebaseFirestoreSyncAdapterOptions);
  constructor(firestore: Firestore | null | undefined, ownerUid: string, deps?: Partial<FirestoreSyncDeps>);
  constructor(
    optionsOrFirestore: FirebaseFirestoreSyncAdapterOptions | Firestore | null | undefined,
    ownerUid?: string,
    deps: Partial<FirestoreSyncDeps> = {},
  ) {
    if (typeof optionsOrFirestore === "object" && optionsOrFirestore !== null && "ownerUid" in optionsOrFirestore) {
      const options = optionsOrFirestore as FirebaseFirestoreSyncAdapterOptions;
      this.firestore = options.firestore;
      this.ownerUid = options.ownerUid;
      this.availability = options.isAvailable ?? (() => true);
      this.deps = { ...defaultDeps, ...options.deps };
      this.assetStorage = options.assetStorage;
    } else {
      this.firestore = optionsOrFirestore as Firestore | null | undefined;
      this.ownerUid = ownerUid ?? "";
      this.availability = () => true;
      this.deps = { ...defaultDeps, ...deps };
      this.assetStorage = undefined;
    }
  }

  isAvailable(): boolean {
    return this.firestore !== null && this.firestore !== undefined && this.ownerUid.trim().length > 0 && this.availability();
  }

  private async deleteFirestoreDocument(path: string): Promise<Result<void, RemoteSyncError>> {
    try {
      await this.deps.runTransaction(this.firestore!, async (transaction) => {
        const reference = this.deps.doc(this.firestore!, path);
        const snapshot = await transaction.get(reference);
        if (snapshot.exists()) transaction.delete(reference);
      });
      return ok(undefined);
    } catch (cause) {
      return err(remoteError(cause));
    }
  }

  private async deleteCampaignAssetMetadata(asset: CampaignCleanupManifest["assets"][number], campaignId: string): Promise<Result<void, RemoteSyncError>> {
    try {
      await this.deps.runTransaction(this.firestore!, async (transaction) => {
        const reference = this.deps.doc(this.firestore!, asset.firestorePath);
        const snapshot = await transaction.get(reference);
        if (!snapshot.exists()) return;
        const data = snapshot.data();
        if (!isRecord(data) || data.campaignId !== campaignId || data.storagePath !== asset.storagePath) {
          throw Object.assign(new Error(`Metadados do asset ${asset.assetId} não pertencem à campanha.`), { code: "permission-denied" });
        }
        transaction.delete(reference);
      });
      return ok(undefined);
    } catch (cause) {
      return err(remoteError(cause));
    }
  }

  private async applyCampaignCleanup(operation: SyncOperation): Promise<Result<RemoteSyncApplyResult, RemoteSyncError>> {
    const parsed = cleanupManifest(operation);
    if (!parsed.ok) return parsed;
    const manifest = parsed.value;
    const childPaths = [
      ...manifest.memberAccountIds.map((id) => cleanupPath(manifest.campaignId, "members", id)),
      ...manifest.characterIds.map((id) => cleanupPath(manifest.campaignId, "characters", id)),
      ...manifest.journalIds.map((id) => cleanupPath(manifest.campaignId, "journals", id)),
      ...manifest.mapIds.map((id) => cleanupPath(manifest.campaignId, "maps", id)),
      ...manifest.sessionIds.map((id) => cleanupPath(manifest.campaignId, "sessions", id)),
      ...(manifest.sightingIds ?? []).map((id) => cleanupPath(manifest.campaignId, "sightings", id)),
      ...(manifest.guessIds ?? []).map((id) => cleanupPath(manifest.campaignId, "guesses", id)),
      ...(manifest.markerIds ?? []).map((id) => cleanupPath(manifest.campaignId, "markers", id)),
      ...(manifest.proposalIds ?? []).map((id) => cleanupPath(manifest.campaignId, "proposals", id)),
      ...(manifest.itemProposalIds ?? []).map((id) => cleanupPath(manifest.campaignId, "itemProposals", id)),
      ...(manifest.campaignItemIds ?? []).map((id) => cleanupPath(manifest.campaignId, "items", id)),
      ...(manifest.creatureIds ?? []).map((id) => cleanupPath(manifest.campaignId, "creatures", id)),
    ];

    // Each path is explicit and idempotent. This avoids implicit Firestore
    // cascade behavior and keeps a retry bounded to the immutable manifest.
    for (const path of childPaths) {
      const deleted = await this.deleteFirestoreDocument(path);
      if (!deleted.ok) {
        // As regras não deixam apagar a ficha de outro jogador sem cópia na conta dele. Ela fica onde está
        // (o dono ainda a lê) e o resto da campanha é limpo normalmente.
        if (deleted.error.code === "remote-permission" && (path.startsWith(`campaigns/${manifest.campaignId}/characters/`) || path.startsWith(`campaigns/${manifest.campaignId}/markers/`))) continue;
        return err({ ...deleted.error, message: `Limpeza ${path}: ${deleted.error.message}` });
      }
    }

    for (const asset of manifest.assets) {
      // `shared` is a hard safety fence. Private assets cannot appear with a
      // campaign storage path after manifest validation, so they are rejected.
      if (asset.shared === true) continue;
      const metadataDeleted = await this.deleteCampaignAssetMetadata(asset, manifest.campaignId);
      if (!metadataDeleted.ok) return err({ ...metadataDeleted.error, message: `Metadados ${asset.assetId}: ${metadataDeleted.error.message}` });
      if (!this.assetStorage || !this.assetStorage.isAvailable()) {
        return err({ code: "remote-network", retryable: true, message: `Bytes do asset ${asset.assetId} aguardam Cloud Storage disponível.` });
      }
      const bytesDeleted = await this.assetStorage.delete({
        ownerUid: asset.ownerUid,
        campaignId: manifest.campaignId,
        assetId: asset.assetId as never,
        sha256: asset.sha256,
        storagePath: asset.storagePath,
      });
      if (!bytesDeleted.ok) {
        return err({ code: "remote-network", retryable: true, message: `Bytes do asset ${asset.assetId}: ${bytesDeleted.error.message}` });
      }
    }

    // The root is deliberately last. CAS prevents a stale cleanup from
    // deleting a campaign recreated with the same ID after a partial retry.
    try {
      const result = await this.deps.runTransaction(this.firestore!, async (transaction) => {
        const reference = this.deps.doc(this.firestore!, `campaigns/${manifest.campaignId}`);
        const snapshot = await transaction.get(reference);
        if (!snapshot.exists()) return { kind: "acked", remoteRevision: asRevision(0) } satisfies RemoteSyncApplyResult;
        const data = snapshot.data() as FirestoreData;
        const actual = remoteRevision(data);
        if (actual !== manifest.campaignRevision) return remoteConflict(operation, data);
        transaction.delete(reference);
        return { kind: "acked", remoteRevision: actual } satisfies RemoteSyncApplyResult;
      });
      return ok(result);
    } catch (cause) {
      return err(remoteError(cause));
    }
  }

  async apply(operation: SyncOperation): Promise<Result<RemoteSyncApplyResult, RemoteSyncError>> {
    if (!this.isAvailable()) {
      return err({
        code: "remote-unavailable",
        message: "Firebase indisponível; operação permanece local até a reconexão.",
        retryable: true,
      });
    }
    if (operation.aggregateType === "campaign-cleanup") return this.applyCampaignCleanup(operation);
    if (operation.mutation === "upsert" && !isRecord(operation.payload)) {
      return err(pathError("Upsert remoto exige snapshot serializável."));
    }
    if (operation.aggregateType === "portrait" && operation.mutation === "upsert") {
      const payload = operation.payload as FirestoreData;
      if (payload.id !== operation.aggregateId || typeof payload.data !== "string" ||
        payload.data.length === 0 || payload.data.length > MAX_PORTRAIT_BASE64_LENGTH ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(payload.data) ||
        (payload.mediaType !== "image/webp" && payload.mediaType !== "image/jpeg") ||
        typeof payload.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(payload.sha256)) {
        return err(pathError("Retrato inválido ou acima do limite do Firestore."));
      }
      // A cópia privada usa o namespace da conta. Operações novas carregam o
      // dono no escopo; operações antigas usam o marcador de posse da sessão gated.
      // Um escopo explícito divergente nunca pode ser reinterpretado pelo
      // adapter, e uma operação sem qualquer marcador não pode atravessar a
      // fronteira de contas.
      if (!scopeField(operation, "campaignId")) {
        const scopedOwner = scopeField(operation, "ownerUid");
        const operationOwner = operationOwnerUid(operation);
        if ((scopedOwner !== undefined && scopedOwner !== this.ownerUid) ||
          (scopedOwner === undefined && operationOwner !== this.ownerUid)) {
          return err(pathError("Retrato privado exige ownerUid correspondente à sessão autenticada."));
        }
      }
    }
    const path = firestorePathForOperation(operation, this.ownerUid);
    if (!path.ok) return path;
    const reference = this.deps.doc(this.firestore!, path.value);

    try {
      const result = await this.deps.runTransaction(this.firestore!, async (transaction) => {
        const snapshot = await transaction.get(reference);
        const data = snapshot.exists() ? (snapshot.data() as FirestoreData) : undefined;
        // Reenvio após resposta perdida: a própria operação já foi aplicada.
        // operationId is globally unique per local command. Matching it is enough
        // to acknowledge a replay, including the first owner membership whose
        // valid remote revision is also zero.
        if (data?.operationId === operation.operationId) {
          return { kind: "acked", remoteRevision: remoteRevision(data) } satisfies RemoteSyncApplyResult;
        }

        const actual = remoteRevision(data);
        // Deletes are acknowledged idempotently after the first commit removed
        // the document. A missing document cannot regress a later remote value,
        // while existing documents still go through the normal CAS check below.
        if (operation.mutation === "delete" && !snapshot.exists() && operation.baseRevision > 0) {
          return { kind: "acked", remoteRevision: actual } satisfies RemoteSyncApplyResult;
        }
        // Outro dispositivo do mesmo mestre pode já ter publicado exatamente
        // esta projeção. Reconhecê-la evita transformar um retry idempotente em
        // conflito permanente sem sobrescrever conteúdo remoto divergente.
        if (operation.aggregateType === "sighting" && operation.mutation === "upsert" &&
          data !== undefined && isRecord(operation.payload) && sameSightingContent(operation.payload, data)) {
          return { kind: "acked", remoteRevision: actual } satisfies RemoteSyncApplyResult;
        }
        // A profile bootstrap can race with another tab (or a previous
        // session) that already created the same account document. The pull
        // phase hydrates that remote snapshot before this replay; once the
        // owner identity matches, the remote profile is authoritative and the
        // initial local creation can be acknowledged without overwriting it.
        if (data !== undefined && canRecoverAccountBootstrap(operation, data, this.ownerUid)) {
          return { kind: "acked", remoteRevision: actual } satisfies RemoteSyncApplyResult;
        }
        // Cópia de garantia da ficha (`protectOwnCharacters`): se a conta já tem essa revisão ou uma mais nova,
        // não há o que gravar. Sem isto, as regras recusam a repetição e a fila fica com erro.
        if (operation.aggregateType === "character" && operation.mutation === "upsert" && String(operation.operationId).startsWith("character-private-copy:") &&
          path.value.startsWith("users/") && data?.ownerUid === this.ownerUid && isRecord(operation.payload) && typeof operation.payload.revision === "number" && actual >= operation.payload.revision) {
          return { kind: "acked", remoteRevision: actual } satisfies RemoteSyncApplyResult;
        }
        const creatingRemoteDocument = operation.mutation === "upsert" && !snapshot.exists();
        // Ficha que entra ou volta de uma campanha: a cópia privada ficou parada na revisão de
        // antes do vínculo (versões antigas não a apagavam). Atrasada e da mesma conta, ela não
        // é um conflito de verdade; a ficha local é a continuação dela.
        const stalePrivateCharacter = operation.aggregateType === "character" &&
          path.value.startsWith("users/") && data?.ownerUid === this.ownerUid && actual < operation.baseRevision;
        if (!creatingRemoteDocument && !stalePrivateCharacter && actual !== operation.baseRevision) {
          const merged = mergedOperation(operation, data);
          if (!merged) return remoteConflict(operation, data);
          const document = firestoreDocument(merged, this.ownerUid, data);
          transaction.set(reference, document);
          return { kind: "acked", remoteRevision: remoteRevision(document) } satisfies RemoteSyncApplyResult;
        }

        if (operation.mutation === "delete") {
          if (snapshot.exists()) transaction.delete(reference);
          return { kind: "acked", remoteRevision: actual } satisfies RemoteSyncApplyResult;
        }

        const document = firestoreDocument(operation, this.ownerUid, data);
        transaction.set(reference, document);
        return { kind: "acked", remoteRevision: remoteRevision(document) } satisfies RemoteSyncApplyResult;
      });
      return ok(result);
    } catch (cause) {
      // Duas abas podem criar o perfil da mesma conta ao mesmo tempo. O Firestore
      // pode ler "ausente" em ambas e rejeitar uma delas no commit com already-exists;
      // somente um documento vencedor com o mesmo payload de criação é replay idempotente.
      if (operation.aggregateType === "account" && operation.mutation === "upsert" &&
        errorCode(cause).replace(/^firestore\//, "") === "already-exists") {
        try {
          const existing = await this.deps.getDoc(reference);
          const existingData = existing.data();
          const data = existing.exists() && isRecord(existingData) ? existingData : undefined;
          const payload = isRecord(operation.payload) ? operation.payload : undefined;
          if (data && canRecoverAccountBootstrap(operation, data, this.ownerUid)) {
            return ok({ kind: "acked", remoteRevision: remoteRevision(data) });
          }
          if (data && operation.baseRevision === 0 && payload !== undefined && accountCreationMatchesRemote(payload, data, this.ownerUid)) {
            return ok({ kind: "acked", remoteRevision: remoteRevision(data) });
          }
          if (data && accountBelongsToOwner(data, this.ownerUid)) {
            return ok(remoteConflict(operation, data));
          }
        } catch {
          // Mantém a classificação original se a confirmação também estiver offline.
        }
      }
      return err(remoteError(cause));
    }
  }

  /**
   * Fontes remotas de uma campanha para esta conta. Jogadores só podem consultar o que as
   * regras liberam para a própria conta; a consulta carrega o mesmo filtro, senão o
   * Firestore recusa a lista inteira. A chave identifica a fonte nos listeners.
   */
  private campaignSources(campaignId: string, master: boolean): readonly (readonly [string, CampaignAggregate, unknown])[] {
    const base = (collectionName: string) => this.deps.collection(this.firestore!, `campaigns/${campaignId}/${collectionName}`);
    const own = (collectionName: string, field: string) => this.deps.query(base(collectionName), this.deps.where(field, "==", this.ownerUid));
    const shared = [
      ["characters", "character", base("characters")],
      ["sessions", "session", base("sessions")],
      // Itens aprovados da campanha: todo participante ativo os lê para montar o catálogo.
      ["items", "campaign-item", base("items")],
    ] as const;
    return master
      ? [
          ...shared,
          ["journals", "journal", base("journals")],
          ["maps", "map", base("maps")],
          ["creatures", "creature", base("creatures")],
          ["sightings", "sighting", base("sightings")],
          ["guesses", "guess", base("guesses")],
          // Marcadores: nunca a coleção inteira (o "self" de outro jogador é negado e derrubaria a lista).
          // O mestre lê os próprios (inclui os "table") e os que jogadores mostraram a ele.
          ["markers:own", "marker", own("markers", "accountId")],
          ["markers:shared", "marker", this.deps.query(base("markers"), this.deps.where("scope", "==", "master"))],
          ["proposals", "proposal", base("proposals")],
          ["itemProposals", "item-proposal", base("itemProposals")],
        ]
      : [
          ...shared,
          ["journals", "journal", own("journals", "ownerUid")],
          ["maps:own", "map", this.deps.query(base("maps"), this.deps.where("visibleTo", "array-contains", this.ownerUid))],
          ["maps:all", "map", this.deps.query(base("maps"), this.deps.where("visibleTo", "array-contains", "*"))],
          ["sightings", "sighting", own("sightings", "accountId")],
          ["guesses", "guess", own("guesses", "accountId")],
          ["markers:own", "marker", own("markers", "accountId")],
          // Marcadores da mesa: a consulta segue "visibleTo" (todos ou o próprio jogador), como os mapas.
          ["markers:all", "marker", this.deps.query(base("markers"), this.deps.where("visibleTo", "array-contains", "*"))],
          ["markers:to-me", "marker", this.deps.query(base("markers"), this.deps.where("visibleTo", "array-contains", this.ownerUid))],
          ["proposals", "proposal", own("proposals", "proposedBy")],
          ["itemProposals", "item-proposal", own("itemProposals", "proposedBy")],
        ];
  }

  /**
   * Lê somente a conta atual, seus personagens privados e campanhas para as
   * quais existe vínculo. Convites entram pela collectionGroup de membros;
   * conteúdo de campanha só é lido para vínculos ativos (ou papel master).
   */
  async pull(): Promise<Result<RemoteSyncPullResult, RemoteSyncError>> {
    if (!this.isAvailable()) {
      return err({ code: "remote-unavailable", message: "Firebase indisponível; dados locais permanecem utilizáveis.", retryable: true });
    }

    try {
      const records: RemoteSyncPullRecord[] = [];
      const skipped = new Set<string>();
      const userReference = this.deps.doc(this.firestore!, `users/${this.ownerUid}`);
      const user = await this.deps.getDoc(userReference);
      if (user.exists()) {
        const payload = pullPayload(user.data(), this.ownerUid);
        if (payload !== undefined) records.push(recordFromDoc("account", this.ownerUid, payload));
      }

      const privateCharacters = await this.deps.getDocs(this.deps.collection(this.firestore!, `users/${this.ownerUid}/characters`));
      for (const item of privateCharacters.docs) {
        const id = documentId(item.ref.path);
        const payload = id === undefined ? undefined : pullPayload(item.data(), id);
        if (id !== undefined && payload !== undefined) records.push(recordFromDoc("character", id, { ...payload, ownerUid: stringField(item.data(), "ownerUid") ?? this.ownerUid }, { ownerUid: this.ownerUid as never }));
      }

      const membershipQuery = this.deps.query(
        this.deps.collectionGroup(this.firestore!, "members"),
        this.deps.where("accountId", "==", this.ownerUid),
      );
      const memberships = await this.deps.getDocs(membershipQuery);
      const activeCampaigns = new Set<string>();
      const masterCampaigns = new Set<string>();
      for (const item of memberships.docs) {
        const campaignId = campaignIdFromMemberPath(item.ref.path);
        if (campaignId === undefined) continue;
        const accountId = documentId(item.ref.path);
        const payload = pullPayload(item.data(), accountId ?? this.ownerUid);
        if (payload === undefined) continue;
        records.push(recordFromDoc("membership", `${campaignId}:${accountId ?? this.ownerUid}`, payload, { campaignId: campaignId as never, accountId: (accountId ?? this.ownerUid) as never }));
        const status = isRecord(payload) ? payload.status : undefined;
        const role = isRecord(payload) ? payload.role : undefined;
        if (status === "active" && (role === "master" || role === "player")) activeCampaigns.add(campaignId);
        if (status === "active" && role === "master") masterCampaigns.add(campaignId);
      }

      for (const campaignId of [...activeCampaigns].sort()) {
        if (masterCampaigns.has(campaignId)) {
          const campaignMembers = await this.deps.getDocs(this.deps.collection(this.firestore!, `campaigns/${campaignId}/members`));
          for (const item of campaignMembers.docs) {
            const accountId = documentId(item.ref.path);
            const payload = accountId === undefined ? undefined : pullPayload(item.data(), accountId);
            if (accountId !== undefined && payload !== undefined) {
              records.push(recordFromDoc("membership", `${campaignId}:${accountId}`, payload, { campaignId: campaignId as never, accountId: accountId as never }));
            }
          }
        }
        const campaignReference = this.deps.doc(this.firestore!, `campaigns/${campaignId}`);
        const campaign = await this.deps.getDoc(campaignReference);
        if (campaign.exists()) {
          const payload = pullPayload(campaign.data(), campaignId);
          if (payload !== undefined) records.push(recordFromDoc("campaign", campaignId, payload));
        }
        for (const [, aggregateType, target] of this.campaignSources(campaignId, masterCampaigns.has(campaignId))) {
          // Uma coleção que o Firebase recusa (regras ainda não publicadas) não pode derrubar o resto da mesa.
          try {
            const documents = await this.deps.getDocs(target);
            records.push(...campaignRecords(aggregateType, documents.docs, campaignId));
          } catch (cause) {
            if (errorCode(cause).replace(/^firestore\//, "") !== "permission-denied") throw cause;
            skipped.add(`${campaignId}:${aggregateType}`);
          }
        }
      }

      const warning = [...skipped].sort().join(",");
      if (warning && warning !== this.lastSkippedWarning) {
        this.lastSkippedWarning = warning;
        // Preserve local snapshots and exclude these types from cleanup until a
        // server-confirmed read arrives. Include the exact source in the message
        // so a legacy document/rules mismatch is diagnosable from browser logs.
        console.warn(`[sync] Coleções da campanha recusadas pelo Firebase: ${warning}`, { recusadas: [...skipped] });
      }
      const ALL_TYPES = ["campaign", "character", "session", "journal", "map", "sighting", "guess", "marker", "proposal", "item-proposal", "campaign-item", "creature"] as const;
      return ok({
        ownMembershipsComplete: true,
        visibleCampaigns: [...activeCampaigns].map((campaignId) => ({
          campaignId,
          role: masterCampaigns.has(campaignId) ? "master" as const : "player" as const,
          // Tipos recusados ficam de fora da limpeza: sem leitura, nada pode ser dado como removido.
          ...(skipped.size ? { types: ALL_TYPES.filter((type) => !skipped.has(`${campaignId}:${type}`)) } : {}),
        })),
        records: uniqueRecords(records),
        ...(skipped.size ? {
          partial: {
            deniedCollections: [...skipped].sort(),
            message: `O Firebase recusou coleções da campanha: ${[...skipped].sort().join(", ")}. Os snapshots locais foram preservados; publique as regras e tente novamente.`,
          },
        } : {}),
      });
    } catch (cause) {
      return err(remoteError(cause));
    }
  }

  /**
   * Tempo real. Cada campanha ativa ganha listeners com os mesmos filtros do pull; o SDK só
   * baixa o que mudou, e cada mudança chega ao runtime como um pull parcial montado a partir
   * dos snapshots, sem reler as coleções. Vínculos e personagens privados continuam pedindo
   * um pull completo (convites trazem campanhas inteiras novas).
   */
  subscribe(listener: (update?: RemoteSyncPullResult) => void): () => void {
    if (!this.isAvailable()) return () => undefined;
    // O Firestore encerra um listener que falha (regra que ainda não propagou, sessão renovando) e não o
    // reabre. Sem reconectar, o tempo real daquela coleção morreria calado até fechar o app.
    const listen = (target: unknown, next: (snapshot?: FirestoreListenSnapshot) => void, options?: { readonly includeMetadataChanges?: boolean }): (() => void) => {
      let ended = false;
      let attempt = 0;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let stop: (() => void) | undefined;
      const start = () => {
        stop = this.deps.onSnapshot(target, (snapshot) => { attempt = 0; next(snapshot); }, (cause) => {
          if (ended || closed) return;
          if (attempt === 0) console.warn("[sync] Tempo real interrompido; reconectando", { code: errorCode(cause) });
          const delay = Math.min(LISTENER_RETRY_BASE_MS * 2 ** attempt, LISTENER_RETRY_MAX_MS);
          attempt += 1;
          if (retry !== undefined) clearTimeout(retry);
          retry = setTimeout(() => { retry = undefined; if (!ended && !closed) start(); }, delay);
        }, options);
      };
      start();
      return () => { ended = true; if (retry !== undefined) clearTimeout(retry); stop?.(); };
    };
    const sources = new Map<string, { readonly records: readonly RemoteSyncPullRecord[]; readonly confirmed: boolean }>();
    const campaigns = new Map<string, { readonly master: boolean; readonly keys: readonly string[]; readonly types: readonly (readonly [string, CampaignAggregate])[]; readonly stop: () => void }>();
    let memberships: RemoteSyncPullRecord[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    let closed = false;

    // Uma rajada de snapshots (ex.: o mestre revelando vários campos) vira uma única hidratação.
    const emit = () => {
      if (closed || timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (closed) return;
        const records = uniqueRecords([...memberships, ...[...sources.values()].flatMap((source) => source.records)]);
        // Só reconcilia (remove o que sumiu) tipos cujas fontes já vieram do servidor.
        const visibleCampaigns = [...campaigns.entries()].map(([campaignId, campaign]) => {
          const byType = new Map<string, boolean>();
          for (const [key, type] of campaign.types) byType.set(type, (byType.get(type) ?? true) && sources.get(key)?.confirmed === true);
          return { campaignId, role: campaign.master ? "master" as const : "player" as const, types: [...byType.entries()].filter(([, confirmed]) => confirmed).map(([type]) => type as CampaignAggregate) };
        }).filter((campaign) => campaign.types.length > 0);
        listener({ records, visibleCampaigns });
      }, 120);
    };

    const watch = (key: string, target: unknown, toRecords: (snapshot: FirestoreListenSnapshot) => RemoteSyncPullRecord[]) =>
      listen(target, (snapshot) => {
        if (!snapshot) return;
        const confirmed = snapshot.metadata?.fromCache !== true || sources.get(key)?.confirmed === true;
        // Só metadado mudou e nada novo foi confirmado: não há o que hidratar.
        if (sources.get(key)?.confirmed === confirmed && snapshot.docChanges?.().length === 0) return;
        sources.set(key, { records: toRecords(snapshot), confirmed });
        emit();
      }, { includeMetadataChanges: true });

    const watchCampaign = (campaignId: string, master: boolean) => {
      const campaignRecord = (snapshot: FirestoreListenSnapshot) => {
        const payload = snapshot.exists?.() ? pullPayload(snapshot.data?.(), campaignId) : undefined;
        return payload ? [recordFromDoc("campaign", campaignId, payload)] : [];
      };
      const entries: (readonly [string, CampaignAggregate, unknown, (snapshot: FirestoreListenSnapshot) => RemoteSyncPullRecord[]])[] = [
        [`${campaignId}:campaign`, "campaign", this.deps.doc(this.firestore!, `campaigns/${campaignId}`), campaignRecord],
        ...(master ? [[`${campaignId}:members`, "membership", this.deps.collection(this.firestore!, `campaigns/${campaignId}/members`), (snapshot: FirestoreListenSnapshot) => campaignRecords("membership", snapshot.docs ?? [], campaignId)] as const] : []),
        ...this.campaignSources(campaignId, master).map(([name, aggregateType, target]) => [`${campaignId}:${name}`, aggregateType, target, (snapshot: FirestoreListenSnapshot) => campaignRecords(aggregateType, snapshot.docs ?? [], campaignId)] as const),
      ];
      const stops = entries.map(([key, , target, toRecords]) => watch(key, target, toRecords));
      campaigns.set(campaignId, { master, keys: entries.map(([key]) => key), types: entries.map(([key, type]) => [key, type] as const), stop: () => { for (const stop of stops) stop(); } });
    };

    const syncCampaigns = (active: ReadonlyMap<string, boolean>) => {
      for (const [campaignId, campaign] of campaigns) {
        if (active.get(campaignId) === campaign.master) continue;
        campaign.stop();
        for (const key of campaign.keys) sources.delete(key);
        campaigns.delete(campaignId);
      }
      for (const [campaignId, master] of active) if (!campaigns.has(campaignId)) watchCampaign(campaignId, master);
    };

    let firstMembers = true;
    let firstCharacters = true;
    // Vários eventos seguidos (ex.: excluir várias fichas) pedem uma única leitura completa.
    let fullPullTimer: ReturnType<typeof setTimeout> | undefined;
    let fullPullRequired = false;
    // Cópias pessoais (`users/…/characters`) que mudaram. A ficha que está numa mesa já chega pelo listener da
    // mesa; reler todas as coleções a cada edição do próprio jogador só gastaria rede e cota.
    const changedCopies = new Map<string, number>();
    let knownCopies = new Map<string, number>();
    const coveredByCampaign = () => [...changedCopies].every(([id, copyRevision]) => [...sources.values()].some((source) =>
      source.records.some((record) => record.aggregateType === "character" && record.aggregateId === id && record.scope?.campaignId !== undefined && record.revision >= copyRevision)));
    const requestFullPull = (required: boolean) => {
      if (closed) return;
      fullPullRequired ||= required;
      if (fullPullTimer !== undefined) return;
      fullPullTimer = setTimeout(() => {
        fullPullTimer = undefined;
        const needed = fullPullRequired || !coveredByCampaign();
        fullPullRequired = false;
        changedCopies.clear();
        if (!closed && needed) listener();
      }, 1200);
    };
    const unsubs = [
      listen(this.deps.collection(this.firestore!, `users/${this.ownerUid}/characters`), (snapshot) => {
        const copies = new Map((snapshot?.docs ?? []).map((item) => [documentId(item.ref.path) ?? item.ref.path, remoteRevision(isRecord(item.data()) ? item.data() as FirestoreData : undefined)] as const));
        const removed = [...knownCopies.keys()].some((id) => !copies.has(id));
        const changed = [...copies].filter(([id, copyRevision]) => knownCopies.get(id) !== copyRevision);
        knownCopies = copies;
        // O primeiro snapshot repete o pull inicial que o runtime já agendou.
        if (firstCharacters) { firstCharacters = false; return; }
        for (const [id, copyRevision] of changed) changedCopies.set(id, copyRevision);
        if (removed || changed.length > 0 || !snapshot?.docs) requestFullPull(removed || !snapshot?.docs);
      }),
      listen(
        this.deps.query(
          this.deps.collectionGroup(this.firestore!, "members"),
          this.deps.where("accountId", "==", this.ownerUid),
        ),
        (snapshot) => {
          const active = new Map<string, boolean>();
          const next: RemoteSyncPullRecord[] = [];
          for (const item of snapshot?.docs ?? []) {
            const campaignId = campaignIdFromMemberPath(item.ref.path);
            const payload = campaignId === undefined ? undefined : pullPayload(item.data(), this.ownerUid);
            if (campaignId === undefined || payload === undefined) continue;
            next.push(recordFromDoc("membership", `${campaignId}:${this.ownerUid}`, payload, { campaignId: campaignId as never, accountId: this.ownerUid as never }));
            if (payload.status === "active" && (payload.role === "master" || payload.role === "player")) active.set(campaignId, payload.role === "master");
          }
          memberships = next;
          syncCampaigns(active);
          if (firstMembers) firstMembers = false;
          else requestFullPull(true);
        },
      ),
    ];
    return () => {
      closed = true;
      if (timer !== undefined) clearTimeout(timer);
      if (fullPullTimer !== undefined) clearTimeout(fullPullTimer);
      for (const unsubscribe of unsubs) unsubscribe();
      for (const campaign of campaigns.values()) campaign.stop();
      campaigns.clear();
      sources.clear();
    };
  }
}

/** Ajuda a compor o adapter sem expor a instância do SDK nos ports. */
export function createFirebaseFirestoreSyncAdapter(options: FirebaseFirestoreSyncAdapterOptions): RemoteSyncAdapter {
  return new FirebaseFirestoreSyncAdapter(options);
}
