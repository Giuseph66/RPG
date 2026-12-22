import type { Character, EquipmentDisposition } from "@domain/contracts/character";
import type { CharacterDerived } from "@domain/contracts/derived";
import type { AppError, Result } from "@domain/contracts/errors";
import type { DefinitionRef, EntityType } from "@domain/contracts/ids";
import type { CreatureImageReference, CreatureStatBlock } from "@domain/creatures";
import type { EligibleBeastSuggestion } from "@domain/rules/wild-shape";
import type { CharacterCommandOutcome } from "@application/character/commands";
import type { CharacterApplicationService } from "@application/character/service";
import type { SpellInfoLookup } from "../spell-info";
import type { StoreStatus } from "@application/state/external-store";

export type CharacterSheetView = "quick" | "expanded";

export type CharacterRollIntent =
  | { readonly kind: "ability"; readonly characterId: Character["id"]; readonly ability: CharacterDerived["abilityScores"][number]["ability"]; readonly modifier: number }
  | { readonly kind: "skill"; readonly characterId: Character["id"]; readonly skill: CharacterDerived["skills"][number]["skill"]; readonly modifier: number }
  | { readonly kind: "saving-throw"; readonly characterId: Character["id"]; readonly ability: CharacterDerived["savingThrows"][number]["ability"]; readonly modifier: number }
  | { readonly kind: "initiative"; readonly characterId: Character["id"]; readonly modifier: number };

export type CharacterSheetPatch = Partial<Pick<Character,
  | "name"
  | "playerName"
  | "alignment"
  | "appearance"
  | "personalityTraits"
  | "ideals"
  | "bonds"
  | "flaws"
  | "history"
  | "xp"
  | "inspiration"
  | "hp"
  | "deathSaves"
  | "conditions"
  | "pendingResolutions"
  | "castingSources"
  | "preparedSelections"
  | "portraitAssetId"
  | "portraitSha256"
  | "sheetDisplay"
>>;

/** Categoria e peso de um item do inventário, resolvidos do rule pack pelo consumidor. */
export interface SheetEquipmentInfo {
  readonly category: string;
  readonly weightGrams: number;
}

/** Magia disponível para a lista das classes conjuradoras do personagem. */
export interface SheetSpellOption {
  readonly ref: DefinitionRef;
  readonly name: string;
  readonly level: number;
  readonly school: string;
  readonly ritual: boolean;
  readonly concentration: boolean;
  /** Listas de classe que incluem a magia (ids de classe); o gerenciador de Mago filtra por "wizard". */
  readonly classes?: readonly string[];
  readonly bonusKnownClassIds?: readonly string[];
}

export type PortraitUploadResult =
  | { readonly ok: true; readonly assetId: NonNullable<Character["portraitAssetId"]>; readonly sha256: string }
  | { readonly ok: false; readonly message: string };

/** Onde o personagem vive: permite ao mestre baixar o retrato de outro jogador da cópia da campanha. */
export interface SheetPortraitContext {
  readonly campaignId?: string;
  readonly ownerUid?: string;
}

/** Retrato do personagem: carrega os bytes (local ou nuvem) e envia uma nova imagem. */
export interface SheetPortrait {
  /** Resolve uma URL exibível para o asset; `undefined` quando não há cópia disponível. */
  readonly load: (assetId: NonNullable<Character["portraitAssetId"]>, sha256?: string, context?: SheetPortraitContext) => Promise<string | undefined>;
  readonly upload?: (file: File) => Promise<PortraitUploadResult>;
}

export type CharacterSheetService = Pick<
  CharacterApplicationService,
  "update" | "save" | "retry" | "flush"
>;

/** Linha do painel "Raça e talentos"; `rule` liga o toque longo à regra do compêndio. */
export interface SheetTraitRow {
  readonly label: string;
  readonly value: string;
  readonly rule?: { readonly category: "race" | "subrace" | "feat"; readonly title: string; readonly entityId?: string };
  /** Vem da raça (ou sub-raça): some do painel quando a ficha oculta a raça. Talentos não são marcados. */
  readonly race?: true;
}

/** Besta do seletor "Bestas vistas"; os campos de resumo vêm do bloco (livro) ou do índice (ampliado). */
export interface SightingBeast {
  readonly id: string;
  readonly name: string;
  readonly challenge?: { readonly numerator: number; readonly denominator: number } | null;
  readonly origin: "book" | "supplement" | "expanded";
  readonly size?: CreatureSize;
  readonly creatureType?: string;
  readonly armorClass?: number;
  readonly hitPoints?: number;
  /** Arte da criatura (mesma fonte das Regras); ausente quando não há ilustração. */
  readonly image?: CreatureImageReference;
}

