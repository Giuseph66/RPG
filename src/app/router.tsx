import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ComponentProps, ReactNode } from "react";

import { AppShell, type AppShellProps } from "@components/layout/AppShell";
import { Button, InlineStatus, ScreenSkeleton } from "@components/ui";
import type { Character, CharacterDraft, ConditionInstance, EquipmentDisposition, ManualAdjustment } from "@domain/contracts/character";
import { EXHAUSTION_MAX_LEVEL, applyMasterConditions, exhaustionLevelField, exhaustionLevelOf, isExhaustion, isValidExhaustionLevel } from "@domain/character/master-conditions";
import { activeHitPoints } from "@domain/character/active-hit-points";
import { rememberJourneyPath, resolveJourneyTarget } from "./journey-last-tab";
import { appError, err, ok } from "@domain/contracts/errors";
import type { AppError, Result } from "@domain/contracts/errors";
import type { CharacterSummary } from "@domain/contracts/character";
import { isAlignment } from "@domain/contracts/character";
import type { DraftSummary } from "@features/character/selection";
import type { Campaign, JournalEntry, MapRecord } from "@domain/contracts/campaign";
import { CREATURE_KIND_LABELS, playerView, type CreatureContent, type CreatureGuess, type CreatureProposal, type CreatureRecord, type CreatureSighting } from "@domain/campaign/creatures";
import type { JourneyPlayer } from "@features/journey/creatures";
import type { JournalDraft, JournalDraftState } from "@domain/campaign/journal";
import { createJournalDraft, draftFromJournalEntry } from "@domain/campaign/journal";
import { asAccountId, asCommandId, asEntityId, asIsoTimestamp, asUuid, isUuid, type AccountId, type DefinitionRef, type EntityId, type Uuid } from "@domain/contracts/ids";
import { parseBackupJson, serializeBackup } from "@application/transfer";
import type { RecoveryRecordView } from "@application/transfer/types";
import type { DataManagementIntent } from "@features/data-management";
import type { RulePack } from "@domain/contracts/definitions/rulepack";
import { asRevision, type Revision } from "@domain/contracts/versioning";
import type { StoreStatus } from "@application/state";
import { rebaseSheetEdit } from "@application/campaign/rebase-sheet-edit";
import type { Command } from "@domain/contracts/rules";
import { readTurnActionBudget, spendTurnActionAfterSuccess } from "@features/actions";
import type { ActionCapability, ActionsDice, ActionsRollRequest } from "@features/actions";
import type { EligibleBeastSuggestion } from "@domain/rules/wild-shape";
import { isBeastDefinition, suggestCreatureStatBlock, type CreatureStatBlock, type CreatureStatBlockSuggestionInput } from "@domain/creatures";
import type { BeastSearchInput, ExpandedBeastPage, SightingBeast } from "@features/character/sheet/types";
import { maximumBeastChallenge } from "@domain/rules/wild-shape";
import { applyCreatureImageManifest } from "@data/creatures/image-manifest";
import type { SettingsCharacterOption, SettingsDraftOption } from "@features/settings";
import type { HomeCampaign, HomeCharacter, HomeDraft } from "@features/home";
import { DRAFT_STEP_LABELS } from "@features/character/selection/types";
import type { AccountSyncState } from "@features/account";
import type { AccountCampaign } from "@features/account/types";
import type { CampaignAdjustmentTarget, CollaborationCharacter } from "@features/collaboration/types";
import { visibleCampaigns, type VisibleCampaign } from "@application/membership/visible-campaigns";
import { INACTIVE_ITEM_TAG } from "@domain/campaign/items";
import { CampaignItemsBoardRoute, useCampaignItemsBoardData, useCharacterCustomItems } from "./campaign-items-route";
import { isCustomEquipmentId } from "@domain/contracts/definitions/equipment";
import type { CampaignLogEntry } from "@domain/contracts/campaign-log";
import type { CompendiumCategoryId, CompendiumDetail, CompendiumFilters } from "@application/compendium";
import type { CreatureService } from "@application/campaign/creature-service";
import { normalizeCreatureSearchText, type ExpandedCreatureCatalog as ExpandedCreatureCatalogService } from "@application/creatures";
import { createExpandedCreatureCatalogClient } from "@infrastructure/creatures/expanded-catalog-client";
import type { FeatureRegistry } from "./feature-registry";
import { matchRoute, type RouteMatch } from "./routes";
import { createRuleLookup } from "./rule-lookup";
import { useCastFavorites } from "./cast-favorites";
import type { CreatureMarker } from "@domain/campaign/creatures/markers";
import type { CastMarkers } from "@features/journey/creatures";
import { ActivityFocusContext, useActivityFocus, useActivityNotices, type ActivityNoticeView } from "./activity-notices";
import { RevealNoticesContext, useAlertPrefs, useNotificationPermission, useRevealNotices, useRevealNoticesContext, useSystemNotice } from "./reveal-notices";
import { ACTIVITY_ROUTES, activityItem, activitySummary, canVibrate, deliverAlert, NoticesScreen, noticeSummary, playSound, RevealBell, revealItem, RevealToasts, vibrate, type NoticeItem, type RevealNoticeView } from "@features/journey/notices";
import { generateNpcCharacter } from "@application/character/generate-npc-character";
import { composeCharacterRuleContent } from "@domain/character/creation/optional-rules";
import { equipmentBundles } from "@data/equipment/bundles";
import { RACE_CHOICE_ALLOWED_OPTIONS } from "@data/races/races";
import { attackRollsFor, carryingFor, conditionOptionsFor, featureInfoFor, racialTraitsFor, spellInfoFor, traitRowsFor, subclassInfoFor, equipmentCatalog, equipmentInfo, restInfoFor, spellOptionsFor, spellRollsFor, unequippedWeaponsFor, walkSpeedFor } from "./character-route-data";
import { LANGUAGE_LABELS, PROFICIENCY_GROUP_LABELS, PROFICIENCY_LABELS, formatRef as formatCharacterRef } from "@features/character/creation/mapping";

const LazyCampaignLog = lazy(() => import("@features/campaign-log").then((module) => ({ default: module.CampaignLog })));
const LazyChatScreen = lazy(() => import("@features/chat").then((module) => ({ default: module.ChatScreen })));
const LazyChatSettingsPanel = lazy(() => import("@features/chat/ChatSettingsPanel").then((module) => ({ default: module.ChatSettingsPanel })));
const LazyCharacterSelection = lazy(() => import("@features/character/selection").then((module) => ({ default: module.CharacterSelection })));
const LazyCharacterSheet = lazy(() => import("@features/character/sheet").then((module) => ({ default: module.CharacterSheet })));
const LazyLevelUp = lazy(() => import("@features/character/evolution").then((module) => ({ default: module.LevelUpWizard })));
const LazyCharacterCreation = lazy(() => import("@features/character/creation").then((module) => ({ default: module.CharacterCreationWizard })));
const LazyActions = lazy(() => import("@features/actions").then((module) => ({ default: module.Actions })));
const LazyInventory = lazy(() => import("@features/inventory").then((module) => ({ default: module.Inventory })));
const LazyJourneyCampaign = lazy(() => import("@features/journey/campaign").then((module) => ({ default: module.JourneyCampaign })));
const LazyMapWorkspace = lazy(() => import("@features/journey/map").then((module) => ({ default: module.MapWorkspace })));
const LazyCreatureBoard = lazy(() => import("@features/journey/creatures").then((module) => ({ default: module.CreatureBoard })));
const LazyPlayerCreatureBoard = lazy(() => import("@features/journey/creatures").then((module) => ({ default: module.PlayerCreatureBoard })));
const LazyJournalWorkspace = lazy(() => import("@features/journey/journal").then((module) => ({ default: module.JournalWorkspace })));
const LazyCompendium = lazy(() => import("@features/compendium").then((module) => ({ default: module.Compendium })));
const LazyRuleLookupProvider = lazy(() => import("@features/compendium").then((module) => ({ default: module.RuleLookupProvider })));
const LazyDataManagementPanel = lazy(() => import("@features/data-management").then((module) => ({ default: module.DataManagementPanel })));
const LazySettingsPanel = lazy(() => import("@features/settings").then((module) => ({ default: module.SettingsPanel })));
const LazyAccountPanel = lazy(() => import("@features/account").then((module) => ({ default: module.AccountPanel })));
const LazyCollaborationPanel = lazy(() => import("@features/collaboration").then((module) => ({ default: module.CollaborationPanel })));
const LazyHomePanel = lazy(() => import("@features/home").then((module) => ({ default: module.HomePanel })));
const LazySessionPanel = lazy(() => import("@features/session").then((module) => ({ default: module.SessionPanel })));

function RouteLoadingFallback() {
  return <ScreenSkeleton label="Carregando destino" />;
}

/** Mesma constante de apresentação usada em `bootstrap.tsx` para derivar as capacidades; aqui só
 * informa à UI quais tipos de ação existem, sem decidir se o jogador pode agir agora. */
const AVAILABLE_ACTION_KINDS = ["action", "bonus-action", "reaction", "free"] as const;
const EMPTY_DICE_STATE = Object.freeze({
  open: false,
  purpose: "free" as const,
  formula: "1d20",
  mode: "normal" as const,
  history: [] as const,
  status: "idle" as const,
  announcement: "",
  awaitingPhysics: false,
  quick: false,
});
const EMPTY_DICE_SUBSCRIBE = (_listener: () => void): (() => void) => () => undefined;
const EMPTY_DICE_GET_SNAPSHOT = () => EMPTY_DICE_STATE;

export interface AppRouterProps extends Omit<AppShellProps, "children" | "route"> {
  /** Route outlet owned by CORE-002 and the feature owners. */
  readonly renderRoute?: (match: RouteMatch) => ReactNode;
  /** Useful for isolated tests and embedded previews; browser navigation remains the default. */
  readonly initialPath?: string;
  /** Runtime composition created by bootstrap; omitted only for isolated shell tests. */
  readonly registry?: FeatureRegistry;
  readonly campaign?: { readonly value?: Campaign | null; readonly status?: StoreStatus; readonly errorMessage?: string };
  /** Capacidades reais da página Ações, derivadas do personagem ativo (achado #1 de QA-004). */
  readonly actionCapabilities?: readonly ActionCapability[];
  /** Pack ativo e fábrica de draft — presentes só quando o wizard de criação está conectado. */
  readonly pack?: RulePack;
  readonly createDraft?: () => CharacterDraft;
  readonly onCharacterCreated?: (character: Character, revision: Revision) => void;
  readonly syncMessage?: string;
  readonly syncHydration?: object;
  readonly onRefreshSync?: () => Promise<void>;
}

export interface AppNavigation {
  readonly path: string;
  readonly match: RouteMatch;
  readonly navigate: (to: string) => void;
  readonly replace: (to: string) => void;
}

function PendingDestination({ title, reasons }: { readonly title: string; readonly reasons: readonly string[] }) {
  return <section aria-labelledby="destination-pending-title"><p>{title}</p><h1 id="destination-pending-title">Integração pendente</h1><InlineStatus tone="warning">{reasons.join(" ")}</InlineStatus></section>;
}

function hasDruidLevelTwo(character: Character, pack?: RulePack): boolean {
  return character.classes.some((entry) => {
    if (entry.level < 2) return false;
    const id = String(entry.classId).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
    const name = pack?.classes.get(entry.classId)?.name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
    return id === "druid" || id.endsWith(".druid") || name === "druida" || name === "druid";
  });
}

function canViewCharacter(character: Character, viewerId: AccountId | undefined, isCampaignMaster: boolean, activeCampaignId: Uuid | undefined): boolean {
  if (!character.ownerUid) return true;
  if (!viewerId) return false;
  if (character.ownerUid === viewerId) return true;
  return isCampaignMaster && character.campaignId !== undefined && character.campaignId === activeCampaignId;
}

function CharacterAccessDenied({ navigate }: { readonly navigate: (to: string) => void }) {
  return <section aria-labelledby="character-access-title"><h1 id="character-access-title">Acesso restrito</h1><InlineStatus tone="error">Esta ficha pertence a outra pessoa. Somente o dono ou o mestre da campanha pode abri-la.</InlineStatus><Button variant="secondary" onClick={() => navigate("/character")}>Voltar aos personagens</Button></section>;
}

/** Dono do estado local do rascunho — a criação nunca duplica isso no store de personagem
 * (dados/estado-personagem.md: "voltar ao wizard não reutiliza criação para gerar duplicata"). */
function CreateCharacterRoute({
  registry,
  pack,
  createDraft,
  onCharacterCreated,
  navigate,
  replace,
  draftId,
}: {
  readonly registry: FeatureRegistry;
  readonly pack: RulePack;
  readonly createDraft: () => CharacterDraft;
  readonly onCharacterCreated?: (character: Character, revision: Revision) => void;
  readonly navigate: (to: string) => void;
  readonly replace: (to: string) => void;
  readonly draftId?: string;
}) {
  const [draft, setDraft] = useState<CharacterDraft | undefined>(() => draftId ? undefined : createDraft());
  const [loadError, setLoadError] = useState<string>();
  const [existingCharacter, setExistingCharacter] = useState<Character>();
  const [copying, setCopying] = useState(false);
  const spellInfo = useMemo(() => spellInfoFor(pack), [pack]);
  // "Importar ficha": confere o JSON exportado de uma ficha e cria um personagem novo com tudo (nunca sobrescreve).
  const inspectedCharacter = useRef<import("@domain/contracts/backup").BackupEnvelope | undefined>(undefined);
  const dataManagement = registry.dataManagement;
  const importer = useMemo<import("@features/character/creation").CharacterImportPort | undefined>(() => dataManagement ? {
    inspect: async (json) => {
      inspectedCharacter.current = undefined;
      const parsed = parseBackupJson(json);
      if (!parsed.ok) return { ok: false, message: parsed.error.message === "JSON inválido." ? "Este arquivo não é um JSON válido." : parsed.error.message };
      if (parsed.value.kind !== "character") return { ok: false, message: "Este arquivo é de uma campanha. Para ele, use Nova campanha → Importar backup, na Jornada." };
      const preview = await dataManagement.previewImport(parsed.value);
      if (!preview.ok) return { ok: false, message: preview.error.message };
      if (preview.value.conflicts.some((conflict) => conflict.kind === "missing-ruleset")) return { ok: false, message: "Esta ficha usa um conjunto de regras que não está neste app." };
      const sheet = parsed.value.records.characters.find((record) => record.id === parsed.value.rootId);
      const detail = sheet ? [pack.races.get(sheet.raceRef.entityId)?.name, sheet.classes.map((entry) => `${pack.classes.get(entry.classId)?.name ?? String(entry.classId)} ${entry.level}`).join(" / ")].filter(Boolean).join(" · ") : "";
      inspectedCharacter.current = parsed.value;
      const level = sheet?.classes.reduce((total, entry) => total + entry.level, 0);
      return { ok: true, value: { name: sheet?.name || preview.value.rootName, ...(detail ? { detail } : {}), ...(level ? { level } : {}), ...(sheet?.classes[0] ? { classId: String(sheet.classes[0].classId) } : {}) } };
    },
    importInspected: async () => {
      const envelope = inspectedCharacter.current;
      if (!envelope) return { ok: false, message: "Escolha o arquivo da ficha primeiro." };
      // Não grava nada: a criação recebe a ficha e a pessoa confere etapa por etapa antes de confirmar.
      const sheet = envelope.records.characters.find((record) => record.id === envelope.rootId);
      if (!sheet) return { ok: false, message: "O arquivo não tem a ficha principal." };
      inspectedCharacter.current = undefined;
      return { ok: true, value: { character: sheet } };
    },
  } : undefined, [dataManagement, pack]);
  // A tela da criação não remonta entre `/create` e `/create/:id` (ver AppShell). Voltar de um rascunho para
  // `/create` (criar outro) precisa, então, começar um rascunho novo aqui.
  const openedDraftId = useRef(draftId);
  useEffect(() => {
    if (openedDraftId.current && !draftId) { setDraft(createDraft()); setExistingCharacter(undefined); setLoadError(undefined); }
    openedDraftId.current = draftId;
  }, [draftId, createDraft]);
  useEffect(() => {
    if (!draftId) return;
    if (!isUuid(draftId)) {
      setLoadError("O identificador do rascunho é inválido.");
      return;
    }
    const normalizedDraftId = asUuid(draftId);
    if (draft?.id === normalizedDraftId) return;
    let active = true;
    void registry.character.service.loadDraft(normalizedDraftId).then(async (result) => {
      if (!active) return;
      if (!result.ok) {
        setLoadError(result.error.message);
        return;
      }
      const existing = await registry.character.service.get(normalizedDraftId);
      if (!active) return;
      if (!existing.ok && existing.error.code !== "not-found") {
        setLoadError(existing.error.message);
        return;
      }
      setExistingCharacter(existing.ok ? existing.value : undefined);
      setDraft(result.value);
    });
    return () => { active = false; };
  }, [draft, draftId, registry.character.service]);

  if (!draft) {
    return loadError
      ? <section aria-live="assertive"><h1>Não foi possível abrir o rascunho</h1><InlineStatus tone="error">{loadError}</InlineStatus></section>
      : <ScreenSkeleton label="Abrindo rascunho: recuperando a ficha salva neste dispositivo" />;
  }
  const Creation = LazyCharacterCreation;
  const handleCreated = (character: Character, revision: Revision) => {
    onCharacterCreated?.(character, revision);
    navigate(`/character/${character.id}`);
  };
  if (existingCharacter) {
    const uid = registry.account.auth?.currentSession()?.uid;
    const canOpen = uid ? existingCharacter.ownerUid === uid : existingCharacter.ownerUid === undefined;
    const copyDraft = async () => {
      if (copying) return;
      setCopying(true);
      const fresh = createDraft();
      const copy = { ...draft, id: fresh.id, createdAt: fresh.createdAt, updatedAt: fresh.updatedAt };
      const saved = await registry.character.service.saveDraft(copy);
      setCopying(false);
      if (!saved.ok) { setLoadError(saved.error.message); return; }
      setExistingCharacter(undefined);
      setDraft(saved.value);
      setLoadError(undefined);
      replace(`/character/create/${saved.value.id}`);
    };
    return <section aria-labelledby="draft-used-title"><h1 id="draft-used-title">Este rascunho já foi usado</h1><p>Uma ficha com este identificador já existe. Você pode continuar a criação em uma cópia do rascunho.</p>{loadError ? <InlineStatus tone="error">{loadError}</InlineStatus> : null}{canOpen ? <Button onClick={() => handleCreated(existingCharacter, existingCharacter.revision)}>Abrir ficha existente</Button> : null}<Button busy={copying} onClick={() => void copyDraft()}>Criar uma nova ficha deste rascunho</Button></section>;
  }
  return (
    <Creation
      key={draft.id}
      {...registry.character.bindCreationProps({
        draft,
        catalog: pack,
        spellInfo,
        onDraftChange: setDraft,
        onCreated: handleCreated,
        onDraftSaved: (savedDraft) => {
          if (!draftId) replace(`/character/create/${savedDraft.id}`);
        },
        onCancel: () => navigate("/character"),
      })}
      {...(importer ? { importer } : {})}
    />
  );
}

