/**
 * Marcadores do Elenco: etiquetas que cada pessoa cria para agrupar criaturas do jeito dela
 * ("Mobs que eu odeio", "Culto do Dragão"). Um documento por marcador, com as criaturas dentro:
 * só o dono escreve, então não há conflito entre pessoas.
 *
 * Alcance (`scope`):
 * - `self`: só quem criou vê (só o mestre cria; jogador não tem mais essa opção).
 * - `master`: o jogador mostra ao mestre (o mestre só lê).
 * - `table`: marcador do mestre que os jogadores escolhidos veem (`visibleTo`: todos com "*", ou
 *   uma lista de contas). Fora da lista, o marcador não existe para o jogador.
 */
import { type AccountId, type IsoTimestamp, type Uuid } from "@domain/contracts/ids";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { type Revision } from "@domain/contracts/versioning";

export const MARKER_SCHEMA_VERSION = 1 as const;
export const MARKER_NAME_MAX = 40;
export const MARKER_CREATURES_MAX = 200;
/** Quantos marcadores uma pessoa pode ter por campanha: a lista do filtro precisa caber na tela. */
export const MARKERS_PER_ACCOUNT_MAX = 30;
/** Quem vê um marcador da mesa: "*" (todos) ou contas de jogadores; a lista tem limite próprio. */
export const MARKER_VIEWERS_MAX = 60;
export const MARKER_VIEWERS_ALL = "*";

export const MARKER_SCOPES = ["self", "master", "table"] as const;
export type MarkerScope = (typeof MARKER_SCOPES)[number];

/** Paleta fechada: as regras da nuvem conferem a cor, e todas leem bem no fundo escuro. */
export const MARKER_COLORS = ["gold", "red", "green", "blue", "violet", "teal", "orange", "gray"] as const;
export type MarkerColor = (typeof MARKER_COLORS)[number];

export const MARKER_COLOR_LABELS: Readonly<Record<MarkerColor, string>> = {
  gold: "Dourado", red: "Vermelho", green: "Verde", blue: "Azul", violet: "Violeta", teal: "Turquesa", orange: "Laranja", gray: "Cinza",
};

export interface CreatureMarker {
  readonly id: Uuid;
  readonly campaignId: Uuid;
  /** Dono do marcador: só ele escreve. */
  readonly accountId: AccountId;
  readonly scope: MarkerScope;
  readonly name: string;
  readonly color: MarkerColor;
  readonly creatureIds: readonly Uuid[];
  /** Só marcadores `table`: "*" ou as contas que veem. Vazio nos demais. */
  readonly visibleTo: readonly string[];
  readonly schemaVersion: typeof MARKER_SCHEMA_VERSION;
  readonly revision: Revision;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}

export interface MarkerContent {
  readonly name: string;
  readonly color: MarkerColor;
  readonly scope: MarkerScope;
  readonly visibleTo?: readonly string[];
}

export const isMarkerScope = (value: unknown): value is MarkerScope => typeof value === "string" && (MARKER_SCOPES as readonly string[]).includes(value);
export const isMarkerColor = (value: unknown): value is MarkerColor => typeof value === "string" && (MARKER_COLORS as readonly string[]).includes(value);

export function isCreatureMarker(value: unknown): value is CreatureMarker {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === "string" && typeof item.campaignId === "string" && typeof item.accountId === "string" &&
    isMarkerScope(item.scope) && typeof item.name === "string" && item.name.length > 0 && item.name.length <= MARKER_NAME_MAX &&
    isMarkerColor(item.color) && Array.isArray(item.creatureIds) && item.creatureIds.length <= MARKER_CREATURES_MAX &&
    Array.isArray(item.visibleTo) && item.visibleTo.length <= MARKER_VIEWERS_MAX && item.visibleTo.every((id) => typeof id === "string") &&
    item.creatureIds.every((id) => typeof id === "string") &&
    item.schemaVersion === MARKER_SCHEMA_VERSION && Number.isInteger(item.revision) && Number(item.revision) >= 0 &&
    typeof item.createdAt === "string" && typeof item.updatedAt === "string";
}

/**
 * Confere nome, cor, alcance e quem vê. Jogador: todo marcador é `master` (o mestre vê tudo, não existe
 * "só eu"). Mestre: `self` (só ele) ou `table` com pelo menos um jogador ou "*".
 */
