import { type RemoteHydrationPort, type RemoteHydrationReport, type RemoteHydrationConflict } from "@application/sync";
import { type RemoteSyncPullRecord } from "@application/ports/remote-sync-adapter";
import { type SyncOperation } from "@domain/contracts/cloud-sync";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { runTransaction, requestToPromise } from "./transaction";
import { STORE_NAMES } from "./schema";
import { isCreatureMarker } from "@domain/campaign/creatures/markers";
import { isCreatureGuess, isCreatureProposal, isCreatureRecord, isCreatureSighting } from "@domain/campaign/creatures";
import { isCampaignItem, isItemProposal } from "@domain/campaign/items";

type RecordMap = Record<string, unknown>;

function record(value: unknown): RecordMap | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as RecordMap : undefined;
}

function revision(value: unknown): number {
  const item = record(value)?.revision;
  return typeof item === "number" && Number.isInteger(item) && item >= 0 ? item : 0;
}

function validPayload(type: RemoteSyncPullRecord["aggregateType"], payload: unknown): boolean {
  const item = record(payload);
  if (!item || typeof item.id !== "string") return false;
  if (type === "account") return (typeof item.email === "string" || item.email === null) && Number.isInteger(item.schemaVersion) && typeof item.createdAt === "string" && typeof item.updatedAt === "string";
  if (type === "membership") return typeof item.campaignId === "string" && typeof item.accountId === "string" && (item.role === "master" || item.role === "player") && (item.status === "invited" || item.status === "active" || item.status === "revoked") && typeof item.createdAt === "string" && typeof item.updatedAt === "string";
  if (type === "campaign" || type === "character") return Number.isInteger(item.schemaVersion) && typeof item.revision === "number" && Number.isInteger(item.revision) && item.revision >= 0 && typeof item.createdAt === "string" && typeof item.updatedAt === "string";
  if (type === "journal") return typeof item.campaignId === "string" && typeof item.title === "string" && typeof item.body === "string";
  if (type === "map") return typeof item.campaignId === "string" && typeof item.assetId === "string" && Array.isArray(item.pins) && typeof item.revision === "number" && Number.isInteger(item.revision) && item.revision >= 0;
  if (type === "creature") return isCreatureRecord(item);
  if (type === "sighting") return isCreatureSighting(item);
  if (type === "guess") return isCreatureGuess(item);
  if (type === "marker") return isCreatureMarker(item);
  if (type === "proposal") return isCreatureProposal(item);
  if (type === "item-proposal") return isItemProposal(item);
  if (type === "campaign-item") return isCampaignItem(item);
  if (type === "session") return typeof item.campaignId === "string" && Number.isInteger(item.schemaVersion) && typeof item.revision === "number" && Number.isInteger(item.revision) && item.revision >= 0 && typeof item.title === "string" && typeof item.notes === "string" && typeof item.summary === "string" && Array.isArray(item.attendance);
  return false;
}

const TOMBSTONE_WINDOW_MS = 15 * 60 * 1000;

function pendingKey(operation: SyncOperation): string {
  return `${operation.aggregateType}|${operation.aggregateId}|${operation.scope?.campaignId ?? operation.scope?.ownerUid ?? ""}`;
}

function pullKey(entry: RemoteSyncPullRecord): string {
  return `${entry.aggregateType}|${entry.aggregateId}|${entry.scope?.campaignId ?? entry.scope?.ownerUid ?? ""}`;
}

function storeName(type: RemoteSyncPullRecord["aggregateType"]): string | undefined {
  switch (type) {
    case "account": return STORE_NAMES.accounts;
    case "membership": return STORE_NAMES.memberships;
    case "campaign": return STORE_NAMES.campaigns;
    case "character": return STORE_NAMES.characters;
    case "journal": return STORE_NAMES.journalEntries;
    case "map": return STORE_NAMES.maps;
    case "session": return STORE_NAMES.sessions;
    case "creature": return STORE_NAMES.creatures;
    case "sighting": return STORE_NAMES.sightings;
    case "guess": return STORE_NAMES.guesses;
    case "marker": return STORE_NAMES.markers;
    case "proposal": return STORE_NAMES.proposals;
    case "item-proposal": return STORE_NAMES.itemProposals;
    case "campaign-item": return STORE_NAMES.campaignItems;
    // Asset metadata alone cannot hydrate an Asset: bytes belong to Storage.
    default: return undefined;
  }
}

