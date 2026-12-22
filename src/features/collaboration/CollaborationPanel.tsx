import { ALIGNMENT_LABELS, type Alignment } from "@domain/contracts/character";
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { asAccountId, asUuid, type Uuid } from "@domain/contracts/ids";
import type { Revision } from "@domain/contracts/versioning";
import { MasterConditionsField } from "./MasterConditionsField";
import { CommitNumberInput } from "./CommitNumberInput";
import { togglePin, unpinRemoved, type ConditionPin } from "./condition-pins";
import { ConditionInfoBody, FloatingInfoCard } from "./ConditionInfoCard";
import { useWideScreen } from "./useWideScreen";
import { draftProblem, normalizeDraft, reconcileSaved, sameDraft, type SheetDraft } from "./master-sheet-draft";
import type { Membership } from "@domain/contracts/cloud-sync";
import { parsePlayerInviteHash, playerInviteUrl } from "./player-invite-link";
import { ArrowsClockwise, GiCrossedSwords, GiPerson, WifiSlash } from "@assets/icons";
import { AppModal, Button, CampaignSigil, ConfirmModal, InlineStatus, Input, SectionCard } from "@components/ui";
import { useRuleLookup } from "@features/compendium";
import { Plus } from "@phosphor-icons/react";
import { artworkForClass } from "@assets/art/fantasy";
import { GiBrain, GiBrokenHeart, GiDeathSkull, GiHazardSign, GiHearts, GiLinkedRings, GiPoisonBottle, GiQuillInk, GiRun, GiShield, GiSkullCrossedBones, GiSparkles, GiThreeFriends } from "react-icons/gi";
import heroArt from "../../assets/art/textures/character-vigil.webp";
import type { CampaignAdjustmentTarget, CampaignCharacterAdjustment, CollaborationCharacter, CollaborationPanelProps } from "./types";
import { UnlinkCharacterModal, type UnlinkTarget } from "./UnlinkCharacterModal";
import styles from "./collaboration.module.css";

const masterTabOptions = [
  ["overview", "Resumo"],
  ["characters", "Personagens"],
  ["participants", "Participantes"],
  ["sessions", "Sessões"],
] as const;
type MasterTab = (typeof masterTabOptions)[number][0];

function statusLabel(status: Membership["status"]): string {
  return status === "active" ? "Ativo" : status === "invited" ? "Convite pendente" : "Revogado";
}

function messageTone(message: string): "success" | "error" {
  const success = message.includes("salvo") || message.includes("aceito") || message.includes("vinculado") ||
    message.includes("desvinculado") || message === "Acesso revogado." || message === "Link copiado." ||
    message.startsWith("Link criado.") || message === "Link desativado.";
  return success ? "success" : "error";
}

function syncCopy(state: CollaborationPanelProps["syncState"]): { readonly label: string; readonly description: string; readonly tone: "info" | "warning" | "success" } {
  switch (state) {
    case "offline": return { label: "Offline", description: "Sem conexão. Alterações locais serão enviadas quando a rede voltar.", tone: "warning" };
    case "pending": return { label: "Sincronização pendente", description: "Há convites ou vínculos aguardando confirmação.", tone: "info" };
    case "synced": return { label: "Sincronizado", description: "Convites e vínculos confirmados pela conta.", tone: "success" };
    case "error": return { label: "Falha na sincronização", description: "O servidor ainda não confirmou os convites. Confira a conexão e atualize.", tone: "warning" };
    default: return { label: "Somente neste dispositivo", description: "Participação local; nenhuma sincronização é presumida.", tone: "info" };
  }
}

type Vitality = "critical" | "wounded" | "stable" | "unknown";
const adjustmentTargets: readonly { readonly id: CampaignAdjustmentTarget; readonly label: string }[] = [
  { id: "armor-class", label: "Classe de armadura" }, { id: "initiative", label: "Iniciativa" },
  { id: "attack-roll", label: "Ataques" }, { id: "ability-check", label: "Testes de atributo" },
];
const adjustmentLabel = (target: CampaignAdjustmentTarget) => adjustmentTargets.find((option) => option.id === target)?.label ?? target;

function vitality(character: CollaborationCharacter): Vitality {
  const hp = character.hitPoints;
  if (!hp || hp.maximum === undefined || hp.maximum <= 0) return "unknown";
  if (hp.current <= 0) return "critical";
  return hp.current / hp.maximum <= 0.3 ? "wounded" : "stable";
}

function vitalityLabel(value: Vitality): string {
  return value === "critical" ? "Caído" : value === "wounded" ? "Ferido" : value === "stable" ? "Estável" : "PV indisponível";
}

function characterInitials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

function CharacterStatusRow({ character, onEdit }: { readonly character: CollaborationCharacter; readonly onEdit?: () => void }) {
  const hp = character.hitPoints;
  const status = vitality(character);
  const maximum = hp?.maximum;
  const current = hp?.current ?? 0;
  const progress = maximum ? Math.max(0, Math.min(current, maximum)) : 0;
  const initiative = character.initiative;
  return (
    <li className={styles.rosterEntry} data-vital={status}>
      <div className={styles.rosterIdentity}>
        <span className={styles.portrait} aria-hidden="true">{characterInitials(character.name)}</span>
        <span className={styles.rosterCopy}>
          <strong>{character.name || "Personagem sem nome"}</strong>
          <small>{character.playerName || "Jogador não informado"} · {character.className || "Classe não informada"}{character.totalLevel ? ` · Nv. ${character.totalLevel}` : ""}</small>
        </span>
      </div>
      <div className={styles.vitalGroup}>
        <div className={styles.vitalNumbers}><span>PV</span><strong>{hp ? `${Math.max(0, current)} / ${maximum ?? "—"}` : "—"}</strong></div>
        {maximum ? <progress aria-label={`Pontos de vida de ${character.name}`} max={maximum} value={progress} /> : null}
        {hp && hp.temporary > 0 ? <small>+{hp.temporary} temporários</small> : null}
      </div>
      <div className={styles.rosterStats}>
        <span>CA <strong>{character.armorClass ?? "—"}</strong></span>
        <span>Inic. <strong>{initiative === undefined ? "—" : initiative >= 0 ? `+${initiative}` : initiative}</strong></span>
        {character.resources ? <span>Recursos <strong>{character.resources.available}/{character.resources.total}</strong></span> : null}
      </div>
      <div className={styles.conditionGroup}>
        <span className={styles.columnLabel}>Condições</span>
        <div className={styles.conditionList}>
          {character.conditions?.length ? character.conditions.map((condition, index) => <span className={styles.conditionChip} key={`${condition}:${index}`}>{condition}</span>) : <span className={styles.noConditions}>Nenhuma</span>}
          {character.concentration ? <span className={styles.concentrationChip}>Concentração</span> : null}
          {character.inspiration ? <span className={styles.inspirationChip}>Inspiração</span> : null}
          {character.pendingResolutions ? <span className={styles.pendingChip}>{character.pendingResolutions} pendência{character.pendingResolutions === 1 ? "" : "s"}</span> : null}
          {character.adjustments?.map((adjustment) => <span className={styles.conditionChip} data-effect={adjustment.amount > 0 ? "buff" : "debuff"} key={String(adjustment.id)} title={adjustment.reason}>{adjustmentLabel(adjustment.target)} {adjustment.amount > 0 ? "+" : ""}{adjustment.amount}</span>)}
          {status === "critical" && character.deathSaves ? <span className={styles.deathSaves}>Salv. {character.deathSaves.successes} · Falh. {character.deathSaves.failures}</span> : null}
        </div>
      </div>
      <span className={styles.vitalityBadge} data-vital={status}>{vitalityLabel(status)}</span>
      {onEdit ? <Button className={styles.editVitals} size="sm" variant="secondary" onClick={onEdit}>Ajustar estado</Button> : null}
    </li>
  );
}

const classArtworkAliases: Readonly<Record<string, string>> = {
  barbaro: "barbarian", "bárbaro": "barbarian", bardo: "bard", clerigo: "cleric", "clérigo": "cleric",
  druida: "druid", guerreiro: "fighter", ladino: "rogue", mago: "wizard", feiticeiro: "sorcerer",
  paladino: "paladin", patrulheiro: "ranger", bruxo: "warlock", monge: "monk",
};