export function validateMarkerContent(input: MarkerContent, isMaster: boolean): Result<MarkerContent, AppError> {
  const name = input.name.replace(/\s+/g, " ").trim();
  if (!name) return err(appError.validation("name", "Dê um nome ao marcador."));
  if (name.length > MARKER_NAME_MAX) return err(appError.validation("name", `O nome aceita até ${MARKER_NAME_MAX} caracteres.`));
  if (!isMarkerColor(input.color)) return err(appError.validation("color", "Cor de marcador inválida."));
  if (!isMarkerScope(input.scope)) return err(appError.validation("scope", "Alcance de marcador inválido."));
  if (!isMaster && input.scope !== "master") return err(appError.validation("scope", "O marcador do jogador fica visível ao mestre."));
  if (isMaster && input.scope === "master") return err(appError.validation("scope", "O mestre cria marcadores \"Só eu\" ou \"Para jogadores\"."));
  const viewers = [...new Set(input.visibleTo ?? [])];
  if (input.scope !== "table") return ok({ name, color: input.color, scope: input.scope, visibleTo: [] });
  if (viewers.length === 0) return err(appError.validation("visibleTo", "Escolha quem vê o marcador, ou deixe-o só para você."));
  if (viewers.length > MARKER_VIEWERS_MAX) return err(appError.validation("visibleTo", `Um marcador aceita até ${MARKER_VIEWERS_MAX} jogadores.`));
  if (viewers.includes(MARKER_VIEWERS_ALL)) return ok({ name, color: input.color, scope: "table", visibleTo: [MARKER_VIEWERS_ALL] });
  return ok({ name, color: input.color, scope: "table", visibleTo: viewers });
}

/** O marcador da mesa aparece para esta conta? "*" vale para todos. */
export function isVisibleToViewer(marker: CreatureMarker, viewer: AccountId): boolean {
  return marker.scope === "table" && (marker.visibleTo.includes(MARKER_VIEWERS_ALL) || marker.visibleTo.includes(viewer));
}

/** Põe ou tira uma criatura; devolve o mesmo objeto quando nada muda. */
export function toggleMarkerCreature(marker: CreatureMarker, creatureId: Uuid): Result<readonly Uuid[], AppError> {
  if (marker.creatureIds.includes(creatureId)) return ok(marker.creatureIds.filter((id) => id !== creatureId));
  if (marker.creatureIds.length >= MARKER_CREATURES_MAX) return err(appError.validation("creatureIds", `Um marcador guarda até ${MARKER_CREATURES_MAX} criaturas.`));
  return ok([...marker.creatureIds, creatureId]);
}

/** Grupos do painel de filtro, na ordem em que aparecem. */
export interface MarkerGroups {
  /** Os meus (qualquer alcance). */
  readonly mine: readonly CreatureMarker[];
  /** Do mestre para a mesa (visão do jogador). */
  readonly table: readonly CreatureMarker[];
  /** Que jogadores mostraram ao mestre (visão do mestre), por dono. */
  readonly players: ReadonlyMap<AccountId, readonly CreatureMarker[]>;
}

const byName = (a: CreatureMarker, b: CreatureMarker) => a.name.localeCompare(b.name, "pt-BR");

/**
 * Separa o que esta conta enxerga. A nuvem já filtra pelas regras, mas o aparelho pode guardar
 * cópia antiga (marcador que virou privado): o filtro aqui repete a regra para não mostrar demais.
 */
export function groupMarkers(markers: readonly CreatureMarker[], viewer: AccountId, isMaster: boolean, campaignId: Uuid): MarkerGroups {
  const mine: CreatureMarker[] = [];
  const table: CreatureMarker[] = [];
  const players = new Map<AccountId, CreatureMarker[]>();
  for (const marker of markers) {
    if (marker.campaignId !== campaignId) continue;
    if (marker.accountId === viewer) mine.push(marker);
    else if (!isMaster && isVisibleToViewer(marker, viewer)) table.push(marker);
    else if (marker.scope === "master" && isMaster) players.set(marker.accountId, [...(players.get(marker.accountId) ?? []), marker]);
  }
  for (const list of players.values()) list.sort(byName);
  return { mine: mine.sort(byName), table: table.sort(byName), players };
}

/**
 * Criaturas de um marcador que esta pessoa pode ver. Para o jogador, só as avistadas: contar
 * `creatureIds` inteiro revelaria quantas criaturas o mestre ainda esconde.
 */
export function visibleMembers(marker: CreatureMarker, visibleCreatureIds: ReadonlySet<string>): readonly Uuid[] {
  return marker.creatureIds.filter((id) => visibleCreatureIds.has(id));
}

/** Filtro do Elenco: com marcadores escolhidos, mostra quem está em ao menos um deles. */
export function matchesMarkers(creatureId: string, selected: ReadonlySet<string>, markers: readonly CreatureMarker[]): boolean {
  if (selected.size === 0) return true;
  return markers.some((marker) => selected.has(marker.id) && marker.creatureIds.includes(creatureId as Uuid));
}

/** Marcadores (visíveis a esta pessoa) que contêm a criatura, para as etiquetas do cartão. */
export function markersOf(creatureId: string, markers: readonly CreatureMarker[]): readonly CreatureMarker[] {
  return markers.filter((marker) => marker.creatureIds.includes(creatureId as Uuid));
}