/**
 * Aba Ficha: abre a escolha da conta atual; no modo local, usa a ficha ativa ou a mais recente.
 */
function CharacterHomeRoute({ registry, character, navigate, replace, signedIn, accountCharacterId }: { readonly registry: FeatureRegistry; readonly character: AppRouterProps["character"]; readonly navigate: (to: string) => void; readonly replace: (to: string) => void; readonly signedIn: boolean; readonly accountCharacterId?: Character["id"] }) {
  const activeId = signedIn ? accountCharacterId : character?.value?.id;
  const [empty, setEmpty] = useState(false);
  useEffect(() => {
    if (activeId) { replace(`/character/${activeId}`); return undefined; }
    if (signedIn) { setEmpty(true); return undefined; }
    const list = registry.character.list;
    if (!list) { setEmpty(true); return undefined; }
    let active = true;
    void list().then((result) => {
      if (!active) return;
      const newest = result.ok ? [...result.value].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0] : undefined;
      if (newest) replace(`/character/${newest.id}`);
      else setEmpty(true);
    });
    return () => { active = false; };
  }, [activeId, registry.character.list, replace, signedIn]);
  if (empty) return <CharacterSelectionRoute registry={registry} navigate={navigate} />;
  return <ScreenSkeleton label="Carregando personagens" />;
}

/** Rota padrão (`/`): leva direto ao personagem, sem tela de escolha. */
function DefaultRouteRedirect({ replace }: { readonly replace: (to: string) => void }) {
  useEffect(() => {
    replace("/character");
  }, [replace]);
  return <RouteLoadingFallback />;
}

/** Tela inicial (`/inicio`): resume a ficha ativa, a campanha e os rascunhos deste aparelho. */
function HomeRoute({ registry, character, campaign, campaignRole, signedIn, navigate }: { readonly registry: FeatureRegistry; readonly character: AppRouterProps["character"]; readonly campaign: AppRouterProps["campaign"]; readonly campaignRole?: "master" | "player"; readonly signedIn: boolean; readonly navigate: (to: string) => void }) {
  const [summaries, setSummaries] = useState<readonly CharacterSummary[]>([]);
  const [draft, setDraft] = useState<HomeDraft>();
  const [loaded, setLoaded] = useState(false);
  const sessionUid = registry.account.auth?.currentSession()?.uid;
  const list = registry.character.list;
  const listDrafts = registry.character.listDrafts;
  const resolveName = registry.character.bindSheetProps({}).resolveName;
  const className = useCallback((classId: string) => resolveName?.("class", classId) ?? classId.replace(/[-_]/g, " "), [resolveName]);

  useEffect(() => {
    let active = true;
    if (!list) { setLoaded(true); return () => { active = false; }; }
    void list().then((result) => {
      if (!active) return;
      setSummaries(result.ok ? result.value.filter((summary) => !sessionUid || !summary.ownerUid || summary.ownerUid === sessionUid) : []);
      setLoaded(true);
    });
    return () => { active = false; };
  }, [list, sessionUid]);
  useEffect(() => {
    if (!listDrafts) return undefined;
    let active = true;
    void listDrafts().then((result) => {
      if (!active || !result.ok) return;
      const newest = [...result.value].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
      setDraft(newest ? { id: String(newest.id), ...(newest.partial.name?.trim() ? { name: newest.partial.name.trim() } : {}), step: DRAFT_STEP_LABELS[newest.currentStep] ?? newest.currentStep } : undefined);
    });
    return () => { active = false; };
  }, [listDrafts]);

  const active = character?.value ?? undefined;
  const fallback = active ? undefined : [...summaries].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
  const homeCharacter: HomeCharacter | undefined = active ? (() => {
    const derived = registry.character.bindSheetProps({ character: active }).derived;
    const detail = active.classes.map((entry) => `${className(String(entry.classId))} ${entry.level}`).join(" / ");
    return {
      id: String(active.id),
      name: active.name,
      ...(detail ? { detail } : {}),
      ...(active.classes[0] ? { classId: String(active.classes[0].classId) } : {}),
      hp: { current: active.hp.current, temporary: active.hp.temp, ...(derived ? { maximum: derived.hitPointsMax.value } : {}) },
      conditions: active.conditions.length,
    };
  })() : fallback ? {
    id: String(fallback.id),
    name: fallback.name,
    ...(fallback.classSummary.length ? { detail: fallback.classSummary.map((entry) => `${className(String(entry.classId))} ${entry.level}`).join(" / "), classId: String(fallback.classSummary[0]?.classId) } : {}),
  } : undefined;
  const activeCampaign = campaign?.value ?? undefined;
  const homeCampaign: HomeCampaign | undefined = activeCampaign ? {
    name: activeCampaign.name,
    ...(activeCampaign.description ? { description: activeCampaign.description } : {}),
    activeQuests: activeCampaign.quests.filter((quest) => quest.status === "active").length,
    objectives: activeCampaign.objectives.length,
    ...(campaignRole ? { role: campaignRole } : {}),
  } : undefined;
  const Home = LazyHomePanel;
  return <Home
    status={!loaded && !active ? "loading" : "idle"}
    character={homeCharacter}
    campaign={homeCampaign}
    draft={draft}
    characterCount={summaries.length}
    signedIn={signedIn}
    onOpenCharacter={() => homeCharacter && navigate(`/character/${homeCharacter.id}`)}
    onCreateCharacter={() => navigate("/character/create")}
    onResumeDraft={(id) => navigate(`/character/create/${id}`)}
    onNavigate={navigate}
  />;
}

function CharacterSelectionRoute({ registry, navigate }: { readonly registry: FeatureRegistry; readonly navigate: (to: string) => void }) {
  const [characters, setCharacters] = useState<readonly CharacterSummary[]>([]);
  const [drafts, setDrafts] = useState<readonly DraftSummary[]>([]);
  const [status, setStatus] = useState<"loading" | "idle" | "error">("idle");
  const [error, setError] = useState<unknown>();
  const sessionUid = registry.account.auth?.currentSession()?.uid;

  useEffect(() => {
    let active = true;
    const list = registry.character.list;
    if (!list) {
      setStatus("error");
      setError(new Error("A listagem local de personagens não foi composta."));
      return () => { active = false; };
    }
    setStatus("loading");
    void list().then(async (result) => {
      if (!active) return;
      if (!result.ok) { setError(result.error); setStatus("error"); return; }
      const draftResult = registry.character.listDrafts ? await registry.character.listDrafts() : { ok: true as const, value: [] };
      if (!active) return;
      if (!draftResult.ok) { setError(draftResult.error); setStatus("error"); return; }
      setCharacters(result.value.filter((summary) => !sessionUid || !summary.ownerUid || summary.ownerUid === sessionUid));
      setDrafts(draftResult.value.map((draft) => ({ id: draft.id, name: draft.partial.name, currentStep: draft.currentStep, updatedAt: draft.updatedAt })));
      setStatus("idle");
    });
    return () => { active = false; };
  }, [registry.character.list, sessionUid]);

  const Selection = LazyCharacterSelection;
  return <Selection {...registry.character.bindSelectionProps({ characters, drafts, status, error, onSelect: (id) => navigate(`/character/${id}`), onCreate: () => navigate("/character/create"), onResumeDraft: (id) => navigate(`/character/create/${id}`) })} />;
}

function EvolveCharacterRoute({ registry, character, pack, id, navigate, viewerId, isCampaignMaster, activeCampaignId, advancementMethod }: { readonly registry: FeatureRegistry; readonly character: AppRouterProps["character"]; readonly pack?: RulePack; readonly id: string; readonly navigate: (to: string) => void; readonly viewerId?: AccountId; readonly isCampaignMaster: boolean; readonly activeCampaignId?: Uuid; readonly advancementMethod?: "xp" | "milestone" }) {
  const validId = isUuid(id) ? asUuid(id) : undefined;
  const [blocks, setBlocks] = useState<readonly { readonly id: string; readonly name: string; readonly text: string; readonly printedPages: readonly number[] }[]>([]);
  const [sections, setSections] = useState<readonly { readonly className: string; readonly text: string }[]>([]);
  useEffect(() => {
    if (validId && character?.value?.id !== validId) void registry.character.service.select(validId);
  }, [character?.value?.id, registry.character.service, validId]);
  useEffect(() => {
    let active = true;
    void import("@data/correto/descricoes/features").then((module) => { if (active) setBlocks(module.PHB_FEATURE_DESCRIPTIONS.featureBlocks); if (active) setSections(module.PHB_FEATURE_DESCRIPTIONS.classFeatureSections); });
    return () => { active = false; };
  }, []);
  // Opções de suplemento escolhidas na ficha (ex.: Tasha) mudam classe, subclasses e listas de magia ao subir de nível.
  const loaded = character?.value;
  const characterPack = useMemo(() => {
    if (!pack || !loaded || loaded.id !== validId) return pack;
    const composed = composeCharacterRuleContent(pack, loaded);
    return composed.ok ? composed.value : pack;
  }, [pack, loaded, validId]);
  const featureInfo = useMemo(() => featureInfoFor(characterPack, blocks), [characterPack, blocks]);
  const subclassInfo = useMemo(() => subclassInfoFor(characterPack, sections, blocks), [characterPack, sections, blocks]);
  const Wizard = LazyLevelUp;
  if (!validId) return <PendingDestination title="Subir de nível" reasons={["O identificador da ficha é inválido."]} />;
  if (!pack || !characterPack) return <PendingDestination title="Subir de nível" reasons={["O catálogo de regras ainda não foi carregado."]} />;
  if (character?.value?.id !== validId) return <section aria-live="polite"><h1>Carregando personagem</h1><InlineStatus tone="info">Buscando a ficha salva neste dispositivo.</InlineStatus></section>;
  const current = character.value;
  if (!canViewCharacter(current, viewerId, isCampaignMaster, activeCampaignId)) return <CharacterAccessDenied navigate={navigate} />;
  const derived = registry.character.bindSheetProps({ character: current }).derived;
  const confirm = async (next: Character) => {
    const updated = registry.character.service.update(() => next, true);
    if (!updated.ok) return { ok: false, message: updated.error.message };
    const saved = await registry.character.service.save();
    if (!saved.ok) return { ok: false, message: saved.error.message };
    navigate(`/character/${current.id}`);
    return { ok: true };
  };
  return <Wizard character={current} {...(derived ? { derived } : {})} {...(advancementMethod ? { advancementMethod } : {})} pack={characterPack} spellInfo={spellInfoFor(characterPack)} featureInfo={featureInfo} subclassInfo={subclassInfo} racialTraits={racialTraitsFor(characterPack, current)} newId={() => asUuid(crypto.randomUUID())} onConfirm={confirm} onCancel={() => navigate(`/character/${current.id}`)} />;
}

/**
 * Liga o toque longo (abrir a regra do compêndio) aos filhos. O catálogo do livro (atributos,
 * perícias, magias, condições…) carrega sob demanda, então a busca é refeita quando ele chega.
 */
function RuleLookupBoundary({ registry, children }: { readonly registry: FeatureRegistry; readonly children: ReactNode }) {
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    registry.compendium.loadCatalog().then(() => { if (active) setCatalogLoaded(true); }, () => undefined);
    return () => { active = false; };
  }, [registry.compendium]);
  const lookup = useMemo(() => createRuleLookup(registry.compendium.service), [registry.compendium.service, catalogLoaded]);
  const RuleProvider = LazyRuleLookupProvider;
  return <RuleProvider lookup={lookup}>{children}</RuleProvider>;
}

/** O Oráculo abre regras e fichas de criaturas em janelas sobre a conversa; o catálogo ampliado só carrega na primeira consulta. */
function ChatRoute({ registry, ...props }: { readonly registry?: FeatureRegistry } & ComponentProps<typeof LazyChatScreen>): ReactNode {
  const compendium = registry?.compendium.service, wildShape = registry?.creatures?.wildShape;
  const lookup = useMemo(() => {
    if (!compendium) return undefined;
    let catalog: ExpandedCreatureCatalogService | undefined;
    return { rules: compendium, ...(wildShape ? { creatures: () => (catalog ??= createExpandedCreatureCatalogClient({ existing: (() => { const listed = wildShape.listCatalog({}); return listed.ok ? listed.value : []; })() })) } : {}) };
  }, [compendium, wildShape]);
  return <LazyChatScreen {...props} {...(lookup ? { lookup } : {})} />;
}

/** Resumo de uma besta para o seletor "Bestas vistas" (tamanho, tipo, CA e PV vêm do próprio bloco). */
function sightingBeastOf(creature: CreatureStatBlock, origin: SightingBeast["origin"]): SightingBeast {
  return { id: String(creature.id), name: creature.name, challenge: creature.challengeRating, origin, size: creature.size, creatureType: creature.creatureType, armorClass: creature.armorClass, hitPoints: creature.hitPoints.average, ...(creature.image ? { image: creature.image } : {}) };
}

