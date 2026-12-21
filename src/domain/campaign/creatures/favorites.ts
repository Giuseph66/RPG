/**
 * Favoritos do Elenco: criaturas que o jogador marcou, com uma mensagem curta dele.
 * Ficam só neste aparelho (por conta e campanha): é uma anotação pessoal, não vai para o mestre.
 */

export const FAVORITE_NOTE_MAX = 140;

export interface CastFavorite {
  readonly note: string;
  /** Quando foi marcado; só para desempatar a ordem. */
  readonly at: string;
}

/** Por ID de criatura. */
export type CastFavorites = Readonly<Record<string, CastFavorite>>;

export function toggleFavorite(favorites: CastFavorites, creatureId: string, at: string): CastFavorites {
  if (favorites[creatureId]) {
    const { [creatureId]: _removed, ...rest } = favorites;
    return rest;
  }
  return { ...favorites, [creatureId]: { note: "", at } };
}

/** Só altera quem já é favorito; a mensagem é aparada ao limite. */
export function setFavoriteNote(favorites: CastFavorites, creatureId: string, note: string): CastFavorites {
  const current = favorites[creatureId];
  if (!current) return favorites;
  return { ...favorites, [creatureId]: { ...current, note: note.slice(0, FAVORITE_NOTE_MAX) } };
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Confere o que veio do armazenamento do aparelho antes de usar. */
export function isCastFavorites(value: unknown): value is CastFavorites {
  return record(value) && Object.values(value).every((entry) => record(entry) && typeof entry.note === "string" && entry.note.length <= FAVORITE_NOTE_MAX && typeof entry.at === "string");
}
