/**
 * Criaturas da jornada: registro completo do mestre, revelações por jogador e palpites.
 *
 * O registro (`CreatureRecord`) nunca sai do mestre. Cada jogador enxerga apenas uma
 * projeção (`CreatureSighting`) com os campos que o mestre revelou para a conta dele,
 * e registra o que acha que a criatura é em um documento próprio (`CreatureGuess`).
 * Funções puras: sem relógio, IDs ou armazenamento.
 */

import { type AccountId, type IsoTimestamp, type Uuid } from "@domain/contracts/ids";
import { type NpcRecord } from "@domain/contracts/campaign";
import { isBeastDefinition, isCreatureStatBlock, isSafeCreatureImageSource, type CreatureStatBlock } from "@domain/creatures";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { isMarkerColor, type MarkerColor } from "./markers";
import { asRevision, type Revision } from "@domain/contracts/versioning";

export const CREATURE_SCHEMA_VERSION = 1;

export type CreatureKind = "npc" | "enemy" | "animal" | "unknown";
export const CREATURE_KINDS: readonly CreatureKind[] = ["npc", "enemy", "animal", "unknown"];

/** Campos que o mestre pode revelar. As notas do mestre ficam fora de propósito. */
export type CreatureField = "name" | "kind" | "markers" | "image" | "appearance" | "race" | "description" | "hitPoints" | "armorClass" | "abilities" | "statBlock";
export const CREATURE_FIELDS: readonly CreatureField[] = ["name", "kind", "markers", "image", "appearance", "race", "description", "hitPoints", "armorClass", "abilities", "statBlock"];

export type CreatureTextField = Exclude<CreatureField, "kind" | "statBlock" | "image" | "markers">;

/**
 * Marcador do mestre numa criatura, como o jogador o recebe: nome e cor, sem a lista de criaturas.
 * Fica copiado na criatura (privada do mestre) e só vai ao jogador quando o olho de "Marcadores" abre.
 */
export interface CreatureMarkerTag {
  readonly id: string;
  readonly name: string;
  readonly color: MarkerColor;
}

export function isCreatureMarkerTags(value: unknown): value is readonly CreatureMarkerTag[] {
  return Array.isArray(value) && value.length <= 30 && value.every((tag) => typeof tag === "object" && tag !== null &&
    typeof (tag as CreatureMarkerTag).id === "string" && typeof (tag as CreatureMarkerTag).name === "string" &&
    (tag as CreatureMarkerTag).name.length <= 40 && isMarkerColor((tag as CreatureMarkerTag).color));
}

/**
 * Imagem da criatura no elenco. Só uma referência: os bytes enviados pelo mestre ficam no
 * armazenamento de retratos (`campaigns/{id}/portraits/{assetId}`); a do livro é o próprio link.
 */
export type CreatureImage =
  | { readonly kind: "upload"; readonly assetId: string; readonly sha256: string; /** Conta que enviou (o mestre): quem lê confere a posse. */ readonly ownerUid: string }
  | { readonly kind: "stat-block"; readonly src: string; readonly attribution?: string };

export interface CreatureSightingRevealed extends Partial<Record<CreatureTextField, string>> {
  readonly statBlock?: CreatureStatBlock;
  readonly image?: CreatureImage;
  readonly markers?: readonly CreatureMarkerTag[];
}

export interface CreatureReveal {
  readonly accountId: AccountId;
  readonly fields: readonly CreatureField[];
  /** Ausente preserva a revelação antiga de todos os marcadores. */
  readonly markerIds?: readonly string[];
}