function CharacterDetailRoute({ registry, character, pack, id, navigate, viewerId, isCampaignMaster, activeCampaignId, syncHydration }: { readonly syncHydration?: object; readonly registry: FeatureRegistry; readonly character: AppRouterProps["character"]; readonly pack?: RulePack; readonly id: string; readonly navigate: (to: string) => void; readonly viewerId?: AccountId; readonly isCampaignMaster: boolean; readonly activeCampaignId?: Uuid }) {
  const validId = isUuid(id) ? asUuid(id) : undefined;
  const wildShape = registry.creatures?.wildShape;
  const [eligibleBeasts, setEligibleBeasts] = useState<readonly EligibleBeastSuggestion[]>([]);
  const [catalogError, setCatalogError] = useState<string>();
  const [pdfExportTarget, setPdfExportTarget] = useState<HTMLDivElement | null>(null);
  const turnBudget = useMemo(() => validId ? readTurnActionBudget(String(validId)) : undefined, [validId, character?.value?.revision]);
  const currentCharacter = validId && character?.value?.id === validId ? character.value : undefined;
  const canView = currentCharacter ? canViewCharacter(currentCharacter, viewerId, isCampaignMaster, activeCampaignId) : true;
  const customItemData = useCharacterCustomItems(registry, currentCharacter, viewerId, isCampaignMaster, activeCampaignId, syncHydration);
  useEffect(() => {
    if (validId && character?.value?.id !== validId) void registry.character.service.select(validId);
  }, [character?.value?.id, registry.character.service, validId]);
  useEffect(() => {
    if (!validId || !currentCharacter || !canView || !wildShape) { setEligibleBeasts([]); setCatalogError(undefined); return; }
    let active = true;
    void wildShape.listEligibleBeasts(validId).then((result) => {
      if (!active) return;
      setEligibleBeasts(result.ok ? result.value : []);
      setCatalogError(result.ok ? undefined : result.error.message);
    }, (reason: unknown) => {
      if (active) { setEligibleBeasts([]); setCatalogError(reason instanceof Error ? reason.message : "Não foi possível carregar as bestas elegíveis."); }
    });
    return () => { active = false; };
  }, [canView, currentCharacter?.id, currentCharacter?.revision, validId, wildShape]);
  // Forma Selvagem: livro, suplementos da ficha e catálogo ampliado (índice em Worker, consultado sob demanda).
  const bookCreatures = useMemo(() => { const listed = wildShape?.listCatalog({}); return listed?.ok ? applyCreatureImageManifest(listed.value).filter(isBeastDefinition) : []; }, [wildShape]);
  const expandedBeastClient = useMemo(() => wildShape ? createExpandedCreatureCatalogClient({ existing: bookCreatures }) : undefined, [wildShape, bookCreatures]);
  const bookBeastRows = useMemo<readonly SightingBeast[]>(() => bookCreatures.map((creature) => sightingBeastOf(creature, "book")), [bookCreatures]);
  const selectedCatalogBeasts = useMemo<readonly CreatureStatBlock[]>(() => {
    if (!wildShape || !currentCharacter) return [];
    const listed = wildShape.listCatalog({ selectedSupplementIds: currentCharacter.selectedSupplementIds });
    return listed.ok ? applyCreatureImageManifest(listed.value).filter(isBeastDefinition) : [];
    // currentCharacter muda de identidade a cada revisão; só os suplementos importam aqui (pelo conteúdo: a
    // releitura do sync clona a lista).
  }, [wildShape, currentCharacter?.id, currentCharacter?.selectedSupplementIds?.join("|")]);
  const maxChallenge = currentCharacter ? maximumBeastChallenge(currentCharacter) : undefined;
  // Criaturas que o mestre compartilhou na campanha continuam marcáveis como vistas (como antes, na página de bestas).
  const [campaignBeasts, setCampaignBeasts] = useState<readonly CreatureStatBlock[]>([]);
  useEffect(() => {
    if (!wildShape || !currentCharacter || !canView || !currentCharacter.campaignId) { setCampaignBeasts([]); return undefined; }
    let active = true;
    void wildShape.listCampaignCatalog(currentCharacter.id).then((result) => {
      if (!active) return;
      const next = result.ok ? result.value.filter(isBeastDefinition) : [];
      // Mesma lista, mesma identidade: uma lista nova recarregaria a ficha da besta que está aberta.
      setCampaignBeasts((previous) => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    });
    return () => { active = false; };
  }, [canView, currentCharacter?.id, currentCharacter?.revision, currentCharacter?.campaignId, syncHydration, wildShape]);
  const supplementBeastRows = useMemo<readonly SightingBeast[]>(() => {
    const book = new Set(bookCreatures.map((creature) => String(creature.id)));
    const rows = new Map<string, SightingBeast>();
    const add = (creature: CreatureStatBlock, origin: "supplement" | "expanded") => {
      const id = String(creature.id);
      if (!book.has(id) && !rows.has(id)) rows.set(id, sightingBeastOf(creature, origin));
    };
    for (const creature of selectedCatalogBeasts) add(creature, "supplement");
    for (const creature of campaignBeasts) add(creature, "expanded");
    return [...rows.values()];
  }, [bookCreatures, selectedCatalogBeasts, campaignBeasts]);
  // Fichas já conhecidas localmente; o que vem do índice ampliado é buscado sob demanda.
  const beastBlocks = useMemo(() => new Map<string, CreatureStatBlock>([...bookCreatures, ...selectedCatalogBeasts, ...campaignBeasts].map((creature) => [String(creature.id), creature] as const)), [bookCreatures, selectedCatalogBeasts, campaignBeasts]);
  const searchExpandedBeasts = useMemo(() => expandedBeastClient ? async (input: BeastSearchInput): Promise<Result<ExpandedBeastPage, AppError>> => {
    const found = await expandedBeastClient.search({
      source: "expanded", creatureType: "beast", includeSwarms: false, includeReferences: false, limit: 40, offset: input.offset,
      ...(input.query ? { query: input.query } : { order: "name" as const }),
      ...(input.size ? { size: input.size } : {}),
      ...(input.maxChallenge === undefined ? {} : { maxChallenge: input.maxChallenge }),
    });
    if (!found.ok) return err(appError.storageUnavailable(found.error.message));
    return ok({
      entries: found.value.entries.map((entry) => ({ id: entry.id, name: entry.name, challenge: entry.challengeRating ?? null, origin: "expanded" as const, size: entry.size, creatureType: entry.creatureType, armorClass: entry.armorClass, hitPoints: entry.hitPoints, ...(entry.image ? { image: entry.image } : {}) })),
      hasMore: found.value.hasMore,
    });
  } : undefined, [expandedBeastClient]);
  const loadBeast = useMemo(() => expandedBeastClient ? async (id: string): Promise<Result<CreatureStatBlock, AppError>> => {
    const local = beastBlocks.get(id);
    if (local) return ok(local);
    const loaded = await expandedBeastClient.getById(id);
    if (!loaded.ok) return err(appError.storageUnavailable(loaded.error.message));
    if (!isBeastDefinition(loaded.value)) return err(appError.validation("creatureCatalog", `${loaded.value.name} não é uma besta individual.`));
    return ok(loaded.value);
  } : undefined, [expandedBeastClient, beastBlocks]);
  // Salva a lista inteira num único comando; bestas ampliadas novas são buscadas agora e levam a cópia do bloco.
  const saveSightings = async (beastIds: readonly string[]): Promise<Result<unknown, AppError>> => {
    const live = registry.character.service.store.getSnapshot().value;
    if (!wildShape || !expandedBeastClient || !live) return err(appError.validation("characterId", "Nenhum personagem ativo para registrar as bestas vistas."));
    const known = new Set<string>([...bookCreatures.map((creature) => String(creature.id)), ...supplementBeastRows.map((beast) => beast.id), ...(live.beastSightings ?? []).map((sighting) => String(sighting.beastRef.entityId))]);
    const definitions: CreatureStatBlock[] = [];
    for (const id of beastIds) {
      if (known.has(id)) continue;
      const loaded = await expandedBeastClient.getById(id);
      if (!loaded.ok) return err(appError.storageUnavailable(loaded.error.message));
      if (!isBeastDefinition(loaded.value)) return err(appError.validation("creatureCatalog", `${loaded.value.name} não é uma besta individual.`));
      definitions.push(loaded.value);
    }
    const outcome = await wildShape.setSightings({ characterId: live.id, beastRefs: beastIds.map((id) => ({ rulesetId: live.rulesetRef.id, entityId: asEntityId(id) })), definitions });
    if (!outcome.ok) return outcome;
    if (outcome.value.result.status !== "success") {
      const reason = outcome.value.result.status === "rejected" ? outcome.value.result.errors[0]?.message : undefined;
      return err(appError.validation("beastSightings", reason ?? "As bestas vistas não foram salvas."));
    }
    void registry.character.service.select(live.id);
    return ok(undefined);
  };
  const Sheet = LazyCharacterSheet;
  // Só a primeira leitura mostra "Carregando": uma re-hidratação do sync (o mestre mexeu no PV)
  // mantém a ficha na tela em vez de desmontá-la e perder a rolagem.
  if (!validId) return <PendingDestination title="Personagem" reasons={["O identificador da ficha é inválido."]} />;
  if (character?.status === "error") return <section aria-live="assertive"><h1>Não foi possível carregar o personagem</h1><InlineStatus tone="error">{character.errorMessage ?? "A ficha não está disponível neste dispositivo."}</InlineStatus></section>;
  if (!currentCharacter) return <section aria-live="polite"><h1>Carregando personagem</h1><InlineStatus tone="info">Buscando a ficha salva neste dispositivo.</InlineStatus></section>;
  if (!canView) return <CharacterAccessDenied navigate={navigate} />;
  const effectiveCharacter = wildShape?.effective(currentCharacter) ?? currentCharacter;
  const derived = registry.character.bindSheetProps({ character: effectiveCharacter }).derived;
  const enterCostResult = turnBudget && wildShape ? wildShape.actionCost(currentCharacter.id, turnBudget.availableActions, "enter") : undefined;
  const exitCostResult = turnBudget && wildShape ? wildShape.actionCost(currentCharacter.id, turnBudget.availableActions, "exit") : undefined;
  const actionBudgetError = enterCostResult && !enterCostResult.ok ? enterCostResult.error.message : exitCostResult && !exitCostResult.ok ? exitCostResult.error.message : undefined;
  const plannedCosts = turnBudget && wildShape ? {
    tracked: true,
    ...(enterCostResult?.ok && enterCostResult.value ? { enterCost: enterCostResult.value } : {}),
    ...(exitCostResult?.ok && exitCostResult.value ? { exitCost: exitCostResult.value } : {}),
    ...(actionBudgetError ? { error: actionBudgetError } : {}),
  } : undefined;
  const Inventory = LazyInventory;
  const inventory = currentCharacter.inventory.map((item) => {
    const definition = pack?.equipment.get(item.equipmentRef.entityId);
    return {
      item,
      name: definition?.name ?? item.customName ?? (isCustomEquipmentId(String(item.equipmentRef.entityId)) ? "Item da campanha indisponível" : String(item.equipmentRef.entityId)),
      ...(definition?.tags.includes(INACTIVE_ITEM_TAG) ? { inactive: true } : {}),
      category: definition?.category,
      unitWeightGrams: definition?.weightKnown === false ? undefined : definition?.weightGrams,
      unitValueCp: definition?.valueKnown === false ? undefined : definition?.valueCp,
      properties: definition?.properties,
      consumable: definition?.consumable,
      ...(definition?.description ? { description: definition.description } : {}),
      ...(definition?.modifiers?.length ? { canEquip: true } : {}),
      ...(customItemData.summaryById.get(String(item.equipmentRef.entityId)) ? { bonusSummary: customItemData.summaryById.get(String(item.equipmentRef.entityId)) } : {}),
    };
  });
  const sheetProps = registry.character.bindSheetProps({
    character: currentCharacter,
    effectiveCharacter,
    ...(derived ? { derived } : {}),
    status: character?.status,
    error: character?.errorMessage,
    traitRows: traitRowsFor(pack, currentCharacter),
    equipmentInfo: (entityId) => equipmentInfo(pack, entityId),
    spellOptions: spellOptionsFor(currentCharacter, pack),
    spellInfo: spellInfoFor(pack),
    onLevelUp: () => navigate(`/character/${currentCharacter.id}/evolve`),
    // Ficha completa em JSON (o mesmo envelope do backup), para importar ao criar um personagem.
    ...(registry.dataManagement ? { exportJson: async () => {
      const exported = await registry.dataManagement!.service.exportCharacter(currentCharacter.id);
      if (!exported.ok) return exported.error.message;
      downloadBackup(exported.value);
      return undefined;
    } } : {}),
    conditionOptions: conditionOptionsFor(pack),
    // Forma Selvagem é do Druida a partir do nível 2; para os outros personagens o painel nem é montado.
    ...(wildShape && hasDruidLevelTwo(currentCharacter, pack) ? { wildShape: {
      eligibleBeasts,
      bookBeasts: bookBeastRows,
      maxChallenge,
      ...(loadBeast ? { loadBeast } : {}),
      supplementBeasts: supplementBeastRows,
      ...(searchExpandedBeasts ? { searchExpandedBeasts } : {}),
      // As regras da campanha só deixam o dono alterar a ficha; o mestre vê as bestas, mas não marca por ele.
      onSaveSightings: !currentCharacter.ownerUid || String(currentCharacter.ownerUid) === String(viewerId ?? "") ? saveSightings : undefined,
      ...(catalogError ? { catalogError } : {}),
      ...(plannedCosts ? { actionBudget: plannedCosts } : {}),
      onEnter: async (beastRef: DefinitionRef, equipmentDisposition: EquipmentDisposition, actionCost?: "action" | "bonus-action") => {
        const result = await wildShape.enter({ characterId: currentCharacter.id, expectedRevision: currentCharacter.revision, beastRef, equipmentDisposition, ...(actionCost ? { actionCost } : {}), ...(turnBudget ? { availableActions: turnBudget.availableActions } : {}) });
        if (turnBudget && actionCost) spendTurnActionAfterSuccess(String(currentCharacter.id), actionCost, result.ok ? result.value.result.status : "error");
        if (result.ok && result.value.result.status === "success") {
          void registry.character.service.select(currentCharacter.id);
        }
        return result;
      },
      onExit: async (actionCost?: "action" | "bonus-action") => {
        const result = await wildShape.exit({ characterId: currentCharacter.id, expectedRevision: currentCharacter.revision, ...(turnBudget ? { availableActions: turnBudget.availableActions } : {}) });
        if (turnBudget && actionCost) spendTurnActionAfterSuccess(String(currentCharacter.id), actionCost, result.ok ? result.value.result.status : "error");
        if (result.ok && result.value.result.status === "success") {
          void registry.character.service.select(currentCharacter.id);
        }
        return result;
      },
      onAdvanceTime: async (minutes: number) => {
        const result = await wildShape.advanceTime({ characterId: currentCharacter.id, expectedRevision: currentCharacter.revision, minutes });
        if (result.ok && result.value.result.status === "success") void registry.character.service.select(currentCharacter.id);
        return result;
      },
      onHitPoints: async (kind: "damage" | "heal" | "temp", amount: number) => {
        const base = { commandId: asCommandId(crypto.randomUUID()), characterId: currentCharacter.id, expectedRevision: currentCharacter.revision };
        const command: Command = kind === "damage"
          ? { ...base, kind: "apply-damage", payload: { amount, damageType: "bludgeoning", diceResultIds: [] } }
          : kind === "heal"
            ? { ...base, kind: "apply-healing", payload: { amount, diceResultIds: [] } }
            : { ...base, kind: "apply-temp-hp", payload: { amount, diceResultIds: [], stacking: "highest-wins" } };
        const result = await wildShape.dispatchCommand({ characterId: currentCharacter.id, expectedRevision: currentCharacter.revision, command });
        if (result.ok && result.value.result.status === "success") void registry.character.service.select(currentCharacter.id);
        return result;
      },
    } } : {}),
  });
  const race = pack?.races.get(currentCharacter.raceRef.entityId)
    ?? [...(pack?.optionalRulePacks?.values() ?? [])].flatMap((supplement) => supplement.races ?? [])
      .find((entry) => entry.id === currentCharacter.raceRef.entityId);
  const selected = [...currentCharacter.choices, ...currentCharacter.classes.flatMap((entry) => entry.choices)]
    .flatMap((choice) => choice.selectedIds.map((ref) => String(ref.entityId)));
  const languageNames = [...new Set([
    ...(race?.languages ?? []).map((id) => LANGUAGE_LABELS[id] ?? formatCharacterRef(id)),
    ...selected.flatMap((id) => LANGUAGE_LABELS[id] ? [LANGUAGE_LABELS[id]] : []),
  ])];
  const knownProficiencyLabel = (id: string) => PROFICIENCY_GROUP_LABELS[id] ?? PROFICIENCY_LABELS[id]
    ?? pack?.equipment.get(asEntityId(id.replace(/^proficiency\./, "")))?.name
    ?? (id === "proficiency.shortsword" ? "Espada curta" : undefined);
  const proficiencies = [
    ...(race?.proficiencies ?? []),
    ...currentCharacter.classes.flatMap((entry, index) => {
      const definition = pack?.classes.get(entry.classId);
      return (index === 0 ? definition?.initialProficiencies : definition?.multiclassProficiencies) ?? [];
    }),
  ].map(({ entityId }) => knownProficiencyLabel(entityId) ?? formatCharacterRef(entityId.replace(/^proficiency\./, "")));
  const selectedProficiencies = selected.filter((id) => id.startsWith("proficiency.")).flatMap((id) => knownProficiencyLabel(id) ?? []);
  const proficiencyNames = [...new Set([...proficiencies, ...selectedProficiencies])];
  const pdfProficiencies = [
    ...(languageNames.length ? [`Idiomas: ${languageNames.join(", ")}`] : []),
    ...(proficiencyNames.length ? [`Proficiências: ${proficiencyNames.join(", ")}`] : []),
  ];
  const pdfCastingLabel = (id: string): string | undefined => {
    for (const owned of currentCharacter.classes) {
      const definition = pack?.classes.get(owned.classId);
      const subclass = owned.subclassId ? pack?.subclasses.get(owned.subclassId) : undefined;
      if (id === owned.classId) return definition?.name;
      if (subclass && (subclass.id === id || subclass.featureGrants.some(({ featureRef }) => featureRef.entityId === id))) {
        return [definition?.name, subclass.name].filter(Boolean).join(" / ");
      }
      if (definition?.progression.some(({ featureRefs }) => featureRefs.some((ref) => ref.entityId === id))) {
        return [definition.name, pack?.features.get(asEntityId(id))?.name].filter(Boolean).join(" / ");
      }
    }
    const ref = asEntityId(id);
    return race?.id === ref ? race.name
      : pack?.features.get(ref)?.name ?? pack?.feats.get(ref)?.name ?? pack?.subraces.get(ref)?.name;
  };
  return (
    <RuleLookupBoundary registry={registry}>
      <div>
        <Sheet {...sheetProps} pdfExportTarget={pdfExportTarget} pdfProficiencies={pdfProficiencies} pdfCastingLabel={pdfCastingLabel} />
        {registry.inventory.pendingDependencies.length ? <InlineStatus tone="warning">{registry.inventory.pendingDependencies.join(" ")}</InlineStatus> : null}
        <Inventory {...registry.inventory.bindProps({ items: inventory, currency: currentCharacter.currency, catalog: [...equipmentCatalog(pack), ...customItemData.catalogExtras].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), carrying: carryingFor(currentCharacter, sheetProps.derived, pack), ...(customItemData.customItems ? { customItems: customItemData.customItems } : {}), pendingItems: customItemData.pendingItems })} />
        <div ref={setPdfExportTarget} />
      </div>
    </RuleLookupBoundary>
  );
}

/** A gestão de bestas agora fica na Forma Selvagem da ficha; links antigos voltam para ela. */
function CreaturesRedirect({ id, replace }: { readonly id: string; readonly replace: (to: string) => void }) {
  useEffect(() => { replace(`/character/${id}`); }, [id, replace]);
  return <section aria-live="polite"><h1>Abrindo a ficha</h1></section>;
}

function JournalRoute({ registry, campaign, viewerId, role = "master", authors, authorFilter, refreshKey, onSaved }: { readonly registry: FeatureRegistry; readonly campaign: AppRouterProps["campaign"]; readonly viewerId?: string; readonly role?: "master" | "player"; readonly authors?: readonly { readonly id: string; readonly name: string }[]; readonly authorFilter?: string; readonly refreshKey?: object; readonly onSaved?: () => void }) {
  const campaignId = campaign?.value?.id;
  const listVisible = useCallback(async (id: Uuid) => {
    const result = await registry.journey.listJournalEntries!(id);
    return result.ok && role === "player" ? ok(result.value.filter((entry) => entry.authorId === viewerId)) : result;
  }, [registry.journey.listJournalEntries, role, viewerId]);
  const [entries, setEntries] = useState<readonly import("@domain/contracts/campaign").JournalEntry[]>([]);
  const [selectedEntryId, setSelectedEntryId] = useState<string>();
  const [draft, setDraft] = useState<JournalDraft>(() => createJournalDraft(campaignId ?? asUuid("00000000-0000-4000-8000-000000000000")));
  const [status, setStatus] = useState<JournalDraftState["status"]>("clean");
  const [error, setError] = useState<string>();
  const getState = registry.journey.getJournalDraftState;
  const loadedKeyRef = useRef<string>(undefined);
  const editingRef = useRef({ status, selectedEntryId, entries });
  editingRef.current = { status, selectedEntryId, entries };
  const dispatchJournal = useCallback((intent: import("@features/journey/journal").JournalIntent, nextDraft: JournalDraft, nextEntries: readonly import("@domain/contracts/campaign").JournalEntry[], nextSelected?: string) => {
    registry.journey.bindJournalProps({ draft: nextDraft, entries: nextEntries, selectedEntryId: nextSelected }).onIntent?.(intent);
  }, [registry.journey]);

  useEffect(() => {
    if (!campaignId || !registry.journey.listJournalEntries) {
      loadedKeyRef.current = undefined;
      setEntries([]);
      setSelectedEntryId(undefined);
      return;
    }
    let active = true;
    const loadKey = `${campaignId}:${viewerId ?? ""}`;
    if (loadedKeyRef.current !== loadKey) setStatus("saving");
    void listVisible(campaignId).then((result) => {
      if (!active) return;
      if (loadedKeyRef.current === loadKey) {
        // Releitura do sync: atualiza a lista, mas nunca troca o registro aberto nem o texto que a pessoa escreve.
        if (!result.ok) return;
        const open = editingRef.current;
        setEntries(result.value);
        if (open.status !== "clean" || !open.selectedEntryId) return;
        const previous = open.entries.find((entry) => String(entry.id) === open.selectedEntryId);
        const next = result.value.find((entry) => String(entry.id) === open.selectedEntryId);
        if (next && previous && next.updatedAt === previous.updatedAt) return;
        const nextDraft = next ? draftFromJournalEntry(next) : createJournalDraft(campaignId);
        if (!next) { setSelectedEntryId(undefined); dispatchJournal({ kind: "discard-draft" }, nextDraft, result.value); }
        else dispatchJournal({ kind: "update-draft", patch: nextDraft }, nextDraft, result.value, open.selectedEntryId);
        setDraft(nextDraft);
        return;
      }
      if (!result.ok) { setError(result.error.message); setStatus("error"); return; }
      loadedKeyRef.current = loadKey;
      setEntries(result.value);
      const first = result.value.find((entry) => !viewerId || (entry.authorId ?? viewerId) === viewerId);
      if (first) {
        const firstDraft = draftFromJournalEntry(first);
        const firstId = String(first.id);
        setSelectedEntryId(firstId);
        setDraft(firstDraft);
        dispatchJournal({ kind: "update-draft", patch: firstDraft }, firstDraft, result.value, firstId);
      }
      else { setSelectedEntryId(undefined); setDraft(createJournalDraft(campaignId)); }
      setError(undefined);
      setStatus("clean");
    });
    return () => { active = false; };
  }, [campaignId, dispatchJournal, listVisible, refreshKey, registry.journey.listJournalEntries, viewerId]);

  const refreshFromDispatcher = useCallback(() => {
    const next = getState?.();
    if (next) { setDraft(next.draft); setStatus(next.status); setError(next.error); }
    return next;
  }, [getState]);

  const onIntent = useCallback((intent: import("@features/journey/journal").JournalIntent) => {
    const dispatch = registry.journey.bindJournalProps({ draft, entries, selectedEntryId }).onIntent;
    if (!dispatch) { setError("O diário não foi composto com um dispatcher local."); setStatus("error"); return; }
    if (intent.kind === "update-draft") { setDraft((current) => ({ ...current, ...intent.patch })); setStatus("dirty"); setError(undefined); }
    if (intent.kind === "save-draft") setStatus("saving");
    dispatch(intent);
    if (intent.kind === "save-draft" || intent.kind === "reload-draft") {
      let attempts = 0;
      const poll = () => {
        const next = refreshFromDispatcher();
        if (next?.status === "saving" && attempts < 30) { attempts += 1; window.setTimeout(poll, 25); return; }
        if (next?.status === "saved") {
          void (campaignId && registry.journey.listJournalEntries ? listVisible(campaignId).then((result) => { if (result.ok) setEntries(result.value); onSaved?.(); }) : undefined);
        }
      };
      window.setTimeout(poll, 0);
    }
  }, [campaignId, draft, entries, getState, listVisible, onSaved, refreshFromDispatcher, registry.journey, selectedEntryId]);

  const onSelect = useCallback((id: string) => {
    const entry = entries.find((candidate) => String(candidate.id) === id);
    if (!entry) return;
    const nextDraft = draftFromJournalEntry(entry);
    setSelectedEntryId(id);
    setDraft(nextDraft);
    dispatchJournal({ kind: "update-draft", patch: nextDraft }, nextDraft, entries, id);
    setStatus("clean");
    setError(undefined);
  }, [dispatchJournal, entries]);
  const onCreateEntry = useCallback(() => { if (campaignId) { dispatchJournal({ kind: "discard-draft" }, draft, entries, selectedEntryId); setSelectedEntryId(undefined); setDraft(createJournalDraft(campaignId)); setStatus("clean"); setError(undefined); } }, [campaignId, dispatchJournal, draft, entries, selectedEntryId]);
  const journal = registry.journey.bindJournalProps({ entries, selectedEntryId, onSelect, draft, status, error, onIntent, onCreateEntry, links: [] });
  const Journal = LazyJournalWorkspace;
  return <div><JourneyStatus campaign={campaign} error={error} /><Journal {...journal} {...(authors ? { authors } : {})} {...(authorFilter ? { authorFilter } : {})} /></div>;
}