function Corners() {
  return <><span className={styles.cornerTl} aria-hidden="true" /><span className={styles.cornerTr} aria-hidden="true" /><span className={styles.cornerBl} aria-hidden="true" /><span className={styles.cornerBr} aria-hidden="true" /></>;
}

function formatModifier(value: number | undefined): string {
  return value === undefined ? "—" : value >= 0 ? `+${value}` : String(value);
}

function DeathSaveMarks({ label, count, tone }: { readonly label: string; readonly count: number; readonly tone: "success" | "failure" }) {
  return <span className={styles.deathMarks} data-tone={tone} aria-label={`${label}: ${count} de 3`}>
    <small>{label}</small>
    {[0, 1, 2].map((index) => <i key={index} data-filled={index < count} aria-hidden="true" />)}
  </span>;
}

function CharacterCard({ character, onView, onEdit, onOpen, onUnlink, onDelete, busy = false }: { readonly character: CollaborationCharacter; readonly onView?: () => void; readonly onEdit?: () => void; readonly onOpen?: () => void; readonly onUnlink?: () => void; readonly onDelete?: () => void; readonly busy?: boolean }) {
  const status = vitality(character);
  const hp = character.hitPoints;
  const maximum = hp?.maximum;
  const current = Math.max(0, hp?.current ?? 0);
  const temporary = Math.max(0, hp?.temporary ?? 0);
  const artwork = artworkForClass(classArtworkAliases[character.classId?.toLowerCase() ?? ""] ?? character.classId);
  const conditions = character.conditions ?? [];
  const adjustments = character.adjustments ?? [];
  // Barra na escala de (máximo + temporários): o trecho dourado mostra o PV extra por cima da vida.
  const scale = maximum ? maximum + temporary : 0;
  const hasEffects = conditions.length > 0 || adjustments.length > 0 || character.concentration || character.inspiration || Boolean(character.pendingResolutions);
  const identity = <>
      <span className={styles.cardPortrait}>
        <img src={character.portraitUrl ?? artwork.src} alt="" />
        {character.totalLevel ? <span className={styles.cardLevel} aria-label={`Nível ${character.totalLevel}`}>{character.totalLevel}</span> : null}
      </span>
      <span className={styles.cardIdentity}>
        <strong>{character.name || "Personagem sem nome"}</strong>
        <span>{character.className || "Classe não informada"}{character.totalLevel ? ` · Nível ${character.totalLevel}` : ""}</span>
        <small><GiPerson aria-hidden="true" /> {character.playerName || "Jogador não informado"}</small>
      </span>
  </>;
  return <li className={styles.characterCard} data-vital={status}>
    <Corners />
    <div className={styles.cardHead}>
      {onView ? <button type="button" className={styles.cardView} onClick={onView} aria-label={`Ver ficha de ${character.name || "personagem sem nome"}`}>{identity}</button> : <div className={styles.cardView}>{identity}</div>}
      <span className={styles.cardBadge} data-vital={status}>{status === "critical" ? <GiSkullCrossedBones aria-hidden="true" /> : status === "wounded" ? <GiBrokenHeart aria-hidden="true" /> : null}{vitalityLabel(status)}</span>
    </div>

    <div className={styles.cardHp}>
      <div className={styles.cardHpHead}>
        <span><GiHearts aria-hidden="true" /> Pontos de vida</span>
        <strong>{hp ? `${current} / ${maximum ?? "—"}` : "—"}</strong>
        {temporary > 0 ? <small>+{temporary} temp.</small> : null}
      </div>
      {maximum ? <div className={styles.cardHpBar} role="progressbar" aria-label={`Pontos de vida de ${character.name}`} aria-valuemin={0} aria-valuemax={maximum} aria-valuenow={Math.min(current, maximum)}>
        <span className={styles.cardHpFill} data-vital={status} style={{ width: `${(Math.min(current, maximum) / scale) * 100}%` }} />
        {temporary > 0 ? <span className={styles.cardHpTemp} style={{ width: `${(temporary / scale) * 100}%` }} /> : null}
      </div> : null}
    </div>

    <div className={styles.cardStats}>
      <span><GiShield aria-hidden="true" /><small>CA</small> <strong>{character.armorClass ?? "—"}</strong></span>
      <span><GiRun aria-hidden="true" /><small>Inic.</small> <strong>{formatModifier(character.initiative)}</strong></span>
      {character.resources ? <span><GiSparkles aria-hidden="true" /><small>Recursos</small> <strong>{character.resources.available}/{character.resources.total}</strong></span> : null}
    </div>

    {status === "critical" && character.deathSaves ? <div className={styles.cardDeath}>
      <GiDeathSkull aria-hidden="true" />
      <DeathSaveMarks label="Sucessos" count={character.deathSaves.successes} tone="success" />
      <DeathSaveMarks label="Falhas" count={character.deathSaves.failures} tone="failure" />
    </div> : null}

    <div className={styles.cardEffects} aria-label="Condições e efeitos">
      {hasEffects ? <>
        {conditions.map((condition, index) => <span className={styles.effectChip} data-kind="condition" key={`${condition}:${index}`}>{condition}</span>)}
        {character.concentration ? <span className={styles.effectChip} data-kind="concentration"><GiBrain aria-hidden="true" /> Concentração</span> : null}
        {character.inspiration ? <span className={styles.effectChip} data-kind="inspiration"><GiSparkles aria-hidden="true" /> Inspiração</span> : null}
        {character.pendingResolutions ? <span className={styles.effectChip} data-kind="pending">{character.pendingResolutions} pendência{character.pendingResolutions === 1 ? "" : "s"}</span> : null}
        {adjustments.map((adjustment) => <span className={styles.effectChip} data-kind={adjustment.amount > 0 ? "buff" : "debuff"} key={String(adjustment.id)} title={adjustment.reason}>{adjustmentLabel(adjustment.target)} {adjustment.amount > 0 ? "+" : ""}{adjustment.amount}</span>)}
      </> : <span className={styles.noEffects}>Sem condições ativas</span>}
    </div>

    {onEdit ? <button type="button" className={styles.cardAction} onClick={onEdit}><GiQuillInk aria-hidden="true" /> Ajustar estado</button> : null}
    {onView || onOpen || onUnlink || onDelete ? <div className={styles.sheetActions}>
      {onView ? <button type="button" onClick={onView}>Ver ficha</button> : null}
      {onOpen ? <button type="button" onClick={onOpen}>Editar ficha</button> : null}
      {onUnlink ? <button type="button" disabled={busy} onClick={onUnlink} title="Tira a ficha desta campanha sem apagá-la">Desvincular</button> : null}
      {onDelete ? <button type="button" data-danger="true" onClick={onDelete}>Excluir</button> : null}
    </div> : null}
  </li>;
}

