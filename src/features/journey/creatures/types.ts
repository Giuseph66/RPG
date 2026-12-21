import type { CreatureContent, CreatureGuess, CreatureKind, CreatureProposal, CreatureRecord, CreatureSighting } from "@domain/campaign/creatures";
import type { CastFavorites } from "@domain/campaign/creatures/favorites";
import type { CreatureMarker, MarkerContent } from "@domain/campaign/creatures/markers";
import type { RevealNotice } from "@domain/campaign/creatures/reveal-notices";
import type { AppError, Result } from "@domain/contracts/errors";
import type { AccountId, EntityId, Uuid } from "@domain/contracts/ids";
import type { StatBlockEditorProps } from "@components/creatures/StatBlockEditor";

/** Jogador ativo da campanha, identificado pelo personagem que ele joga. */
export interface JourneyPlayer {
  readonly accountId: AccountId;
  readonly name: string;
  readonly detail?: string;
}

export interface CreatureSheetTools {
  readonly availableCharacters?: readonly { readonly id: Uuid; readonly name: string; /** Ex.: "Elfo Bruxo 3" — distingue fichas com o mesmo nome. */ readonly detail?: string }[];
  readonly onCreateSheet?: () => void;
  readonly onOpenSheet?: (id: Uuid) => void;
  readonly raceOptions?: readonly { readonly id: EntityId; readonly name: string }[];
  readonly classOptions?: readonly { readonly id: EntityId; readonly name: string }[];
  /** `classId` é opcional: sem classe a ficha nasce com a base neutra e é ajustada depois. */
  readonly onGenerateSheet?: (input: { readonly name: string; readonly raceId: EntityId; readonly classId?: EntityId }) => Promise<Result<Uuid>>;
  /** Exclui a ficha ligada à criatura e devolve a criatura já sem o vínculo. */
  readonly onDeleteSheet?: (creature: CreatureRecord) => Promise<Result<CreatureRecord, AppError>>;
}

/** Imagens do elenco: mesma pipeline dos retratos (cópia local + cópia da campanha que os jogadores leem). */
export interface CreatureImageStore {
  readonly load: (assetId: string, sha256: string, context: { readonly campaignId?: string; readonly ownerUid?: string }) => Promise<string | undefined>;
  readonly upload?: (file: File) => Promise<{ readonly ok: true; readonly assetId: string; readonly sha256: string } | { readonly ok: false; readonly message: string }>;
}

export interface CreatureImageProps {
  readonly imageStore?: CreatureImageStore;
  /** Campanha da jornada: os jogadores leem a cópia da imagem guardada nela. */
  readonly campaignId?: string;
}

export interface CreatureBoardProps extends CreatureSheetTools, CreatureImageProps {
  /** Conta do mestre: dona das imagens que ele envia. */
  readonly viewerId?: string;
  readonly creatures: readonly CreatureRecord[];
  readonly guesses?: readonly CreatureGuess[];
  readonly players?: readonly JourneyPlayer[];
  /** Favoritos do mestre (só neste aparelho), como os do jogador. */
  readonly favorites?: CastFavorites;
  readonly onToggleFavorite?: (creatureId: string) => void;
  readonly onFavoriteNote?: (creatureId: string, note: string) => void;
  readonly markers?: CastMarkers;
  readonly loading?: boolean;
  readonly error?: string;
  readonly onCreate?: (content: CreatureContent) => Promise<Result<CreatureRecord, AppError>>;
  readonly onSuggestStatBlock?: StatBlockEditorProps["onSuggest"];
  /** Criatura pedida por um aviso (palpite de jogador): abre assim que estiver na lista. */
  readonly focusId?: string;
  readonly onFocusHandled?: () => void;
  /** Criaturas publicadas (livros e suplementos) que o mestre pode copiar como base de um animal. */
  readonly bookCreatures?: readonly import("@domain/creatures").CreatureStatBlock[];
  /** Catálogo ampliado (importado de outras fontes). Sem ele, o seletor mostra só as criaturas dos livros. */
  readonly expandedCatalog?: import("@application/creatures").ExpandedCreatureCatalog;
  readonly onSave?: (creature: CreatureRecord) => Promise<Result<CreatureRecord, AppError>>;
  readonly onDelete?: (creature: CreatureRecord) => Promise<Result<void, AppError>>;
  readonly proposals?: readonly CreatureProposal[];
  readonly proposalLoading?: boolean;
  readonly proposalError?: string;
  readonly onReviewProposal?: (proposalId: CreatureProposal["id"], decision: "approve" | "reject", reviewNote?: string, reviewedStatBlock?: import("@domain/creatures").CreatureStatBlock) => Promise<Result<{ readonly proposal: CreatureProposal; readonly creature?: CreatureRecord }, AppError>>;
}

export interface GuessDraft {
  readonly kind?: CreatureKind;
  readonly name: string;
  readonly note: string;
  readonly fields?: CreatureGuess["fields"];
}

export interface PlayerCreatureBoardProps extends CreatureImageProps {
  /** Favoritos pessoais deste aparelho (mensagem curta incluída); ausente, o recurso não aparece. */
  readonly favorites?: CastFavorites;
  /** Anotações pessoais por criatura (só neste aparelho), com ou sem favorito. */
  readonly notes?: Readonly<Record<string, string>>;
  readonly markers?: CastMarkers;
  readonly onToggleFavorite?: (creatureId: string) => void;
  readonly onFavoriteNote?: (creatureId: string, note: string) => void;
  /** O que o mestre revelou e o jogador ainda não abriu. */
  readonly notices?: readonly RevealNotice[];
  /** Revelação pedida por um aviso ou pelo histórico: abre a criatura com ela em destaque. */
  readonly focus?: RevealNotice;
  readonly onFocusHandled?: () => void;
  /** A criatura foi aberta; o aviso dela cumpriu o papel. */
  readonly onSeen?: (notice: RevealNotice) => void;
  readonly sightings: readonly CreatureSighting[];
  readonly guesses?: readonly CreatureGuess[];
  readonly loading?: boolean;
  readonly error?: string;
  readonly onSaveGuess?: (creatureId: Uuid, guess: GuessDraft) => Promise<Result<CreatureGuess, AppError>>;
  readonly proposals?: readonly CreatureProposal[];
  readonly proposalLoading?: boolean;
  readonly proposalError?: string;
  readonly onSubmitProposal?: (statBlock: import("@domain/creatures").CreatureStatBlock, suggestionReasons: readonly string[]) => Promise<Result<CreatureProposal, AppError>>;
  readonly onSuggestStatBlock?: StatBlockEditorProps["onSuggest"];
}

export type CreatureFilter = "all" | CreatureKind;

/** Marcadores do Elenco que esta pessoa vê, e o que ela pode fazer com os dela. */
export interface CastMarkers {
  readonly markers: readonly CreatureMarker[];
  readonly loading?: boolean;
  readonly accountId: AccountId;
  readonly isMaster: boolean;
  readonly campaignId: Uuid;
  /** Nome de cada jogador (visão do mestre, "Como os jogadores veem"). */
  readonly playerNames?: ReadonlyMap<string, string>;
  readonly onCreate: (content: MarkerContent) => Promise<Result<CreatureMarker, AppError>>;
  readonly onUpdate: (id: Uuid, content: MarkerContent) => Promise<Result<CreatureMarker, AppError>>;
  readonly onRemove: (id: Uuid) => Promise<Result<void, AppError>>;
  readonly onToggleCreature: (id: Uuid, creatureId: Uuid) => Promise<Result<CreatureMarker, AppError>>;
}