function JourneyStatus({ campaign, error }: { readonly campaign: AppRouterProps["campaign"]; readonly error?: string }) {
  if (error) return <InlineStatus tone="error" assertive>{error}</InlineStatus>;
  if (!campaign?.value) return <InlineStatus tone="info">Crie ou selecione uma campanha para registrar o diário.</InlineStatus>;
  return null;
}

/** Campanha leva o nome dela no arquivo (fácil de achar na pasta); o resto mantém o nome técnico. */
function backupFileName(envelope: Parameters<typeof serializeBackup>[0]): string {
  const name = envelope.kind === "campaign"
    ? envelope.records.campaigns.find((record) => record.id === envelope.rootId)?.name
    : envelope.records.characters.find((record) => record.id === envelope.rootId)?.name;
  const slug = name?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return slug ? `rpg-${envelope.kind === "campaign" ? "campanha" : "ficha"}-${slug}.json` : `rpg-backup-${envelope.kind}-${envelope.rootId}.json`;
}

function downloadBackup(envelope: Parameters<typeof serializeBackup>[0]): void {
  const serialized = serializeBackup(envelope);
  if (!serialized.ok || typeof window === "undefined") return;
  const blob = new Blob([serialized.value], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = backupFileName(envelope);
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function DataManagementRoute({ registry, character, campaign }: { readonly registry: FeatureRegistry; readonly character: AppRouterProps["character"]; readonly campaign: AppRouterProps["campaign"] }) {
  const integration = registry.dataManagement;
  const [status, setStatus] = useState<"idle" | "loading" | "saving" | "error">("idle");
  const [error, setError] = useState<string>();
  const [preview, setPreview] = useState<import("@domain/contracts/backup").ImportPreview>();
  const [pendingEnvelope, setPendingEnvelope] = useState<import("@domain/contracts/backup").BackupEnvelope>();
  const [recovery, setRecovery] = useState<readonly RecoveryRecordView[]>([]);
  const refreshRecovery = useCallback(() => {
    if (!integration) return;
    void integration.service.listRecovery().then((result) => { if (result.ok) setRecovery(result.value); });
  }, [integration]);
  useEffect(() => {
    refreshRecovery();
  }, [refreshRecovery]);
  if (!integration) return <PendingDestination title="Backup e recuperação" reasons={["Serviço de dados locais não foi composto."]} />;
  const onIntent = (intent: DataManagementIntent) => {
    setError(undefined);
    if (intent.kind === "import-json") {
      setPreview(undefined);
      setPendingEnvelope(undefined);
      setStatus("loading");
      const parsed = parseBackupJson(intent.json);
      if (!parsed.ok) { setError(parsed.error.message); setStatus("error"); return; }
      setPendingEnvelope(parsed.value);
      void integration.previewImport(parsed.value).then((result) => { if (!result.ok) { setError(result.error.message); setStatus("error"); return; } setPreview(result.value); setStatus("idle"); });
      return;
    }
    if (intent.kind === "preview-import") {
      setStatus("loading");
      void integration.previewImport(intent.envelope).then((result) => { if (!result.ok) { setError(result.error.message); setStatus("error"); return; } setPreview(result.value); setPendingEnvelope(intent.envelope); setStatus("idle"); });
      return;
    }
    setStatus(intent.kind === "commit-import" || intent.kind === "reset" ? "saving" : "loading");
    const operation = intent.kind === "export-character" ? integration.service.exportCharacter(asUuid(intent.characterId)).then((result) => { if (result.ok) downloadBackup(result.value); return result; })
      : intent.kind === "export-campaign" ? integration.service.exportCampaign(asUuid(intent.campaignId)).then((result) => { if (result.ok) downloadBackup(result.value); return result; })
      : intent.kind === "commit-import" ? integration.service.import(intent.envelope, intent.mode)
      : intent.kind === "reset" ? integration.service.reset(intent.request)
      : intent.kind === "restore-recovery" ? integration.service.restoreRecovery(intent.id)
      : integration.service.discardRecovery(intent.id);
    void operation.then((result) => {
      if (!result.ok) { setError(result.error.message); setStatus("error"); return; }
      setPreview(undefined);
      setPendingEnvelope(undefined);
      setStatus("idle");
      if (intent.kind === "commit-import" || intent.kind === "restore-recovery" || intent.kind === "discard-recovery") refreshRecovery();
    });
  };
  return <Suspense fallback={<section aria-live="polite"><h1>Backup e recuperação</h1><InlineStatus tone="info">Carregando ferramentas de dados locais…</InlineStatus></section>}><LazyDataManagementPanel characterId={character?.value?.id} campaignId={campaign?.value?.id} status={status} error={error} preview={preview} pendingEnvelope={pendingEnvelope} recovery={recovery} onIntent={onIntent} /></Suspense>;
}

/** Campanhas que a conta atual pode ver (nunca tudo o que está gravado no aparelho). */
async function listAccountCampaigns(registry: FeatureRegistry, accountId?: AccountId): Promise<readonly VisibleCampaign<Campaign>[] | undefined> {
  const result = await registry.journey.service.list();
  if (!result.ok) return undefined;
  const membership = registry.membership;
  const session = registry.account.auth?.currentSession();
  const actorId = accountId ?? (session ? asAccountId(session.uid) : membership?.localActor?.()?.accountId);
  if (!membership || !actorId) return result.value.map((item) => ({ campaign: item }));
  return visibleCampaigns(result.value, membership, actorId);
}

function AccountRoute({ registry, navigate, syncState, syncMessage, campaign }: { readonly registry: FeatureRegistry; readonly navigate: (to: string) => void; readonly syncState?: AccountSyncState; readonly syncMessage?: string; readonly campaign?: AppRouterProps["campaign"] }) {
  const [accountUid, setAccountUid] = useState<string | null>(() => registry.account.auth?.currentSession()?.uid ?? null);
  const [campaigns, setCampaigns] = useState<readonly AccountCampaign[]>(campaign?.value ? [{ id: campaign.value.id, name: campaign.value.name }] : []);
  const membership = registry.membership;
  const auth = registry.account.auth;
  const localActor = membership?.localActor?.();
  const actorId = accountUid ? asAccountId(accountUid) : localActor?.accountId;
  useEffect(() => {
    if (!auth) return;
    try {
      return auth.observeSession((session) => setAccountUid(session?.uid ?? null));
    } catch {
      return undefined;
    }
  }, [auth]);
  useEffect(() => {
    let active = true;
    void listAccountCampaigns(registry, actorId).then((listed) => {
      if (!active || !listed) return;
      setCampaigns(listed.map(({ campaign: item, role, participantCount }) => ({ id: item.id, name: item.name, ...(role ? { role } : {}), ...(participantCount === undefined ? {} : { participantCount }) })));
    });
    return () => { active = false; };
  }, [actorId, membership, registry.journey.service]);
  const Account = LazyAccountPanel;
  const accountCampaigns = campaigns.map((item) => ({ ...item }));
  return <Account {...registry.account.bindProps({
    onBackToLocal: () => navigate("/character"),
    onOpenCollaboration: () => navigate("/journey/participants"),
    // "Abrir mesa" torna a campanha ativa e leva à aba Jornada (não à sessão).
    onOpenSession: (campaignId) => {
      void registry.journey.service.select(campaignId).then(() => navigate("/journey"));
    },
    onOpenSettings: () => navigate("/settings"),
  })} campaigns={accountCampaigns} {...(syncState ? { syncState } : {})} {...(syncMessage ? { syncMessage } : {})} />;
}

/** Assina o histórico da campanha no Firestore; some quando não há conta ou campanha. */
function CampaignLogRoute({ registry, campaignId, focusCharacterId }: { readonly registry: FeatureRegistry; readonly campaignId?: string; readonly focusCharacterId?: string }) {
  const port = registry.campaignLog;
  const logSession = registry.account.auth?.currentSession();
  const signedIn = Boolean(logSession && !logSession.access);
  const [state, setState] = useState<{ readonly key?: string; readonly entries: readonly CampaignLogEntry[]; readonly status: "loading" | "ready" | "error" }>({ entries: [], status: "loading" });
  useEffect(() => {
    if (!port || !campaignId || !signedIn) return undefined;
    setState({ key: campaignId, entries: [], status: "loading" });
    return port.watch(campaignId, (entries) => setState({ key: campaignId, entries, status: "ready" }), (cause) => {
      console.warn("[sync] Histórico da mesa indisponível", { campaignId, cause });
      setState({ key: campaignId, entries: [], status: "error" });
    });
  }, [port, campaignId, signedIn]);
  if (!port || !campaignId || !signedIn) return null;
  const current = state.key === campaignId ? state : { entries: [], status: "loading" as const };
  return <Suspense fallback={null}><LazyCampaignLog entries={current.entries} status={current.status} {...(focusCharacterId ? { focusCharacterId } : {})} /></Suspense>;
}

function CollaborationRoute({ registry, campaign, navigate, view, playerOnly = false, pack, syncState, syncMessage, syncHydration, onRefreshSync }: { readonly registry: FeatureRegistry; readonly campaign: AppRouterProps["campaign"]; readonly navigate: (to: string) => void; readonly view?: "characters" | "participants"; readonly playerOnly?: boolean; readonly pack?: RulePack; readonly syncState?: AccountSyncState; readonly syncMessage?: string; readonly syncHydration?: object; readonly onRefreshSync?: () => Promise<void> }) {
  const [campaigns, setCampaigns] = useState<readonly Campaign[]>(campaign?.value ? [campaign.value] : []);
  const [characters, setCharacters] = useState<readonly CollaborationCharacter[]>([]);
  // URL de cada retrato já carregado: o sync relê as fichas, mas a imagem que não mudou continua a mesma (sem piscar).
  const portraitUrlsRef = useRef(new Map<string, string>());
  useEffect(() => {
    const urls = portraitUrlsRef.current;
    return () => { urls.forEach((url) => { if (url.startsWith("blob:")) URL.revokeObjectURL(url); }); urls.clear(); };
  }, []);
  useEffect(() => {
    let active = true;
    void listAccountCampaigns(registry).then((listed) => { if (active && listed) setCampaigns(listed.map((entry) => entry.campaign)); });
    return () => { active = false; };
  }, [registry, syncHydration]);
  useEffect(() => {
    let active = true;
    if (!registry.character.list) { setCharacters([]); return () => { active = false; }; }
    void registry.character.list().then(async (result) => {
      if (!active) return;
      if (!result.ok) { setCharacters([]); return; }
      const summaries = await Promise.all(result.value.map(async (summary): Promise<CollaborationCharacter> => {
        const base = { id: summary.id, name: summary.name, campaignId: summary.campaignId, ownerUid: summary.ownerUid, revision: summary.revision };
        const loaded = await registry.character.service.get(summary.id);
        if (!loaded.ok) return base;
        const character = loaded.value;
        const sheet = registry.character.bindSheetProps({ character });
        const derived = sheet.derived;
        const resourceTotal = derived?.resourceCapacities.reduce((total, resource) => total + resource.capacity.value, 0) ?? 0;
        const resourceSpent = character.resources.reduce((total, resource) => total + resource.spent, 0);
        const displayDefinition = (type: "class" | "condition", id: string) => sheet.resolveName?.(type, id) ?? id.replace(/[-_]/g, " ");
        const supportedTargets: readonly CampaignAdjustmentTarget[] = ["armor-class", "initiative", "attack-roll", "ability-check"];
        const adjustments = character.manualAdjustments.flatMap((adjustment) => supportedTargets.includes(adjustment.target.kind as CampaignAdjustmentTarget) && adjustment.value.kind === "number" ? [{ id: adjustment.id, target: adjustment.target.kind as CampaignAdjustmentTarget, amount: adjustment.value.amount, reason: adjustment.reason }] : []);
        const portraitKey = `${character.id}:${character.portraitAssetId}:${character.portraitSha256 ?? ""}`;
        const loadedUrl = portraitUrlsRef.current.get(portraitKey);
        const portraitUrl = loadedUrl ?? (character.portraitAssetId && sheet.portrait ? await sheet.portrait.load(character.portraitAssetId, character.portraitSha256, { ...(character.campaignId ? { campaignId: String(character.campaignId) } : {}), ...(character.ownerUid ? { ownerUid: character.ownerUid } : {}) }).catch(() => undefined) : undefined);
        if (portraitUrl && !loadedUrl) {
          if (active) portraitUrlsRef.current.set(portraitKey, portraitUrl);
          else if (portraitUrl.startsWith("blob:")) URL.revokeObjectURL(portraitUrl);
        }
        return {
          ...base,
          ...(character.playerName ? { playerName: character.playerName } : {}),
          className: summary.classSummary.map((entry) => displayDefinition("class", entry.classId)).join(" / "),
          classDetail: summary.classSummary.map((entry) => `${displayDefinition("class", entry.classId)} ${entry.level}`).join(" / ") || undefined,
          classId: summary.classSummary[0]?.classId,
          ...(active && portraitUrl ? { portraitUrl } : {}),
          totalLevel: summary.totalLevel,
          hitPoints: activeHitPoints(character, derived?.hitPointsMax.value),
          ...(derived ? { armorClass: derived.armorClass.value, initiative: derived.initiative.value } : {}),
          conditions: character.conditions.map((condition) => conditionChipLabel(displayDefinition("condition", condition.definitionRef.entityId), condition)),
          conditionIds: character.conditions.map((condition) => String(condition.definitionRef.entityId)),
          ...exhaustionLevelField(character.conditions),
          adjustments,
          ...(character.alignment ? { alignment: character.alignment } : {}),
          concentration: Boolean(character.concentration),
          inspiration: character.inspiration,
          deathSaves: { successes: character.deathSaves.successes, failures: character.deathSaves.failures },
          pendingResolutions: character.pendingResolutions.length,
          ...(resourceTotal > 0 ? { resources: { available: Math.max(0, resourceTotal - resourceSpent), total: resourceTotal } } : {}),
        };
      }));
      if (active) setCharacters(summaries);
    });
    return () => { active = false; };
  }, [registry.character.bindSheetProps, registry.character.list, registry.character.service, syncHydration]);
  const Component = LazyCollaborationPanel;
  const session = registry.account.auth?.currentSession() ?? null;
  return <RuleLookupBoundary registry={registry}><Component
    membership={registry.membership}
    session={session}
    syncState={syncState}
    syncMessage={syncMessage}
    syncHydration={syncHydration}
    onRefreshSync={onRefreshSync}
    {...(view === "characters" && campaign?.value ? { historyPanel: <CampaignLogRoute registry={registry} campaignId={String(campaign.value.id)} /> } : {})}
    campaigns={campaigns.map((item) => ({ id: item.id, name: item.name }))}
    characters={characters}
    activeCampaignId={campaign?.value?.id}
    onSelectCampaign={(id) => { void registry.journey.service.select(id); }}
    activeCharacterId={registry.character.service.store.selectedId}
    view={view}
    onOpenSession={(id) => navigate(`/session/${id}`)}
    onOpenJourney={() => navigate("/journey")}
    onOpenParticipants={() => navigate("/journey/participants")}
    onOpenAccount={() => navigate("/account")}
    onCreateCharacter={() => navigate("/character/create")}
    onOpenCharacter={(characterId) => navigate(`/character/${characterId}`)}
    onDeleteCharacter={async (target) => {
      // Ficha de outro jogador vive na conta dele; o Firebase só aceita a exclusão pelo dono.
      if (target.ownerUid && session && target.ownerUid !== session.uid) return err(appError.validation("owner", "Esta ficha pertence a outro jogador; só ele pode excluí-la."));
      const loaded = await registry.character.service.get(target.id);
      if (!loaded.ok) return loaded;
      const deleted = await registry.character.service.deleteCharacter(target.id, loaded.value.revision);
      // Tira só a ficha excluída da lista em memória; reler tudo faria os cartões e retratos piscarem.
      if (deleted.ok) setCharacters((current) => current.filter((item) => item.id !== target.id));
      return deleted;
    }}
    onLinkCharacter={async (characterId, campaignId, expectedRevision) => {
      const loaded = await registry.character.service.get(characterId);
      if (!loaded.ok) return loaded;
      if (playerOnly) {
        const actorId = session?.uid ?? registry.membership?.localActor()?.accountId;
        const ownsCharacter = loaded.value.ownerUid ? String(loaded.value.ownerUid) === String(actorId) : characterId === registry.character.service.store.selectedId;
        if (!ownsCharacter) return err(appError.validation("owner", "Você só pode vincular a sua própria ficha."));
      }
      return registry.character.service.linkToCampaign(characterId, campaignId, expectedRevision);
    }}
    onUnlinkCharacter={(characterId, campaignId, expectedRevision) => registry.character.service.unlinkFromCampaign(characterId, campaignId, expectedRevision)}
    conditionOptions={conditionOptionsFor(pack)}
    onUpdateCharacter={async (characterId, openedRevision, submitted) => {
      const loaded = await registry.character.service.get(characterId);
      if (!loaded.ok) return loaded;
      const current = loaded.value;
      if (current.revision !== openedRevision && !submitted.opened) return err(appError.conflict(openedRevision, current.revision));
      const expectedRevision = current.revision;
      const currentHp = current.transformation?.formHp ?? current.hp;
      // O jogador continuou jogando enquanto a janela do mestre estava aberta: aplica só o que o mestre mudou.
      const values = current.revision === openedRevision || !submitted.opened ? submitted : rebaseSheetEdit(submitted.opened, submitted, {
        hp: currentHp.current,
        tempHp: currentHp.temp,
        conditionIds: current.conditions.map((condition) => String(condition.definitionRef.entityId)),
        alignment: current.alignment,
        ...exhaustionLevelField(current.conditions),
        adjustments: current.manualAdjustments.flatMap((adjustment) => ["armor-class", "initiative", "attack-roll", "ability-check"].includes(adjustment.target.kind) && adjustment.value.kind === "number" ? [{ id: adjustment.id, target: adjustment.target.kind as CampaignAdjustmentTarget, amount: adjustment.value.amount, reason: adjustment.reason }] : []),
      });
      if (!Number.isInteger(values.hp) || values.hp < 0) return err(appError.validation("hp", "Pontos de vida devem ser um número inteiro, zero ou mais."));
      if (!Number.isInteger(values.tempHp) || values.tempHp < 0) return err(appError.validation("tempHp", "PV temporários devem ser um número inteiro positivo."));
      if (values.alignment !== undefined && !isAlignment(values.alignment)) return err(appError.validation("alignment", "Tendência inválida."));
      if (values.exhaustionLevel !== undefined && !isValidExhaustionLevel(values.exhaustionLevel)) return err(appError.validation("exhaustionLevel", `Nível de exaustão deve ser de 1 a ${EXHAUSTION_MAX_LEVEL}.`));
      if (values.adjustments.some((adjustment) => !["armor-class", "initiative", "attack-roll", "ability-check"].includes(adjustment.target) || !Number.isInteger(adjustment.amount) || adjustment.amount === 0 || Math.abs(adjustment.amount) > 20 || !adjustment.reason.trim())) return err(appError.validation("adjustments", "Confira o destino, o valor e o motivo de cada ajuste."));
      const conditionOptions = conditionOptionsFor(pack);
      const nextConditions = applyMasterConditions(current.conditions, values, (id) => conditionOptions.find((entry) => String(entry.ref.entityId) === id)?.ref, () => asUuid(crypto.randomUUID()));
      // O máximo vale para as condições que serão salvas (exaustão reduz o máximo na mesma gravação).
      const nextCharacter = { ...current, conditions: nextConditions };
      const maximumHp = activeHitPoints(nextCharacter, registry.character.bindSheetProps({ character: nextCharacter }).derived?.hitPointsMax.value).maximum;
      // PV acima do máximo novo cai até o máximo (regra usual: PV atual não passa do máximo); não é erro.
      const clampedHp = maximumHp === undefined ? values.hp : Math.min(values.hp, maximumHp);
      const managedIds = new Set(values.adjustments.map((adjustment) => String(adjustment.id)));
      const retained = current.manualAdjustments.filter((adjustment) => (!(["armor-class", "initiative", "attack-roll", "ability-check"].includes(adjustment.target.kind) && adjustment.value.kind === "number")) && !managedIds.has(String(adjustment.id)));
      const manualAdjustments: ManualAdjustment[] = [...retained, ...values.adjustments.map((adjustment) => {
        const previous = current.manualAdjustments.find((entry) => entry.id === adjustment.id);
        return { id: adjustment.id, target: { kind: adjustment.target }, value: { kind: "number" as const, amount: adjustment.amount }, reason: adjustment.reason.trim(), createdAt: previous?.createdAt ?? asIsoTimestamp(new Date().toISOString()), ...(previous?.sourceRef ? { sourceRef: previous.sourceRef } : {}) };
      })];
      const saved = await registry.character.service.saveSheetState(characterId, expectedRevision, {
        hp: { current: clampedHp, temp: values.tempHp },
        conditions: [...nextConditions],
        manualAdjustments,
        // Tendência só vai junto quando muda, para não reescrever a ficha à toa.
        ...(values.alignment !== current.alignment ? { alignment: values.alignment } : {}),
      });
      if (!saved.ok) return saved;
      const persisted = await registry.character.service.get(characterId);
      if (!persisted.ok) return persisted;
      const character = persisted.value;
      const sheet = registry.character.bindSheetProps({ character });
      const derived = sheet.derived;
      const displayCondition = (id: string) => sheet.resolveName?.("condition", id) ?? id.replace(/[-_]/g, " ");
      const supportedTargets: readonly CampaignAdjustmentTarget[] = ["armor-class", "initiative", "attack-roll", "ability-check"];
      const adjustments = character.manualAdjustments.flatMap((adjustment) => supportedTargets.includes(adjustment.target.kind as CampaignAdjustmentTarget) && adjustment.value.kind === "number" ? [{ id: adjustment.id, target: adjustment.target.kind as CampaignAdjustmentTarget, amount: adjustment.value.amount, reason: adjustment.reason }] : []);
      return ok({
        revision: character.revision,
        hitPoints: activeHitPoints(character, derived?.hitPointsMax.value),
        armorClass: derived?.armorClass.value,
        initiative: derived?.initiative.value,
        conditionIds: character.conditions.map((condition) => String(condition.definitionRef.entityId)),
        conditions: character.conditions.map((condition) => conditionChipLabel(displayCondition(condition.definitionRef.entityId), condition)),
        ...exhaustionLevelField(character.conditions),
        adjustments,
        ...(character.alignment ? { alignment: character.alignment } : {}),
      });
    }}
  /></RuleLookupBoundary>;
}

/** Rótulo do chip no Elenco: exaustão mostra o nível (ex.: "Exaustão 3/6"). */
function conditionChipLabel(name: string, condition: ConditionInstance): string {
  return isExhaustion(condition) ? `${name} ${exhaustionLevelOf(condition)}/${EXHAUSTION_MAX_LEVEL}` : name;
}

type JourneyRole = "master" | "player";

interface JourneyData {
  readonly players: readonly JourneyPlayer[];
  readonly creatures: readonly CreatureRecord[];
  readonly proposals: readonly CreatureProposal[];
  readonly proposalError?: string;
  readonly sightings: readonly CreatureSighting[];
  readonly guesses: readonly CreatureGuess[];
  readonly journal: readonly JournalEntry[];
  readonly maps: number;
  readonly sessions?: number;
  readonly loaded: boolean;
}

const EMPTY_JOURNEY: JourneyData = { players: [], creatures: [], proposals: [], sightings: [], guesses: [], journal: [], maps: 0, loaded: false };

/** Mapas que a conta pode ver: tudo para o mestre, só o liberado para o jogador. */
function visibleMaps(maps: readonly MapRecord[], role: JourneyRole, viewerId?: string): readonly MapRecord[] {
  if (role === "master") return maps;
  return maps.filter((map) => (map.visibleTo ?? []).some((audience) => audience === "*" || audience === viewerId));
}

function JourneyRoute({ registry, campaign, campaignRole, isAccountMaster, match, navigate, pack, syncState, syncMessage, syncHydration, onRefreshSync }: { readonly registry: FeatureRegistry; readonly campaign: AppRouterProps["campaign"]; readonly campaignRole?: JourneyRole; readonly isAccountMaster: boolean; readonly match: RouteMatch; readonly navigate: (to: string) => void; readonly pack?: RulePack; readonly syncState?: AccountSyncState; readonly syncMessage?: string; readonly syncHydration?: object; readonly onRefreshSync?: () => Promise<void> }) {
  const activeCampaign = campaign?.value ?? undefined;
  const campaignId = activeCampaign?.id;
  // Sem vínculo remoto a campanha é deste aparelho e quem a usa é o mestre.
  const role: JourneyRole = campaignRole === "player" ? "player" : "master";
  const master = role === "master";
  const session = registry.account.auth?.currentSession() ?? null;
  const viewerId = session ? asAccountId(session.uid) : registry.membership?.localActor()?.accountId;
  const creaturesService = registry.journey.creatures;
  const reveals = useRevealNoticesContext();
  const activityFocus = useActivityFocus();
  const castFavorites = useCastFavorites(viewerId ? String(viewerId) : undefined, campaignId ? String(campaignId) : undefined);
  // Marcadores do Elenco: relidos a cada chegada da nuvem (syncHydration) e depois das próprias mudanças (version).
  const markersService = registry.journey.markers;
  // Declarado antes do efeito abaixo: ele usa `version` nas dependências (usar antes de declarar quebra a tela).
  const [version, setVersion] = useState(0);
  const [markerList, setMarkerList] = useState<{ readonly items: readonly CreatureMarker[]; readonly loaded: boolean }>({ items: [], loaded: false });
  useEffect(() => {
    if (!campaignId || !markersService) { setMarkerList({ items: [], loaded: true }); return undefined; }
    let active = true;
    void markersService.list(campaignId).then((result) => {
      if (!active) return;
      setMarkerList({ items: result.ok ? result.value : [], loaded: true });
      // Marcador de jogador criado como "só eu" (opção que saiu): vira "mestre vê", para o mestre enxergar.
      const leftovers = result.ok && !master && viewerId ? result.value.filter((item) => item.accountId === viewerId && item.scope === "self") : [];
      if (leftovers.length === 0) return;
      void Promise.all(leftovers.map((item) => markersService.update({ id: item.id, accountId: viewerId!, isMaster: false, content: { name: item.name, color: item.color, scope: "master" } }))).then(() => setVersion((value) => value + 1));
    });
    return () => { active = false; };
  }, [campaignId, markersService, syncHydration, version]);
  // Aba Itens: só o mestre lê as sugestões dos jogadores; para o jogador nada é carregado.
  const itemsBoard = useCampaignItemsBoardData(registry, campaignId, viewerId, master && Boolean(registry.journey.items), syncHydration);
  const publishedCreatureCatalog = registry.creatures?.wildShape.listCatalog({});
  // Catálogo ampliado para escolher a criatura-base no Elenco (só o mestre usa; o índice fica num Worker).
  const wildShapeService = registry.creatures?.wildShape;
  const expandedCatalog = useMemo(() => {
    if (!wildShapeService || !master) return undefined;
    const listed = wildShapeService.listCatalog({});
    return createExpandedCreatureCatalogClient({ existing: listed.ok ? listed.value : [] });
  }, [wildShapeService, master]);
  const [campaigns, setCampaigns] = useState<readonly Campaign[]>(activeCampaign ? [activeCampaign] : []);
  const [availableCharacters, setAvailableCharacters] = useState<readonly CharacterSummary[]>([]);
  const [data, setData] = useState<JourneyData>(EMPTY_JOURNEY);
  const [journalAuthor, setJournalAuthor] = useState<string>();
  // Aviso do mestre sobre o diário de um jogador: abre o diário filtrado por ele.
  const focusedActivity = activityFocus.focused;
  useEffect(() => {
    if (!master || focusedActivity?.kind !== "journal") return;
    setJournalAuthor(focusedActivity.actorId);
    activityFocus.clearFocus();
  }, [activityFocus.clearFocus, focusedActivity, master]);
  const suggestionCatalog = new globalThis.Map<string, CreatureStatBlock>();
  if (publishedCreatureCatalog?.ok) for (const block of publishedCreatureCatalog.value) suggestionCatalog.set(String(block.id), block);
  if (master) {
    for (const creature of data.creatures) if (creature.statBlock) suggestionCatalog.set(String(creature.statBlock.id), creature.statBlock);
  } else {
    for (const sighting of data.sightings) if (sighting.revealed.statBlock) suggestionCatalog.set(String(sighting.revealed.statBlock.id), sighting.revealed.statBlock);
  }
  const onSuggestCreatureStatBlock = (role: "master" | "player-beast") => (input: Omit<CreatureStatBlockSuggestionInput, "catalog">) => {
    if (!publishedCreatureCatalog) return err(appError.validation("creatureCatalog", "O catálogo de criaturas não está disponível."));
    if (!publishedCreatureCatalog.ok) return publishedCreatureCatalog;
    return suggestCreatureStatBlock({ ...input, role, catalog: suggestionCatalog.values() });
  };
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    let active = true;
    void listAccountCampaigns(registry).then((listed) => { if (active && listed) setCampaigns(listed.map((entry) => entry.campaign)); });
    return () => { active = false; };
  }, [registry, campaignId, syncHydration]);
  useEffect(() => {
    let active = true;
    // Inclui as fichas de elenco: é no Elenco que elas são vinculadas e geridas.
    const listAll = registry.character.listAll ?? registry.character.list;
    if (listAll) void listAll().then((result) => { if (active && result.ok) setAvailableCharacters(result.value); });
    return () => { active = false; };
  }, [registry.character.list, registry.character.listAll, syncHydration, version]);

  useEffect(() => {
    if (!campaignId) { setData(EMPTY_JOURNEY); return; }
    let active = true;
    void (async () => {
      const [memberships, characters, creatures, sightings, guesses, proposals, journal, maps, sessions] = await Promise.all([
        master && registry.membership && viewerId ? registry.membership.listMemberships({ actorId: viewerId, campaignId }) : undefined,
        registry.character.list?.(),
        master ? creaturesService?.listCreatures(campaignId) : undefined,
        master ? undefined : creaturesService?.listSightings(campaignId, viewerId),
        creaturesService?.listGuesses(campaignId, master ? undefined : viewerId),
        creaturesService && viewerId ? creaturesService.listProposals(campaignId, { accountId: viewerId, scope: master ? "all" : "own" }) : undefined,
        registry.journey.listJournalEntries?.(campaignId),
        registry.journey.service.listMaps(campaignId),
        master ? registry.session?.list(campaignId) : undefined,
      ]);
      if (!active) return;
      const campaignCharacters = characters?.ok ? characters.value.filter((item) => item.campaignId === campaignId) : [];
      const players: JourneyPlayer[] = (memberships?.ok ? memberships.value : [])
        .filter((item) => item.role === "player" && item.status === "active")
        .map((item) => {
          const own = campaignCharacters.filter((character) => character.ownerUid === item.accountId);
          const classes = own[0]?.classSummary.map((entry) => registry.character.bindSheetProps({}).resolveName?.("class", String(entry.classId)) ?? String(entry.classId)).join(" / ");
          return { accountId: item.accountId, name: own.map((character) => character.name).join(" / ") || `Jogador ${String(item.accountId).slice(0, 6)}`, ...(classes ? { detail: classes } : {}) };
        });
      const entries = journal?.ok ? journal.value : [];
      setData({
        players,
        creatures: creatures?.ok ? creatures.value : [],
        proposals: proposals?.ok ? proposals.value : [],
        ...(proposals && !proposals.ok ? { proposalError: proposals.error.message } : {}),
        sightings: sightings?.ok ? sightings.value : [],
        guesses: guesses?.ok ? guesses.value : [],
        // Jogador só lê o próprio diário, mesmo que algo antigo tenha ficado neste aparelho.
        journal: master ? entries : entries.filter((entry) => entry.authorId === viewerId),
        maps: maps.ok ? visibleMaps(maps.value, role, viewerId).length : 0,
        ...(sessions?.ok ? { sessions: sessions.value.length } : {}),
        loaded: true,
      });
    })();
    return () => { active = false; };
  }, [campaignId, creaturesService, master, registry.character, registry.journey, registry.membership, registry.session, role, syncHydration, version, viewerId]);

  // Registros antigos ficavam dentro do documento da campanha, legível por todos os membros.
  // O mestre os move para a coleção privada de criaturas e limpa a campanha.
  const legacyNpcs = activeCampaign?.npcs ?? [];
  useEffect(() => {
    if (!master || !campaignId || !creaturesService || legacyNpcs.length === 0) return;
    let active = true;
    void creaturesService.importLegacyNpcs(campaignId, legacyNpcs).then((result) => {
      if (!active || !result.ok) return;
      const cleared = registry.journey.service.update((current) => ({ ...current, npcs: [] }), true);
      if (cleared.ok) void registry.journey.service.save().then(() => reload());
    });
    return () => { active = false; };
  }, [campaignId, creaturesService, legacyNpcs.length, master, registry.journey.service, reload]);

  const Journey = LazyJourneyCampaign;
  const MapWorkspace = LazyMapWorkspace;
  const Creatures = LazyCreatureBoard;
  const PlayerCreatures = LazyPlayerCreatureBoard;
  const campaignProps = registry.journey.bindCampaignProps({
    campaign: activeCampaign,
    campaigns: campaigns.map((item) => ({ id: String(item.id), name: item.name, description: item.description })),
    activeCampaignId: campaignId ? String(campaignId) : undefined,
    activeCampaignName: activeCampaign?.name,
    status: campaignStatus(campaign?.status),
    error: campaign?.errorMessage,
  });
  // Imagens do elenco usam a mesma pipeline dos retratos: cópia local e cópia da campanha que os jogadores leem.
  const creatureImageStore = useMemo<import("@features/journey/creatures").CreatureImageStore | undefined>(() => {
    const portrait = registry.character.bindSheetProps({}).portrait;
    if (!portrait) return undefined;
    return { load: (assetId, sha256, context) => portrait.load(assetId as Uuid, sha256, context), ...(portrait.upload ? { upload: portrait.upload } : {}) };
  }, [registry.character]);
  const sheetTools = master ? {
    availableCharacters: availableCharacters.filter((item) => !item.campaignId || item.campaignId === campaignId).map((item) => ({ id: item.id, name: item.name, detail: [item.classSummary.map((entry) => registry.character.bindSheetProps({}).resolveName?.("class", String(entry.classId)) ?? String(entry.classId)).join("/"), item.totalLevel ? `nível ${item.totalLevel}` : ""].filter(Boolean).join(" ") || undefined })),
    onCreateSheet: () => navigate("/character/create"),
    onOpenSheet: (id: Uuid) => navigate(`/character/${id}`),
    raceOptions: pack ? [...pack.races.values()].map(({ id, name }) => ({ id, name })) : [],
    classOptions: pack ? [...pack.classes.values()].map(({ id, name }) => ({ id, name })) : [],
    onGenerateSheet: pack ? async (input: { readonly name: string; readonly raceId: EntityId; readonly classId?: EntityId }) => {
      const generated = generateNpcCharacter({ rulePack: pack, equipmentBundles, selectorOptions: RACE_CHOICE_ALLOWED_OPTIONS }, input);
      if (!generated.ok) return generated;
      const saved = await registry.character.service.saveCharacter(generated.value, generated.value.revision);
      return saved.ok ? ok(generated.value.id) : saved;
    } : undefined,
  } : {};
  // Toda ficha ligada a uma criatura é "de elenco": só aparece no Elenco, nunca nas listas gerais.
  const setCastSheet = async (sheetId: Uuid | undefined, cast: boolean) => {
    if (!sheetId) return;
    const loaded = await registry.character.service.get(sheetId);
    if (!loaded.ok || Boolean(loaded.value.castSheet) === cast) return;
    const { castSheet: _previous, ...rest } = loaded.value;
    await registry.character.service.saveCharacter(cast ? { ...rest, castSheet: true } : rest, loaded.value.revision);
  };
  const deleteSheet = async (sheetId: Uuid | undefined) => {
    if (!sheetId) return ok(undefined);
    const loaded = await registry.character.service.get(sheetId);
    // Ficha que já não existe: nada a apagar, o vínculo é que precisa sair.
    if (!loaded.ok) return ok(undefined);
    return registry.character.service.deleteCharacter(sheetId, loaded.value.revision);
  };
  const creatureActions = campaignId && creaturesService ? {
    onCreate: async (content: import("@domain/campaign/creatures").CreatureContent) => {
      const created = await creaturesService.create(campaignId, content);
      if (created.ok) { await setCastSheet(created.value.characterRef, true); reload(); }
      return created;
    },
    onSave: async (creature: CreatureRecord) => {
      const previous = data.creatures.find((item) => item.id === creature.id)?.characterRef;
      const saved = await creaturesService.save(creature);
      if (saved.ok) {
        await setCastSheet(saved.value.characterRef, true);
        // A ficha que saiu do vínculo volta a ser uma ficha comum, em vez de ficar escondida de todos.
        if (previous && previous !== saved.value.characterRef) await setCastSheet(previous, false);
        reload();
      }
      return saved;
    },
    onDelete: async (creature: CreatureRecord) => {
      const removed = await creaturesService.delete(creature);
      if (removed.ok) { await deleteSheet(creature.characterRef); reload(); }
      return removed;
    },
    onDeleteSheet: async (creature: CreatureRecord) => {
      const deleted = await deleteSheet(creature.characterRef);
      if (!deleted.ok) return deleted;
      const { characterRef: _gone, ...withoutSheet } = creature;
      const saved = await creaturesService.save(withoutSheet as CreatureRecord);
      reload();
      return saved;
    },
  } : undefined;
  const mutate = <T,>(result: Promise<import("@domain/contracts/errors").Result<T, import("@domain/contracts/errors").AppError>>) => result.then((value) => { if (value.ok) reload(); return value; });
  const onReviewProposal = master && campaignId && creaturesService && viewerId ? async (proposalId: CreatureProposal["id"], decision: "approve" | "reject", reviewNote?: string, reviewedStatBlock?: import("@domain/creatures").CreatureStatBlock) => {
    const proposal = data.proposals.find((item) => item.id === proposalId);
    if (!proposal) return err(appError.validation("proposalId", "Atualize a lista antes de revisar esta sugestão."));
    return mutate(creaturesService.reviewProposal({
      campaignId, proposalId, expectedRevision: proposal.revision, reviewedBy: viewerId, reviewerRole: "owner", decision,
      ...(reviewNote === undefined ? {} : { reviewNote }),
      ...(reviewedStatBlock === undefined ? {} : { reviewedStatBlock }),
    }));
  } : undefined;
  const onSubmitProposal = !master && campaignId && creaturesService && viewerId ? (
    statBlock: import("@domain/creatures").CreatureStatBlock,
    suggestionReasons: readonly string[],
  ) => mutate(creaturesService.submitProposal({ campaignId, proposedBy: viewerId, statBlock, suggestionReasons }))
    : undefined;
  /**
   * Marcadores do mestre ficam copiados na criatura (nome e cor) para a projeção do jogador: o olho de
   * "Marcadores" no "Quem descobre o quê" revela essa cópia. Relê do disco para não gravar sobre revisão velha.
   */
  const syncCreatureMarkers = async (creatureIds: readonly string[]) => {
    if (!master || !campaignId || !markersService || !creaturesService || !viewerId || creatureIds.length === 0) return;
    const [markers, creatures] = await Promise.all([markersService.list(campaignId), creaturesService.listCreatures(campaignId)]);
    if (!markers.ok || !creatures.ok) return;
    const mine = markers.value.filter((item) => item.accountId === viewerId).sort((left, right) => left.name.localeCompare(right.name, "pt-BR"));
    for (const id of new Set(creatureIds)) {
      const creature = creatures.value.find((item) => item.id === id);
      if (!creature) continue;
      const tags = mine.filter((item) => item.creatureIds.includes(creature.id)).map(({ id: tagId, name, color }) => ({ id: tagId, name, color }));
      if (JSON.stringify(tags) === JSON.stringify(creature.markers ?? [])) continue;
      await creaturesService.save({ ...creature, markers: tags });
    }
  };
  const castMarkers: CastMarkers | undefined = campaignId && markersService && viewerId ? {
    markers: markerList.items,
    loading: !markerList.loaded,
    accountId: viewerId,
    isMaster: master,
    campaignId,
    playerNames: new Map(data.players.map((player) => [String(player.accountId), player.name])),
    onCreate: (content) => mutate(markersService.create({ campaignId, accountId: viewerId, isMaster: master, content })),
    onUpdate: (id, content) => mutate(markersService.update({ id, accountId: viewerId, isMaster: master, content }).then(async (result) => {
      if (result.ok) await syncCreatureMarkers(result.value.creatureIds);
      return result;
    })),
    onRemove: (id) => {
      const before = markerList.items.find((item) => item.id === id)?.creatureIds ?? [];
      return mutate(markersService.remove({ id, accountId: viewerId }).then(async (result) => {
        if (result.ok) await syncCreatureMarkers(before);
        return result;
      }));
    },
    onToggleCreature: (id, creatureId) => mutate(markersService.toggleCreature({ id, accountId: viewerId, creatureId }).then(async (result) => {
      if (result.ok) await syncCreatureMarkers([creatureId]);
      return result;
    })),
  } : undefined;
  const creaturesPanel = !campaignId || !creaturesService ? undefined : master
    ? <Creatures {...sheetTools} markers={castMarkers} favorites={castFavorites.favorites} onToggleFavorite={castFavorites.toggle} onFavoriteNote={castFavorites.setNote} focusId={focusedActivity?.kind === "guess" ? focusedActivity.subjectId : undefined} onFocusHandled={activityFocus.clearFocus} imageStore={creatureImageStore} campaignId={campaignId ? String(campaignId) : undefined} viewerId={viewerId ? String(viewerId) : undefined} creatures={data.creatures} guesses={data.guesses} players={data.players} loading={!data.loaded} proposals={data.proposals} proposalLoading={!data.loaded} proposalError={data.proposalError} onReviewProposal={onReviewProposal} onSuggestStatBlock={onSuggestCreatureStatBlock("master")} bookCreatures={publishedCreatureCatalog?.ok ? publishedCreatureCatalog.value : undefined} expandedCatalog={expandedCatalog} {...creatureActions} />
    : !campaignId || !creaturesService ? undefined
      : <PlayerCreatures markers={castMarkers} favorites={castFavorites.favorites} notes={castFavorites.notes} onToggleFavorite={castFavorites.toggle} onFavoriteNote={castFavorites.setNote} notices={reveals.notices} focus={reveals.focused} onFocusHandled={reveals.clearFocus} onSeen={reveals.dismiss} imageStore={creatureImageStore} campaignId={campaignId ? String(campaignId) : undefined} sightings={data.sightings} guesses={data.guesses} loading={!data.loaded} proposals={data.proposals} proposalLoading={!data.loaded} proposalError={data.proposalError} onSubmitProposal={onSubmitProposal} onSuggestStatBlock={onSuggestCreatureStatBlock("player-beast")} onSaveGuess={viewerId ? (creatureId, guess) => mutate(creaturesService.saveGuess({ campaignId, creatureId, accountId: viewerId, ...guess })) : undefined} />;

  const publication = registry.journey.mapPublication;
  const journeyService = registry.journey.service;
  // Identidade estável: o painel relê os mapas quando estas funções mudam, e a Jornada re-renderiza a todo momento.
  const listMaps = useCallback(async (id: Uuid) => { const result = await journeyService.listMaps(id); return result.ok ? ok(visibleMaps(result.value, role, viewerId)) : result; }, [journeyService, role, viewerId]);
  const loadMapImage = useMemo(() => publication ? (map: MapRecord) => publication.loadImage(map) : undefined, [publication]);
  const mapPanel = <MapWorkspace campaignId={campaignId} canManage={master}
    listMaps={listMaps}
    refreshKey={syncHydration}
    getAsset={registry.journey.getLocalAsset}
    loadImage={loadMapImage}
    importMap={master ? (input) => registry.journey.service.importMapAsset(input) : undefined}
    addPin={master ? (input) => registry.journey.service.createMapPin(input) : undefined}
    updatePin={master ? (mapId, pin, revision) => registry.journey.service.updateMapPin(mapId, pin, revision) : undefined}
    removePin={master ? (mapId, pinId, revision) => registry.journey.service.removeMapPin(mapId, pinId, revision) : undefined}
    saveMap={master ? (map, revision) => registry.journey.service.saveMap(map, revision) : undefined}
    deleteMap={master ? (id, revision) => registry.journey.service.deleteMap(id, revision) : undefined}
    publication={master && publication ? { canPublish: publication.canPublish(), publish: (map) => publication.publish(map), share: (map, audience) => publication.share(map, audience) } : undefined}
    players={data.players} />;
  const authors = master && viewerId ? [{ id: String(viewerId), name: "Mestre" }, ...data.players.map((player) => ({ id: String(player.accountId), name: player.name }))] : undefined;
    const creatureCounts = { npc: 0, enemy: 0, animal: 0, unknown: 0 };
  for (const creature of data.creatures) creatureCounts[creature.kind] += 1;
  const objectives = activeCampaign?.objectives.length ?? 0;
  const activeQuests = activeCampaign?.quests.filter((quest) => quest.status === "active").length ?? 0;
  const metrics = master
    ? [{ label: "Missões em andamento", value: activeQuests }, { label: "NPCs", value: creatureCounts.npc }, { label: "Ameaças", value: creatureCounts.enemy }, { label: "Animais e desconhecidos", value: creatureCounts.animal + creatureCounts.unknown }]
    : [{ label: "Objetivos", value: objectives }, { label: "Missões em andamento", value: activeQuests }, { label: "Encontros", value: data.sightings.length }, { label: "Meus palpites", value: data.guesses.length }];
  const playerJourneys = master ? data.players.map((player) => ({
    accountId: String(player.accountId),
    name: player.name,
    ...(player.detail ? { detail: player.detail } : {}),
    journalEntries: data.journal.filter((entry) => entry.authorId === player.accountId).length,
    creaturesKnown: data.creatures.filter((creature) => creature.reveals.some((reveal) => reveal.accountId === player.accountId)).length,
    guesses: data.guesses.filter((guess) => guess.accountId === player.accountId).length,
  })) : undefined;

  // Backup da campanha em JSON (baixar tudo / criar campanha nova a partir de um arquivo), reaproveitando o serviço de dados.
  const dataManagement = registry.dataManagement;
  const inspectedBackup = useRef<import("@domain/contracts/backup").BackupEnvelope | undefined>(undefined);
  const campaignBackup = useMemo<import("@features/journey/campaign").CampaignBackupPort | undefined>(() => dataManagement ? {
    exportCampaign: async (id) => {
      const exported = await dataManagement.service.exportCampaign(asUuid(id));
      if (!exported.ok) return { ok: false, message: exported.error.message };
      downloadBackup(exported.value);
      return { ok: true, value: undefined };
    },
    inspect: async (json) => {
      inspectedBackup.current = undefined;
      const parsed = parseBackupJson(json);
      if (!parsed.ok) return { ok: false, message: parsed.error.message };
      if (parsed.value.kind !== "campaign") return { ok: false, message: "Este arquivo é de um personagem. Escolha o arquivo de uma campanha." };
      const preview = await dataManagement.previewImport(parsed.value);
      if (!preview.ok) return { ok: false, message: preview.error.message };
      const blocking = preview.value.conflicts.find((conflict) => conflict.kind === "missing-ruleset" || conflict.kind === "broken-reference");
      if (blocking) return { ok: false, message: blocking.kind === "missing-ruleset" ? "Este arquivo usa um conjunto de regras que não está neste app." : "O arquivo está incompleto: faltam registros que a campanha usa." };
      inspectedBackup.current = parsed.value;
      return { ok: true, value: { name: preview.value.rootName, counts: preview.value.counts, warnings: preview.value.warnings } };
    },
    importInspected: async () => {
      const envelope = inspectedBackup.current;
      if (!envelope) return { ok: false, message: "Escolha o arquivo da campanha primeiro." };
      const imported = await dataManagement.service.import(envelope, "copy");
      if (!imported.ok) return { ok: false, message: imported.error.message };
      inspectedBackup.current = undefined;
      return { ok: true, value: { campaignId: String(imported.value.rootId) } };
    },
  } : undefined, [dataManagement]);
  const content = <Journey {...campaignProps} role={role} backup={master ? campaignBackup : undefined}
    activityStats={{ maps: data.maps, journalEntries: data.journal.filter((entry) => master ? (entry.authorId ?? viewerId) === viewerId : true).length, ...(data.sessions === undefined ? {} : { sessions: data.sessions }), creatures: master ? data.creatures.length : data.sightings.length }}
    metrics={campaignId ? metrics : undefined}
    playerJourneys={playerJourneys}
    onOpenPlayerJourney={(accountId) => { setJournalAuthor(accountId); navigate("/journey/journal"); }}
    requestedTabId={match.params.id} onTabChange={(id) => { if (id !== "journal") setJournalAuthor(undefined); navigate(id === "overview" ? "/journey" : `/journey/${id}`); }}
    mapPanel={mapPanel}
    journalPanel={<JournalRoute registry={registry} campaign={campaign} viewerId={viewerId ? String(viewerId) : undefined} role={role} authors={authors} authorFilter={journalAuthor} refreshKey={syncHydration} onSaved={reload} />}
    creaturesPanel={creaturesPanel}
    creaturesPending={master ? 0 : reveals.notices.length}
    sessionsPanel={campaignId ? <SessionRoute registry={registry} match={matchRoute(`/session/${campaignId}`)} campaign={campaign} canManage={master} syncState={syncState} syncMessage={syncMessage} syncHydration={syncHydration} onRefreshSync={onRefreshSync} /> : undefined}
    participantsPanel={master || campaignRole === "player" ? <CollaborationRoute registry={registry} campaign={campaign} navigate={navigate} view="participants" playerOnly={campaignRole === "player"} syncState={syncState} syncMessage={syncMessage} syncHydration={syncHydration} onRefreshSync={onRefreshSync} /> : undefined}
    {...(master && campaignId && viewerId && registry.journey.items ? {
      itemsPending: itemsBoard.pendingCount,
      itemsPanel: <CampaignItemsBoardRoute registry={registry} campaignId={campaignId} viewerId={viewerId} data={itemsBoard} authorName={(accountId) => {
        const owner = data.players.find((entry) => String(entry.accountId) === accountId);
        return owner ? `${owner.name}${owner.detail ? ` (${owner.detail})` : ""}` : `Jogador sem ficha na mesa (${accountId.slice(-6)})`;
      }} />,
    } : {})} />;
  return registry.journey.pendingDependencies.length ? <div><InlineStatus tone="warning">{registry.journey.pendingDependencies.join(" ")}</InlineStatus>{content}</div> : content;
}

