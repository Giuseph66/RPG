import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import {
  ApplicationServicesProvider,
  createApplicationServices,
  useExternalStore,
  type ApplicationServices,
} from "@application/state";
import {
  IndexedDbCampaignRepository,
  IndexedDbCharacterRepository,
  IndexedDbDiceHistoryRepository,
  IndexedDbAssetRepository,
  IndexedDbRecoveryRepository,
  IndexedDbUnitOfWork,
  IndexedDbOutboxRepository,
  IndexedDbMembershipRepository,
  IndexedDbSessionRepository,
  IndexedDbJourneyVisibilityRepository,
  IndexedDbRemoteHydrationRepository,
  CryptoIdGenerator,
  SystemClock,
  openDatabase,
  type OpenDatabaseOptions,
} from "@infrastructure/persistence/indexeddb";
import { STORE_NAMES } from "@infrastructure/persistence/indexeddb/schema";
import { requestToPromise, runTransaction } from "@infrastructure/persistence/indexeddb/transaction";
import { LocalStorageSettingsRepository } from "@infrastructure/preferences";
import { createPlatformRandomSource } from "@domain/dice";
import { createDiceOverlayController, type DiceOverlayController } from "@features/dice/controller";
import { catalogItemsFromCreatureStatBlocks, createCompendiumService } from "@application/compendium";
import { loadPhbPtBrLocal2017 } from "@data/rulepacks/phb-ptbr-local-2017";
import { createLazyCompendiumLoader } from "./lazy-compendium";
import { xanatharCompendiumItemsFor } from "./xanathar-compendium";
import { registerPwa, type PwaPlatform, type RegisteredPwa } from "@infrastructure/pwa";
import { deriveCharacter } from "@domain/rules";
import { deriveActionCapabilities, type DeriveActionCapabilitiesResult } from "@application/character/action-capabilities";
import { composeCharacterRuleContent } from "@domain/character/creation/optional-rules";
import { publishLocalCharacters } from "@application/character";
import { visibleCampaigns } from "@application/membership/visible-campaigns";
import { protectOwnCharacters } from "@application/character/protect-own-characters";
import { createActionDispatcher } from "@application/character/action-dispatcher";
import { createInventoryDispatcher } from "@application/character/inventory-dispatcher";
import { createCampaignDispatcher } from "@application/campaign/campaign-dispatcher";
import { createLocalCampaignCleanupManifestReader } from "@application/campaign/cleanup-manifest-reader";
import { createCreatureService } from "@application/campaign/creature-service";
import { createMarkerService } from "@application/campaign/marker-service";
import { createItemService, type ItemService } from "@application/campaign/item-service";
import { createCampaignEquipmentRegistry } from "@application/campaign/campaign-equipment";
import { buildEquipmentDefinition } from "@domain/campaign/items";
import { catalogItemFromCampaignItem } from "./campaign-items-catalog";
import type { EquipmentDefinition } from "@domain/contracts/definitions/equipment";
import { createMapPublication } from "@application/campaign/map-publication";
import { createCampaignRecordDispatcher } from "@application/campaign/campaign-record-dispatcher";
import { createJournalDispatcher } from "@application/campaign/journal-dispatcher";
import { chooseCampaignForRestore } from "@application/campaign";
import { createBackupService, DataManagementService } from "@application/transfer";
import { createAssetSyncService, type AssetSyncService } from "@application/assets/service";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import type { BackupEnvelope, ImportMode } from "@domain/contracts/backup";
import type { Asset } from "@domain/contracts/campaign";
import type { Character, CharacterDraft } from "@domain/contracts/character";
import type { OptionalRuleContentPack, RulePack } from "@domain/contracts/definitions/rulepack";
import type { AvailableAction, RuleContext } from "@domain/contracts/rules";
import type { ActionCapability } from "@features/actions";
import { createCharacterDraft } from "@domain/character/creation";
import { createCreatureApplicationRuntime, createWildShapeApplicationService, type CreatureApplicationRuntime } from "@application/character/wild-shape-service";
import type { CreationWizardService } from "@features/character/creation";
import type { JournalDraftState } from "@domain/campaign/journal";
import type { AuthPort, AuthSession } from "@application/ports/auth-port";
import type { AccountAvailability, AccountSyncState } from "@features/account";
import type { AssetTransferPort } from "@application/ports/asset-transfer";
import type { PortraitRemoteStore } from "@application/ports/portrait-store";
import { createSessionGatedOutboxRepository, createSyncOutboxService, createSyncRuntime, type SyncRuntime } from "@application/sync";
import { createMembershipService, loadOrCreateLocalIdentity, type LocalIdentityStorage, type MembershipService } from "@application/membership";
import { createSessionService, type SessionService } from "@application/session";
import type { SyncRuntimeSnapshot } from "@application/sync";
import { type SessionAuthorizationPort } from "@application/session/authorization";
import { asAccountId, asEntityId, asUuid, type AccountId, type EntityId, type EntityType, type Uuid } from "@domain/contracts/ids";
import { createFeatureRegistry, type FeatureRegistry } from "./feature-registry";
import { createPortraitService } from "./portrait-service";
import { createFirestorePortraitStore } from "@infrastructure/cloud/firebase/portrait-store";
import { createFirestoreCampaignLog } from "@infrastructure/cloud/firebase/campaign-log-store";
import { createCampaignLogRecorder, type CampaignLogRecorder } from "@application/campaign-log";
import type { CampaignLogPort } from "@application/ports/campaign-log";
import { AppRouter } from "./router";
import { createChatService } from "@application/chat/service";
import { createGameChatAgent } from "@application/chat/game-agent";
import { createExpandedCreatureCatalogClient } from "@infrastructure/creatures/expanded-catalog-client";
import { createFirestoreChatRepository } from "@infrastructure/cloud/firebase/chat-repository";
import { createGeminiClient } from "@infrastructure/ai/gemini-client";

type FirebaseCloudModule = typeof import("@infrastructure/cloud/firebase");

/**
 * Contexto de regra estático usado para derivar capacidades de Ações. Não há relógio de jogo
 * nem rastreador de turno na V1 (03-ARQUITETURA.md não exige um); listar os quatro tipos de
 * ação sempre disponíveis é uma constante de apresentação, não uma decisão de mestre inferida —
 * `RuleContext.availableActions` só filtra QUAIS TIPOS existem, nunca decide se o jogador pode
 * agir agora.
 */
const STATIC_RULE_CONTEXT: RuleContext = {
  gameTime: { day: 1, hour: 0, minute: 0 },
  availableActions: ["action", "bonus-action", "reaction", "free"] satisfies readonly AvailableAction[],
  tablePolicies: [],
};

const EMPTY_SYNC_SNAPSHOT: SyncRuntimeSnapshot = { state: "signed-out" };
const EMPTY_SYNC_SUBSCRIBE = (_listener: () => void): (() => void) => () => undefined;

export interface ApplicationRuntime {
  readonly database: IDBDatabase;
  readonly services: ApplicationServices;
  /** Offline-first account and campaign membership use cases. */
  readonly membership: MembershipService;
  /** Offline-first campaign session use cases; authorization comes from local memberships. */
  readonly session: SessionService;
  /** Local asset repository with an authenticated Cloud Storage adapter when available. */
  readonly assets: AssetSyncService;
  readonly diceOverlayController: DiceOverlayController;
  /** Recalcula `ActionCapability[]` para o personagem informado; atualiza o dispatcher acoplado. */
  readonly computeActionCapabilities: (character: Character | undefined) => readonly ActionCapability[];
  readonly registry: FeatureRegistry;
  readonly creatures: CreatureApplicationRuntime;
  /** Pack ativo, exposto para a rota de criação montar `CharacterCreationWizard`. */
  readonly pack: RulePack;
  /** Gera um `CharacterDraft` novo (novo ID/timestamp) a cada chamada; UI decide quando chamar. */
  readonly createDraft: () => CharacterDraft;
  readonly onCharacterCreated: (character: Character) => void;
  /** Optional remote identity; local data never depends on this capability. */
  readonly auth?: AuthPort;
  readonly authAvailability: AccountAvailability;
  /** Runtime sync is optional and remains local-only without Firebase config/session. */
  readonly sync?: SyncRuntime;
  readonly dispose?: () => void;
}