export interface CreatureRecord {
  readonly id: Uuid;
  readonly campaignId: Uuid;
  readonly schemaVersion: typeof CREATURE_SCHEMA_VERSION;
  readonly revision: Revision;
  readonly kind: CreatureKind;
  readonly name: string;
  readonly appearance: string;
  readonly race: string;
  readonly description: string;
  readonly hitPoints: string;
  readonly armorClass: string;
  readonly abilities: string;
  /** Somente do mestre; nunca entra em uma projeção. */
  readonly notes: string;
  /** Bloco completo fica privado ao mestre e só é projetado com reveal explícito. */
  readonly statBlock?: CreatureStatBlock;
  /** Imagem opcional; também só chega ao jogador com reveal explícito do campo "image". */
  readonly image?: CreatureImage;
  /** Marcadores do mestre que contêm esta criatura (cópia para a projeção; a fonte é o marcador). */
  readonly markers?: readonly CreatureMarkerTag[];
  readonly characterRef?: Uuid;
  readonly reveals: readonly CreatureReveal[];
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

/** Projeção que um jogador recebe. Campos ausentes continuam desconhecidos. */
export interface CreatureSighting {
  readonly id: string;
  readonly campaignId: Uuid;
  readonly creatureId: Uuid;
  readonly accountId: AccountId;
  readonly schemaVersion: typeof CREATURE_SCHEMA_VERSION;
  readonly revision: Revision;
  readonly kind?: CreatureKind;
  readonly revealed: Readonly<CreatureSightingRevealed>;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

/** Campos que o jogador pode supor além de nome, categoria e anotação livre. */
export type CreatureGuessField = "appearance" | "race" | "hitPoints" | "armorClass" | "abilities";
export const CREATURE_GUESS_FIELDS: readonly CreatureGuessField[] = ["appearance", "race", "hitPoints", "armorClass", "abilities"];

/** Palpite do jogador sobre uma criatura que ele avistou. */
export interface CreatureGuess {
  readonly id: string;
  readonly campaignId: Uuid;
  readonly creatureId: Uuid;
  readonly accountId: AccountId;
  readonly schemaVersion: typeof CREATURE_SCHEMA_VERSION;
  readonly revision: Revision;
  readonly kind?: CreatureKind;
  readonly name: string;
  /** Suposição sobre "O que se sabe": história, intenção, o que ele parece querer. */
  readonly note: string;
  /** Suposições dos demais campos; ausente em palpites antigos. */
  readonly fields?: Readonly<Partial<Record<CreatureGuessField, string>>>;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

export type CreatureProposalStatus = "pending" | "approved" | "rejected";

/** Sugestão de criatura editável submetida ao mestre; status pendente nunca equivale a avistamento. */
export interface CreatureProposal {
  readonly id: string;
  readonly campaignId: Uuid;
  readonly schemaVersion: typeof CREATURE_SCHEMA_VERSION;
  readonly revision: Revision;
  readonly proposedBy: AccountId;
  readonly status: CreatureProposalStatus;
  readonly statBlock: CreatureStatBlock;
  /** Bloco final definido pelo mestre; o rascunho submetido permanece preservado em `statBlock`. */
  readonly reviewedStatBlock?: CreatureStatBlock;
  readonly suggestionReasons: readonly string[];
  readonly reviewNote?: string;
  readonly reviewedBy?: AccountId;
  readonly reviewedAt?: IsoTimestamp;
  readonly creatureId?: Uuid;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

export const CREATURE_KIND_LABELS: Readonly<Record<CreatureKind, string>> = {
  npc: "NPC",
  enemy: "Ameaça",
  animal: "Animal",
  unknown: "Não categorizado",
};

export const CREATURE_FIELD_LABELS: Readonly<Record<CreatureField, string>> = {
  name: "Nome",
  kind: "Categoria",
  markers: "Marcadores",
  image: "Imagem",
  appearance: "Aparência",
  race: "Raça ou espécie",
  description: "O que se sabe",
  hitPoints: "Pontos de vida",
  armorClass: "Classe de armadura",
  abilities: "Habilidades e magias",
  statBlock: "Bloco de estatísticas",
};

const TEXT_LIMITS: Readonly<Record<CreatureTextField | "notes", number>> = {
  name: 80,
  appearance: 600,
  race: 80,
  description: 1200,
  hitPoints: 40,
  armorClass: 40,
  abilities: 1200,
  notes: 2000,
};

/** O ID é determinístico para o Firestore endereçar o documento sem consulta. */
export function sightingId(creatureId: string, accountId: string): string {
  return `${creatureId}__${accountId}`;
}

export function isCreatureKind(value: unknown): value is CreatureKind {
  return typeof value === "string" && (CREATURE_KINDS as readonly string[]).includes(value);
}

export function isCreatureField(value: unknown): value is CreatureField {
  return typeof value === "string" && (CREATURE_FIELDS as readonly string[]).includes(value);
}

export type CreatureContent = Pick<CreatureRecord, "kind" | "name" | "appearance" | "race" | "description" | "hitPoints" | "armorClass" | "abilities" | "notes" | "characterRef" | "statBlock" | "image">;

export function isCreatureImage(value: unknown): value is CreatureImage {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  if (item.kind === "upload") {
    return Object.keys(item).every((key) => ["kind", "assetId", "sha256", "ownerUid"].includes(key)) &&
      typeof item.assetId === "string" && /^[A-Za-z0-9-]{1,64}$/.test(item.assetId) &&
      typeof item.sha256 === "string" && /^[a-f0-9]{64}$/.test(item.sha256) &&
      typeof item.ownerUid === "string" && item.ownerUid.length > 0 && item.ownerUid.length <= 128;
  }
  if (item.kind === "stat-block") {
    return Object.keys(item).every((key) => ["kind", "src", "attribution"].includes(key)) && isSafeCreatureImageSource(item.src) &&
      (item.attribution === undefined || (typeof item.attribution === "string" && item.attribution.length <= 512));
  }
  return false;
}

/** Imagem que vale para a criatura: a própria ou, sem ela, a arte do bloco do livro. Revelar continua sendo pelo olho "image". */
export function creatureImage(creature: Pick<CreatureRecord, "image" | "statBlock">): CreatureImage | undefined {
  return creature.image ?? statBlockCreatureImage(creature.statBlock);
}

/** Imagem do bloco publicado, pronta para virar a imagem da criatura no elenco. */
export function statBlockCreatureImage(statBlock: CreatureStatBlock | undefined): CreatureImage | undefined {
  const image = statBlock?.image;
  if (!image || !isSafeCreatureImageSource(image.src)) return undefined;
  return { kind: "stat-block", src: image.src, ...(image.attribution ? { attribution: image.attribution } : {}) };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTextArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** PV e CA são números. Registros antigos escritos como "37 (5d10+10)" continuam válidos para não travar a edição. */
const NUMERIC_SUMMARY = /^\d{1,4}(\s*\([^)]{0,30}\))?$/;

/** Primeiro número inteiro de um texto antigo ("uns 30" → "30"); vazio se não houver. */
export function leadingInteger(value: string | undefined): string {
  return /\d{1,4}/.exec(value ?? "")?.[0] ?? "";
}

export function validateCreatureContent(input: CreatureContent): Result<CreatureContent, AppError> {
  if (!record(input)) return err(appError.validation("creature", "Registro de criatura inválido."));
  if (!isCreatureKind(input.kind)) return err(appError.validation("kind", "Categoria de criatura inválida."));
  const textFields = ["name", "appearance", "race", "description", "hitPoints", "armorClass", "abilities", "notes"] as const;
  for (const field of textFields) {
    if (typeof input[field] !== "string") return err(appError.validation(field, `${CREATURE_FIELD_LABELS[field as CreatureTextField] ?? "Notas do mestre"} deve ser texto.`));
  }
  for (const field of ["hitPoints", "armorClass"] as const) {
    const value = input[field].trim();
    if (value && !NUMERIC_SUMMARY.test(value)) return err(appError.validation(field, `${CREATURE_FIELD_LABELS[field]} aceita só números.`));
  }
  if (input.characterRef !== undefined && typeof input.characterRef !== "string") return err(appError.validation("characterRef", "Referência de personagem inválida."));
  const name = input.name.trim();
  if (!name) return err(appError.validation("name", "Informe um nome para a criatura."));
  for (const [field, limit] of Object.entries(TEXT_LIMITS) as [keyof typeof TEXT_LIMITS, number][]) {
    if (input[field].length > limit) return err(appError.validation(field, `${field === "notes" ? "Notas do mestre" : CREATURE_FIELD_LABELS[field]} aceita até ${limit} caracteres.`));
  }
  if (input.statBlock !== undefined && !isCreatureStatBlock(input.statBlock)) return err(appError.validation("statBlock", "O bloco de estatísticas da criatura está incompleto ou contém valores inválidos."));
  if (input.image !== undefined && !isCreatureImage(input.image)) return err(appError.validation("image", "A imagem da criatura é inválida. Envie outra ou remova."));
  return ok({ ...input, name });
}

/** Normaliza revelações: uma entrada por conta, campos únicos e na ordem canônica. */
export function normalizeReveals(reveals: readonly CreatureReveal[]): readonly CreatureReveal[] {
  const byAccount = new Map<string, { fields: Set<CreatureField>; markerIds?: Set<string> }>();
  for (const reveal of reveals) {
    const current = byAccount.get(reveal.accountId) ?? { fields: new Set<CreatureField>(), markerIds: reveal.markerIds === undefined ? undefined : new Set<string>() };
    for (const field of reveal.fields) if (isCreatureField(field)) current.fields.add(field);
    if (reveal.markerIds === undefined) current.markerIds = undefined;
    else if (current.markerIds) for (const id of reveal.markerIds) current.markerIds.add(id);
    byAccount.set(reveal.accountId, current);
  }
  return [...byAccount.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([accountId, entry]) => ({ accountId: accountId as AccountId, fields: CREATURE_FIELDS.filter((field) => entry.fields.has(field)), ...(entry.markerIds ? { markerIds: [...entry.markerIds].sort() } : {}) }));
}

export function revealFor(creature: Pick<CreatureRecord, "reveals">, accountId: string): CreatureReveal | undefined {
  return creature.reveals.find((reveal) => reveal.accountId === accountId);
}

/** Mostra (ou esconde) a presença da criatura para as contas. Esconder remove todos os campos. */
export function setRevealPresence(creature: CreatureRecord, accountIds: readonly AccountId[], visible: boolean): CreatureRecord {
  const targets = new Set<string>(accountIds);
  const kept = creature.reveals.filter((reveal) => !targets.has(reveal.accountId));
  const added = visible ? accountIds.map((accountId) => revealFor(creature, accountId) ?? { accountId, fields: [] }) : [];
  return { ...creature, reveals: normalizeReveals([...kept, ...added]) };
}

/** Liga/desliga um campo para as contas. Revelar um campo também revela a presença. */
export function setRevealField(creature: CreatureRecord, accountIds: readonly AccountId[], field: CreatureField, visible: boolean): CreatureRecord {
  const targets = new Set<string>(accountIds);
  const updated = creature.reveals.map((reveal) => targets.has(reveal.accountId)
    ? { ...reveal, ...(field === "markers" ? { markerIds: visible ? undefined : [] } : {}), fields: visible ? [...reveal.fields, field] : reveal.fields.filter((item) => item !== field) }
    : reveal);
  const missing = visible ? accountIds.filter((accountId) => !revealFor(creature, accountId)).map((accountId) => ({ accountId, fields: [field] })) : [];
  return { ...creature, reveals: normalizeReveals([...updated, ...missing]) };
}

/** Ajusta a visibilidade de um marcador para as contas escolhidas. */
export function setRevealMarker(creature: CreatureRecord, accountIds: readonly AccountId[], markerId: string, visible: boolean): CreatureRecord {
  if (!creature.markers?.some((marker) => marker.id === markerId)) return creature;
  const next = [...creature.reveals];
  for (const accountId of new Set(accountIds)) {
    const index = next.findIndex((entry) => entry.accountId === accountId);
    if (index < 0 && !visible) continue;
    const reveal = index < 0 ? { accountId, fields: [] as CreatureField[], markerIds: [] as string[] } : next[index];
    const ids = new Set(reveal.markerIds ?? (reveal.fields.includes("markers") ? creature.markers.map((marker) => marker.id) : []));
    if (visible) ids.add(markerId); else ids.delete(markerId);
    const fields: CreatureField[] = reveal.fields.filter((field) => field !== "markers");
    if (ids.size) fields.push("markers");
    const updated = { ...reveal, fields, markerIds: [...ids] };
    if (index < 0) next.push(updated); else next[index] = updated;
  }
  return { ...creature, reveals: normalizeReveals(next) };
}

/** Projeção pura de um registro para um jogador. Campos vazios não são enviados. */
export function projectSighting(creature: CreatureRecord, reveal: CreatureReveal, times: { readonly createdAt: IsoTimestamp; readonly updatedAt: IsoTimestamp }, revision: Revision): CreatureSighting {
  const revealed: { -readonly [key in keyof CreatureSightingRevealed]?: CreatureSightingRevealed[key] } = {};
  const imageRevealed = reveal.fields.includes("image");
  for (const field of reveal.fields) {
    if (field === "kind") continue;
    if (field === "markers") {
      const markers = creature.markers?.filter((marker) => reveal.markerIds === undefined || reveal.markerIds.includes(marker.id));
      if (markers?.length) revealed.markers = markers;
      continue;
    }
    if (field === "image") {
      const image = creatureImage(creature);
      if (image) revealed.image = image;
      continue;
    }
    if (field === "statBlock") {
      if (creature.statBlock) {
        // A arte do bloco também é imagem: sem o olho de "Imagem", o jogador recebe o bloco sem ela.
        const { image: _hidden, ...withoutImage } = creature.statBlock;
        revealed.statBlock = imageRevealed ? creature.statBlock : withoutImage;
      }
      continue;
    }
    const value = creature[field].trim();
    if (value) revealed[field] = value;
  }
  return {
    id: sightingId(creature.id, reveal.accountId),
    campaignId: creature.campaignId,
    creatureId: creature.id,
    accountId: reveal.accountId,
    schemaVersion: CREATURE_SCHEMA_VERSION,
    revision,
    ...(reveal.fields.includes("kind") ? { kind: creature.kind } : {}),
    revealed,
    createdAt: times.createdAt,
    updatedAt: times.updatedAt,
  };
}

/** Duas projeções mostram a mesma coisa ao jogador? Evita reescrever documentos sem mudança. */
export function sameSightingContent(left: Pick<CreatureSighting, "kind" | "revealed">, right: Pick<CreatureSighting, "kind" | "revealed">): boolean {
  if (left.kind !== right.kind) return false;
  const keys = new Set([...Object.keys(left.revealed), ...Object.keys(right.revealed)]) as Set<CreatureTextField | "statBlock" | "image" | "markers">;
  for (const key of keys) {
    if (key === "statBlock" || key === "image" || key === "markers") {
      if (JSON.stringify(left.revealed[key]) !== JSON.stringify(right.revealed[key])) return false;
    } else if (left.revealed[key] !== right.revealed[key]) return false;
  }
  return true;
}

type GuessContent = Pick<CreatureGuess, "kind" | "name" | "note" | "fields">;

export function validateGuessContent(input: GuessContent): Result<GuessContent, AppError> {
  if (input.kind !== undefined && !isCreatureKind(input.kind)) return err(appError.validation("kind", "Categoria do palpite inválida."));
  if (input.name.length > 80) return err(appError.validation("name", "O nome do palpite aceita até 80 caracteres."));
  if (input.note.length > 800) return err(appError.validation("note", "O palpite aceita até 800 caracteres."));
  const fields: Partial<Record<CreatureGuessField, string>> = {};
  for (const field of CREATURE_GUESS_FIELDS) {
    const value = input.fields?.[field]?.trim();
    if (!value) continue;
    if ((field === "hitPoints" || field === "armorClass") && !/^\d{1,4}$/.test(value)) return err(appError.validation(field, `${CREATURE_FIELD_LABELS[field]} aceita só números.`));
    if (value.length > TEXT_LIMITS[field]) return err(appError.validation(field, `${CREATURE_FIELD_LABELS[field]} aceita até ${TEXT_LIMITS[field]} caracteres.`));
    fields[field] = value;
  }
  return ok({ ...(input.kind ? { kind: input.kind } : {}), name: input.name.trim(), note: input.note.trim(), ...(Object.keys(fields).length ? { fields } : {}) });
}

/** Quantas suposições o jogador registrou (categoria, nome, anotação e campos). */
export function guessCount(guess: Pick<CreatureGuess, "kind" | "name" | "note" | "fields"> | undefined): number {
  if (!guess) return 0;
  return (guess.kind ? 1 : 0) + (guess.name ? 1 : 0) + (guess.note ? 1 : 0) + Object.values(guess.fields ?? {}).filter(Boolean).length;
}

/** Converte registros narrativos antigos (Campaign.npcs) preservando o ID usado em encontros. */
export function creatureFromLegacyNpc(npc: NpcRecord, campaignId: Uuid): CreatureRecord {
  const kind: CreatureKind = isCreatureKind(npc.kind) ? npc.kind : "npc";
  return {
    id: npc.id,
    campaignId,
    schemaVersion: CREATURE_SCHEMA_VERSION,
    revision: asRevision(0),
    kind,
    name: npc.name,
    appearance: "",
    race: "",
    description: npc.description,
    hitPoints: "",
    armorClass: "",
    abilities: "",
    notes: "",
    ...(npc.characterRef ? { characterRef: npc.characterRef } : {}),
    reveals: [],
    createdAt: npc.createdAt,
    updatedAt: npc.updatedAt,
  };
}

/** Visão que o jogador enxerga, combinando o que foi revelado com o próprio palpite. */
export interface CreaturePlayerView {
  readonly title: string;
  readonly titleIsGuess: boolean;
  readonly kind: CreatureKind;
  readonly kindIsGuess: boolean;
}

export function playerView(sighting: Pick<CreatureSighting, "kind" | "revealed">, guess?: Pick<CreatureGuess, "kind" | "name">): CreaturePlayerView {
  const revealedName = sighting.revealed.name;
  const guessedName = guess?.name.trim();
  return {
    title: revealedName ?? (guessedName || "Presença desconhecida"),
    titleIsGuess: !revealedName && Boolean(guessedName),
    kind: sighting.kind ?? guess?.kind ?? "unknown",
    kindIsGuess: sighting.kind === undefined && guess?.kind !== undefined,
  };
}

export function isCreatureRecord(value: unknown): value is CreatureRecord {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  const texts = ["name", "appearance", "race", "description", "hitPoints", "armorClass", "abilities", "notes"];
  return typeof item.id === "string" && typeof item.campaignId === "string" && item.schemaVersion === CREATURE_SCHEMA_VERSION &&
    Number.isInteger(item.revision) && Number(item.revision) >= 0 && isCreatureKind(item.kind) &&
    texts.every((key) => typeof item[key] === "string") && (item.statBlock === undefined || isCreatureStatBlock(item.statBlock)) &&
    (item.image === undefined || isCreatureImage(item.image)) && (item.markers === undefined || isCreatureMarkerTags(item.markers)) && Array.isArray(item.reveals) &&
    item.reveals.every((reveal) => typeof reveal === "object" && reveal !== null && typeof (reveal as CreatureReveal).accountId === "string" && Array.isArray((reveal as CreatureReveal).fields) && ((reveal as CreatureReveal).markerIds === undefined || (Array.isArray((reveal as CreatureReveal).markerIds) && (reveal as CreatureReveal).markerIds!.length <= 30 && (reveal as CreatureReveal).markerIds!.every((id) => typeof id === "string")))) &&
    typeof item.createdAt === "string" && typeof item.updatedAt === "string";
}

export function isCreatureSighting(value: unknown): value is CreatureSighting {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" && typeof item.campaignId === "string" && typeof item.creatureId === "string" && typeof item.accountId === "string" &&
    item.schemaVersion === CREATURE_SCHEMA_VERSION && Number.isInteger(item.revision) && Number(item.revision) >= 0 &&
    (item.kind === undefined || isCreatureKind(item.kind)) && typeof item.revealed === "object" && item.revealed !== null && !Array.isArray(item.revealed) &&
    Object.entries(item.revealed as Record<string, unknown>).every(([field, content]) =>
      field === "statBlock" ? isCreatureStatBlock(content) : field === "image" ? isCreatureImage(content) : field === "markers" ? isCreatureMarkerTags(content) : isCreatureTextField(field) && typeof content === "string") &&
    typeof item.createdAt === "string" && typeof item.updatedAt === "string";
}

function isCreatureTextField(value: string): value is CreatureTextField {
  return (CREATURE_FIELDS as readonly string[]).includes(value) && value !== "kind" && value !== "statBlock" && value !== "image" && value !== "markers";
}

export function isCreatureProposal(value: unknown): value is CreatureProposal {
  if (!record(value)) return false;
  const status: readonly CreatureProposalStatus[] = ["pending", "approved", "rejected"];
  if (!(typeof value.id === "string" && value.id.startsWith("proposal__") && typeof value.campaignId === "string" &&
    value.schemaVersion === CREATURE_SCHEMA_VERSION && Number.isInteger(value.revision) && Number(value.revision) >= 0 &&
    typeof value.proposedBy === "string" && value.proposedBy.length > 0 && status.includes(value.status as CreatureProposalStatus) &&
    isCreatureStatBlock(value.statBlock) && value.statBlock.creatureType === "beast" && value.statBlock.isSwarm !== true &&
    value.statBlock.scaling === undefined && value.statBlock.hitPoints.average > 0 &&
    isTextArray(value.suggestionReasons) && value.suggestionReasons.length >= 1 && value.suggestionReasons.length <= 8 &&
    value.suggestionReasons.every((reason) => reason.trim().length > 0 && reason.length <= 240) &&
    (value.reviewedStatBlock === undefined || isCreatureStatBlock(value.reviewedStatBlock)) &&
    (value.reviewNote === undefined || typeof value.reviewNote === "string") &&
    (value.reviewedBy === undefined || (typeof value.reviewedBy === "string" && value.reviewedBy.length > 0)) &&
    (value.reviewedAt === undefined || typeof value.reviewedAt === "string") &&
    (value.creatureId === undefined || (typeof value.creatureId === "string" && value.creatureId.length > 0)) &&
    typeof value.createdAt === "string" && typeof value.updatedAt === "string")) return false;

  const hasReview = value.reviewedBy !== undefined && value.reviewedAt !== undefined;
  if (value.status === "pending") return !hasReview && value.creatureId === undefined && value.reviewedStatBlock === undefined;
  if (!hasReview) return false;
  if (value.status === "rejected") return value.creatureId === undefined && value.reviewedStatBlock === undefined;
  const approvedBlock = (value.reviewedStatBlock ?? value.statBlock) as CreatureStatBlock;
  return value.creatureId !== undefined && isBeastDefinition(approvedBlock) && approvedBlock.challengeRating !== null && approvedBlock.scaling === undefined && approvedBlock.hitPoints.average > 0;
}

export function isCreatureGuess(value: unknown): value is CreatureGuess {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" && typeof item.campaignId === "string" && typeof item.creatureId === "string" && typeof item.accountId === "string" &&
    item.schemaVersion === CREATURE_SCHEMA_VERSION && Number.isInteger(item.revision) && Number(item.revision) >= 0 &&
    (item.kind === undefined || isCreatureKind(item.kind)) && typeof item.name === "string" && typeof item.note === "string" &&
    (item.fields === undefined || (typeof item.fields === "object" && item.fields !== null && !Array.isArray(item.fields))) &&
    typeof item.createdAt === "string" && typeof item.updatedAt === "string";
}

export type ComparisonVerdict = "match" | "close" | "differs";

export interface CreatureComparison {
  readonly field: CreatureField;
  readonly label: string;
  readonly revealed: string;
  readonly guessed: string;
  readonly verdict: ComparisonVerdict;
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

function firstNumber(value: string): number | undefined {
  const found = /\d+/.exec(value);
  return found ? Number(found[0]) : undefined;
}

function compareText(field: CreatureField, revealed: string, guessed: string): ComparisonVerdict {
  const left = normalize(revealed);
  const right = normalize(guessed);
  if (left === right) return "match";
  if (field === "hitPoints" || field === "armorClass") {
    const a = firstNumber(revealed);
    const b = firstNumber(guessed);
    if (a !== undefined && b !== undefined) {
      if (a === b) return "match";
      // PV são estimativas; CA erra por pouco. Até ~20% (ou 1 ponto de CA) conta como perto.
      const tolerance = field === "armorClass" ? 1 : Math.max(1, Math.round(a * 0.2));
      return Math.abs(a - b) <= tolerance ? "close" : "differs";
    }
  }
  if (left && right && (left.includes(right) || right.includes(left))) return "close";
  // Palavras em comum (ex.: "lobo" x "lobo atroz") indicam palpite na direção certa.
  const shared = left.split(" ").filter((word) => word.length > 2 && right.split(" ").includes(word));
  return shared.length > 0 ? "close" : "differs";
}

/**
 * Compara o que o mestre revelou com o palpite do jogador, campo a campo. Só entram campos
 * que o mestre já revelou E que o jogador tentou adivinhar; o que ainda é mistério não vaza.
 */
export function compareGuess(
  sighting: Pick<CreatureSighting, "kind" | "revealed">,
  guess: Pick<CreatureGuess, "kind" | "name" | "note" | "fields"> | undefined,
): readonly CreatureComparison[] {
  if (!guess) return [];
  const rows: CreatureComparison[] = [];
  if (sighting.kind !== undefined && guess.kind !== undefined) {
    rows.push({ field: "kind", label: CREATURE_FIELD_LABELS.kind, revealed: CREATURE_KIND_LABELS[sighting.kind], guessed: CREATURE_KIND_LABELS[guess.kind], verdict: sighting.kind === guess.kind ? "match" : "differs" });
  }
  const guessedText: Readonly<Partial<Record<CreatureTextField, string>>> = { name: guess.name, description: guess.note, ...guess.fields };
  for (const field of CREATURE_FIELDS) {
    if (field === "kind" || field === "statBlock" || field === "image" || field === "markers") continue;
    const revealed = sighting.revealed[field];
    const guessed = guessedText[field]?.trim();
    if (!revealed || !guessed) continue;
    rows.push({ field, label: CREATURE_FIELD_LABELS[field], revealed, guessed, verdict: compareText(field, revealed, guessed) });
  }
  return rows;
}