function SessionRoute({ registry, match, campaign, canManage = false, syncState, syncMessage, syncHydration, onRefreshSync }: { readonly registry: FeatureRegistry; readonly match: RouteMatch; readonly campaign: AppRouterProps["campaign"]; readonly canManage?: boolean; readonly syncState?: AccountSyncState; readonly syncMessage?: string; readonly syncHydration?: object; readonly onRefreshSync?: () => Promise<void> }) {
  const campaignId = match.params.campaignId;
  const session = registry.account.auth?.currentSession() ?? null;
  const activeCampaignId = campaignId && isUuid(campaignId) ? asUuid(campaignId) : undefined;
  // `canManage` vem do papel na campanha ATIVA. Abrir a mesa de outra campanha (Conta → "Abrir mesa") precisa do
  // papel nessa campanha, senão o mestre cai em modo leitura e não consegue editar as notas.
  const membership = registry.membership;
  const viewerAccountId = session ? asAccountId(session.uid) : membership?.localActor()?.accountId;
  const isActiveCampaign = Boolean(activeCampaignId) && campaign?.value?.id === activeCampaignId;
  const [ownRole, setOwnRole] = useState<{ readonly campaignId: string; readonly role?: "master" | "player" }>();
  useEffect(() => {
    if (isActiveCampaign || !membership || !viewerAccountId || !activeCampaignId) return undefined;
    let current = true;
    void membership.listMemberships({ actorId: viewerAccountId, campaignId: activeCampaignId }).then((result) => {
      if (!current) return;
      const mine = result.ok ? result.value.find((item) => item.accountId === viewerAccountId && item.status === "active") : undefined;
      setOwnRole((previous) => previous?.campaignId === String(activeCampaignId) && previous.role === mine?.role ? previous : { campaignId: String(activeCampaignId), role: mine?.role });
    }).catch(() => undefined);
    return () => { current = false; };
  }, [isActiveCampaign, membership, viewerAccountId, activeCampaignId, syncHydration]);
  const canManageHere = isActiveCampaign ? canManage : ownRole?.campaignId === String(activeCampaignId) && ownRole.role === "master";
  const [characters, setCharacters] = useState<readonly import("@features/session").SessionCharacterOption[]>([]);
  useEffect(() => {
    let active = true;
    if (!activeCampaignId || !registry.character.list) {
      setCharacters([]);
      return () => { active = false; };
    }
    void registry.character.list().then(async (result) => {
      if (!active || !result.ok) return;
      const fallbackPlayerId = session ? asAccountId(session.uid) : registry.session?.localActor()?.accountId;
      if (!fallbackPlayerId) { setCharacters([]); return; }
      const campaignCharacters = result.value.filter((character) => character.campaignId === activeCampaignId);
      const options = await Promise.all(campaignCharacters.map(async (summary) => {
        const loaded = await registry.character.service.get(summary.id);
        const playerId = summary.ownerUid ? asAccountId(String(summary.ownerUid)) : fallbackPlayerId;
        if (!loaded.ok) return { id: summary.id, name: summary.name, playerId };
        const derived = registry.character.bindSheetProps({ character: loaded.value }).derived;
        const pool = activeHitPoints(loaded.value, derived?.hitPointsMax.value);
        return { id: summary.id, name: summary.name, playerId, initiative: derived?.initiative.value, hitPoints: { current: pool.current, maximum: pool.maximum } };
      }));
      if (active) setCharacters(options);
    });
    return () => { active = false; };
  }, [activeCampaignId, registry.character.list, registry.character.service, registry.character.bindSheetProps, registry.session, session?.uid, syncHydration]);
  const Component = LazySessionPanel;
  const [creatures, setCreatures] = useState<readonly CreatureRecord[]>([]);
  useEffect(() => {
    let active = true;
    if (!activeCampaignId || !registry.journey.creatures) { setCreatures([]); return () => { active = false; }; }
    void registry.journey.creatures.listCreatures(activeCampaignId).then((result) => { if (active && result.ok) setCreatures(result.value); });
    return () => { active = false; };
  }, [activeCampaignId, registry.journey.creatures, syncHydration]);
  // O jogador só conhece as criaturas que o mestre revelou a ele (avistamentos); a lista completa é do mestre.
  const creaturesService = registry.journey.creatures;
  const [sightings, setSightings] = useState<readonly CreatureSighting[]>([]);
  const [guesses, setGuesses] = useState<readonly CreatureGuess[]>([]);
  useEffect(() => {
    let active = true;
    if (canManageHere || !activeCampaignId || !viewerAccountId || !creaturesService) { setSightings([]); setGuesses([]); return () => { active = false; }; }
    void creaturesService.listSightings(activeCampaignId, viewerAccountId).then((result) => { if (active) setSightings(result.ok ? result.value : []); });
    void creaturesService.listGuesses(activeCampaignId, viewerAccountId).then((result) => { if (active) setGuesses(result.ok ? result.value : []); });
    return () => { active = false; };
  }, [canManageHere, activeCampaignId, viewerAccountId, creaturesService, syncHydration]);
  // Mesma leitura do Elenco do jogador: nome revelado, ou "Presença desconhecida"; categoria revelada ou palpite.
  const known = sightings.map((sighting) => {
    const guess = guesses.find((entry) => entry.creatureId === sighting.creatureId);
    const view = playerView(sighting, guess);
    const hint = view.kindIsGuess ? " · seu palpite" : sighting.kind === undefined ? " · categoria desconhecida" : "";
    return { sighting, view, label: `${CREATURE_KIND_LABELS[view.kind]}${hint}`, name: `${view.title}${view.titleIsGuess ? " (seu palpite)" : ""}` };
  });
  const revealed = known.map(({ sighting, view, name }) => ({ id: sighting.creatureId, kind: view.kind, name, description: "", linkedEntityIds: [], createdAt: sighting.createdAt, updatedAt: sighting.updatedAt } satisfies import("@domain/contracts/campaign").NpcRecord));
  const npcLabels = Object.fromEntries(known.map(({ sighting, label }) => [String(sighting.creatureId), label]));
  const legacy = canManageHere && campaign?.value && campaign.value.id === activeCampaignId ? campaign.value.npcs : [];
  const npcs = !canManageHere ? revealed : [...legacy.filter((npc) => !creatures.some((creature) => creature.id === npc.id)), ...creatures.map((creature) => ({ id: creature.id, kind: creature.kind, name: creature.name, description: creature.description, linkedEntityIds: [], ...(creature.characterRef ? { characterRef: creature.characterRef } : {}), createdAt: creature.createdAt, updatedAt: creature.updatedAt }))];
  return <Component session={registry.session} authSession={session} campaignId={activeCampaignId} characters={characters} npcs={npcs} npcLabels={canManageHere ? undefined : npcLabels} canManage={canManageHere} syncState={syncState ?? "local"} syncMessage={syncMessage} syncHydration={syncHydration} onRefreshSync={onRefreshSync} />;
}