export interface BootstrapProps {
  /** Útil para SSR e testes de navegação; em produção a URL atual é usada. */
  readonly initialPath?: string;
  /** Permite renderizar uma composição já aberta em testes de integração. */
  readonly runtime?: ApplicationRuntime;
  /** Injeta a fronteira do browser para testes/hosts que controlam o registro PWA. */
  readonly pwaPlatform?: PwaPlatform;
}

export interface ApplicationRuntimeOptions {
  /** Permite isolar uma instância de runtime sem alterar a composição de produção. */
  readonly database?: OpenDatabaseOptions;
  readonly settingsStorage?: Storage;
  /** AuthPort fake for tests/hosts; production resolves Firebase lazily from build config. */
  readonly auth?: AuthPort;
  readonly authAvailability?: AccountAvailability;
  /** Optional transfer adapter for hosts/tests; production resolves Firebase lazily. */
  readonly assetTransfer?: AssetTransferPort;
  /** Storage simples e injetável para a identidade local persistente. */
  readonly localIdentityStorage?: LocalIdentityStorage;
}

function decodeImportedAsset(asset: BackupEnvelope["assets"][number]): Asset {
  const binary = typeof atob === "function" ? atob(asset.bytes) : Buffer.from(asset.bytes, "base64").toString("binary");
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return { id: asset.id, mediaType: asset.mediaType, bytes, hash: asset.hash, width: asset.width, height: asset.height, originalName: `imported-${asset.id}` };
}

/**
 * O callback do backup usa uma transação única do banco para todos os registros do envelope.
 *
 * `copy` (IDs remapeados por `DefaultBackupService.remap` antes de chegar aqui) e `replace`
 * (IDs originais, sobrescrevendo o agregado existente) têm semântica distinta: `replace`
 * preserva o valor anterior de cada registro sobrescrito em `recovery` antes do `put`, para que
 * a substituição nunca seja silenciosa e permaneça recuperável; `copy` nunca colide com um
 * registro existente (IDs são sempre novos), então não há nada para preservar.
 */
function commitBackupEnvelope(database: IDBDatabase, clock: { readonly now: () => string }, input: { readonly envelope: BackupEnvelope; readonly mode: ImportMode }): Promise<Result<{ readonly rootId: BackupEnvelope["rootId"] }, AppError>> {
  const stores = [STORE_NAMES.characters, STORE_NAMES.campaigns, STORE_NAMES.journalEntries, STORE_NAMES.maps, STORE_NAMES.rolls, STORE_NAMES.favorites, STORE_NAMES.assets, STORE_NAMES.recovery, STORE_NAMES.creatures, STORE_NAMES.sightings, STORE_NAMES.guesses, STORE_NAMES.proposals, STORE_NAMES.itemProposals, STORE_NAMES.campaignItems, STORE_NAMES.sessions];
  return runTransaction(database, stores, "readwrite", async (tx) => {
    const { envelope, mode } = input;
    const now = clock.now();

    async function put<T extends { readonly id: string }>(storeName: string, record: T): Promise<void> {
      const store = tx.objectStore(storeName);
      if (mode === "replace") {
        const existing = await requestToPromise(store.get(record.id));
        if (existing !== undefined) {
          await requestToPromise(
            tx.objectStore(STORE_NAMES.recovery).put({ id: record.id, sourceStore: storeName, raw: existing, recordedAt: now }),
          );
        }
      }
      await requestToPromise(store.put(record));
    }

    for (const record of envelope.records.characters) await put(STORE_NAMES.characters, record);
    for (const record of envelope.records.campaigns) await put(STORE_NAMES.campaigns, record);
    for (const record of envelope.records.journalEntries) await put(STORE_NAMES.journalEntries, record);
    for (const record of envelope.records.maps) await put(STORE_NAMES.maps, record);
    for (const record of envelope.records.creatures ?? []) await put(STORE_NAMES.creatures, record);
    for (const record of envelope.records.sightings ?? []) await put(STORE_NAMES.sightings, record);
    for (const record of envelope.records.guesses ?? []) await put(STORE_NAMES.guesses, record);
    for (const record of envelope.records.proposals ?? []) await put(STORE_NAMES.proposals, record);
    for (const record of envelope.records.itemProposals ?? []) await put(STORE_NAMES.itemProposals, record);
    for (const record of envelope.records.campaignItems ?? []) await put(STORE_NAMES.campaignItems, record);
    for (const record of envelope.records.sessions ?? []) await put(STORE_NAMES.sessions, record);
    // O envelope expõe DiceRoll diretamente, mas o store local mantém o wrapper
    // `StoredRoll` usado pelo DiceHistoryRepository. Gravar o DiceRoll cru faria a
    // importação parecer bem-sucedida e corromperia o histórico na próxima leitura.
    for (const record of envelope.records.rolls) {
      await put(STORE_NAMES.rolls, { id: record.id, roll: record, ...(record.characterId === undefined ? {} : { characterId: record.characterId }) });
    }
    for (const id of envelope.records.favorites) await put(STORE_NAMES.favorites, { id });
    for (const asset of envelope.assets) await put(STORE_NAMES.assets, decodeImportedAsset(asset));
    return ok({ rootId: envelope.rootId });
  });
}

type ResetScope = "characters" | "campaigns" | "assets" | "dice-history" | "all";

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : undefined;
}

/**
 * Reset seletivo apaga uma fatia dos dados locais mas nunca pode deixar as fatias
 * remanescentes referenciando algo que sumiu (08-PERSISTENCIA-LOCAL.md, DATA-007): apagar
 * `characters` desvincula `campaign.characterIds`; apagar `campaigns` desvincula
 * `character.campaignId`; apagar `assets` desvincula `character.portraitAssetId` e remove
 * mapas cujo `assetId` (campo obrigatório) deixaria de existir.
 */
