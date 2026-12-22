/**
 * Favoritos do Elenco: criaturas que o jogador marcou, com uma mensagem curta dele.
 * Ficam só neste aparelho (por conta e campanha): é uma anotação pessoal, não vai para o mestre.
 */

export const FAVORITE_NOTE_MAX = 140;

export interface CastFavorite {
  readonly note: string;
  /** Quando foi marcado; só para desempatar a ordem. */
  readonly at: string;
  /** Desfavoritada: a nota fica guardada e volta ao favoritar de novo. */
  readonly off?: boolean;
}

/** Por ID de criatura. */
export type CastFavorites = Readonly<Record<string, CastFavorite>>;

/** Liga ou desliga o favorito. Desligar guarda a nota; ligar de novo a devolve. */
export function toggleFavorite(favorites: CastFavorites, creatureId: string, at: string): CastFavorites {
  const current = favorites[creatureId];
  if (current && !current.off) return { ...favorites, [creatureId]: { ...current, off: true } };
  return { ...favorites, [creatureId]: { note: current?.note ?? "", at } };
}

/** Só os favoritos ligados: é o que as telas mostram. */
export function activeFavorites(favorites: CastFavorites): CastFavorites {
  return Object.fromEntries(Object.entries(favorites).filter(([, entry]) => !entry.off)) as CastFavorites;
}

/** Anotação pessoal da criatura: existe com ou sem favorito (sem favorito, a entrada fica desligada). */
export function setFavoriteNote(favorites: CastFavorites, creatureId: string, note: string, at = ""): CastFavorites {
  const text = note.slice(0, FAVORITE_NOTE_MAX);
  const current = favorites[creatureId];
  if (!current) return text ? { ...favorites, [creatureId]: { note: text, at, off: true } } : favorites;
  return { ...favorites, [creatureId]: { ...current, note: text } };
}

/** Anotações por criatura, favoritas ou não. */
export function castNotes(favorites: CastFavorites): Readonly<Record<string, string>> {
  return Object.fromEntries(Object.entries(favorites).filter(([, entry]) => entry.note).map(([id, entry]) => [id, entry.note]));
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Confere o que veio do armazenamento do aparelho antes de usar. */
export function isCastFavorites(value: unknown): value is CastFavorites {
  return record(value) && Object.values(value).every((entry) => record(entry) && typeof entry.note === "string" && entry.note.length <= FAVORITE_NOTE_MAX && typeof entry.at === "string");
}