function campaignStatus(status: StoreStatus | undefined): "idle" | "loading" | "error" | "saving" {
  if (status === "hydrating") return "loading";
  if (status === "saving" || status === "dirty") return "saving";
  if (status === "error" || status === "conflict") return "error";
  return "idle";
}

function CompendiumRoute({ registry }: { readonly registry: FeatureRegistry }): ReactNode {
  const service = registry.compendium.service;
  const wildShape = registry.creatures?.wildShape;
  const expandedExisting = useMemo(() => {
    const listed = wildShape?.listCatalog({});
    return listed?.ok ? listed.value : [];
  }, [wildShape]);
  // O índice ampliado roda num Worker. Com ele, é aquecido em segundo plano assim que Regras abre, e Criaturas
  // já mostra as ampliadas na hora; sem Worker, só carrega quando a categoria é aberta (não trava a tela antes).
  const expandedCreatures = useMemo(() => wildShape ? createExpandedCreatureCatalogClient({ existing: expandedExisting }) : undefined, [expandedExisting, wildShape]);
  useEffect(() => {
    if (!expandedCreatures?.runsInBackground) return;
    const warm = () => { void expandedCreatures.search({ source: "expanded", limit: 1 }); };
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(warm, { timeout: 4000 });
      return () => window.cancelIdleCallback(handle);
    }
    const timer = window.setTimeout(warm, 1500);
    return () => window.clearTimeout(timer);
  }, [expandedCreatures]);
  const [filters, setFilters] = useState<CompendiumFilters>({ query: "" });
  const [selected, setSelected] = useState<CompendiumDetail>();
  const [status, setStatus] = useState<"idle" | "loading" | "error">("loading");
  const [catalogReady, setCatalogReady] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [favoriteRevision, setFavoriteRevision] = useState(0);
  void favoriteRevision;

  useEffect(() => {
    let active = true;
    setCatalogReady(false);
    setStatus("loading");
    void registry.compendium.loadCatalog().then(() => {
      if (active) {
        setCatalogReady(true);
        setError(undefined);
        setStatus("idle");
      }
    }).catch((cause: unknown) => {
      if (!active) return;
      setCatalogReady(false);
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar o catálogo local.");
      setStatus("error");
    });
    return () => { active = false; };
  }, [registry.compendium]);

  const search = service.search(filters);
  const categories = service.getCategories();
  const favorites = service.getFavorites();

  const onFiltersChange = (nextFilters: CompendiumFilters) => {
    setFilters(nextFilters);
    if (!catalogReady) return;
    setError(undefined);
    setStatus("idle");
  };

  const onSelect = (entry: typeof search.entries[number]) => {
    if (!catalogReady) return;
    const detail = service.getDetail(entry.ref);
    if (!detail.ok) {
      setSelected(undefined);
      setError(detail.error.message);
      setStatus("error");
      return;
    }
    setSelected(detail.value);
    setError(undefined);
    setStatus("idle");
  };

  const onToggleFavorite = (entry: typeof search.entries[number]) => {
    service.toggleFavorite(entry);
    setFavoriteRevision((revision) => revision + 1);
  };

  const onLoadCategory = async (category: CompendiumCategoryId) => {
    setStatus("loading");
    setError(undefined);
    try {
      await registry.compendium.loadCatalog();
      setCatalogReady(true);
    } catch (cause) {
      setCatalogReady(false);
      setStatus("error");
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar o catálogo local.");
      return;
    }
    const result = await service.loadCategory(category);
    if (!result.ok) {
      setStatus("error");
      setError(result.error.message);
      return;
    }
    setStatus("idle");
    if (result.value.status === "loaded") setFilters((current) => ({ ...current, category }));
  };

  const CompendiumComponent = LazyCompendium;
  return <>
    <CompendiumComponent
      {...registry.compendium.bindProps({
        entries: search.entries,
        categories,
        filters,
        selected,
        favorites,
        status,
        error,
        offline: true,
        onFiltersChange,
        onSelect,
        onToggleFavorite,
        onLoadCategory,
      })}
      {...(expandedCreatures ? { expandedCreatures } : {})}
    />
  </>;
}