function resetLocalData(database: IDBDatabase, clock: { readonly now: () => string }, request: { readonly scope: ResetScope }): Promise<Result<void, AppError>> {
  const byScope: Record<ResetScope, readonly string[]> = {
    characters: [STORE_NAMES.characters, STORE_NAMES.drafts],
    campaigns: [STORE_NAMES.campaigns, STORE_NAMES.journalEntries, STORE_NAMES.maps, STORE_NAMES.creatures, STORE_NAMES.sightings, STORE_NAMES.guesses, STORE_NAMES.markers, STORE_NAMES.proposals, STORE_NAMES.itemProposals, STORE_NAMES.campaignItems],
    assets: [STORE_NAMES.assets],
    "dice-history": [STORE_NAMES.rolls],
    all: Object.values(STORE_NAMES),
  };
  const extraStores: Record<ResetScope, readonly string[]> = {
    characters: [STORE_NAMES.campaigns, STORE_NAMES.assets, STORE_NAMES.maps, STORE_NAMES.rolls, STORE_NAMES.commandReceipts],
    campaigns: [STORE_NAMES.characters, STORE_NAMES.assets],
    assets: [STORE_NAMES.characters, STORE_NAMES.maps],
    "dice-history": [],
    all: [],
  };
  const scope = request.scope;
  const stores = [...new Set([...byScope[scope], ...extraStores[scope]])];

  return runTransaction(database, stores, "readwrite", async (tx) => {
    const now = clock.now();
    const charactersStore = tx.objectStore(STORE_NAMES.characters);
    const mapsStore = tx.objectStore(STORE_NAMES.maps);
    const rawCharacters = scope === "characters" || scope === "campaigns"
      ? await requestToPromise(charactersStore.getAll())
      : [];
    const rawMaps = scope === "characters" || scope === "campaigns"
      ? await requestToPromise(mapsStore.getAll())
      : [];
    const removedCharacterIds = new Set(
      scope === "characters"
        ? rawCharacters.flatMap((raw) => {
            const record = asRecord(raw);
            return typeof record?.id === "string" ? [record.id] : [];
          })
        : [],
    );
    const portraitAssetIds = new Set(
      scope === "characters"
        ? rawCharacters.flatMap((raw) => {
            const record = asRecord(raw);
            return typeof record?.portraitAssetId === "string" ? [record.portraitAssetId] : [];
          })
        : [],
    );
    const campaignMapAssetIds = new Set(
      scope === "campaigns"
        ? rawMaps.flatMap((raw) => {
            const record = asRecord(raw);
            return typeof record?.assetId === "string" ? [record.assetId] : [];
          })
        : [],
    );
    for (const name of byScope[scope]) await requestToPromise(tx.objectStore(name).clear());

    if (scope === "characters") {
      const campaignsStore = tx.objectStore(STORE_NAMES.campaigns);
      const raws = await requestToPromise(campaignsStore.getAll());
      for (const raw of raws) {
        const record = asRecord(raw);
        const characterIds = record?.characterIds;
        if (!record || !Array.isArray(characterIds) || characterIds.length === 0) continue;
        await requestToPromise(campaignsStore.put({ ...record, characterIds: [], revision: Number(record.revision) + 1, updatedAt: now }));
      }

      const assetsStore = tx.objectStore(STORE_NAMES.assets);
      for (const raw of rawMaps) {
        const record = asRecord(raw);
        if (typeof record?.assetId === "string") portraitAssetIds.delete(record.assetId);
      }
      for (const assetId of portraitAssetIds) await requestToPromise(assetsStore.delete(assetId));

      const rollsStore = tx.objectStore(STORE_NAMES.rolls);
      const rollRaws = await requestToPromise(rollsStore.getAll());
      for (const raw of rollRaws) {
        const record = asRecord(raw);
        if (typeof record?.id === "string" && typeof record.characterId === "string" && removedCharacterIds.has(record.characterId)) {
          await requestToPromise(rollsStore.delete(record.id));
        }
      }
      const receiptsStore = tx.objectStore(STORE_NAMES.commandReceipts);
      const receiptRaws = await requestToPromise(receiptsStore.getAll());
      for (const raw of receiptRaws) {
        const record = asRecord(raw);
        if (typeof record?.commandId === "string" && typeof record.characterId === "string" && removedCharacterIds.has(record.characterId)) {
          await requestToPromise(receiptsStore.delete(record.commandId));
        }
      }
    }

    if (scope === "campaigns") {
      for (const raw of rawCharacters) {
        const record = asRecord(raw);
        if (!record || record.campaignId === undefined) continue;
        const { campaignId: _campaignId, ...rest } = record;
        await requestToPromise(charactersStore.put({ ...rest, revision: Number(record.revision) + 1, updatedAt: now }));
      }

      const retainedPortraits = new Set(
        rawCharacters.flatMap((raw) => {
          const record = asRecord(raw);
          return typeof record?.portraitAssetId === "string" ? [record.portraitAssetId] : [];
        }),
      );
      const assetsStore = tx.objectStore(STORE_NAMES.assets);
      for (const assetId of campaignMapAssetIds) {
        if (!retainedPortraits.has(assetId)) await requestToPromise(assetsStore.delete(assetId));
      }
    }

    if (scope === "assets") {
      const characterRaws = await requestToPromise(charactersStore.getAll());
      for (const raw of characterRaws) {
        const record = asRecord(raw);
        if (!record || record.portraitAssetId === undefined) continue;
        const { portraitAssetId: _portraitAssetId, ...rest } = record;
        await requestToPromise(charactersStore.put({ ...rest, revision: Number(record.revision) + 1, updatedAt: now }));
      }

      const mapRaws = await requestToPromise(mapsStore.getAll());
      for (const raw of mapRaws) {
        const record = asRecord(raw);
        if (!record) continue;
        await requestToPromise(mapsStore.delete(record.id as IDBValidKey));
      }
    }

    return ok(undefined);
  });
}

