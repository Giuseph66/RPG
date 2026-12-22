import { isCastFavorites, type CastFavorites } from "@domain/campaign/creatures/favorites";
import { isActivityLedger, type ActivityLedger } from "@domain/campaign/activity-notices";
import { isRevealLedger, type RevealLedger } from "@domain/campaign/creatures/reveal-notices";

const PREFIX = "rpg-companion.reveal-notices";

/** Um registro por conta e campanha: duas pessoas no mesmo aparelho não dividem avisos. */
export const revealLedgerKey = (accountId: string, campaignId: string): string => `${PREFIX}.${accountId}.${campaignId}`;

/** Sem localStorage (modo privado, cota cheia), vale a memória desta execução. */
const memory = new Map<string, RevealLedger>();

export function readRevealLedger(key: string): RevealLedger | undefined {
  if (memory.has(key)) return memory.get(key);
  try {
    const raw = localStorage.getItem(key);
    const value: unknown = raw ? JSON.parse(raw) : undefined;
    return isRevealLedger(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function writeRevealLedger(key: string, ledger: RevealLedger): void {
  try {
    localStorage.setItem(key, JSON.stringify(ledger));
    memory.delete(key);
  } catch {
    memory.set(key, ledger);
  }
}

// ---- Avisos do mestre: mesmo esquema, outro registro.
const ACTIVITY_PREFIX = "rpg-companion.activity-notices";
const activityMemory = new Map<string, ActivityLedger>();

export const activityLedgerKey = (accountId: string, campaignId: string): string => `${ACTIVITY_PREFIX}.${accountId}.${campaignId}`;

export function readActivityLedger(key: string): ActivityLedger | undefined {
  if (activityMemory.has(key)) return activityMemory.get(key);
  try {
    const raw = localStorage.getItem(key);
    const value: unknown = raw ? JSON.parse(raw) : undefined;
    return isActivityLedger(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function writeActivityLedger(key: string, ledger: ActivityLedger): void {
  try {
    localStorage.setItem(key, JSON.stringify(ledger));
    activityMemory.delete(key);
  } catch {
    activityMemory.set(key, ledger);
  }
}

// ---- Favoritos do Elenco: anotação pessoal do jogador, só neste aparelho.
const FAVORITES_PREFIX = "rpg-companion.cast-favorites";
const favoritesMemory = new Map<string, CastFavorites>();

export const castFavoritesKey = (accountId: string, campaignId: string): string => `${FAVORITES_PREFIX}.${accountId}.${campaignId}`;

export function readCastFavorites(key: string): CastFavorites {
  if (favoritesMemory.has(key)) return favoritesMemory.get(key)!;
  try {
    const raw = localStorage.getItem(key);
    const value: unknown = raw ? JSON.parse(raw) : undefined;
    return isCastFavorites(value) ? value : {};
  } catch {
    return {};
  }
}

export function writeCastFavorites(key: string, favorites: CastFavorites): void {
  try {
    localStorage.setItem(key, JSON.stringify(favorites));
    favoritesMemory.delete(key);
  } catch {
    favoritesMemory.set(key, favorites);
  }
}