export function CollaborationPanel({ membership, session, campaigns = [], characters = [], activeCampaignId, onSelectCampaign, activeCharacterId, syncState = "local", syncMessage, syncHydration, onRefreshSync, onOpenSession, onOpenJourney, onOpenParticipants, onOpenAccount, onCreateCharacter, onLinkCharacter, onUnlinkCharacter, onOpenCharacter, onViewCharacter, onDeleteCharacter, conditionOptions = [], onUpdateCharacter, view, historyPanel }: CollaborationPanelProps) {
  const localActor = membership?.localActor?.();
  const actorId = session ? asAccountId(session.uid) : localActor?.accountId;
  const localActorId = localActor?.accountId;
  const [selectedId, setSelectedId] = useState<string>(activeCampaignId ? String(activeCampaignId) : String(campaigns[0]?.id ?? ""));
  const [members, setMembers] = useState<readonly Membership[]>([]);
  const [invitations, setInvitations] = useState<readonly Membership[]>([]);
  const [characterLinks, setCharacterLinks] = useState<readonly CollaborationCharacter[]>(characters);
  const [inviteUrl, setInviteUrl] = useState("");
  const [linkedInvite, setLinkedInvite] = useState(() => typeof window === "undefined" ? undefined : parsePlayerInviteHash(window.location.hash));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState<CollaborationCharacter>();
  // Ficha de jogador é dele: o mestre ajusta PV e condições, mas não edita nem exclui a ficha.
  const ownsSheet = (character: CollaborationCharacter) => !character.ownerUid || character.ownerUid === actorId || character.ownerUid === localActorId;
  const [deletingCharacter, setDeletingCharacter] = useState<CollaborationCharacter>();
  const [unlinkTarget, setUnlinkTarget] = useState<UnlinkTarget>();
  const [deleteError, setDeleteError] = useState<string>();
  const [editingError, setEditingError] = useState<string>();
  const [hpValue, setHpValue] = useState(0);
  const [tempHpValue, setTempHpValue] = useState(0);
  const [conditionIds, setConditionIds] = useState<readonly string[]>([]);
  const [exhaustionLevel, setExhaustionLevel] = useState(1);
  const [alignmentValue, setAlignmentValue] = useState<Alignment | undefined>(undefined);
  const [adjustments, setAdjustments] = useState<readonly CampaignCharacterAdjustment[]>([]);
  const [adjustmentTarget, setAdjustmentTarget] = useState<CampaignAdjustmentTarget>("armor-class");
  const [adjustmentAmount, setAdjustmentAmount] = useState(1);
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const [masterTab, setMasterTab] = useState<MasterTab>("overview");
  const masterTabRefs = useRef<Partial<Record<MasterTab, HTMLButtonElement | null>>>({});
  const selectedCampaign = campaigns.find((campaign) => String(campaign.id) === selectedId);
  const sync = syncCopy(syncState);

  useEffect(() => {
    setSelectedId(activeCampaignId ? String(activeCampaignId) : String(campaigns[0]?.id ?? ""));
  }, [activeCampaignId, campaigns]);

  useEffect(() => setCharacterLinks((current) => {
    const unchanged = current.length === characters.length && current.every((item, index) => {
      const next = characters[index];
      return next !== undefined && item.id === next.id && item.campaignId === next.campaignId && item.revision === next.revision && item.ownerUid === next.ownerUid && item.portraitUrl === next.portraitUrl;
    });
    return unchanged ? current : characters;
  }), [characters]);

  useEffect(() => {
    const updateInvite = () => setLinkedInvite(parsePlayerInviteHash(window.location.hash));
    window.addEventListener("hashchange", updateInvite);
    return () => window.removeEventListener("hashchange", updateInvite);
  }, []);

  useEffect(() => setInviteUrl(""), [selectedCampaign?.id]);

  async function loadMembers() {
    if (!membership || !actorId) { setMembers([]); setInvitations([]); return; }
    const received = await membership.listReceivedInvitations(actorId);
    if (received.ok) setInvitations(received.value);
    else setMessage(received.error.message);
    if (!selectedCampaign) { setMembers([]); return; }
    if (!session && localActor) {
      await membership.ensureAccount({ actorId, email: null, displayName: localActor.displayName });
      await membership.ensureCampaignOwner({ actorId, campaignId: selectedCampaign.id });
    }
    const selectedResult = await membership.listMemberships({ actorId, campaignId: selectedCampaign.id });
    if (selectedResult?.ok) setMembers(selectedResult.value);
    else if (!selectedResult.ok) setMessage(selectedResult.error.message);
  }

  useEffect(() => { void loadMembers(); }, [membership, actorId, localActorId, selectedCampaign?.id, session?.uid, syncHydration]);

  const ownMembership = useMemo(() => members.find((item) => item.accountId === actorId), [actorId, members]);
  const isMaster = ownMembership?.role === "master" && ownMembership.status === "active";
  const partyCharacters = characterLinks.filter((character) => character.campaignId === selectedCampaign?.id);
  function participantName(member: Membership): string {
    if (member.accountId === actorId) return "Você";
    if (member.accountId === localActorId) return localActor?.displayName || "Identidade local deste dispositivo";
    const character = partyCharacters.find((entry) => entry.ownerUid === member.accountId && entry.playerName?.trim());
    return character?.playerName?.trim() || (member.role === "master" ? "Mestre" : "Jogador");
  }
  const linkablePlayerCharacters = characterLinks.filter((character) => !character.campaignId && (character.ownerUid === actorId || (!character.ownerUid && character.id === activeCharacterId)));
  const attentionCharacters = partyCharacters.filter((character) => vitality(character) === "critical" || vitality(character) === "wounded" || Boolean(character.conditions?.length) || Boolean(character.pendingResolutions) || Boolean(character.adjustments?.some((adjustment) => adjustment.amount < 0)));
  const activeConditions = partyCharacters.reduce((total, character) => total + (character.conditions?.length ?? 0), 0);
  const concentratingCharacters = partyCharacters.filter((character) => character.concentration).length;

  function handleMasterTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, current: MasterTab) {
    const currentIndex = masterTabOptions.findIndex(([id]) => id === current);
    let nextIndex: number;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % masterTabOptions.length;
    else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + masterTabOptions.length) % masterTabOptions.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = masterTabOptions.length - 1;
    else return;
    event.preventDefault();
    const nextTab = masterTabOptions[nextIndex]?.[0];
    if (!nextTab) return;
    setMasterTab(nextTab);
    masterTabRefs.current[nextTab]?.focus();
  }

  async function createInviteLink() {
    if (!membership || !selectedCampaign || !session) return;
    setBusy(true); setMessage(undefined); setInviteUrl("");
    const result = await membership.createPlayerInviteLink({ actorId: asAccountId(session.uid), campaignId: selectedCampaign.id });
    setBusy(false);
    if (!result.ok) { setMessage(result.error.message); return; }
    setInviteUrl(playerInviteUrl(window.location.origin, result.value.campaignId, result.value.token));
    setMessage("Link criado. Expira em 7 dias ou após o primeiro uso.");
  }

  async function copyInviteLink() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setMessage("Link copiado.");
    } catch {
      setMessage("Copie o link exibido.");
    }
  }

  async function revokeInviteLink() {
    if (!membership || !session || !selectedCampaign || !inviteUrl) return;
    const link = parsePlayerInviteHash(new URL(inviteUrl).hash);
    if (!link || link.campaignId !== selectedCampaign.id) {
      setMessage("Não foi possível identificar este link de convite.");
      return;
    }
    setBusy(true); setMessage(undefined);
    const result = await membership.revokePlayerInviteLink({
      actorId: asAccountId(session.uid),
      campaignId: link.campaignId,
      token: link.token,
    });
    setBusy(false);
    if (!result.ok) { setMessage(result.error.message); return; }
    setInviteUrl("");
    setMessage("Link desativado.");
  }

  async function acceptLinkedInvite() {
    if (!membership || !session || !linkedInvite) return;
    setBusy(true); setMessage(undefined);
    const result = await membership.acceptPlayerInviteLink({
      accountId: asAccountId(session.uid),
      campaignId: linkedInvite.campaignId,
      token: linkedInvite.token,
    });
    setBusy(false);
    if (!result.ok) { setMessage(result.error.message); return; }
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    setLinkedInvite(undefined);
    setMessage("Convite aceito. Atualizando a campanha…");
    await onRefreshSync?.();
    if (selectedCampaign?.id === result.value.campaignId) await loadMembers();
  }

  const inviteLinkResult = inviteUrl ? <div className={styles.inviteLinkResult}><code>{inviteUrl}</code><div className={styles.inviteLinkActions}><Button size="sm" variant="secondary" disabled={busy} onClick={() => void copyInviteLink()}>Copiar link</Button><Button size="sm" variant="danger" disabled={busy} onClick={() => void revokeInviteLink()}>Desativar link</Button></div></div> : null;

  async function revoke(accountId: string) {
    if (!membership || !actorId || !selectedCampaign) return;
    setBusy(true); setMessage(undefined);
    const result = await membership.revokeMembership({ actorId, campaignId: selectedCampaign.id, playerAccountId: asAccountId(accountId) });
    setBusy(false);
    if (!result.ok) setMessage(result.error.message);
    else { setMessage("Acesso revogado."); await loadMembers(); }
  }

  async function accept(campaignId: string) {
    if (!membership || !actorId) return;
    setBusy(true); setMessage(undefined);
    const result = await membership.acceptInvite({ actorId, campaignId: asUuid(campaignId), playerAccountId: actorId });
    setBusy(false);
    if (!result.ok) setMessage(result.error.message);
    else { setMessage("Convite aceito. Atualizando os dados da campanha…"); await onRefreshSync?.(); await loadMembers(); }
  }

  async function refreshInvitations() {
    setBusy(true);
    try { await onRefreshSync?.(); await loadMembers(); }
    finally { setBusy(false); }
  }

  async function linkCharacter(character: CollaborationCharacter) {
    if (!selectedCampaign || !onLinkCharacter) return;
    setBusy(true); setMessage(undefined);
    const result = await onLinkCharacter(character.id, selectedCampaign.id, character.revision);
    setBusy(false);
    if (!result.ok) { setMessage(result.error.message); return; }
    setCharacterLinks((current) => current.map((item) => item.id === character.id ? { ...item, campaignId: selectedCampaign.id, revision: result.value } : item));
    setMessage("Personagem vinculado à campanha.");
  }

  function askUnlink(character: CollaborationCharacter) {
    if (!selectedCampaign) return;
    setUnlinkTarget({ id: character.id, name: character.name || "Personagem sem nome", campaignName: selectedCampaign.name, playerOwned: !ownsSheet(character) });
  }

  /** Devolve a mensagem de erro, ou nada se deu certo. */
  async function unlinkCharacter(characterId: Uuid): Promise<string | undefined> {
    // Lê a ficha de agora: ela pode ter mudado de revisão enquanto a confirmação estava aberta.
    const character = characterLinks.find((item) => item.id === characterId);
    if (!selectedCampaign || !onUnlinkCharacter || character?.campaignId !== selectedCampaign.id) return "Esta ficha não está mais nesta campanha.";
    setBusy(true); setMessage(undefined);
    const result = await onUnlinkCharacter(character.id, selectedCampaign.id, character.revision).finally(() => setBusy(false));
    if (!result.ok) return result.error.message;
    // Ficha de outro jogador sai deste aparelho junto com a mesa; a própria volta para a lista sem campanha.
    setCharacterLinks((current) => ownsSheet(character)
      ? current.map((item) => item.id === character.id ? { ...item, campaignId: undefined, revision: result.value } : item)
      : current.filter((item) => item.id !== character.id));
    setMessage(ownsSheet(character) ? "Personagem desvinculado da campanha." : "Personagem desvinculado da campanha; a ficha continua com o jogador.");
    return undefined;
  }

  const unlinkModal = unlinkTarget ? <UnlinkCharacterModal key={String(unlinkTarget.id)} target={unlinkTarget} onClose={() => setUnlinkTarget(undefined)} onUnlink={() => unlinkCharacter(unlinkTarget.id)} /> : null;

  function openCharacterEdit(character: CollaborationCharacter) {
    setEditingCharacter(character);
    setEditingError(undefined);
    setHpValue(character.hitPoints?.current ?? 0);
    setTempHpValue(character.hitPoints?.temporary ?? 0);
    setConditionIds(character.conditionIds ?? []);
    setExhaustionLevel(character.exhaustionLevel ?? 1);
    setAlignmentValue(character.alignment);
    setAdjustments(character.adjustments ?? []);
    setAdjustmentTarget("armor-class"); setAdjustmentAmount(1); setAdjustmentReason("");
    autosaveSession.current = {
      id: character.id,
      revision: character.revision,
      maxHp: character.hitPoints?.maximum,
      baseline: normalizeDraft({ hp: character.hitPoints?.current ?? 0, tempHp: character.hitPoints?.temporary ?? 0, conditionIds: character.conditionIds ?? [], exhaustionLevel: character.exhaustionLevel, adjustments: character.adjustments ?? [], alignment: character.alignment }),
    };
    setHpMaximum(character.hitPoints?.maximum);
    setPins([]);
    setSaveStatus("idle");
  }

  function addAdjustment() {
    if (!Number.isInteger(adjustmentAmount) || adjustmentAmount === 0 || Math.abs(adjustmentAmount) > 20 || !adjustmentReason.trim()) return;
    setAdjustments((current) => [...current, { id: asUuid(crypto.randomUUID()), target: adjustmentTarget, amount: adjustmentAmount, reason: adjustmentReason.trim() }]);
    setAdjustmentAmount(1); setAdjustmentReason("");
  }

  // Autosave do diálogo "Ajustar estado": cada mudança vai ao servidor sozinha, em fila, sem botão de salvar.
  const draft = useMemo<SheetDraft>(() => normalizeDraft({ hp: hpValue, tempHp: tempHpValue, conditionIds, exhaustionLevel, adjustments, alignment: alignmentValue }), [hpValue, tempHpValue, conditionIds, exhaustionLevel, adjustments, alignmentValue]);
  const [saveStatus, setSaveStatus] = useState<"idle" | "pending" | "saving" | "saved">("idle");
  const autosaveSession = useRef<{ readonly id: Uuid; readonly revision: Revision; readonly baseline: SheetDraft; readonly maxHp?: number } | undefined>(undefined);
  // Máximo atual de PV: muda quando a exaustão ou a forma mudam; vem de cada salvamento.
  const [hpMaximum, setHpMaximum] = useState<number | undefined>(undefined);
  // Explicações de regras fixadas no diálogo do mestre (só no desktop).
  const lookupRule = useRuleLookup();
  const wideScreen = useWideScreen();
  const [pins, setPins] = useState<readonly ConditionPin[]>([]);
  const draftRef = useRef<SheetDraft>(draft);
  const saveChain = useRef<Promise<"saved" | "failed">>(Promise.resolve("saved"));

  useEffect(() => { draftRef.current = draft; }, [draft]);

  function applyDraft(next: SheetDraft) {
    setHpValue(next.hp); setTempHpValue(next.tempHp); setConditionIds(next.conditionIds);
    if (next.exhaustionLevel !== undefined) setExhaustionLevel(next.exhaustionLevel);
    setAdjustments(next.adjustments); setAlignmentValue(next.alignment);
  }

  async function saveOnce(): Promise<"saved" | "failed"> {
    const session = autosaveSession.current;
    const latest = draftRef.current;
    if (!session || !latest || !onUpdateCharacter) return "saved";
    if (sameDraft(latest, session.baseline)) { setSaveStatus("saved"); return "saved"; }
    const problem = draftProblem(latest, session.maxHp);
    if (problem) { setEditingError(problem); setSaveStatus("pending"); return "failed"; }
    setEditingError(undefined); setSaveStatus("saving");
    const sent = normalizeDraft(latest);
    const base = session.baseline;
    const result = await onUpdateCharacter(session.id, session.revision, {
      hp: sent.hp, tempHp: sent.tempHp, conditionIds: sent.conditionIds, adjustments: sent.adjustments, alignment: sent.alignment,
      ...(sent.exhaustionLevel !== undefined ? { exhaustionLevel: sent.exhaustionLevel } : {}),
      opened: { hp: base.hp, tempHp: base.tempHp, conditionIds: base.conditionIds, adjustments: base.adjustments, alignment: base.alignment, ...(base.exhaustionLevel !== undefined ? { exhaustionLevel: base.exhaustionLevel } : {}) },
    });
    if (autosaveSession.current !== session) return "saved"; // o diálogo foi fechado ou trocado durante o envio
    if (!result.ok) { setEditingError(result.error.message); setSaveStatus("pending"); return "failed"; }
    const server = normalizeDraft({ hp: result.value.hitPoints.current, tempHp: result.value.hitPoints.temporary, conditionIds: result.value.conditionIds, exhaustionLevel: result.value.exhaustionLevel, adjustments: result.value.adjustments, alignment: result.value.alignment });
    const reconciled = reconcileSaved(base, sent, server, draftRef.current);
    autosaveSession.current = { ...session, revision: result.value.revision, baseline: reconciled.baseline, maxHp: result.value.hitPoints.maximum };
    setHpMaximum(result.value.hitPoints.maximum);
    applyDraft(reconciled.draft);
    setCharacterLinks((current) => current.map((character) => character.id === session.id ? { ...character, ...result.value } : character));
    setSaveStatus("saved");
    return "saved";
  }

  function persistDraft(): Promise<"saved" | "failed"> {
    saveChain.current = saveChain.current.then(saveOnce).catch(() => { setEditingError("Não foi possível salvar. Tente de novo."); setSaveStatus("pending"); return "failed" as const; });
    return saveChain.current;
  }
  const persistRef = useRef(persistDraft);
  persistRef.current = persistDraft;

  useEffect(() => {
    const session = autosaveSession.current;
    if (!session || !editingCharacter) return;
    if (sameDraft(draft, session.baseline)) {
      // Voltou ao que já está salvo (ou nunca mudou): nada a enviar.
      setSaveStatus((current) => (current === "pending" ? "saved" : current));
      return;
    }
    setSaveStatus("pending");
    const timer = window.setTimeout(() => { void persistRef.current(); }, 700);
    return () => window.clearTimeout(timer);
    // Dispara a cada mudança do rascunho ou ao trocar de ficha; o restante é lido pelas refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, editingCharacter?.id]);

  async function closeCharacterEdit() {
    if (!autosaveSession.current) { setEditingCharacter(undefined); return; }
    const outcome = await persistDraft();
    if (outcome === "failed") return; // fica aberto com a mensagem de erro e o que falta salvar
    autosaveSession.current = undefined;
    setEditingCharacter(undefined);
    setMessage("Estado do personagem atualizado.");
  }

  if (!membership || !actorId) return <section className={styles.panel} aria-labelledby="collaboration-title"><header className={styles.hero}><div><p className={styles.eyebrow}>MESA COMPARTILHADA</p><h1 id="collaboration-title" className={styles.title} tabIndex={-1}>Colaboração</h1><p className={styles.intro}>Convites, participantes e fichas ligadas à campanha.</p></div><CampaignSigil aria-hidden="true" /></header><InlineStatus tone="info">A identidade local ainda não está disponível. Entre em uma conta se quiser sincronizar; seus dados continuam neste dispositivo.</InlineStatus></section>;

  if (view === "characters") {
    const unlinkedCharacters = characterLinks.filter((character) => !character.campaignId);
    const maxHp = hpMaximum;
    // Cards de regra: lateral direita/esquerda (AppModal) e flutuantes; fechar um tira só a sua explicação.
    const cardFor = (pin: ConditionPin) => {
      const option = conditionOptions.find((entry) => String(entry.ref.entityId) === pin.id);
      const detail = option ? lookupRule?.({ category: "condition", title: option.name, entityId: pin.id }) : undefined;
      const close = () => setPins((current) => current.filter((entry) => entry.id !== pin.id));
      return { name: option?.name ?? pin.id, detail, close };
    };
    const sideCard = (pin: ConditionPin) => {
      const card = cardFor(pin);
      return { title: `Regra · ${card.name}`, onClose: card.close, children: <ConditionInfoBody detail={card.detail} /> };
    };
    const rightPin = pins.find((pin) => pin.dock === "right");
    const leftPin = pins.find((pin) => pin.dock === "left");
    const floatingPins = pins.filter((pin) => pin.dock === "float");
    const pinnedProps = {
      ...(wideScreen && rightPin ? { aside: sideCard(rightPin) } : {}),
      ...(wideScreen && leftPin ? { asideStart: sideCard(leftPin) } : {}),
      ...(wideScreen && floatingPins.length > 0 ? {
        floating: floatingPins.map((pin, index) => {
          const card = cardFor(pin);
          return <FloatingInfoCard key={pin.id} title={`Regra · ${card.name}`} detail={card.detail} start={{ x: Math.max(16, window.innerWidth - 400 - index * 24), y: 152 + index * 40 }} onClose={card.close} />;
        }),
      } : {}),
    };
    const stepHp = (delta: number) => setHpValue((value) => Math.max(0, Math.min(maxHp ?? Number.MAX_SAFE_INTEGER, (Number.isFinite(value) ? value : 0) + delta)));
    const metrics = [
      { label: "Personagens", value: partyCharacters.length, icon: <GiThreeFriends aria-hidden="true" /> },
      { label: "Precisam de atenção", value: attentionCharacters.length, icon: <GiHazardSign aria-hidden="true" />, alert: attentionCharacters.length > 0 },
      { label: "Condições ativas", value: activeConditions, icon: <GiPoisonBottle aria-hidden="true" /> },
      { label: "Concentração", value: concentratingCharacters, icon: <GiBrain aria-hidden="true" /> },
    ];
    return <section className={styles.masterPage} aria-labelledby="campaign-characters-title">
      <header className={styles.masterHero}>
        <img className={styles.masterHeroArt} src={heroArt} alt="" aria-hidden="true" />
        <span className={styles.masterHeroFade} aria-hidden="true" />
        <div className={styles.masterHeroCopy}>
          <p className={styles.masterEyebrow}>Mesa do mestre</p>
          <h1 id="campaign-characters-title">Personagens</h1>
          <p className={styles.masterHeroSubtitle}>{selectedCampaign ? <>Os heróis de <strong>{selectedCampaign.name}</strong></> : "Nenhuma campanha selecionada"}</p>
          <span className={styles.masterHeroDivider} aria-hidden="true"><span /><GiCrossedSwords /><span /></span>
        </div>
        {onOpenParticipants || onCreateCharacter ? <div className={styles.masterHeroActions}>
          {onOpenParticipants ? <Button variant="secondary" onClick={onOpenParticipants}>Convidar jogadores</Button> : null}
          {onCreateCharacter ? <Button onClick={onCreateCharacter}><Plus size={17} aria-hidden="true" /> Criar ficha</Button> : null}
        </div> : null}
      </header>
      {message ? <InlineStatus tone={message.includes("vinculado") || message.includes("atualizado") ? "success" : "error"}>{message}</InlineStatus> : null}
      {!selectedCampaign ? <div className={styles.masterEmpty}><GiCrossedSwords aria-hidden="true" /><p>Selecione ou crie uma campanha na Jornada para reunir os personagens.</p></div> : <>
        <ul className={styles.masterStats} aria-label="Resumo do grupo">
          {metrics.map((metric) => <li key={metric.label} data-alert={metric.alert ?? false}><Corners />{metric.icon}<span>{metric.label}</span><strong>{metric.value}</strong></li>)}
        </ul>

        <section className={styles.masterPanel} aria-labelledby="campaign-party-title">
          <Corners />
          <div className={styles.masterPanelHeader}>
            <h2 id="campaign-party-title" className={styles.masterPanelTitle}>O grupo</h2>
            <span className={styles.masterPanelTagline}>{partyCharacters.length} {partyCharacters.length === 1 ? "aventureiro" : "aventureiros"} na jornada</span>
          </div>
          <span className={styles.masterPanelRule} aria-hidden="true" />
          {partyCharacters.length ? <ul className={styles.characterGrid}>{partyCharacters.map((character) => <CharacterCard key={String(character.id)} character={character} onEdit={onUpdateCharacter ? () => openCharacterEdit(character) : undefined} onOpen={onOpenCharacter && ownsSheet(character) ? () => onOpenCharacter(character.id) : undefined} onView={onViewCharacter ? () => onViewCharacter(character.id) : undefined} onUnlink={onUnlinkCharacter ? () => askUnlink(character) : undefined} busy={busy} onDelete={onDeleteCharacter && ownsSheet(character) ? () => { setDeleteError(undefined); setDeletingCharacter(character); } : undefined} />)}</ul> : <div className={styles.masterEmpty}><GiThreeFriends aria-hidden="true" /><p>A campanha {selectedCampaign.name} ainda não tem aventureiros. Vincule uma ficha em “Fichas da campanha”, logo abaixo, para acompanhar vida e condições do grupo aqui.</p></div>}
        </section>

        {historyPanel}

        {onLinkCharacter || onUnlinkCharacter ? <section className={styles.masterPanel} aria-labelledby="campaign-link-title">
          <Corners />
          <div className={styles.masterPanelHeader}>
            <h2 id="campaign-link-title" className={styles.masterPanelTitle}>Fichas da campanha</h2>
            <span className={styles.masterPanelTagline}>{unlinkedCharacters.length} sem campanha</span>
          </div>
          <span className={styles.masterPanelRule} aria-hidden="true" />
          <p className={styles.masterMuted}>Associe uma ficha local à campanha para exibir seus pontos de vida e condições aqui.</p>
          {unlinkedCharacters.length ? <ul className={styles.linkList}>{unlinkedCharacters.map((character) => <li key={String(character.id)}>
            <span className={styles.linkInitials} aria-hidden="true">{character.portraitUrl || character.classId ? <img src={character.portraitUrl ?? artworkForClass(classArtworkAliases[character.classId?.toLowerCase() ?? ""] ?? character.classId).src} alt="" /> : characterInitials(character.name)}{character.totalLevel ? <span className={styles.linkLevel}>{character.totalLevel}</span> : null}</span>
            <span className={styles.linkCopy}><strong>{character.name || "Personagem sem nome"}</strong><small>{character.className || "Classe não informada"}{character.totalLevel ? ` · Nível ${character.totalLevel}` : ""}</small>{character.playerName ? <small className={styles.linkPlayer}><GiPerson aria-hidden="true" /> {character.playerName}</small> : null}</span>
            <span className={styles.linkActions}>
              {onLinkCharacter ? <button type="button" className={styles.linkButton} data-primary="true" disabled={busy} onClick={() => void linkCharacter(character)}><GiLinkedRings aria-hidden="true" /> Vincular</button> : null}
              {onOpenCharacter && ownsSheet(character) ? <button type="button" className={styles.linkButton} onClick={() => onOpenCharacter(character.id)}><GiQuillInk aria-hidden="true" /> Editar</button> : null}
              {onDeleteCharacter && ownsSheet(character) ? <button type="button" className={styles.linkButton} data-danger="true" disabled={busy} onClick={() => { setDeleteError(undefined); setDeletingCharacter(character); }}>Excluir</button> : null}
            </span>
          </li>)}</ul> : <p className={styles.masterMuted}>Não há fichas locais sem campanha.</p>}
        </section> : null}
      </>}

      {unlinkModal}
      <ConfirmModal open={Boolean(deletingCharacter)} title="Excluir ficha" targetName={deletingCharacter?.name || "Personagem sem nome"} description={`${deleteError ? `${deleteError} ` : ""}Esta ação apaga a ficha (atributos, PV, equipamento) deste aparelho e não pode ser desfeita.`} confirmLabel="Excluir ficha" destructive busy={busy} onClose={() => { if (!busy) setDeletingCharacter(undefined); }} onConfirm={() => { const target = deletingCharacter; if (!target || !onDeleteCharacter) return; setBusy(true); void onDeleteCharacter(target).then((result) => { setBusy(false); if (result.ok) setDeletingCharacter(undefined); else setDeleteError(result.error.message); }); }} />
      <AppModal
        open={Boolean(editingCharacter)}
        title={`Estado de ${editingCharacter?.name ?? "personagem"}`}
        onClose={() => void closeCharacterEdit()}
        {...pinnedProps}
      >
        <div className={styles.vitalsForm}>
          {editingError ? <InlineStatus tone="error" assertive>{editingError}</InlineStatus> : null}
          <section className={styles.vitalsBlock} aria-label="Pontos de vida">
            <div className={styles.vitalsSummary}>
              <span><GiHearts aria-hidden="true" /> Pontos de vida</span>
              <strong>{hpValue + Math.max(0, tempHpValue)}{maxHp !== undefined ? ` / ${maxHp}` : ""}</strong>
            </div>
            {maxHp ? <div className={styles.cardHpBar} aria-hidden="true">
              <span className={styles.cardHpFill} style={{ width: `${(Math.max(0, Math.min(hpValue, maxHp)) / (maxHp + Math.max(0, tempHpValue))) * 100}%` }} />
              {tempHpValue > 0 ? <span className={styles.cardHpTemp} style={{ width: `${(tempHpValue / (maxHp + tempHpValue)) * 100}%` }} /> : null}
            </div> : null}
            <div className={styles.vitalsFields}>
              <CommitNumberInput label="Pontos de vida" value={hpValue} min={0} {...(maxHp === undefined ? {} : { max: maxHp })} onCommit={setHpValue} onReject={setEditingError} />
              <CommitNumberInput label="PV temporários" value={tempHpValue} min={0} onCommit={setTempHpValue} onReject={setEditingError} />
            </div>
            <div className={styles.hpSteps} role="group" aria-label="Ajuste rápido de PV">
              {[-5, -1, 1, 5].map((delta) => <button type="button" key={delta} data-tone={delta < 0 ? "damage" : "heal"} onClick={() => stepHp(delta)}>{delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`}</button>)}
              {maxHp !== undefined ? <button type="button" data-tone="heal" onClick={() => setHpValue(maxHp)}>Cheio</button> : null}
            </div>
          </section>
          <label className={styles.alignmentField}>
            <span>Tendência</span>
            <select value={alignmentValue ?? ""} onChange={(event) => setAlignmentValue((event.currentTarget.value || undefined) as Alignment | undefined)}>
              <option value="">Não definida</option>
              {(Object.keys(ALIGNMENT_LABELS) as Alignment[]).map((value) => <option key={value} value={value}>{ALIGNMENT_LABELS[value]}</option>)}
            </select>
            <small>Mude quando algo na campanha alterar a tendência (ex.: a influência de um plano).</small>
          </label>
          <MasterConditionsField
            options={conditionOptions}
            selectedIds={conditionIds}
            exhaustionLevel={exhaustionLevel}
            onChangeIds={(next) => { setPins((current) => unpinRemoved(current, conditionIds, next)); setConditionIds(next); }}
            onChangeLevel={setExhaustionLevel}
            pins={pins}
            onTogglePin={(id) => setPins((current) => togglePin(current, id))}
            pinsEnabled={wideScreen}
          />
          <section className={styles.adjustmentsField} aria-label="Bônus e penalidades">
            <h3>Bônus e penalidades</h3>
            <p>Valores positivos dão bônus; valores negativos aplicam penalidades às rolagens e defesas.</p>
            {adjustments.length ? <ul>{adjustments.map((adjustment) => <li key={String(adjustment.id)} data-kind={adjustment.amount > 0 ? "buff" : "debuff"}><span><strong>{adjustmentLabel(adjustment.target)} {adjustment.amount > 0 ? "+" : ""}{adjustment.amount}</strong><small>{adjustment.reason}</small></span><Button size="sm" variant="ghost" aria-label={`Remover ajuste ${adjustment.reason}`} onClick={() => setAdjustments((current) => current.filter((item) => item.id !== adjustment.id))}>Remover</Button></li>)}</ul> : null}
            <div className={styles.adjustmentInputs}>
              <label>Aplicar em<select value={adjustmentTarget} onChange={(event) => setAdjustmentTarget(event.currentTarget.value as CampaignAdjustmentTarget)}>{adjustmentTargets.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
              <Input label="Valor (+ ou −)" type="number" min={-20} max={20} value={adjustmentAmount} onChange={(event) => setAdjustmentAmount(Number(event.target.value))} />
              <Input label="Motivo" maxLength={80} value={adjustmentReason} onChange={(event) => setAdjustmentReason(event.target.value)} placeholder="Ex.: bênção, maldição, cobertura" />
              <Button size="sm" variant="secondary" disabled={!Number.isInteger(adjustmentAmount) || adjustmentAmount === 0 || Math.abs(adjustmentAmount) > 20 || !adjustmentReason.trim()} onClick={addAdjustment}>Adicionar ajuste</Button>
            </div>
          </section>
          <div className={styles.vitalsActions}>
            <p className={styles.saveStatus} role="status" aria-live="polite" data-status={saveStatus}>{({ idle: "", pending: "Alterações ainda não salvas", saving: "Salvando…", saved: "Salvo automaticamente" } as const)[saveStatus]}</p>
            <Button busy={saveStatus === "saving"} onClick={() => void closeCharacterEdit()}>Concluir</Button>
          </div>
        </div>
      </AppModal>
    </section>;
  }

  if (view === "participants") return <section className={styles.focusedPage} aria-labelledby="campaign-participants-title">
    <header className={styles.focusedHeader}><div><p className={styles.eyebrow}>JORNADA · MESA COMPARTILHADA</p><h1 id="campaign-participants-title">Participantes</h1><p>{selectedCampaign ? `Pessoas convidadas para ${selectedCampaign.name}.` : "Convites recebidos e participação nas campanhas."}</p></div><div className={styles.focusedActions}>{session && onRefreshSync ? <Button variant="secondary" disabled={busy} onClick={() => void refreshInvitations()}>Sincronizar agora</Button> : null}{isMaster && selectedCampaign ? <Button onClick={() => setInviteOpen(true)}><Plus size={17} aria-hidden="true" /> Convidar jogador</Button> : null}</div></header>
    {syncState === "error" && syncMessage ? <InlineStatus tone="warning">{syncMessage}</InlineStatus> : null}
    {message ? <InlineStatus tone={messageTone(message)}>{message}</InlineStatus> : null}
    {isMaster && !session ? <InlineStatus tone="warning">Esta mesa está em modo local. Convites feitos aqui não chegam a outro navegador. Entre na conta do mestre para usar a sincronização.</InlineStatus> : null}
    {linkedInvite ? <SectionCard heading="Convite recebido" headingLevel={2}><p>Você recebeu um link para entrar em uma campanha.</p>{session ? <Button busy={busy} disabled={busy} onClick={() => void acceptLinkedInvite()}>Aceitar convite</Button> : <div><p>Entre em uma conta para aceitar; depois volte a esta aba.</p>{onOpenAccount ? <Button variant="secondary" onClick={onOpenAccount}>Entrar na conta</Button> : null}</div>}</SectionCard> : null}
    {invitations.length ? <SectionCard heading="Convites recebidos" headingLevel={2}><ul className={styles.memberList}>{invitations.map((item) => <li key={`${item.campaignId}:${item.accountId}`} className={styles.member}><span>Convite para {campaigns.find((entry) => entry.id === item.campaignId)?.name ?? `campanha ${String(item.campaignId).slice(0, 8)}`}</span><Button size="sm" disabled={busy} onClick={() => void accept(String(item.campaignId))}>Aceitar convite</Button></li>)}</ul></SectionCard> : null}
    {selectedCampaign ? <div className={styles.participantPanel}><div className={styles.statusLine}><InlineStatus tone={sync.tone}>{sync.label}</InlineStatus><span>{sync.description}</span></div>{members.length ? <ul className={styles.memberList}>{members.map((item) => <li key={`${item.campaignId}:${item.accountId}`} className={styles.member}><div><strong>{participantName(item)}</strong><span>{item.role === "master" ? "Mestre" : "Jogador"} · {statusLabel(item.status)}</span>{item.role === "player" ? partyCharacters.filter((character) => character.ownerUid === item.accountId).length ? partyCharacters.filter((character) => character.ownerUid === item.accountId).map((character) => <span key={String(character.id)}>Ficha: {character.name || "Personagem sem nome"}</span>) : <span>Ficha ainda não vinculada</span> : null}</div>{isMaster && item.role === "player" && item.status !== "revoked" ? <Button size="sm" variant="danger" disabled={busy} onClick={() => void revoke(item.accountId)}>Revogar</Button> : null}</li>)}</ul> : <p className={styles.empty}>Nenhum participante registrado nesta campanha.</p>}</div> : <p className={styles.emptyRoster}>Crie ou selecione uma campanha na Visão geral.</p>}
    {selectedCampaign && ownMembership?.role === "player" && ownMembership.status === "active" && onLinkCharacter ? <section className={styles.linkSection} aria-labelledby="player-character-link-title"><div><h2 id="player-character-link-title">Minha ficha na campanha</h2><p>Escolha sua ficha neste dispositivo. O convite não vincula automaticamente um personagem à sua conta.</p></div>{partyCharacters.filter((character) => character.ownerUid === actorId || (!character.ownerUid && character.id === activeCharacterId)).map((character) => <p key={String(character.id)} className={styles.helper}>{character.name || "Personagem sem nome"} · Vinculado à campanha</p>)}{linkablePlayerCharacters.length ? <ul className={styles.characterList}>{linkablePlayerCharacters.map((character) => <li key={String(character.id)} className={styles.character}><div><strong>{character.name || "Personagem sem nome"}</strong>{(character.classDetail ?? character.className) ? <span>{character.classDetail ?? character.className}</span> : null}</div><Button size="sm" disabled={busy} onClick={() => void linkCharacter(character)}>Vincular minha ficha</Button></li>)}</ul> : null}{!linkablePlayerCharacters.length && !partyCharacters.some((character) => character.ownerUid === actorId || (!character.ownerUid && character.id === activeCharacterId)) ? <p className={styles.empty}>Selecione sua ficha em Configurações para vinculá-la à campanha.</p> : null}</section> : null}
    <AppModal open={inviteOpen} title="Convidar jogador" onClose={() => setInviteOpen(false)}><div className={styles.inviteModal}><p>Crie um link de convite. Ele serve para quantos jogadores você quiser, vale por 7 dias e cada jogador precisa entrar em uma conta para aceitar.</p><Button busy={busy} disabled={busy || !session} onClick={() => void createInviteLink()}>{inviteUrl ? "Gerar outro link" : "Gerar link de convite"}</Button>{inviteLinkResult}<div><Button type="button" variant="ghost" onClick={() => setInviteOpen(false)}>Fechar</Button></div></div></AppModal>
  </section>;

  return <section className={styles.panel} aria-labelledby="collaboration-title">
    <header className={styles.hero}><div><p className={styles.eyebrow}>{isMaster ? "CENTRAL DE CAMPANHA" : "MESA COMPARTILHADA"}</p><h1 id="collaboration-title" className={styles.title} tabIndex={-1}>{isMaster ? "Mesa do mestre" : "Colaboração"}</h1><p className={styles.intro}>{session ? "Convites e alterações ficam locais primeiro e podem sincronizar com sua conta." : "Você está usando uma identidade local persistente. Mestre, jogadores e convites ficam neste dispositivo até uma conta ser vinculada."}</p></div><CampaignSigil aria-hidden="true" /></header>
    <div className={styles.statusLine}><InlineStatus tone={sync.tone}>{sync.label}</InlineStatus><span>{sync.description}</span>{syncState === "offline" ? <WifiSlash size={18} aria-label="Sem conexão" /> : syncState === "pending" ? <ArrowsClockwise size={18} aria-label="Sincronização pendente" /> : null}{session && onRefreshSync ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => void refreshInvitations()}>Sincronizar agora</Button> : null}</div>
    {syncState === "error" && syncMessage ? <InlineStatus tone="warning">{syncMessage}</InlineStatus> : null}
    {isMaster && selectedCampaign ? <section className={styles.masterOverview} aria-labelledby="master-overview-title">
      <header className={styles.masterHeading}>
        <div><p className={styles.eyebrow}>ESTADO DA COMPANHIA</p><h2 id="master-overview-title">{selectedCampaign.name}</h2><p>{partyCharacters.length} {partyCharacters.length === 1 ? "personagem vinculado" : "personagens vinculados"} à campanha.</p></div>
        <div className={styles.masterActions}><span className={styles.masterBadge}>Mestre ativo</span>{onOpenSession ? <Button variant="secondary" onClick={() => onOpenSession(selectedCampaign.id)}><GiCrossedSwords aria-hidden="true" /> Abrir sessões</Button> : null}</div>
      </header>
      <nav className={styles.masterTabs} role="tablist" aria-label="Espaços do mestre">
        {masterTabOptions.map(([id, label]) => <button key={id} ref={(element) => { masterTabRefs.current[id] = element; }} id={`master-tab-${id}`} type="button" role="tab" aria-controls={`master-panel-${id}`} aria-selected={masterTab === id} tabIndex={masterTab === id ? 0 : -1} onClick={() => setMasterTab(id)} onKeyDown={(event) => handleMasterTabKeyDown(event, id)}>{label}{id === "characters" ? <span>{partyCharacters.length}</span> : id === "participants" ? <span>{members.filter((member) => member.role === "player" && member.status === "active").length}</span> : null}</button>)}
      </nav>
      {masterTab === "overview" ? <div className={styles.masterMetrics} aria-label="Resumo do grupo">
        <div><span>Personagens</span><strong>{partyCharacters.length}</strong></div>
        <div data-alert={attentionCharacters.length > 0}><span>Precisam de atenção</span><strong>{attentionCharacters.length}</strong></div>
        <div><span>Condições ativas</span><strong>{activeConditions}</strong></div>
        <div><span>Concentração</span><strong>{concentratingCharacters}</strong></div>
      </div> : null}
      <div className={styles.masterWorkspace} id={masterTab === "participants" ? undefined : `master-panel-${masterTab}`} role={masterTab === "participants" ? undefined : "tabpanel"} aria-labelledby={masterTab === "participants" ? undefined : `master-tab-${masterTab}`} tabIndex={masterTab === "participants" ? undefined : 0}>
        {masterTab === "characters" ? <section className={styles.partySection}>
          <div className={styles.partyHeading}><div><h3>Elenco da campanha</h3><p>Vida, defesa e efeitos ativos de cada ficha.</p></div><span>{partyCharacters.length} fichas</span></div>
          {partyCharacters.length ? <ul className={styles.rosterList}>{partyCharacters.map((character) => <CharacterStatusRow key={String(character.id)} character={character} />)}</ul> : <p className={styles.emptyRoster}>O elenco ainda está vazio. Vincule fichas em “Vincular personagens”, abaixo, para ver vida, defesa e efeitos de cada personagem.</p>}
        </section> : null}
        {masterTab === "overview" ? <aside className={styles.attentionPanel} aria-labelledby="attention-title">
          <p className={styles.eyebrow}>VIGILÂNCIA</p><h3 id="attention-title">Pontos de atenção</h3>
          {attentionCharacters.length ? <ul className={styles.attentionList}>{attentionCharacters.map((character) => <li key={String(character.id)}><strong>{character.name}</strong><span>{vitalityLabel(vitality(character))}{character.conditions?.length ? ` · ${character.conditions.length} condição${character.conditions.length === 1 ? "" : "ões"}` : ""}{character.pendingResolutions ? ` · ${character.pendingResolutions} decisão pendente` : ""}</span></li>)}</ul> : <p className={styles.allClear}>Nenhum alerta de vida ou condição no grupo.</p>}
          {onOpenSession ? <Button variant="secondary" onClick={() => onOpenSession(selectedCampaign.id)}>Ver sessões e presença</Button> : null}
        </aside> : null}
        {masterTab === "sessions" ? <section className={styles.sessionsIntro}><div><p className={styles.eyebrow}>CONTROLE DA MESA</p><h3>Presença, iniciativa e andamento</h3><p>Abra o registro da campanha para iniciar uma sessão, acompanhar quem está presente e organizar os turnos do encontro.</p></div>{onOpenSession ? <Button onClick={() => onOpenSession(selectedCampaign.id)}><GiCrossedSwords aria-hidden="true" /> Abrir mesa e sessões</Button> : null}</section> : null}
      </div>
    </section> : null}
    {campaigns.length === 0 ? <SectionCard heading="Campanhas" headingLevel={2}><p className={styles.empty}>Crie uma campanha para convidar jogadores.</p>{onOpenJourney ? <Button className={styles.sessionButton} onClick={onOpenJourney}>Criar campanha</Button> : null}</SectionCard> : <>
      <SectionCard heading="Campanha" headingLevel={2}><label className={styles.label} htmlFor="collaboration-campaign">Escolha a campanha</label><select id="collaboration-campaign" className={styles.select} value={selectedId} onChange={(event) => { const id = event.target.value; setSelectedId(id); if (id) onSelectCampaign?.(asUuid(id)); }}>{campaigns.map((campaign) => <option key={String(campaign.id)} value={String(campaign.id)}>{campaign.name}</option>)}</select>{onOpenSession && selectedCampaign ? <Button className={styles.sessionButton} variant="secondary" onClick={() => onOpenSession(selectedCampaign.id)}><GiCrossedSwords aria-hidden="true" /> Abrir sessões</Button> : null}</SectionCard>
      {message ? <InlineStatus tone={messageTone(message)}>{message}</InlineStatus> : null}
      {isMaster && masterTab === "participants" ? <div id="master-panel-participants" role="tabpanel" aria-labelledby="master-tab-participants" tabIndex={0}>
        <SectionCard heading="Convidar jogador" headingLevel={2}><div className={styles.inviteForm}><p>Crie um link de convite; ele serve para quantos jogadores você quiser, e cada um precisa entrar em uma conta para aceitar.</p><Button busy={busy} disabled={busy || !session} onClick={() => void createInviteLink()}>{inviteUrl ? "Gerar outro link" : "Gerar link de convite"}</Button></div>{inviteLinkResult}</SectionCard>
        <SectionCard heading="Jogadores e mestre" headingLevel={2}>
          {members.length === 0 ? <p className={styles.empty}>Nenhum vínculo encontrado neste dispositivo.</p> : <ul className={styles.memberList}>{members.map((item) => <li key={`${item.campaignId}:${item.accountId}`} className={styles.member}><div><strong>{participantName(item)}</strong><span>{item.role === "master" ? "Mestre" : "Jogador"} · {statusLabel(item.status)}</span></div>{item.role === "player" && item.status !== "revoked" ? <Button size="sm" variant="danger" disabled={busy} onClick={() => void revoke(item.accountId)}>Revogar</Button> : null}</li>)}</ul>}
        </SectionCard>
      </div> : !isMaster ? <SectionCard heading="Minha participação" headingLevel={2}>
        {members.length === 0 ? <p className={styles.empty}>Nenhum vínculo encontrado neste dispositivo.</p> : <ul className={styles.memberList}>{members.map((item) => <li key={`${item.campaignId}:${item.accountId}`} className={styles.member}><div><strong>{participantName(item)}</strong><span>{item.role === "master" ? "Mestre" : "Jogador"} · {statusLabel(item.status)}</span></div></li>)}</ul>}
      </SectionCard> : null}
      {isMaster && masterTab === "characters" && selectedCampaign && (onLinkCharacter || onUnlinkCharacter) ? <SectionCard heading="Vincular personagens" headingLevel={2}>
        <p className={styles.helper}>Escolha fichas locais para a presença das sessões. Fichas ligadas a outra campanha ficam protegidas.</p>
        {characterLinks.length === 0 ? <p className={styles.empty}>Nenhum personagem local disponível.</p> : <>
          <ul className={styles.characterList}>
            {characterLinks.filter((character) => character.campaignId === selectedCampaign.id).map((character) => <li key={String(character.id)} className={styles.character}>
              <div><strong>{character.name || "Personagem sem nome"}</strong><span>Vinculado a esta campanha</span></div>
              {onUnlinkCharacter ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => askUnlink(character)}>Desvincular</Button> : null}
            </li>)}
            {characterLinks.filter((character) => character.campaignId === undefined).map((character) => <li key={String(character.id)} className={styles.character}>
              <div><strong>{character.name || "Personagem sem nome"}</strong><span>Sem campanha</span></div>
              {onLinkCharacter ? <Button size="sm" disabled={busy} onClick={() => void linkCharacter(character)}>Vincular</Button> : null}
            </li>)}
          </ul>
          {characterLinks.some((character) => character.campaignId !== undefined && character.campaignId !== selectedCampaign.id) ? <p className={styles.protected}>Algumas fichas estão ligadas a outra campanha e não podem ser movidas por este atalho.</p> : null}
        </>}
      </SectionCard> : null}
    </>}
    {invitations.length > 0 ? <SectionCard heading="Convites recebidos" headingLevel={2}><ul className={styles.memberList}>{invitations.map((item) => <li key={`${item.campaignId}:${item.accountId}`} className={styles.member}><span><GiPerson aria-hidden="true" /> Convite para {selectedCampaign?.name ?? item.campaignId}</span><Button size="sm" disabled={busy} onClick={() => void accept(String(item.campaignId))}>Aceitar</Button></li>)}</ul></SectionCard> : null}
    {unlinkModal}
  </section>;
}