/** Abre os adapters e hidrata preferências, personagem ativo e campanha persistida. */
export async function createApplicationRuntime(options: ApplicationRuntimeOptions = {}): Promise<ApplicationRuntime> {
  const opened = await openDatabase(options.database);
  if (!opened.ok) throw new Error(opened.error.message);

  const database = opened.value;
  // Firebase is optional. Resolve the small config module first and fetch the
  // SDK/adapters only when a configured cloud capability can actually be used.
  const firebaseConfig = await import("@infrastructure/cloud/firebase/config");
  const firebaseDiagnostic = firebaseConfig.resolveFirebaseConfig(firebaseConfig.readViteFirebaseEnv());
  let firebaseCloud: FirebaseCloudModule | undefined;
  const firebaseApp = options.auth || !firebaseDiagnostic.available
    ? null
    : ((firebaseCloud = await import("@infrastructure/cloud/firebase")).getFirebaseApp());
  const auth = options.auth ?? (firebaseApp && firebaseCloud ? new firebaseCloud.FirebaseAuthAdapter(firebaseApp) : undefined);
  const authAvailability: AccountAvailability = options.authAvailability ?? (firebaseDiagnostic.available
    ? { available: Boolean(auth) }
    : { available: false, missingKeys: firebaseDiagnostic.missingKeys });
  const clock = new SystemClock();
  const idGenerator = new CryptoIdGenerator();
  let localIdentityStorage = options.localIdentityStorage;
  if (!localIdentityStorage && typeof window !== "undefined") {
    try { localIdentityStorage = window.localStorage; } catch { /* storage bloqueado: identidade desta execução será efêmera */ }
  }
  const localIdentity = loadOrCreateLocalIdentity({ storage: localIdentityStorage, idGenerator });
  const characterRepository = new IndexedDbCharacterRepository(database, clock);
  const campaignRepository = new IndexedDbCampaignRepository(database, clock);
  const assetRepository = new IndexedDbAssetRepository(database, clock);
  const recoveryRepository = new IndexedDbRecoveryRepository(database);
  const outboxRepository = new IndexedDbOutboxRepository(database, clock);
  const membershipRepository = new IndexedDbMembershipRepository(database);
  const sessionRepository = new IndexedDbSessionRepository(database, clock);
  const remoteHydration = new IndexedDbRemoteHydrationRepository(database);
  const journeyRepository = new IndexedDbJourneyVisibilityRepository(database, clock);
  const cleanupManifestReader = createLocalCampaignCleanupManifestReader({
    journey: journeyRepository,
    campaigns: campaignRepository,
    characters: characterRepository,
    memberships: membershipRepository,
    sessions: sessionRepository,
    assets: assetRepository,
    ownerUid: () => auth?.currentSession()?.uid ?? localIdentity.accountId,
  });
  let syncRuntime: SyncRuntime | undefined;
  let characterBackfilledUid: string | undefined;
  const gatedOutboxRepository = createSessionGatedOutboxRepository(
    outboxRepository,
    { currentSession: () => auth?.currentSession() ?? null },
    { onEnqueued: () => syncRuntime?.notifyPending() },
  );
  // Criado depois que o pack carrega; até lá as gravações não entram no histórico da mesa.
  let campaignLogRecorder: CampaignLogRecorder | undefined;
  const diceHistoryRepository = new IndexedDbDiceHistoryRepository(database, clock);
  const services = createApplicationServices({
    onCharacterCommitted: (previous, next) => { void campaignLogRecorder?.recordCharacterChange(previous, next); },
    ownerUid: () => { const uid = auth?.currentSession()?.uid; return uid ? asAccountId(uid) : undefined; },
    characterRepository,
    campaignRepository,
    settingsRepository: new LocalStorageSettingsRepository(options.settingsStorage),
    diceHistoryRepository,
    unitOfWork: new IndexedDbUnitOfWork(database),
    clock,
    idGenerator,
    outboxRepository: gatedOutboxRepository,
    cleanupManifestReader,
  });
  // The membership service is always local-capable. Reuse the session-gated outbox
  // after it is created so an authenticated offline session queues for replay while a
  // signed-out local session never emits cloud operations.
  let inviteLinkStore: ReturnType<FirebaseCloudModule["createFirebasePlayerInviteLinkStore"]> | undefined;
  const cloud = firebaseCloud;
  const inviteLinkPort = firebaseApp && cloud ? {
    create: (input: Parameters<ReturnType<FirebaseCloudModule["createFirebasePlayerInviteLinkStore"]>["create"]>[0]) => {
      inviteLinkStore ??= cloud.createFirebasePlayerInviteLinkStore(cloud.getFirestoreClient(firebaseApp).firestore);
      return inviteLinkStore.create(input);
    },
    revoke: (input: Parameters<ReturnType<FirebaseCloudModule["createFirebasePlayerInviteLinkStore"]>["revoke"]>[0]) => {
      inviteLinkStore ??= cloud.createFirebasePlayerInviteLinkStore(cloud.getFirestoreClient(firebaseApp).firestore);
      return inviteLinkStore.revoke(input);
    },
    accept: (input: Parameters<ReturnType<FirebaseCloudModule["createFirebasePlayerInviteLinkStore"]>["accept"]>[0]) => {
      inviteLinkStore ??= cloud.createFirebasePlayerInviteLinkStore(cloud.getFirestoreClient(firebaseApp).firestore);
      return inviteLinkStore.accept(input);
    },
  } : undefined;
  const membershipWithSync = createMembershipService({
    repository: membershipRepository,
    clock,
    idGenerator,
    unitOfWork: new IndexedDbUnitOfWork(database),
    syncOutbox: createSyncOutboxService(gatedOutboxRepository),
    localIdentity,
    ...(inviteLinkPort ? { inviteLinkStore: inviteLinkPort } : {}),
  });
  const localMembership = createMembershipService({
    repository: membershipRepository,
    clock,
    idGenerator,
    unitOfWork: new IndexedDbUnitOfWork(database),
    localIdentity,
  });
  const sessionAuthorization: SessionAuthorizationPort = {
    async getCampaignRole(campaignId, accountId: AccountId) {
      const membership = await membershipRepository.getMembership(campaignId, accountId);
      if (!membership.ok) return err(membership.error);
      return ok(membership.value.status === "active" ? membership.value.role : "player");
    },
  };
  const session = createSessionService({
    repository: sessionRepository,
    authorization: sessionAuthorization,
    clock,
    idGenerator,
    unitOfWork: new IndexedDbUnitOfWork(database),
    syncOutbox: createSyncOutboxService(gatedOutboxRepository),
    localIdentity,
    ensureLocalOwner: (campaignId: Uuid, accountId: AccountId) => membershipWithSync.ensureCampaignOwner({ actorId: accountId, campaignId }),
  });
  const assetTransfer = options.assetTransfer ?? (firebaseApp && cloud && auth
    ? cloud.createFirestoreMapAssetTransferAdapter({
        firestore: cloud.getFirestoreClient(firebaseApp).firestore,
        isAuthenticated: () => isConfirmed(auth.currentSession()),
        // Referências antigas continuam legíveis sem inicializar Storage para
        // as novas escritas Firestore; o adapter legado só nasce nesse fallback.
        legacy: () => cloud.createFirebaseAssetStorageAdapter({
          app: firebaseApp,
          isAuthenticated: () => isConfirmed(auth.currentSession()),
        }),
      })
    : undefined);
  const assets = createAssetSyncService(assetRepository, assetTransfer);
  const creatureService = createCreatureService({
    repository: journeyRepository,
    unitOfWork: new IndexedDbUnitOfWork(database),
    syncOutbox: createSyncOutboxService(gatedOutboxRepository),
    currentAccountId: () => {
      const uid = auth?.currentSession()?.uid;
      return uid ? asAccountId(uid) : localIdentity.accountId;
    },
    clock,
    idGenerator,
  });
  const markerService = createMarkerService({
    repository: journeyRepository,
    unitOfWork: new IndexedDbUnitOfWork(database),
    syncOutbox: createSyncOutboxService(gatedOutboxRepository),
    clock,
    idGenerator,
  });
  const mapPublication = createMapPublication({
    getLocalAsset: (id) => assets.getLocal(id),
    saveLocalAsset: (asset) => assets.saveLocal(asset),
    upload: (request) => assets.uploadRemote(request),
    download: (reference) => assets.downloadRemote(reference),
    cloudAvailable: () => Boolean(assetTransfer?.isAvailable()),
    ownerUid: () => auth?.currentSession()?.uid,
    enqueue: (operation) => createSyncOutboxService(gatedOutboxRepository).enqueue(operation),
    flush: async () => { await syncRuntime?.run(); },
    saveMap: (map, expectedRevision) => services.campaign.saveMap(map, expectedRevision),
    clock,
    idGenerator,
  });
  const portraitRemote: PortraitRemoteStore | undefined = firebaseApp && cloud ? (() => {
    let portraitStore: PortraitRemoteStore | undefined;
    const createPortraitStore = () => createFirestorePortraitStore(
      cloud.getFirestoreClient(firebaseApp).firestore,
      () => auth?.currentSession()?.uid,
    );
    return {
      get: (id: string, campaignId?: string, ownerUid?: string) => (portraitStore ??= createPortraitStore()).get(id, campaignId, ownerUid),
      putCampaignCopy: (record: Parameters<NonNullable<PortraitRemoteStore["putCampaignCopy"]>>[0]) => (portraitStore ??= createPortraitStore()).putCampaignCopy!(record),
    } satisfies PortraitRemoteStore;
  })() : undefined;
  // Firestore só é iniciado no primeiro uso, como nos retratos.
  let campaignLogStore: CampaignLogPort | undefined;
  const campaignLog: CampaignLogPort | undefined = firebaseApp && cloud ? {
    append: (entry) => (campaignLogStore ??= createFirestoreCampaignLog(cloud.getFirestoreClient(firebaseApp).firestore)).append(entry),
    watch: (campaignId, onEntries, onError) => (campaignLogStore ??= createFirestoreCampaignLog(cloud.getFirestoreClient(firebaseApp).firestore)).watch(campaignId, onEntries, onError),
  } : undefined;
  const portraits = createPortraitService({
    assets,
    outbox: createSyncOutboxService(gatedOutboxRepository),
    ...(portraitRemote ? { remote: portraitRemote } : {}),
    cloudUid: () => auth?.currentSession()?.uid,
    newId: () => idGenerator.uuid(),
    now: () => clock.now(),
  });
  let unsubscribePortraitAuth: (() => void) | undefined;
  let unsubscribePortraitCharacter: (() => void) | undefined;
  let unsubscribeCharacterAuth: (() => void) | undefined;
  let unsubscribeCampaignAuth: (() => void) | undefined;
  let unsubscribeLiveRefresh: (() => void) | undefined;

  try {
    const settings = await services.settings.hydrate();
    if (!settings.ok) throw new Error(settings.error.message);

    const initialAccountUid = auth?.currentSession()?.uid;
    const initialCharacterId = initialAccountUid ? settings.value.activeCharacterIdsByAccount?.[initialAccountUid] : settings.value.activeCharacterId;
    if (initialCharacterId !== undefined) {
      // `select` (não `hydrate`) marca o ID como selecionado antes de buscar o agregado —
      // `AggregateStore.hydrate(id)` só publica o snapshot quando `this.selected === id`
      // (guarda contra corrida entre trocas de personagem); sem `select` primeiro, o
      // personagem ativo nunca é restaurado ao recarregar a página, mesmo com sucesso na
      // leitura. Bug pré-existente descoberto ao verificar o achado #1 de QA-004.
      const character = await services.character.select(initialCharacterId);
      // Ficha apagada ou indisponível neste aparelho: segue sem personagem em vez de travar o boot.
      if (!character.ok) {
        if (initialAccountUid) {
          const remaining = { ...settings.value.activeCharacterIdsByAccount };
          delete remaining[initialAccountUid];
          void services.settings.update({ activeCharacterIdsByAccount: remaining });
        } else void services.settings.update({ activeCharacterId: undefined });
      }
    }

    // Guarda o personagem ativo a cada troca (ficha aberta, seleção em Configurações), para
    // que recarregar a página volte ao mesmo personagem.
    let persistedCharacterId = initialCharacterId;
    services.character.store.subscribe(() => {
      const id = services.character.store.getSnapshot().value?.id;
      if (!id || id === persistedCharacterId) return;
      persistedCharacterId = id;
      const uid = auth?.currentSession()?.uid;
      void services.settings.update(uid ? { activeCharacterIdsByAccount: { ...services.settings.store.settings?.activeCharacterIdsByAccount, [uid]: id } } : { activeCharacterId: id });
    });
    let selectedAccountUid = initialAccountUid;
    unsubscribeCharacterAuth = auth?.observeSession((current) => {
      if (current?.uid === selectedAccountUid) return;
      selectedAccountUid = current?.uid;
      const id = current ? services.settings.store.settings?.activeCharacterIdsByAccount?.[current.uid] : services.settings.store.settings?.activeCharacterId;
      persistedCharacterId = id;
      void services.character.select(id);
    });

    const campaigns = await services.campaign.list();
    if (!campaigns.ok) throw new Error(campaigns.error.message);
    // Every local campaign gets a device owner. This enables collaboration and
    // session records offline without pretending the device is a Firebase user.
    await localMembership.ensureAccount({ actorId: localIdentity.accountId, email: null, displayName: localIdentity.displayName });
    for (const campaign of campaigns.value) {
      await localMembership.ensureCampaignOwner({ actorId: localIdentity.accountId, campaignId: campaign.id });
    }
    const storedCampaignFor = (uid: string | undefined) => {
      const current = services.settings.store.settings ?? settings.value;
      return uid ? current.activeCampaignIdsByAccount?.[uid] : current.activeCampaignId;
    };
    const storedCampaignId = storedCampaignFor(initialAccountUid);
    // Com conta conectada, só mesas dessa conta podem abrir (o aparelho guarda também mesas de outras contas e
    // mesas de que a pessoa saiu).
    const campaignsOfAccount = async (all: typeof campaigns.value, uid: string | undefined) => uid
      ? (await visibleCampaigns(all, localMembership, asAccountId(uid))).map((entry) => entry.campaign)
      : all;
    const campaignToRestore = chooseCampaignForRestore(await campaignsOfAccount(campaigns.value, initialAccountUid), storedCampaignId);
    if (campaignToRestore) {
      const campaign = await services.campaign.hydrate(campaignToRestore.id);
      if (!campaign.ok) throw new Error(campaign.error.message);
    }

    // Guarda a campanha escolhida (Jornada, Participantes) para que recarregar, fechar o app ou
    // trocar de tela volte a ela. O fallback "mais recente" do boot nunca é gravado: se a escolha
    // salva ainda não chegou da nuvem neste aparelho, ela continua salva e é aplicada quando o
    // pull a trouxer (veja o tempo real, abaixo).
    /** Depois de um sync (ou troca de conta), a mesa aberta deixa de valer se a conta não a vê mais. */
    async function ensureVisibleActiveCampaign(): Promise<void> {
      const uid = auth?.currentSession()?.uid;
      const selected = services.campaign.store.selectedId;
      if (!uid || !selected) return;
      const listed = await services.campaign.list();
      if (!listed.ok) return;
      const visible = await campaignsOfAccount(listed.value, uid);
      if (visible.some((campaign) => campaign.id === selected) || services.campaign.store.selectedId !== selected) return;
      await services.campaign.select(chooseCampaignForRestore(visible)?.id);
    }
    let persistedCampaignId = campaignToRestore?.id;
    let pendingPreferredCampaign = storedCampaignId !== undefined && storedCampaignId !== campaignToRestore?.id ? storedCampaignId : undefined;
    services.campaign.store.subscribe(() => {
      const id = services.campaign.store.getSnapshot().value?.id;
      if (!id || id === persistedCampaignId) return;
      persistedCampaignId = id;
      pendingPreferredCampaign = undefined;
      const uid = auth?.currentSession()?.uid;
      void services.settings.update(uid ? { activeCampaignIdsByAccount: { ...services.settings.store.settings?.activeCampaignIdsByAccount, [uid]: id } } : { activeCampaignId: id });
    });
    let campaignAccountUid = initialAccountUid;
    unsubscribeCampaignAuth = auth?.observeSession((current) => {
      if (current?.uid === campaignAccountUid) return;
      campaignAccountUid = current?.uid;
      const preferred = storedCampaignFor(current?.uid);
      pendingPreferredCampaign = undefined;
      if (!preferred || preferred === services.campaign.store.selectedId) return;
      void services.campaign.list().then((result) => {
        if (!result.ok || campaignAccountUid !== current?.uid) return;
        if (!result.value.some((campaign) => campaign.id === preferred)) {
          pendingPreferredCampaign = preferred;
          return;
        }
        persistedCampaignId = preferred;
        void services.campaign.select(preferred);
      });
    });

    const diceOverlayController = createDiceOverlayController({
      history: {
        hydrate: (...args) => services.dice.hydrate(...args),
        // Rolagem de ficha vinculada (iniciativa, ataque…) também vai para o histórico da mesa.
        append: async (entry) => {
          const appended = await services.dice.append(entry);
          if (appended.ok && entry.characterId) void campaignLogRecorder?.recordRoll(entry.roll);
          return appended;
        },
      },
      rng: createPlatformRandomSource(),
      idGenerator,
      clock,
    });

    const pack = loadPhbPtBrLocal2017();
    if (!pack.ok) throw new Error(pack.error.message);
    // O pack do livro ganha um mapa de equipamento que também responde pelos itens avulsos das campanhas.
    const campaignEquipment = createCampaignEquipmentRegistry(pack.value);
    const activePack = campaignEquipment.pack;
    const baseItemService = createItemService({
      repository: journeyRepository,
      unitOfWork: new IndexedDbUnitOfWork(database),
      syncOutbox: createSyncOutboxService(gatedOutboxRepository),
      rulesetId: () => activePack.manifest.id,
      clock,
      idGenerator,
    });
    /** Relê os itens de todas as campanhas deste aparelho e, se mudaram, republica a ficha aberta para recalcular. */
    async function refreshCampaignEquipment(): Promise<void> {
      const listed = await services.campaign.list();
      if (!listed.ok) return;
      const definitions: EquipmentDefinition[] = [];
      for (const campaign of listed.value) {
        const items = await baseItemService.listItems(campaign.id);
        if (items.ok) definitions.push(...items.value.map((item) => buildEquipmentDefinition(item)));
      }
      const changed = campaignEquipment.replace(definitions);
      await syncCompendiumCampaignItems();
      if (!changed) return;
      const characterId = services.character.store.selectedId;
      if (characterId) void services.character.hydrate(characterId);
    }
    /** Regras → Equipamentos mostra os itens avulsos só da jornada ativa, separados dos do livro. */
    async function syncCompendiumCampaignItems(): Promise<void> {
      const campaignId = services.campaign.store.selectedId;
      const items = campaignId ? await baseItemService.listItems(campaignId) : undefined;
      const ruleset = { id: activePack.manifest.id, version: activePack.manifest.version };
      compendiumService.replaceGroup("campaign-items", items?.ok ? items.value.filter((item) => !item.disabled).map((item) => catalogItemFromCampaignItem(item, ruleset)) : []);
    }
    const itemService: ItemService = {
      ...baseItemService,
      async createItem(input) { const result = await baseItemService.createItem(input); if (result.ok) await refreshCampaignEquipment(); return result; },
      async updateItem(item, draft) { const result = await baseItemService.updateItem(item, draft); if (result.ok) await refreshCampaignEquipment(); return result; },
      async setItemDisabled(item, disabled) { const result = await baseItemService.setItemDisabled(item, disabled); if (result.ok) await refreshCampaignEquipment(); return result; },
      async reviewProposal(input) { const result = await baseItemService.reviewProposal(input); if (result.ok && result.value.item) await refreshCampaignEquipment(); return result; },
    };
    const wildShape = createWildShapeApplicationService({
      characterService: services.character,
      creatureService,
      baseRulePack: activePack,
      idGenerator,
      currentAccountId: () => {
        const uid = auth?.currentSession()?.uid;
        return uid ? asAccountId(uid) : localIdentity.accountId;
      },
    });
    const creatureRuntime = createCreatureApplicationRuntime({ service: creatureService, wildShape, baseRulePack: activePack });
    const compendiumService = createCompendiumService({ packs: [activePack], excludePackEntityTypes: ["spell", "condition", "race", "subrace", "class", "subclass", "feature", "resource", "progression", "background", "feat"] });
    // Trocar de jornada troca também os itens da jornada que aparecem em Regras.
    let compendiumCampaignId = services.campaign.store.selectedId;
    services.campaign.store.subscribe(() => {
      const id = services.campaign.store.selectedId;
      if (id === compendiumCampaignId) return;
      compendiumCampaignId = id;
      void syncCompendiumCampaignItems();
    });
    const loadCompendiumCatalog = createLazyCompendiumLoader(compendiumService, () => {
      // Criaturas publicadas viram a categoria “Criaturas” de Regras; blocos da campanha ficam fora.
      const published = wildShape.listCatalog({});
      return [
        ...(published.ok ? catalogItemsFromCreatureStatBlocks(published.value, { id: activePack.manifest.id, version: activePack.manifest.version }) : []),
        ...xanatharCompendiumItemsFor(activePack),
      ];
    });

    // `executionsHolder` liga a lista reativa de capacidades (recalculada a cada snapshot de
    // personagem por `computeActionCapabilities`, chamado de `ReadyApplication`) ao dispatcher
    // estático abaixo, sem recriar o dispatcher a cada render — `capabilitiesById` é uma função
    // de leitura, nunca um Map fixo, para nunca resolver contra uma lista de capacidades velha.
    const executionsHolder: { current: DeriveActionCapabilitiesResult["executions"] } = { current: new Map() };
    const actionDispatcher = createActionDispatcher({
      characterService: services.character,
      capabilitiesById: (id) => executionsHolder.current.get(id),
      rng: createPlatformRandomSource(),
      idGenerator,
      clock,
    });
    const inventoryDispatcher = createInventoryDispatcher({ characterService: services.character, findDefinition: (equipmentId) => activePack.equipment.get(asEntityId(equipmentId)) });

    // `saveCharacter` não existe em `CharacterApplicationService` de propósito (ele só grava o
    // agregado já selecionado no store, ver `features/character/creation/types.ts`); o wizard
    // recebe este adaptador fino sobre o repository, nunca o port diretamente.
    const creationService: CreationWizardService = {
      saveDraft: (draft) => services.character.saveDraft(draft),
      deleteDraft: (id) => services.character.deleteDraft(id),
      saveCharacter: (character, expectedRevision) => services.character.saveCharacter(character, expectedRevision),
      loadCharacter: (id) => services.character.get(id),
      canReuseCharacter: (character) => {
        const sessionUid = auth?.currentSession()?.uid;
        return sessionUid ? character.ownerUid === sessionUid : character.ownerUid === undefined;
      },
    };

    function createDraft(): CharacterDraft {
      const created = createCharacterDraft({
        id: idGenerator.uuid(),
        rulesetRef: { id: activePack.manifest.id, version: activePack.manifest.version },
        createdAt: clock.now(),
      });
      if (!created.ok) throw new Error(created.error.message);
      return created.value;
    }

    function computeActionCapabilities(character: Character | undefined): readonly ActionCapability[] {
      if (!character) {
        executionsHolder.current = new Map();
        return [];
      }
      const composed = composeCharacterRuleContent(activePack, character);
      if (!composed.ok) {
        executionsHolder.current = new Map();
        return [];
      }
      const characterPack = composed.value;
      const derived = deriveCharacter(character, characterPack, STATIC_RULE_CONTEXT);
      if (!derived.ok) {
        executionsHolder.current = new Map();
        return [];
      }
      const { capabilities, executions } = deriveActionCapabilities(character, derived.value, characterPack, idGenerator);
      executionsHolder.current = executions;
      return capabilities;
    }

    const rulesetRef = { id: activePack.manifest.id, version: activePack.manifest.version };
    const campaignDispatcher = createCampaignDispatcher({
      campaignService: services.campaign,
      repository: campaignRepository,
      idGenerator,
      clock,
      rulesetRef,
      onCampaignCreated: async (campaignId) => {
        const current = auth?.currentSession();
        if (!current) return ok(undefined);
        const actorId = asAccountId(current.uid);
        const account = await membershipWithSync.ensureAccount({ actorId, email: current.email });
        if (!account.ok) return err(appError.validation("account", account.error.message));
        if (account.value.preferredCampaignRole !== "master") return ok(undefined);
        const owner = await membershipWithSync.ensureCampaignOwner({ actorId, campaignId });
        return owner.ok ? ok(undefined) : err(appError.validation("membership", owner.error.message));
      },
    });
    const campaignRecordDispatcher = createCampaignRecordDispatcher({ campaignService: services.campaign, idGenerator, clock });
    const journalDispatcher = createJournalDispatcher({ campaignService: services.campaign, repository: campaignRepository, idGenerator, clock, authorId: () => { const uid = auth?.currentSession()?.uid; return uid ? asAccountId(uid) : localIdentity.accountId; } });
    const backup = createBackupService({
      characters: characterRepository,
      campaigns: campaignRepository,
      assets: assetRepository,
      journey: journeyRepository,
      sessions: sessionRepository,
      appVersion: "0.0.0",
      now: () => clock.now(),
      idGenerator,
      availableRulesets: [rulesetRef],
      commitImport: async (input) => {
        // Complete local edits before replacement so the recovery record contains
        // the latest value and a delayed save cannot overwrite the imported one.
        for (const service of [services.character, services.campaign]) {
          if (!service.store.getSnapshot().hasPendingChanges) continue;
          const flushed = await service.flush();
          if (!flushed.ok) return err(flushed.error);
        }
        const imported = await commitBackupEnvelope(database, clock, input);
        if (!imported.ok) return imported;
        const characterId = services.character.store.selectedId;
        const campaignId = services.campaign.store.selectedId;
        if (characterId && input.envelope.records.characters.some((record) => record.id === characterId)) {
          await services.character.hydrate(characterId);
        }
        if (campaignId && input.envelope.records.campaigns.some((record) => record.id === campaignId)) {
          await services.campaign.hydrate(campaignId);
        }
        if (input.envelope.records.campaignItems?.length) await refreshCampaignEquipment();
        return imported;
      },
    });
    const dataManagement = new DataManagementService({
      backup,
      reset: (request) => resetLocalData(database, clock, request),
      recovery: recoveryRepository,
    });

    if (campaignLog) {
      campaignLogRecorder = createCampaignLogRecorder({
        port: campaignLog,
        actorUid: () => auth?.currentSession()?.uid,
        loadCharacter: async (id) => { const loaded = await characterRepository.get(asUuid(id)); return loaded.ok ? loaded.value : undefined; },
        conditionName: (entityId) => activePack.conditions.get(asEntityId(entityId))?.name ?? entityId,
        newId: () => idGenerator.uuid(),
        now: () => clock.now(),
      });
    }

    // Conteúdo opcional (Humano variante, Fada, Tasha) fica fora do pack base, mas a ficha precisa do nome dele:
    // sem isto a raça aparecia como o id cru ("Variant Human").
    const optionalNames = (pick: (supplement: OptionalRuleContentPack) => readonly { readonly id: EntityId; readonly name: string }[] | undefined, base: ReadonlyMap<EntityId, { readonly name: string }>): ReadonlyMap<EntityId, { readonly name: string }> => {
      const merged = new Map<EntityId, { readonly name: string }>();
      for (const supplement of activePack.optionalRulePacks?.values() ?? []) for (const entry of pick(supplement) ?? []) merged.set(entry.id, entry);
      for (const [id, entry] of base) merged.set(id, entry);
      return merged;
    };
    const definitionMaps: Readonly<Partial<Record<EntityType, ReadonlyMap<EntityId, { readonly name: string }>>>> = {
      race: optionalNames((supplement) => supplement.races, activePack.races), subrace: optionalNames((supplement) => supplement.subraces, activePack.subraces), class: activePack.classes, subclass: optionalNames((supplement) => supplement.subclasses, activePack.subclasses), background: activePack.backgrounds, feat: activePack.feats, feature: optionalNames((supplement) => supplement.features, activePack.features), resource: optionalNames((supplement) => supplement.resources, activePack.resources), condition: activePack.conditions, equipment: activePack.equipment, spell: optionalNames((supplement) => supplement.spells, activePack.spells),
    };
    const chatRepository = firebaseApp && cloud ? createFirestoreChatRepository(() => cloud.getFirestoreClient(firebaseApp).firestore) : undefined;
    const chat = chatRepository ? createChatService(chatRepository, createGeminiClient(), () => auth?.currentSession()?.uid, createGameChatAgent({
      services, repository: chatRepository, characters: characterRepository, campaigns: campaignRepository,
      dice: diceHistoryRepository, compendium: compendiumService, loadCatalog: loadCompendiumCatalog,
      session, creatures: creatureService, pack: activePack, ruleContext: STATIC_RULE_CONTEXT,
      expandedCatalog: () => { const listed = wildShape.listCatalog({}); return createExpandedCreatureCatalogClient({ existing: listed.ok ? listed.value : [] }); },
      ids: idGenerator, clock, currentUid: () => auth?.currentSession()?.uid,
    })) : undefined;
    const registry = createFeatureRegistry({
      chat,
      services,
      compendiumService,
      loadCompendiumCatalog,
      deriveCharacter: (character) => { const derived = deriveCharacter(character, activePack, STATIC_RULE_CONTEXT); return derived.ok ? derived.value : undefined; },
      resolveDefinitionName: (entityType, entityId) => definitionMaps[entityType]?.get(asEntityId(entityId))?.name,
      portraits,
      ...(campaignLog ? { campaignLog } : {}),
      diceOverlayController,
      actionDispatcher,
      inventoryDispatcher,
      creationService,
      campaignDispatcher,
      campaignRecordDispatcher,
      journalDispatcher,
      listCharacters: () => characterRepository.list(),
      listCharacterDrafts: () => characterRepository.listDrafts(),
      listJournalEntries: (campaignId) => campaignRepository.listJournalEntries(campaignId),
      getLocalAsset: (assetId) => assets.getLocal(assetId),
      creatures: creatureRuntime,
      items: itemService,
      markers: markerService,
      mapPublication,
      journalDraftState: () => journalDispatcher.getDraftState(),
      dataManagement: { service: dataManagement, previewImport: (envelope) => backup.previewImport(envelope) },
      auth,
      authAvailability,
      membership: membershipWithSync,
      session,
      publishLocalCharacters: async () => {
        const current = auth?.currentSession();
        if (!current) return Promise.resolve(err(appError.validation("account", "Entre em uma conta antes de enviar fichas para a nuvem.")));
        const published = await publishLocalCharacters({ characters: characterRepository, outbox: gatedOutboxRepository, ownerUid: asAccountId(current.uid), clock });
        // Um clique explícito em "Salvar perfil" também reativa operações pendentes
        // de uma tentativa anterior, inclusive as já deduplicadas.
        syncRuntime?.notifyPending();
        return published;
      },
    });

    syncRuntime = auth
      ? createSyncRuntime({
          auth,
          outbox: outboxRepository,
          clock,
          hydration: remoteHydration,
          createAdapter: (uid) => {
            if (!firebaseApp || !cloud) return undefined;
            try {
              const firestore = cloud.getFirestoreClient(firebaseApp).firestore;
              return cloud.createFirebaseFirestoreSyncAdapter({ firestore, ownerUid: uid });
            } catch {
              return undefined;
            }
          },
          afterHydration: async () => {
            const current = auth?.currentSession();
            if (!current) return;
            // Fichas desta conta presas numa mesa revogada voltam para a conta; as vinculadas ganham cópia pessoal.
            const protectedSheets = await protectOwnCharacters({
              characters: characterRepository,
              memberships: membershipRepository,
              outbox: gatedOutboxRepository,
              ownerUid: asAccountId(current.uid),
              clock,
              history: () => outboxRepository.history(),
            });
            if (!protectedSheets.ok) console.error("[sync] Não foi possível proteger as fichas da conta", { message: protectedSheets.error.message });
            else if (protectedSheets.value.released.length > 0) {
              console.info("[sync] Fichas devolvidas à conta pessoal", { total: protectedSheets.value.released.length });
              const selected = services.character.store.selectedId;
              if (selected && protectedSheets.value.released.includes(selected)) await services.character.hydrate(selected);
            }
            if (characterBackfilledUid === current.uid) return;
            const published = await publishLocalCharacters({
              characters: characterRepository,
              outbox: gatedOutboxRepository,
              ownerUid: asAccountId(current.uid),
              clock,
            });
            if (!published.ok) {
              console.error("[sync] Não foi possível publicar fichas locais", { message: published.error.message });
              return;
            }
            if (auth?.currentSession()?.uid === current.uid) characterBackfilledUid = current.uid;
          },
        })
      : undefined;

    if (auth && firebaseApp) {
      unsubscribeCharacterAuth = auth.observeSession((current) => {
        if (!current) characterBackfilledUid = undefined;
      });
    }

    // Tempo real: quando o mestre altera a campanha ou a ficha aberta em outro aparelho, a
    // cópia em memória é relida — exceto se houver edição local pendente, que prevalece.
    if (syncRuntime) {
      const runtime = syncRuntime;
      let seenHydration = runtime.snapshot.lastHydration;
      unsubscribeLiveRefresh = runtime.subscribe(() => {
        const hydration = runtime.snapshot.lastHydration;
        if (!hydration || hydration === seenHydration) return;
        seenHydration = hydration;
        const touched = new Set(hydration.touched ?? []);
        void ensureVisibleActiveCampaign();
        // Item avulso novo ou alterado por outra conta: o catálogo da mesa e as fichas se recalculam.
        if ([...touched].some((key) => key.startsWith("campaign-item:"))) void refreshCampaignEquipment();
        // A campanha salva chegou da nuvem depois do boot: volta para ela, salvo edição pendente.
        const preferredCampaignId = pendingPreferredCampaign;
        if (preferredCampaignId && touched.has(`campaign:${preferredCampaignId}`) && !PENDING_STORE_STATUSES.has(services.campaign.store.getSnapshot().status)) {
          pendingPreferredCampaign = undefined;
          persistedCampaignId = preferredCampaignId;
          void services.campaign.select(preferredCampaignId);
        } else {
          const campaignId = services.campaign.store.selectedId;
          if (campaignId && touched.has(`campaign:${campaignId}`) && !PENDING_STORE_STATUSES.has(services.campaign.store.getSnapshot().status)) void services.campaign.hydrate(campaignId);
        }
        const characterId = services.character.store.selectedId;
        if (characterId && touched.has(`character:${characterId}`) && !PENDING_STORE_STATUSES.has(services.character.store.getSnapshot().status)) void services.character.hydrate(characterId);
      });
    }

    if (auth && portraitRemote) {
      unsubscribePortraitCharacter = services.character.store.subscribe(() => {
        const current = services.character.store.getSnapshot().value;
        if (current?.portraitAssetId) void portraits.publishExisting(current.portraitAssetId, current.campaignId, current.ownerUid);
      });
      unsubscribePortraitAuth = auth.observeSession((session) => {
        if (!isConfirmed(session)) return;
        void characterRepository.list().then(async (listed) => {
          if (!listed.ok) return;
          for (const summary of listed.value) {
            const character = await characterRepository.get(summary.id);
            if (character.ok && character.value.portraitAssetId) await portraits.publishExisting(character.value.portraitAssetId, character.value.campaignId, character.value.ownerUid);
          }
        });
      });
    }

    // Primeira carga: itens das campanhas já presentes neste aparelho entram no catálogo antes da primeira tela.
    await refreshCampaignEquipment();
    return { database, services, membership: membershipWithSync, session, assets, diceOverlayController, registry, computeActionCapabilities, pack: activePack, creatures: creatureRuntime, createDraft, auth, authAvailability, sync: syncRuntime, dispose: () => { unsubscribeCharacterAuth?.(); unsubscribePortraitAuth?.(); unsubscribePortraitCharacter?.(); unsubscribeLiveRefresh?.(); }, onCharacterCreated: (character: Character) => { void services.character.select(character.id); } };
  } catch (cause) {
    services.character.dispose();
    services.campaign.dispose();
    services.settings.dispose();
    services.dice.dispose();
    unsubscribeCharacterAuth?.();
    unsubscribeCampaignAuth?.();
    unsubscribePortraitAuth?.();
    unsubscribePortraitCharacter?.();
    syncRuntime?.dispose();
    database.close();
    throw cause;
  }
}

