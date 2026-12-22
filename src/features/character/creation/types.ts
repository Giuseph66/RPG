import type { Character, CharacterDraft } from "@domain/contracts/character";
import type { AppError, Result } from "@domain/contracts/errors";
import type { Revision } from "@domain/contracts/versioning";
import type { CharacterApplicationService } from "@application/character/service";
import type { CreationCatalogInput } from "@domain/character/creation";
import type { SpellInfo, SpellInfoLookup } from "../spell-info";

/** Persistência de rascunho reaproveitada de CHAR-002; a criação nunca reimplementa storage. */
export type CreationDraftService = Pick<CharacterApplicationService, "saveDraft" | "deleteDraft">;

/**
 * `saveCharacter` não existe em `CharacterApplicationService` (ele só grava o agregado já
 * selecionado no store). Quem conecta o wizard fornece um adaptador fino sobre
 * `CharacterRepository.save`; o wizard nunca importa o port diretamente.
 */
export interface CreationWizardService extends CreationDraftService {
  readonly saveCharacter: (character: Character, expectedRevision: Revision) => Promise<Result<Revision, AppError>>;
  /** Leitura usada para tornar a confirmação retomada idempotente sem ignorar CAS. */
  readonly loadCharacter?: (id: Character["id"]) => Promise<Result<Character, AppError>>;
  /** A composição informa se uma ficha existente pertence à sessão atual. */
  readonly canReuseCharacter?: (character: Character) => boolean;
}

export type CreationSaveStatus = "idle" | "saving-draft" | "draft-saved" | "confirming" | "confirmed" | "error";

/** Mantido para quem já importa pelo módulo de criação. */
export type CreationSpellInfo = SpellInfo;

/** Quem a ficha do arquivo é, antes de importar. */
export interface CharacterImportSummary {
  readonly name: string;
  /** Raça, classe e nível, quando o catálogo conhece. */
  readonly detail?: string;
  /** Classe principal, para a arte do cartão. */
  readonly classId?: string;
  /** Nível total da ficha: acima de 1, a criação avisa que monta só o 1º nível. */
  readonly level?: number;
}

export type CharacterImportResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

/** Importar o JSON exportado de uma ficha para dentro da criação (nada é salvo como personagem). */
export interface CharacterImportPort {
  readonly inspect: (json: string) => Promise<CharacterImportResult<CharacterImportSummary>>;
  /** A ficha do último arquivo conferido; a criação a converte em rascunho para conferir etapa por etapa. */
  readonly importInspected: () => Promise<CharacterImportResult<{ readonly character: Character }>>;
}

export interface CharacterCreationWizardProps {
  /** O draft controla a UI; o chamador decide como/quando um novo draft é criado. */
  readonly draft: CharacterDraft;
  readonly catalog: CreationCatalogInput;
  readonly service?: CreationWizardService;
  /** Descrição de magia por id do pack; sem ela as opções mostram só o nome. */
  readonly spellInfo?: SpellInfoLookup;
  readonly onDraftChange?: (draft: CharacterDraft) => void;
  readonly onCreated?: (character: Character, revision: Revision) => void;
  /** Chamado a cada salvamento automático do draft. */
  readonly onDraftSaved?: (draft: CharacterDraft) => void;
  readonly onCancel?: () => void;
  /** "Importar ficha" no cabeçalho; sem isto o botão não aparece. */
  readonly importer?: CharacterImportPort;
}
