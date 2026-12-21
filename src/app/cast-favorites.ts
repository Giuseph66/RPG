import { useCallback, useEffect, useMemo, useState } from "react";

import { activeFavorites, castNotes, setFavoriteNote, toggleFavorite, type CastFavorites } from "@domain/campaign/creatures/favorites";
import { castFavoritesKey, readCastFavorites, writeCastFavorites } from "@infrastructure/preferences";

const NONE: CastFavorites = {};

/** Favoritos do Elenco deste aparelho, por conta e campanha; outra aba do mesmo aparelho é acompanhada. */
export function useCastFavorites(accountId: string | undefined, campaignId: string | undefined) {
  const key = accountId && campaignId ? castFavoritesKey(accountId, campaignId) : undefined;
  const [state, setState] = useState<{ readonly key?: string; readonly favorites: CastFavorites }>(() => ({ key, favorites: key ? readCastFavorites(key) : NONE }));
  useEffect(() => { setState({ key, favorites: key ? readCastFavorites(key) : NONE }); }, [key]);
  useEffect(() => {
    if (!key) return undefined;
    const onStorage = (event: StorageEvent) => { if (event.key === key) setState({ key, favorites: readCastFavorites(key) }); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);
  const change = useCallback((update: (current: CastFavorites) => CastFavorites) => {
    if (!key) return;
    const next = update(readCastFavorites(key));
    writeCastFavorites(key, next);
    setState({ key, favorites: next });
  }, [key]);
  const toggle = useCallback((creatureId: string) => change((current) => toggleFavorite(current, creatureId, new Date().toISOString())), [change]);
  const setNote = useCallback((creatureId: string, note: string) => change((current) => setFavoriteNote(current, creatureId, note)), [change]);
  return useMemo(() => {
    const current = state.key === key ? state.favorites : NONE;
    return { favorites: activeFavorites(current), notes: castNotes(current), toggle, setNote };
  }, [key, setNote, state, toggle]);
}