function errorMessage(value: unknown): string | undefined {
  return typeof value === "object" && value !== null && "message" in value && typeof value.message === "string"
    ? value.message
    : undefined;
}

const PENDING_STORE_STATUSES = new Set(["dirty", "saving", "conflict", "error"]);

/** Predicado conservador: só libera atualização quando stores e rascunhos locais estão resolvidos. */
export function hasPendingApplicationWork(services: ApplicationServices, journalDraftState?: () => JournalDraftState | undefined): boolean {
  const storesHavePendingWork = [services.character.store, services.campaign.store, services.settings.store, services.dice.store].some((store) => {
    const snapshot = store.getSnapshot();
    return snapshot.hasPendingChanges || PENDING_STORE_STATUSES.has(snapshot.status);
  });
  if (storesHavePendingWork) return true;

  const journalState = journalDraftState?.();
  // `error` também mantém texto não persistido no dispatcher; só clean/saved
  // significam que o draft foi descartado ou gravado com sucesso.
  return journalState !== undefined && journalState.status !== "clean" && journalState.status !== "saved";
}

/** Conta confirmada pelo servidor; a salva no aparelho ainda não pode falar com a nuvem. */
function isConfirmed(session: AuthSession | null): boolean {
  return session !== null && !session.access;
}

function accountSyncState(snapshot: SyncRuntimeSnapshot): AccountSyncState {
  switch (snapshot.state) {
    case "syncing": return "pending";
    case "offline": return "offline";
    case "error": return "error";
    case "ready": return snapshot.lastReport && (snapshot.lastReport.failed > 0 || snapshot.lastReport.conflicts > 0) ? "error" : "synced";
    case "local-only":
    case "signed-out": return "local";
  }
}