export type CreatureSize = "tiny" | "small" | "medium" | "large" | "huge" | "gargantuan";

/** Filtros enviados à busca no catálogo ampliado; o ND máximo vem da ficha. */
export interface BeastSearchInput {
  readonly query: string;
  readonly offset: number;
  readonly size?: CreatureSize;
  readonly maxChallenge?: number;
}

/** Uma página da busca no catálogo ampliado, já reduzida ao necessário para a lista. */
export interface ExpandedBeastPage {
  readonly entries: readonly SightingBeast[];
  readonly hasMore: boolean;
}

export interface CharacterSheetProps {
  /** Só leitura (mestre vendo a ficha de alguém): nenhum controle edita e a narrativa aparece na própria ficha. */
  readonly readOnly?: boolean;
  readonly pdfExportTarget?: HTMLElement | null;
  /** Baixa a ficha completa em JSON (para importar ao criar). Devolve a mensagem de erro, ou nada se deu certo. */
  readonly exportJson?: () => Promise<string | undefined>;
  readonly pdfProficiencies?: readonly string[];
  readonly pdfCastingLabel?: (entityId: string) => string | undefined;
  /** The selected aggregate. Omitting it renders the explicit empty state. */
  readonly character?: Character;
  /** Projection read-only from the application; edits and saves always target `character`. */
  readonly effectiveCharacter?: Character;
  readonly wildShape?: {
    readonly eligibleBeasts: readonly EligibleBeastSuggestion[];
    readonly catalogError?: string;
    /** Bestas do livro (catálogo base) para o seletor "Bestas vistas". */
    readonly bookBeasts: readonly SightingBeast[];
    /** Bestas dos suplementos ativados na ficha, que não são do livro. */
    readonly supplementBeasts: readonly SightingBeast[];
    readonly searchExpandedBeasts?: (input: BeastSearchInput) => Promise<Result<ExpandedBeastPage, AppError>>;
    /** ND máximo da forma; bestas acima dele não aparecem no seletor. */
    readonly maxChallenge?: number;
    /** Ficha completa de uma besta (para a visão de detalhes). */
    readonly loadBeast?: (id: string) => Promise<Result<CreatureStatBlock, AppError>>;
    readonly onSaveSightings?: (beastIds: readonly string[]) => Promise<Result<unknown, AppError>>;
    readonly actionBudget?: {
      readonly tracked: boolean;
      readonly enterCost?: "action" | "bonus-action";
      readonly exitCost?: "action" | "bonus-action";
      readonly error?: string;
    };
    readonly onEnter?: (beastRef: DefinitionRef, disposition: EquipmentDisposition, actionCost?: "action" | "bonus-action") => Promise<Result<CharacterCommandOutcome, AppError>>;
    readonly onExit?: (actionCost?: "action" | "bonus-action") => Promise<Result<CharacterCommandOutcome, AppError>>;
    readonly onAdvanceTime?: (minutes: number) => Promise<Result<CharacterCommandOutcome, AppError>>;
    readonly onHitPoints?: (kind: "damage" | "heal" | "temp", amount: number) => Promise<Result<CharacterCommandOutcome, AppError>>;
  };
  /** Derived values from RULE-001; the sheet never recomputes them. */
  readonly derived?: CharacterDerived;
  /** Optional application façade. UI commands remain injectable and testable. */
  readonly service?: CharacterSheetService;
  readonly status?: StoreStatus;
  readonly error?: unknown;
  readonly initialView?: CharacterSheetView;
  readonly onViewChange?: (view: CharacterSheetView) => void;
  readonly onRoll?: (intent: CharacterRollIntent) => void;
  readonly onDraftChange?: (patch: CharacterSheetPatch) => void;
  /** Nome legível de uma definição do pack ativo; sem ele a ficha mostra o id formatado. */
  readonly resolveName?: (entityType: EntityType, entityId: string) => string | undefined;
  readonly equipmentInfo?: (entityId: string) => SheetEquipmentInfo | undefined;
  /** Lista de magias das classes do personagem; habilita "Gerenciar magias". */
  readonly spellOptions?: readonly SheetSpellOption[];
  /** Descrição do livro por id de magia; mostra resumo e detalhe em "Gerenciar magias". */
  readonly spellInfo?: SpellInfoLookup;
  /** Abre a evolução (subir de nível); sem ela o botão não aparece. */
  readonly onLevelUp?: () => void;
  /** Raça, escolhas raciais (atributos, perícia, idioma…) e talentos do personagem; vazio esconde o painel. */
  readonly traitRows?: readonly SheetTraitRow[];
  /** Condições do pack para o seletor "Adicionar condição". */
  readonly conditionOptions?: readonly { readonly ref: DefinitionRef; readonly name: string }[];
  readonly portrait?: SheetPortrait;
}
