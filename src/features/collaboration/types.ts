import type { Alignment } from "@domain/contracts/character";
import type { ReactNode } from "react";
import type { MembershipService } from "@application/membership";
import type { AuthSession } from "@application/ports/auth-port";
import type { AccountId, DefinitionRef, Uuid } from "@domain/contracts/ids";
import type { Revision } from "@domain/contracts/versioning";
import type { AppError, Result } from "@domain/contracts/errors";

export interface CollaborationCampaign {
  readonly id: Uuid;
  readonly name: string;
}

export interface CollaborationCharacter {
  readonly id: Uuid;
  readonly name: string;
  readonly ownerUid?: string;
  readonly playerName?: string;
  readonly className?: string;
  readonly classDetail?: string;
  readonly classId?: string;
  readonly portraitUrl?: string;
  readonly totalLevel?: number;
  readonly hitPoints?: { readonly current: number; readonly temporary: number; readonly maximum?: number };
  readonly armorClass?: number;
  readonly initiative?: number;
  readonly conditions?: readonly string[];
  readonly conditionIds?: readonly string[];
  /** Nível de Exaustão (1–6), quando a ficha tem a condição. */
  readonly exhaustionLevel?: number;
  readonly adjustments?: readonly CampaignCharacterAdjustment[];
  /** Tendência atual; o mestre pode alterá-la (ex.: influência de um plano). */
  readonly alignment?: Alignment;
  readonly concentration?: boolean;
  readonly inspiration?: boolean;
  readonly deathSaves?: { readonly successes: number; readonly failures: number };
  readonly pendingResolutions?: number;
  readonly resources?: { readonly available: number; readonly total: number };
  readonly campaignId?: Uuid;
  readonly revision: Revision;
}

/** Projeção canônica devolvida após o mestre salvar PV, condições e ajustes. */
export interface CollaborationCharacterState {
  readonly revision: Revision;
  readonly hitPoints: { readonly current: number; readonly temporary: number; readonly maximum?: number };
  readonly armorClass: number | undefined;
  readonly initiative: number | undefined;
  readonly conditions: readonly string[];
  readonly conditionIds: readonly string[];
  readonly exhaustionLevel?: number;
  readonly adjustments: readonly CampaignCharacterAdjustment[];
  readonly alignment?: Alignment;
}

export type CampaignAdjustmentTarget = "armor-class" | "initiative" | "attack-roll" | "ability-check";

export interface CampaignCharacterAdjustment {
  readonly id: Uuid;
  readonly target: CampaignAdjustmentTarget;
  readonly amount: number;
  readonly reason: string;
}

export type CollaborationSyncState = "local" | "pending" | "offline" | "synced" | "error";

export interface CollaborationPanelProps {
  readonly view?: "characters" | "participants";
  /** Histórico da mesa em tempo real, exibido abaixo do grupo. */
  readonly historyPanel?: ReactNode;
  readonly membership?: MembershipService;
  readonly session?: AuthSession | null;
  readonly campaigns?: readonly CollaborationCampaign[];
  readonly characters?: readonly CollaborationCharacter[];
  readonly activeCampaignId?: Uuid;
  /** Troca a campanha ativa do app (a mesma da Jornada), que fica salva entre recarregamentos. */
  readonly onSelectCampaign?: (campaignId: Uuid) => void;
  readonly activeCharacterId?: Uuid;
  readonly syncState?: CollaborationSyncState;
  readonly syncMessage?: string;
  readonly syncHydration?: object;
  readonly onRefreshSync?: () => Promise<void>;
  readonly onOpenSession?: (campaignId: Uuid) => void;
  readonly onOpenJourney?: () => void;
  readonly onOpenParticipants?: () => void;
  readonly onOpenAccount?: () => void;
  readonly onCreateCharacter?: () => void;
  /** Abre o catálogo completo e a administração de criaturas da campanha para o mestre. */
  readonly onLinkCharacter?: (characterId: Uuid, campaignId: Uuid, expectedRevision: Revision) => Promise<Result<Revision, AppError>>;
  /** Abre a ficha completa para editar (qualquer ficha que exista neste aparelho). */
  readonly onOpenCharacter?: (characterId: Uuid) => void;
  /** Abre a ficha completa só para leitura; vale também para fichas dos jogadores. */
  readonly onViewCharacter?: (characterId: Uuid) => void;
  /** Exclui a ficha deste aparelho; a confirmação é pedida pelo painel. */
  readonly onDeleteCharacter?: (character: CollaborationCharacter) => Promise<Result<void, AppError>>;
  readonly onUnlinkCharacter?: (characterId: Uuid, campaignId: Uuid, expectedRevision: Revision) => Promise<Result<Revision, AppError>>;
  readonly conditionOptions?: readonly { readonly ref: DefinitionRef; readonly name: string }[];
  readonly onUpdateCharacter?: (characterId: Uuid, expectedRevision: Revision, values: { readonly hp: number; readonly tempHp: number; readonly conditionIds: readonly string[]; readonly exhaustionLevel?: number; readonly adjustments: readonly CampaignCharacterAdjustment[]; readonly alignment?: Alignment; /** Estado quando a janela abriu: se a ficha mudou desde então, só o que foi editado é aplicado. */ readonly opened?: { readonly hp: number; readonly tempHp: number; readonly conditionIds: readonly string[]; readonly adjustments: readonly CampaignCharacterAdjustment[] ; readonly alignment?: Alignment; readonly exhaustionLevel?: number } }) => Promise<Result<CollaborationCharacterState, AppError>>;
}

export interface CollaborationActor {
  readonly id: AccountId;
  readonly email?: string | null;
}