function renderRegistryRoute(
  match: RouteMatch,
  registry: FeatureRegistry,
  character: AppRouterProps["character"],
  campaign: AppRouterProps["campaign"],
  actionCapabilities: AppRouterProps["actionCapabilities"],
  pack: AppRouterProps["pack"],
  createDraft: AppRouterProps["createDraft"],
  onCharacterCreated: AppRouterProps["onCharacterCreated"],
  syncState: AppRouterProps["syncState"],
  syncMessage: AppRouterProps["syncMessage"],
  syncHydration: AppRouterProps["syncHydration"],
  onRefreshSync: AppRouterProps["onRefreshSync"],
  signedIn: boolean,
  accountCharacterId: Character["id"] | undefined,
  viewerId: AccountId | undefined,
  actionsDice: ActionsDice | undefined,
  isCampaignMaster: boolean,
  isAccountMaster: boolean,
  navigate: (to: string) => void,
  replace: (to: string) => void,
  campaignRole?: "master" | "player",
): ReactNode | undefined {
  const currentCharacter = character?.value ?? undefined;
  if (match.kind === "onboarding") {
    if (match.path === "/") return <DefaultRouteRedirect replace={replace} />;
    return <HomeRoute registry={registry} character={character} campaign={campaign} campaignRole={campaignRole} signedIn={signedIn} navigate={navigate} />;
  }
  if (match.kind === "character") {
    if (match.params.mode === "create") {
      if (registry.character.pendingDependencies.length === 0 && pack && createDraft) {
        return <CreateCharacterRoute registry={registry} pack={pack} createDraft={createDraft} onCharacterCreated={onCharacterCreated} navigate={navigate} replace={replace} draftId={match.params.draftId} />;
      }
      return <PendingDestination title="Criação de personagem" reasons={registry.character.pendingDependencies.length ? registry.character.pendingDependencies : ["Catálogo e draft de criação não foram fornecidos nesta composição."]} />;
    }
    if (!match.params.id) return isCampaignMaster ? <CollaborationRoute registry={registry} campaign={campaign} navigate={navigate} view="characters" pack={pack} syncState={syncState} syncMessage={syncMessage} syncHydration={syncHydration} onRefreshSync={onRefreshSync} /> : <CharacterHomeRoute registry={registry} character={character} navigate={navigate} replace={replace} signedIn={signedIn} accountCharacterId={accountCharacterId} />;
    // Só a campanha da própria ficha define o método de avanço; sem campanha vinculada vale marco, como antes.
    if (match.params.mode === "evolve") return <EvolveCharacterRoute registry={registry} character={character} pack={pack} id={match.params.id} navigate={navigate} viewerId={viewerId} isCampaignMaster={isCampaignMaster} activeCampaignId={campaign?.value?.id} {...(character?.value?.campaignId && campaign?.value && character.value.campaignId === campaign.value.id ? { advancementMethod: campaign.value.settings.advancementMethod } : {})} />;
    if (match.params.mode === "creatures") return <CreaturesRedirect id={match.params.id} replace={replace} />;
    return <CharacterDetailRoute syncHydration={syncHydration} registry={registry} character={character} pack={pack} id={match.params.id} navigate={navigate} viewerId={viewerId} isCampaignMaster={isCampaignMaster} activeCampaignId={campaign?.value?.id} />;
  }
  if (match.kind === "actions") {
    const ActionPage = LazyActions;
    const derived = currentCharacter ? registry.character.bindSheetProps({ character: currentCharacter }).derived : undefined;
    const content = <RuleLookupBoundary registry={registry}><ActionPage {...registry.actions.bindProps({ character: currentCharacter, capabilities: actionCapabilities ?? [], availableActions: AVAILABLE_ACTION_KINDS })} derived={derived} restInfo={currentCharacter ? restInfoFor(currentCharacter, derived, pack) : undefined} carrying={currentCharacter ? carryingFor(currentCharacter, derived, pack) : undefined} walkSpeedCm={walkSpeedFor(derived)} attackRolls={currentCharacter ? attackRollsFor(currentCharacter, derived, pack) : undefined} unequippedWeapons={currentCharacter ? unequippedWeaponsFor(currentCharacter, pack) : undefined} spellRolls={currentCharacter ? spellRollsFor(currentCharacter, derived, pack) : undefined} dice={actionsDice} onOpenConditions={currentCharacter ? () => navigate(`/character/${currentCharacter.id}#condicoes`) : undefined} historyPanel={currentCharacter?.campaignId ? <CampaignLogRoute registry={registry} campaignId={String(currentCharacter.campaignId)} focusCharacterId={String(currentCharacter.id)} /> : undefined} /></RuleLookupBoundary>;
    return registry.actions.pendingDependencies.length ? <div><InlineStatus tone="warning">{registry.actions.pendingDependencies.join(" ")}</InlineStatus>{content}</div> : content;
  }
  if (match.kind === "journey") return <JourneyRoute registry={registry} campaign={campaign} campaignRole={campaignRole} isAccountMaster={isAccountMaster} match={match} navigate={navigate} pack={pack} syncState={syncState} syncMessage={syncMessage} syncHydration={syncHydration} onRefreshSync={onRefreshSync} />;
  if (match.kind === "compendium") {
    return <CompendiumRoute registry={registry} />;
  }
  if (match.kind === "collaboration") return <CollaborationRoute registry={registry} campaign={campaign} navigate={navigate} syncState={syncState} syncMessage={syncMessage} syncHydration={syncHydration} onRefreshSync={onRefreshSync} />;
  if (match.kind === "session") return <SessionRoute registry={registry} match={match} campaign={campaign} canManage={isCampaignMaster || (!signedIn && !campaignRole)} syncState={syncState} syncMessage={syncMessage} syncHydration={syncHydration} onRefreshSync={onRefreshSync} />;
  if (match.kind === "data") return <DataManagementRoute registry={registry} character={character} campaign={campaign} />;
  if (match.kind === "account") return <AccountRoute registry={registry} navigate={navigate} syncState={syncState} syncMessage={syncMessage} campaign={campaign} />;
  return undefined;
}

export function useAppNavigation(initialPath?: string): AppNavigation {
  const [path, setPath] = useState(() => initialPath !== undefined ? initialPath || "/" : (typeof window !== "undefined" ? window.location.pathname : "/") || "/");

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname || "/");
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // A navegação principal leva a "/journey"; vindo de fora, a Jornada reabre na última aba usada.
  const pathRef = useRef(path);
  pathRef.current = path;
  useEffect(() => { rememberJourneyPath(path); }, [path]);

  const navigate = useCallback((to: string) => {
    const next = resolveJourneyTarget(to || "/", pathRef.current);
    if (next === window.location.pathname) {
      setPath(next);
      return;
    }
    window.history.pushState({}, "", next);
    setPath(next);
  }, []);

  const replace = useCallback((to: string) => {
    const next = to || "/";
    window.history.replaceState({}, "", next);
    setPath(next);
  }, []);

  return useMemo(() => ({ path, match: matchRoute(path), navigate, replace }), [path, navigate, replace]);
}

/** Configurações com a escolha do personagem ativo (fichas deste aparelho). */
function SettingsRoute({ registry, store, character, navigate }: { readonly registry?: FeatureRegistry; readonly store: AppRouterProps["settingsStore"]; readonly character: AppRouterProps["character"]; readonly navigate: (to: string) => void }) {
  const [characters, setCharacters] = useState<readonly SettingsCharacterOption[]>([]);
  const [drafts, setDrafts] = useState<readonly SettingsDraftOption[]>([]);
  const [listVersion, setListVersion] = useState(0);
  const list = registry?.character.list;
  const listDrafts = registry?.character.listDrafts;
  const sessionUid = registry?.account.auth?.currentSession()?.uid;
  useEffect(() => {
    if (!listDrafts) return;
    let active = true;
    void listDrafts().then((result) => {
      if (!active || !result.ok) return;
      setDrafts([...result.value].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).map((draft) => ({
        id: String(draft.id),
        name: draft.partial.name?.trim() || "Personagem sem nome",
        step: DRAFT_STEP_LABELS[draft.currentStep] ?? draft.currentStep,
      })));
    });
    return () => { active = false; };
  }, [listDrafts]);
  const resolveName = registry?.character.bindSheetProps({}).resolveName;
  useEffect(() => {
    if (!list) return;
    let active = true;
    void list().then((result) => {
      if (!active || !result.ok) return;
      setCharacters(result.value.filter((summary) => !sessionUid || !summary.ownerUid || summary.ownerUid === sessionUid).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).map((summary) => ({
        id: String(summary.id),
        name: summary.name || "Personagem sem nome",
        detail: summary.classSummary.map((entry) => `${resolveName?.("class", String(entry.classId)) ?? String(entry.classId)} ${entry.level}`).join(" / ") || undefined,
      })));
    });
    return () => { active = false; };
  }, [list, resolveName, sessionUid, listVersion]);
  const Panel = LazySettingsPanel;
  return <Panel chatSettings={<LazyChatSettingsPanel key={sessionUid ?? "guest"} service={registry?.chat} uid={sessionUid} onOpenAccount={() => navigate("/account")} />} store={store} characters={characters} activeCharacterId={character?.value?.id ? String(character.value.id) : undefined} onSelectCharacter={registry ? (id) => { void registry.character.service.select(asUuid(id)); } : undefined} onCreateCharacter={() => navigate("/character/create")} drafts={drafts} onResumeDraft={(id) => navigate(`/character/create/${id}`)} onOpenDataManagement={() => navigate("/data")} onDeleteCharacter={registry ? async (id) => {
    // A lista já traz só as fichas deste aparelho; a checagem de dono repete a regra da exclusão.
    const loaded = await registry.character.service.get(asUuid(id));
    if (!loaded.ok) return loaded;
    if (loaded.value.ownerUid && sessionUid && String(loaded.value.ownerUid) !== String(sessionUid)) return err(appError.validation("owner", "Esta ficha pertence a outro jogador; só ele pode excluí-la."));
    const deleted = await registry.character.service.deleteCharacter(asUuid(id), loaded.value.revision);
    if (!deleted.ok) return deleted;
    setCharacters((current) => current.filter((item) => item.id !== id));
    // Ficha ativa apagada: sem seleção, em vez de apontar para um id que não existe mais.
    if (String(registry.character.service.store.selectedId) === id) void registry.character.service.select(undefined);
    return deleted;
  } : undefined} onDuplicateCharacter={registry ? async (id) => {
    const loaded = await registry.character.service.get(asUuid(id));
    if (!loaded.ok) return loaded;
    if (loaded.value.ownerUid && sessionUid && String(loaded.value.ownerUid) !== String(sessionUid)) return err(appError.validation("owner", "Esta ficha pertence a outro jogador; só ele pode duplicá-la."));
    // Cópia completa: atributos, PV, inventário, escolhas, histórico e retrato (o asset é compartilhado e
    // só some quando nenhuma ficha o usa). Sem campanha: o vínculo é da original, não da cópia.
    const { campaignId: _campaignId, ...source } = loaded.value;
    const now = asIsoTimestamp(new Date().toISOString());
    const copy: Character = { ...source, id: asUuid(crypto.randomUUID()), name: `${source.name || "Personagem"} (cópia)`, createdAt: now, updatedAt: now };
    const saved = await registry.character.service.saveCharacter(copy, asRevision(0));
    if (!saved.ok) return saved;
    setListVersion((version) => version + 1);
    return ok(undefined);
  } : undefined} />;
}