function ReadyApplication({ services, diceOverlayController, registry, computeActionCapabilities, pack, createDraft, onCharacterCreated, sync, initialPath, onRetryBoot, pwaPlatform }: { readonly services: ApplicationServices; readonly diceOverlayController: DiceOverlayController; readonly registry: FeatureRegistry; readonly computeActionCapabilities: ApplicationRuntime["computeActionCapabilities"]; readonly pack: RulePack; readonly createDraft: () => CharacterDraft; readonly onCharacterCreated: (character: Character) => void; readonly sync?: SyncRuntime; readonly initialPath?: string; readonly onRetryBoot: () => void; readonly pwaPlatform?: PwaPlatform }) {
  const characterSnapshot = useExternalStore(services.character.store);
  const campaignSnapshot = useExternalStore(services.campaign.store);
  const syncSnapshot = useSyncExternalStore(
    sync?.subscribe ?? EMPTY_SYNC_SUBSCRIBE,
    sync ? () => sync.snapshot : () => EMPTY_SYNC_SNAPSHOT,
    sync ? () => sync.snapshot : () => EMPTY_SYNC_SNAPSHOT,
  );
  // Recalculado a cada revisão do personagem ativo — nunca reaproveita capacidades de outro
  // personagem/estado (achado #1 de QA-004: a lista não pode ficar presa a um snapshot velho).
  const actionCapabilities = useMemo(
    () => computeActionCapabilities(characterSnapshot.value),
    [computeActionCapabilities, characterSnapshot.value],
  );
  useEffect(() => {
    let active = true;
    let registered: RegisteredPwa | undefined;
    void registerPwa({ platform: pwaPlatform, hasPendingWork: () => hasPendingApplicationWork(services, registry.journey.getJournalDraftState) }).then((result) => {
      if (!result.ok) return;
      if (!active) {
        result.value.dispose();
        return;
      }
      registered = result.value;
    });
    return () => {
      active = false;
      registered?.dispose();
    };
  }, [pwaPlatform, services]);
  const character = {
    value: characterSnapshot.value,
    status: characterSnapshot.status,
    errorMessage: errorMessage(characterSnapshot.error),
  };

  return (
    <ApplicationServicesProvider services={services}>
      <AppRouter
        initialPath={initialPath}
        bootState="ready"
        navigate={() => undefined}
        character={character}
        campaign={{ value: campaignSnapshot.value, status: campaignSnapshot.status, errorMessage: errorMessage(campaignSnapshot.error) }}
        settingsStore={services.settings.store}
        diceOverlayController={diceOverlayController}
        registry={registry}
        actionCapabilities={actionCapabilities}
        pack={pack}
        createDraft={createDraft}
        onCharacterCreated={onCharacterCreated}
        syncState={accountSyncState(syncSnapshot)}
        syncMessage={syncSnapshot.lastError?.message}
        syncHydration={syncSnapshot.lastHydration}
        onRefreshSync={sync ? async () => { await sync.run({ retryFailed: true, retryConflicts: true }); } : undefined}
        onRetryBoot={onRetryBoot}
      />
    </ApplicationServicesProvider>
  );
}