function localKey(type: RemoteSyncPullRecord["aggregateType"], entry: RemoteSyncPullRecord): IDBValidKey {
  return type === "membership"
    ? [entry.scope?.campaignId ?? (record(entry.payload)?.campaignId as string), record(entry.payload)?.accountId as string]
    : entry.aggregateId;
}

/** Hidrata somente snapshots remotos permitidos; nenhuma operação é criada no outbox. */
export class IndexedDbRemoteHydrationRepository implements RemoteHydrationPort {
  constructor(private readonly db: IDBDatabase) {}

  async hydrate(input: Parameters<RemoteHydrationPort["hydrate"]>[0]): Promise<Result<RemoteHydrationReport, AppError>> {
    const memberships = new Map<string, RecordMap>();
    for (const entry of input.pull.records) {
      if (entry.aggregateType !== "membership") continue;
      const payload = record(entry.payload);
      if (payload?.accountId === input.ownerUid && typeof payload.campaignId === "string") memberships.set(payload.campaignId, payload);
    }
    const allowedCampaigns = new Set([...memberships.entries()].filter(([, item]) => item.status === "active").map(([id]) => id));
    const masterCampaigns = new Set([...memberships.entries()].filter(([, item]) => item.status === "active" && item.role === "master").map(([id]) => id));
    const pending = new Map(input.pending.filter((operation) => {
      const owner = (operation as SyncOperation & { readonly ownerUid?: unknown }).ownerUid;
      return owner === undefined || owner === input.ownerUid;
    }).map((operation) => [pendingKey(operation), operation]));
    const ordered = [...input.pull.records].sort((left, right) =>
      (left.aggregateType === "membership" ? 0 : 1) - (right.aggregateType === "membership" ? 0 : 1) ||
      left.aggregateType.localeCompare(right.aggregateType) || left.aggregateId.localeCompare(right.aggregateId),
    );
    // Uma ficha numa mesa tem duas cópias remotas: a da mesa e a pessoal do dono (sem `campaignId`). Enquanto a
    // da mesa existir e não estiver atrás, é ela que vale; a pessoal só entra quando a da mesa some.
    const campaignRevisions = new Map<string, number>();
    for (const entry of input.pull.records) {
      if (entry.aggregateType === "character" && entry.scope?.campaignId !== undefined) {
        campaignRevisions.set(String(entry.aggregateId), Math.max(entry.revision, campaignRevisions.get(String(entry.aggregateId)) ?? 0));
      }
    }
    const shadowed = (entry: RemoteSyncPullRecord) => entry.aggregateType === "character" && entry.scope?.campaignId === undefined &&
      (campaignRevisions.get(String(entry.aggregateId)) ?? -1) >= entry.revision;
    const conflicts: RemoteHydrationConflict[] = [];
    let applied = 0;
    let skipped = 0;
    const touched: string[] = [];

    // Lápides: uma exclusão local recente (já enviada ou não) vence uma leitura remota que começou
    // antes dela terminar. Sem isso, a ficha excluída "ressuscita" neste aparelho.
    const cutoff = new Date(Date.parse(input.clock.now()) - TOMBSTONE_WINDOW_MS).toISOString();
    const result = await runTransaction(this.db, Object.values(STORE_NAMES), "readwrite", async (tx) => {
      const recent = await requestToPromise(tx.objectStore(STORE_NAMES.outbox).index("createdAt").getAll(IDBKeyRange.lowerBound(cutoff))) as SyncOperation[];
      const tombstones = new Map<string, number>();
      for (const operation of recent) {
        if (operation.mutation !== "delete" || operation.status === "failed") continue;
        const key = pendingKey(operation);
        tombstones.set(key, Math.max(operation.baseRevision, tombstones.get(key) ?? 0));
      }
      // Desvincular apaga só a cópia da mesa. Se o jogador vincula de novo, ela volta com revisão maior que a
      // apagada: é um vínculo novo, não uma leitura atrasada, e o mestre precisa vê-lo na hora.
      const buried = (entry: RemoteSyncPullRecord) => {
        const deletedRevision = tombstones.get(pullKey(entry));
        if (deletedRevision === undefined) return false;
        return !(entry.aggregateType === "character" && entry.scope?.campaignId !== undefined && entry.revision > deletedRevision);
      };
      for (const entry of ordered) {
        if (buried(entry) || shadowed(entry)) { skipped += 1; continue; }
        const store = storeName(entry.aggregateType);
        if (!store) { skipped += 1; continue; }
        const payload = record(entry.payload);
        // Um documento malformado não pode travar o resto da mesa; ele fica de fora.
        if (!payload || !validPayload(entry.aggregateType, payload)) {
          console.warn("[sync] Snapshot remoto ignorado por estar incompleto", { aggregateType: entry.aggregateType, aggregateId: entry.aggregateId });
          skipped += 1;
          continue;
        }
        if (entry.aggregateType === "account" && entry.aggregateId !== input.ownerUid) { skipped += 1; continue; }
        if (entry.aggregateType === "membership" && payload.accountId !== input.ownerUid && !masterCampaigns.has(payload.campaignId as string)) { skipped += 1; continue; }
        const campaignId = entry.scope?.campaignId ?? (typeof payload.campaignId === "string" ? payload.campaignId : undefined);
        if (entry.aggregateType !== "account" && entry.aggregateType !== "membership" && campaignId !== undefined && !allowedCampaigns.has(campaignId)) { skipped += 1; continue; }
        if (entry.aggregateType === "character" && entry.scope?.ownerUid !== undefined && entry.scope.ownerUid !== input.ownerUid) { skipped += 1; continue; }

        const operation = pending.get(pullKey(entry));
        // The first account snapshot is special: account creation may have
        // raced with another tab, so the existing remote profile is the
        // authoritative recovery source. Keep the outbox operation so its
        // replay can be acknowledged by the adapter after hydration.
        const initialAccountRecovery = operation !== undefined && entry.aggregateType === "account" &&
          operation.mutation === "upsert" && operation.baseRevision === 0 &&
          record(operation.payload)?.revision === 0 && (record(operation.payload)?.uid ?? record(operation.payload)?.id) === input.ownerUid && entry.revision > 0;
        if (operation && !initialAccountRecovery) {
          conflicts.push({ aggregateType: entry.aggregateType, aggregateId: entry.aggregateId, remoteRevision: entry.revision, message: `Pull preservado: há operação local ${operation.operationId} pendente para o agregado.` });
          skipped += 1;
          continue;
        }
        const current = await requestToPromise(tx.objectStore(store).get(localKey(entry.aggregateType, entry)));
        if (!initialAccountRecovery && current !== undefined && revision(current) >= entry.revision) {
          const currentRecord = record(current);
          if (entry.aggregateType === "character" && currentRecord && revision(current) === entry.revision && typeof payload.ownerUid === "string" && currentRecord.ownerUid !== payload.ownerUid) {
            await requestToPromise(tx.objectStore(store).put({ ...currentRecord, ownerUid: payload.ownerUid }));
            applied += 1;
            touched.push(`${entry.aggregateType}:${entry.aggregateId}`);
          } else skipped += 1;
          continue;
        }
        await requestToPromise(tx.objectStore(store).put(payload));
        applied += 1;
        touched.push(`${entry.aggregateType}:${entry.aggregateId}`);
      }
      // Em campanhas de jogador o pull é a lista autoritativa do que continua visível:
      // mapas ocultados, criaturas escondidas e diários de outras contas saem deste aparelho.
      const pulledIds = new Set(input.pull.records.map((entry) => `${entry.aggregateType}|${entry.aggregateId}`));
      // Vínculo de jogador que a nuvem já não tem (o mestre apagou a campanha) deixa de valer neste aparelho.
      // Vira "revogado" com revisão 0: se o vínculo reaparecer, a versão remota vence.
      if (input.pull.ownMembershipsComplete === true) {
        const stored = await requestToPromise(tx.objectStore(STORE_NAMES.memberships).getAll()) as unknown[];
        for (const raw of stored) {
          const item = record(raw);
          if (!item || item.accountId !== input.ownerUid || item.role !== "player" || item.status !== "active" || typeof item.campaignId !== "string") continue;
          if (memberships.has(item.campaignId)) continue;
          if (input.pending.some((operation) => operation.aggregateType === "membership" && operation.scope?.campaignId === item.campaignId)) continue;
          await requestToPromise(tx.objectStore(STORE_NAMES.memberships).put({ ...item, status: "revoked", revision: 0 }));
          applied += 1;
          touched.push(`membership:${item.campaignId}:${input.ownerUid}`);
        }
      }
      for (const visible of input.pull.visibleCampaigns ?? []) {
        if (visible.role !== "player" || !allowedCampaigns.has(visible.campaignId)) continue;
        for (const [type, store] of [["map", STORE_NAMES.maps], ["journal", STORE_NAMES.journalEntries], ["sighting", STORE_NAMES.sightings], ["guess", STORE_NAMES.guesses], ["marker", STORE_NAMES.markers], ["proposal", STORE_NAMES.proposals], ["item-proposal", STORE_NAMES.itemProposals], ["campaign-item", STORE_NAMES.campaignItems], ["creature", STORE_NAMES.creatures]] as const) {
          if (visible.types && !visible.types.includes(type)) continue;
          const local = await requestToPromise(tx.objectStore(store).index("campaignId").getAll(visible.campaignId)) as unknown[];
          for (const raw of local) {
            const item = record(raw);
            const id = item?.id;
            if (typeof id !== "string" || pulledIds.has(`${type}|${id}`)) continue;
            // O que a própria conta escreveu e ainda não subiu nunca é descartado aqui.
            if ((type === "journal" && item?.authorId === input.ownerUid) || ((type === "guess" || type === "marker") && item?.accountId === input.ownerUid)) continue;
            if (pending.has(`${type}|${id}|${visible.campaignId}`) || pending.has(`${type}|${id}|`)) continue;
            await requestToPromise(tx.objectStore(store).delete(id));
            applied += 1;
            touched.push(`${type}:${id}`);
          }
        }
      }
      // Mestre: marcador de jogador que sumiu da nuvem (apagado ou deixou de ser mostrado) sai do aparelho.
      // Só marcadores alheios: os do próprio mestre seguem a regra de pendências de sempre.
      for (const visible of input.pull.visibleCampaigns ?? []) {
        if (visible.role !== "master" || (visible.types && !visible.types.includes("marker"))) continue;
        const local = await requestToPromise(tx.objectStore(STORE_NAMES.markers).index("campaignId").getAll(visible.campaignId)) as unknown[];
        for (const raw of local) {
          const item = record(raw);
          const id = item?.id;
          if (typeof id !== "string" || item?.accountId === input.ownerUid || pulledIds.has(`marker|${id}`)) continue;
          await requestToPromise(tx.objectStore(STORE_NAMES.markers).delete(id));
          applied += 1;
          touched.push(`marker:${id}`);
        }
      }
      // Ficha que sumiu da campanha remota foi desvinculada (pelo dono ou pelo mestre).
      // A do próprio jogador continua no aparelho, só sem campanha; a de outra conta sai.
      // Só vale com leitura confirmada da coleção e sem escrita local recente da ficha:
      // um pull que começou antes do próprio vínculo subir não pode desfazê-lo.
      const recentCharacters = new Set(recent.filter((operation) => operation.aggregateType === "character").map((operation) => String(operation.aggregateId)));
      // A cópia privada (users/…) não conta: só a presença na coleção da campanha mantém o vínculo.
      const campaignCharacters = new Set(input.pull.records.filter((entry) => entry.aggregateType === "character" && entry.scope?.campaignId !== undefined).map((entry) => `${entry.scope?.campaignId}|${entry.aggregateId}`));
      for (const visible of input.pull.visibleCampaigns ?? []) {
        if (!allowedCampaigns.has(visible.campaignId) || (visible.types && !visible.types.includes("character"))) continue;
        const local = await requestToPromise(tx.objectStore(STORE_NAMES.characters).index("campaignId").getAll(visible.campaignId)) as unknown[];
        for (const raw of local) {
          const item = record(raw);
          const id = item?.id;
          if (!item || typeof id !== "string" || typeof item.ownerUid !== "string" || campaignCharacters.has(`${visible.campaignId}|${id}`)) continue;
          if (recentCharacters.has(id) || pending.has(`character|${id}|`) || pending.has(`character|${id}|${visible.campaignId}`)) continue;
          if (item.ownerUid === input.ownerUid) {
            const { campaignId: _campaignId, ...unlinked } = item;
            await requestToPromise(tx.objectStore(STORE_NAMES.characters).put(unlinked));
          } else {
            await requestToPromise(tx.objectStore(STORE_NAMES.characters).delete(id));
          }
          applied += 1;
          touched.push(`character:${id}`);
        }
      }
      return ok(undefined);
    });
    if (!result.ok) return result;
    return ok({ received: input.pull.records.length, applied, skipped, conflicts, ...(touched.length ? { touched } : {}) });
  }
}