/** Conexão com o Firebase para o selo do cabeçalho; sem conta conectada não há o que indicar. */
export function connectionFor(syncState: AccountSyncState | undefined, signedIn: boolean): "live" | "down" | "pending" | "error" | undefined {
  if (!signedIn) return undefined;
  if (syncState === "synced") return "live";
  if (syncState === "offline") return "down";
  if (syncState === "pending") return "pending";
  if (syncState === "error") return "error";
  return undefined;
}

/** Small History API router: keeps the shell usable without adding a package. */
export function AppRouter({ renderRoute, registry, character, campaign, actionCapabilities, pack, createDraft, onCharacterCreated, syncState, syncMessage, syncHydration, onRefreshSync, initialPath, diceOverlayController, ...shellProps }: AppRouterProps) {
  const navigation = useAppNavigation(initialPath);
  useEffect(() => {
    // A aba "Criaturas" saiu da Jornada: o catálogo de fichas agora é aberto de dentro do Elenco.
    if (navigation.path === "/creatures" || navigation.path === "/journey/creatures") navigation.replace("/journey/npcs");
  }, [navigation.path, navigation.replace]);
  // A ficha é a tela mais aberta e seus chunks são pesados no celular. Baixá-los quando o
  // navegador estiver ocioso evita a espera em "Carregando destino" no primeiro "Editar ficha".
  useEffect(() => {
    if (!registry || typeof window === "undefined") return;
    const prefetch = () => { void import("@features/character/sheet"); void import("@features/inventory"); void import("@features/compendium"); };
    if ("requestIdleCallback" in window) {
      const handle = window.requestIdleCallback(prefetch, { timeout: 4000 });
      return () => window.cancelIdleCallback(handle);
    }
    const timer = setTimeout(prefetch, 2500);
    return () => clearTimeout(timer);
  }, [registry]);
  const accountAuth = registry?.account.auth;
  const membership = registry?.membership;
  const [accountSession, setAccountSession] = useState(() => accountAuth?.currentSession() ?? null);
  const [accountRoleResolution, setAccountRoleResolution] = useState<{ readonly actorId: string; readonly role?: "master" | "player" }>();
  const [roleResolution, setRoleResolution] = useState<{ readonly actorId: string; readonly campaignId: string; readonly role?: "master" | "player" }>();
  const localIdentity = membership?.localActor();
  const actorId = accountSession ? asAccountId(accountSession.uid) : localIdentity?.accountId;
  const activeCampaignId = campaign?.value?.id;
  // O papel já resolvido continua valendo enquanto o sync o relê. Zerá-lo a cada atualização do mestre trocava
  // a tela inteira por um instante (jogador virava mestre, mestre perdia acesso) e fechava os modais.
  const roleMatches = Boolean(membership && actorId && activeCampaignId && roleResolution?.actorId === actorId && roleResolution.campaignId === activeCampaignId);
  const roleReady = !membership || !actorId || !activeCampaignId || roleMatches;
  const campaignRole = roleMatches ? roleResolution?.role : undefined;
  const isCampaignMaster = campaignRole === "master";
  const isAccountMaster = Boolean(membership && actorId && accountRoleResolution?.actorId === String(actorId) && accountRoleResolution.role === "master");

  useEffect(() => {
    if (!accountAuth) {
      setAccountSession(null);
      return;
    }
    setAccountSession(accountAuth.currentSession());
    try {
      return accountAuth.observeSession((session) => setAccountSession(session));
    } catch {
      return undefined;
    }
  }, [accountAuth]);

  useEffect(() => {
    let current = true;
    if (!membership || !actorId || !activeCampaignId) return () => { current = false; };
    void membership.listMemberships({ actorId, campaignId: activeCampaignId }).then((result) => {
      if (!current) return;
      const ownMembership = result.ok ? result.value.find((item) => item.accountId === actorId) : undefined;
      const activeRole = ownMembership?.status === "active" ? ownMembership.role : undefined;
      const role = activeRole === "master" || activeRole === "player" ? activeRole : undefined;
      setRoleResolution((previous) => previous?.actorId === actorId && previous.campaignId === activeCampaignId && previous.role === role ? previous : { actorId, campaignId: activeCampaignId, role });
    }).catch(() => {
      if (current) setRoleResolution({ actorId, campaignId: activeCampaignId });
    });
    return () => { current = false; };
  }, [activeCampaignId, actorId, membership, syncHydration]);

  useEffect(() => {
    let current = true;
    if (!membership || !actorId) return () => { current = false; };
    void membership.getAccount(actorId).then((result) => {
      if (!current) return;
      const preferred = result.ok ? result.value?.preferredCampaignRole : undefined;
      const role = preferred === "master" || preferred === "player" ? preferred : undefined;
      setAccountRoleResolution((previous) => previous?.actorId === String(actorId) && previous.role === role ? previous : { actorId: String(actorId), role });
    }).catch(() => {
      if (current) setAccountRoleResolution({ actorId: String(actorId) });
    });
    return () => { current = false; };
  }, [actorId, membership, navigation.path, syncHydration]);

  const isCampaignPlayer = campaignRole === "player";
  const [alertPrefs, updateAlertPrefs] = useAlertPrefs();
  const alertPrefsRef = useRef(alertPrefs);
  alertPrefsRef.current = alertPrefs;
  const { permission: alertPermission, request: requestAlertPermission } = useNotificationPermission();
  // Chegou durante a sessão: som e vibração com o app à vista, notificação do sistema com a tela apagada.
  const alertArrival = useCallback((arrived: readonly RevealNoticeView[]) => {
    const [first] = arrived;
    if (!first) return;
    // Tag fixa: novidades seguintes se somam à mesma notificação, em vez de empilhar várias na barra.
    void deliverAlert({
      title: first.title, body: noticeSummary(first), tag: "rpg-reveal", url: "/journey/notices",
      data: arrived.length === 1 ? { creatureId: first.creatureId, at: first.at } : {},
      count: arrived.length,
      lines: arrived.map((notice) => `${notice.title} · ${noticeSummary(notice)}`),
      groupTitle: (total) => `${total} novidades do mestre`,
    }, alertPrefsRef.current);
  }, []);
  const reveals = useRevealNotices({
    creatures: registry?.journey.creatures, campaignId: activeCampaignId, viewerId: actorId, enabled: isCampaignPlayer,
    ready: !accountSession || Boolean(syncHydration), refreshKey: syncHydration, onArrive: alertArrival,
  });
  // Mestre: o que os jogadores fizeram na mesa. Chegou durante a sessão: mesmo alerta do jogador.
  const activityArrival = useCallback((arrived: readonly ActivityNoticeView[]) => {
    const [first] = arrived;
    if (!first) return;
    void deliverAlert({
      title: first.actorName, body: activitySummary(first), tag: "rpg-activity", url: "/journey/notices",
      data: arrived.length === 1 ? { activityKey: first.key, at: first.at } : {},
      count: arrived.length,
      lines: arrived.map((notice) => `${notice.actorName} · ${activitySummary(notice)}`),
      groupTitle: (total) => `${total} novidades dos jogadores`,
    }, alertPrefsRef.current);
  }, []);
  const activity = useActivityNotices({
    registry, campaignId: activeCampaignId, viewerId: actorId, enabled: isCampaignMaster,
    ready: !accountSession || Boolean(syncHydration), refreshKey: syncHydration, onArrive: activityArrival,
  });
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [inviteAt] = useState(() => new Date().toISOString());
  const alertsInvite: NoticeItem | undefined = (isCampaignPlayer || isCampaignMaster) && alertPermission === "default" && alertPrefs.system && !alertPrefs.invited
    ? { id: "system:alerts", icon: "alerts", at: inviteAt, title: "Receba os avisos no celular", summary: "Toque para ativar: o aviso do mestre aparece mesmo com a tela apagada." }
    : undefined;
  const [bellOpen, setBellOpen] = useState(false);
  const system = useSystemNotice(accountSession, syncState);
  const systemItems = [...(system.notice ? [system.notice] : []), ...(alertsInvite ? [alertsInvite] : [])];
  // Jogador recebe as revelações do mestre; o mestre, o que os jogadores fizeram.
  const revealItems = isCampaignMaster ? activity.notices.map(activityItem) : reveals.notices.map(revealItem);
  const historyItems = isCampaignMaster ? activity.history.map(activityItem) : reveals.history.map(revealItem);
  const stackItems = [...systemItems, ...(isCampaignMaster ? activity.notices.filter((notice) => !notice.stashed).map(activityItem) : reveals.notices.filter((notice) => !notice.stashed).map(revealItem))].slice(0, 3);
  const findActivity = (id: string) => [...activity.notices, ...activity.history].find((notice) => activityItem(notice).id === id);
  const openActivity = (notice: ActivityNoticeView) => { activity.focus(notice); navigation.navigate(ACTIVITY_ROUTES[notice.kind]); };
  const findReveal = (id: string) => [...reveals.notices, ...reveals.history].find((notice) => revealItem(notice).id === id);
  const noticeActions = {
    onOpen: (id: string) => {
      if (id === alertsInvite?.id) { updateAlertPrefs({ invited: true }); setAlertsOpen(true); navigation.navigate("/journey/notices"); return; }
      if (id === system.notice?.id) { system.dismiss(); navigation.navigate("/account"); return; }
      const found = findActivity(id);
      if (found) { openActivity(found); return; }
      const reveal = findReveal(id);
      if (reveal) { reveals.focus(reveal); navigation.navigate("/journey/npcs"); }
    },
    onDismiss: (id: string) => {
      if (id === alertsInvite?.id) { updateAlertPrefs({ invited: true }); return; }
      if (id === system.notice?.id) { system.dismiss(); return; }
      const found = findActivity(id);
      if (found) { activity.dismiss(found.key); return; }
      const reveal = findReveal(id);
      if (reveal) reveals.dismiss(reveal);
    },
    onClearAll: () => { reveals.clearAll(); activity.clearAll(); system.dismiss(); if (alertsInvite) updateAlertPrefs({ invited: true }); },
  };
  // Toque numa notificação do sistema: o worker traz o app para a frente e diz qual revelação abrir.
  const notificationTarget = useRef({ reveals, activity, navigate: navigation.navigate });
  notificationTarget.current = { reveals, activity, navigate: navigation.navigate };
  useEffect(() => {
    const container = typeof navigator === "undefined" ? undefined : navigator.serviceWorker;
    if (!container?.addEventListener) return undefined;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { readonly type?: string; readonly url?: string; readonly creatureId?: string; readonly at?: string; readonly activityKey?: string } | null;
      if (data?.type !== "rpg-notification-click") return;
      const { reveals: current, activity: currentActivity, navigate } = notificationTarget.current;
      if (data.activityKey) {
        const all = [...currentActivity.notices, ...currentActivity.history];
        const found = all.find((notice) => notice.key === data.activityKey && notice.at === data.at) ?? all.find((notice) => notice.key === data.activityKey);
        if (found) { currentActivity.focus(found); navigate(ACTIVITY_ROUTES[found.kind]); return; }
      }
      const all = [...current.notices, ...current.history];
      const reveal = data.creatureId ? all.find((notice) => notice.creatureId === data.creatureId && notice.at === data.at) ?? all.find((notice) => notice.creatureId === data.creatureId) : undefined;
      if (reveal) { current.focus(reveal); navigate("/journey/npcs"); return; }
      navigate(typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/journey/notices");
    };
    container.addEventListener("message", onMessage);
    return () => container.removeEventListener("message", onMessage);
  }, []);
  const testAlert = () => void deliverAlert({ title: "Teste de alerta", body: "Assim o aviso do mestre chega ao seu celular.", tag: "alert-test", url: "/journey/notices" }, alertPrefsRef.current);
  const showNotices = isCampaignPlayer || isCampaignMaster || Boolean(accountSession);
  const noticesScreen = navigation.match.kind === "journey" && navigation.match.params.id === "notices"
    ? <NoticesScreen system={systemItems} history={historyItems} unread={new Set(revealItems.map((item) => item.id))} onOpen={noticeActions.onOpen} onMarkAllSeen={() => { reveals.clearAll(); activity.clearAll(); }} {...(isCampaignMaster ? { description: "Tudo o que os jogadores fizeram na mesa: palpites, diário, sugestões, itens e novos participantes. Toque para abrir.", emptyText: "Nada ainda. Quando um jogador mexer em algo que precise da sua atenção, fica registrado aqui." } : {})} onBack={() => navigation.navigate("/journey")} alerts={{
      prefs: alertPrefs, permission: alertPermission, canVibrate: canVibrate(), open: alertsOpen, onOpenChange: setAlertsOpen, onChange: updateAlertPrefs,
      onPreviewSound: (sound) => void playSound(sound), onPreviewVibration: (vibration) => { vibrate(vibration); },
      onRequestPermission: requestAlertPermission, onTest: testAlert, onTestDelayed: () => { setTimeout(testAlert, 5_000); },
    }} />
    : undefined;

  const diceState = useSyncExternalStore(
    diceOverlayController?.subscribe ?? EMPTY_DICE_SUBSCRIBE,
    diceOverlayController?.getSnapshot ?? EMPTY_DICE_GET_SNAPSHOT,
    diceOverlayController?.getSnapshot ?? EMPTY_DICE_GET_SNAPSHOT,
  );
  const actionCharacterId = character?.value?.id;
  // Funções estáveis (só mudam com o controller/personagem): a página de Ações hidrata o
  // histórico num efeito, e uma função nova a cada mudança de estado dos dados virava loop.
  const actionsDiceCommands = useMemo(() => diceOverlayController ? {
    roll: (request: ActionsRollRequest) => {
      void diceOverlayController.quickRoll({
        expression: { quantity: request.quantity ?? 1, faces: request.faces, modifier: request.modifier ?? 0, mode: "normal" },
        purpose: request.purpose ?? "free",
        ...(request.label ? { label: request.label } : {}),
        ...(actionCharacterId ? { characterId: actionCharacterId } : {}),
      });
    },
    openTable: () => diceOverlayController.open({ source: "actions", ...(actionCharacterId ? { characterId: actionCharacterId } : {}) }),
    hydrate: () => { void diceOverlayController.hydrate(actionCharacterId); },
  } : undefined, [actionCharacterId, diceOverlayController]);
  const actionsDice: ActionsDice | undefined = useMemo(() => {
    if (!actionsDiceCommands) return undefined;
    // O histórico hidratado chega na ordem do banco; a página mostra do mais recente ao mais antigo.
    const history = [...diceState.history].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return {
    ...actionsDiceCommands,
    history,
    lastResult: diceState.result ?? history[0],
    rolling: diceState.status === "rolling" || diceState.awaitingPhysics,
    };
  }, [actionsDiceCommands, diceState.awaitingPhysics, diceState.history, diceState.result, diceState.status]);
  const cloudHydrationPending = Boolean(accountSession && !syncHydration && (syncState === "pending" || syncState === "synced"));
  const awaitingCharacterRole = navigation.match.kind === "character" && !navigation.match.params.id && !navigation.match.params.mode && (!roleReady || cloudHydrationPending);
  const accountCharacterId = accountSession ? shellProps.settingsStore?.settings?.activeCharacterIdsByAccount?.[accountSession.uid] : undefined;
  const outlet = renderRoute?.(navigation.match) ?? noticesScreen ?? (registry ? awaitingCharacterRole ? <ScreenSkeleton label="Carregando personagens" /> : renderRegistryRoute(navigation.match, registry, character, campaign, actionCapabilities, pack, createDraft, onCharacterCreated, syncState, syncMessage, syncHydration, onRefreshSync, Boolean(accountSession), accountCharacterId, actorId, actionsDice, isCampaignMaster, isAccountMaster, navigation.navigate, navigation.replace, campaignRole) : undefined) ?? (navigation.match.kind === "account" ? <LazyAccountPanel availability={{ available: false }} /> : navigation.match.kind === "settings" ? <SettingsRoute registry={registry} store={shellProps.settingsStore} character={character} navigate={navigation.navigate} /> : navigation.match.kind === "chat" ? <ChatRoute registry={registry} key={`${accountSession?.uid ?? "guest"}${accountSession?.access ? ":unconfirmed" : ""}`} service={registry?.chat} uid={accountSession?.uid} context={[character?.value?.name ? `Personagem: ${character.value.name}` : "", campaign?.value?.name ? `Campanha: ${campaign.value.name}` : ""].filter(Boolean).join(". ")} onOpenSettings={() => navigation.navigate("/settings")} onOpenAccount={() => navigation.navigate("/account")} /> : undefined);

  return (
    <RevealNoticesContext.Provider value={reveals}>
    <ActivityFocusContext.Provider value={activity}>
    <AppShell
      {...shellProps}
      character={character}
      campaign={campaign}
      isCampaignMaster={isCampaignMaster}
      campaignRole={campaignRole}
      connection={connectionFor(syncState, Boolean(accountSession))}
      diceOverlayController={diceOverlayController}
      route={navigation.match}
      navigate={navigation.navigate}
      navBadges={{ journey: isCampaignPlayer || isCampaignMaster ? revealItems.length : 0, account: systemItems.length }}
      noticesBell={showNotices ? <RevealBell notices={[...systemItems, ...revealItems]} open={bellOpen} onOpenChange={setBellOpen} onOpenScreen={() => navigation.navigate("/journey/notices")} {...noticeActions} /> : undefined}
      noticesStack={showNotices && !bellOpen && !noticesScreen ? <RevealToasts notices={stackItems} {...noticeActions} /> : undefined}
    >
      <Suspense fallback={<RouteLoadingFallback />}>{navigation.match.kind === "chat" && registry ? <RuleLookupBoundary registry={registry}>{outlet}</RuleLookupBoundary> : outlet}</Suspense>
    </AppShell>
    </ActivityFocusContext.Provider>
    </RevealNoticesContext.Provider>
  );
}