export function Bootstrap({ initialPath, runtime: suppliedRuntime, pwaPlatform }: BootstrapProps = {}) {
  const [attempt, setAttempt] = useState(0);
  const [runtime, setRuntime] = useState<ApplicationRuntime | undefined>(suppliedRuntime);
  const [bootState, setBootState] = useState<"booting" | "ready" | "error">(suppliedRuntime ? "ready" : "booting");
  const [bootErrorMessage, setBootErrorMessage] = useState<string>();

  useEffect(() => {
    if (suppliedRuntime) return;
    let active = true;
    let openedRuntime: ApplicationRuntime | undefined;

    setBootState("booting");
    setBootErrorMessage(undefined);
    void createApplicationRuntime().then(
      (nextRuntime) => {
        openedRuntime = nextRuntime;
        if (!active) {
          nextRuntime.dispose?.();
          nextRuntime.sync?.dispose();
          nextRuntime.services.character.dispose();
          nextRuntime.services.campaign.dispose();
          nextRuntime.services.settings.dispose();
          nextRuntime.services.dice.dispose();
          nextRuntime.database.close();
          return;
        }
        setRuntime(nextRuntime);
        setBootState("ready");
      },
      (cause) => {
        if (!active) return;
        setBootErrorMessage(cause instanceof Error ? cause.message : "Não foi possível abrir os dados locais.");
        setBootState("error");
      },
    );

    return () => {
      active = false;
      if (openedRuntime) {
        openedRuntime.dispose?.();
        openedRuntime.sync?.dispose();
        openedRuntime.services.character.dispose();
        openedRuntime.services.campaign.dispose();
        openedRuntime.services.settings.dispose();
        openedRuntime.services.dice.dispose();
        openedRuntime.database.close();
      }
    };
  }, [attempt, suppliedRuntime]);

  const retry = () => {
    setRuntime(undefined);
    setBootErrorMessage(undefined);
    setBootState("booting");
    setAttempt((current) => current + 1);
  };

  if (runtime) return <ReadyApplication services={runtime.services} diceOverlayController={runtime.diceOverlayController} registry={runtime.registry} computeActionCapabilities={runtime.computeActionCapabilities} pack={runtime.pack} createDraft={runtime.createDraft} onCharacterCreated={runtime.onCharacterCreated} sync={runtime.sync} initialPath={initialPath} onRetryBoot={retry} pwaPlatform={pwaPlatform} />;

  return (
    <AppRouter
      initialPath={initialPath}
      bootState={bootState}
      navigate={() => undefined}
      bootErrorMessage={bootErrorMessage}
      onRetryBoot={retry}
    />
  );
}
