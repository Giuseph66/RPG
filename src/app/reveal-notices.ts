import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import type { CreatureService } from "@application/campaign/creature-service";
import { playerView, type CreatureField, type CreaturePlayerView } from "@domain/campaign/creatures";
import { clearNotices, dismissNotice, reconcileReveals, type RevealLedger, type RevealNotice } from "@domain/campaign/creatures/reveal-notices";
import type { AccountId, Uuid } from "@domain/contracts/ids";
import type { AuthSession } from "@application/ports/auth-port";
import type { AccountSyncState } from "@features/account";
import type { NoticeItem, RevealNoticeView } from "@features/journey/notices";
import { readRevealLedger, revealLedgerKey, writeRevealLedger } from "@infrastructure/preferences";

export interface RevealNotices {
  readonly notices: readonly RevealNoticeView[];
  /** Revelações anteriores, inclusive as vistas e as dispensadas. */
  readonly history: readonly RevealNoticeView[];
  /** Revelação que a pessoa pediu para ver; o Elenco abre assim que a tiver. */
  readonly focused?: RevealNotice;
  readonly focus: (notice: RevealNotice) => void;
  readonly clearFocus: () => void;
  readonly dismiss: (notice: Pick<RevealNotice, "creatureId">) => void;
  readonly clearAll: () => void;
}

const NONE: RevealNotices = { notices: [], history: [], focus: () => undefined, clearFocus: () => undefined, dismiss: () => undefined, clearAll: () => undefined };
export const RevealNoticesContext = createContext<RevealNotices>(NONE);
export const useRevealNoticesContext = (): RevealNotices => useContext(RevealNoticesContext);

interface RevealNoticesInput {
  readonly creatures?: CreatureService;
  readonly campaignId?: Uuid;
  readonly viewerId?: AccountId;
  /** Só jogador recebe avisos; o mestre é quem revela. */
  readonly enabled: boolean;
  /** A nuvem já foi lida nesta sessão: antes disso, a lista vazia de um aparelho novo não serve de ponto de partida. */
  readonly ready: boolean;
  readonly refreshKey?: object;
}

interface LedgerState {
  readonly key: string;
  readonly ledger: RevealLedger;
  readonly views: ReadonlyMap<string, CreaturePlayerView>;
}

/** Compara os avistamentos a cada sync e guarda neste aparelho o que o jogador ainda não abriu. */
export function useRevealNotices({ creatures, campaignId, viewerId, enabled, ready, refreshKey }: RevealNoticesInput): RevealNotices {
  const key = enabled && creatures && campaignId && viewerId ? revealLedgerKey(String(viewerId), String(campaignId)) : undefined;
  const [state, setState] = useState<LedgerState>();
  const [focused, setFocused] = useState<RevealNotice>();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!key || !creatures || !campaignId || !viewerId) return undefined;
    let active = true;
    void Promise.all([creatures.listSightings(campaignId, viewerId), creatures.listGuesses(campaignId, viewerId)]).then(([sightings, guesses]) => {
      if (!active || !sightings.ok) return;
      const previous = readRevealLedger(key);
      if (!previous && !ready) return;
      const ledger = reconcileReveals(previous, sightings.value);
      if (ledger !== previous) writeRevealLedger(key, ledger);
      const guessBy = new Map(guesses.ok ? guesses.value.map((guess) => [String(guess.creatureId), guess]) : []);
      setState({ key, ledger, views: new Map(sightings.value.map((item) => [String(item.creatureId), playerView(item, guessBy.get(String(item.creatureId)))])) });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [campaignId, creatures, key, ready, refreshKey, version, viewerId]);

  // Outra aba do mesmo aparelho leu ou limpou os avisos.
  useEffect(() => {
    if (!key) return undefined;
    const onStorage = (event: StorageEvent) => { if (event.key === key) setVersion((value) => value + 1); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);

  const change = useCallback((update: (ledger: RevealLedger) => RevealLedger) => {
    if (!key) return;
    const current = readRevealLedger(key);
    if (!current) return;
    const ledger = update(current);
    if (ledger !== current) writeRevealLedger(key, ledger);
    setState((previous) => previous?.key === key ? { ...previous, ledger } : previous);
  }, [key]);
  const dismiss = useCallback((notice: Pick<RevealNotice, "creatureId">) => change((ledger) => dismissNotice(ledger, notice.creatureId)), [change]);
  const clearAll = useCallback(() => change(clearNotices), [change]);
  const clearFocus = useCallback(() => setFocused(undefined), []);

  return useMemo(() => {
    const current = state && state.key === key ? state : undefined;
    // Criatura escondida de novo não tem visão: some daqui também. Campo escondido sai da descrição.
    const view = (list: readonly RevealNotice[] = []): readonly RevealNoticeView[] => list.flatMap((notice) => {
      const shown = current?.views.get(notice.creatureId);
      const fields = current?.ledger.seen[notice.creatureId]?.fields;
      const visible = (items: readonly CreatureField[]) => items.filter((field) => fields?.[field] !== undefined);
      return shown ? [{ ...notice, revealed: visible(notice.revealed), updated: visible(notice.updated), title: shown.title, kind: shown.kind }] : [];
    });
    return {
      notices: view(current?.ledger.notices),
      history: view(current?.ledger.history).filter((notice) => notice.isNew || notice.revealed.length > 0 || notice.updated.length > 0),
      ...(focused ? { focused } : {}),
      focus: setFocused,
      clearFocus,
      dismiss,
      clearAll,
    };
  }, [clearAll, clearFocus, dismiss, focused, key, state]);
}

/** Uma falha passageira se resolve sozinha; só vira aviso se durar. */
const SYNC_GRACE_MS = 8_000;

/**
 * Aviso do próprio app no lugar da tela de login: a pessoa continua na conta e nos dados do aparelho.
 * Dispensado, só volta depois que a sincronização funcionar e falhar de novo.
 */
export function useSystemNotice(session: AuthSession | null, syncState: AccountSyncState | undefined): { readonly notice?: NoticeItem; readonly dismiss: () => void } {
  const [notice, setNotice] = useState<NoticeItem>();
  const [dismissed, setDismissed] = useState<string>();
  const failing = useRef(false);
  const problem = !session ? undefined : session.access === "rejected" ? "login" : session.access === "recovering" || syncState === "error" ? "sync" : undefined;
  const solved = !session || (!session.access && syncState === "synced");
  if (solved) failing.current = false;
  else if (problem) failing.current = true;
  // Entre uma tentativa e outra o estado volta a "sincronizando": a falha continua valendo até dar certo.
  const active = problem ?? (failing.current ? "sync" : undefined);
  useEffect(() => {
    if (!active) { setNotice(undefined); setDismissed(undefined); return undefined; }
    const show = () => setNotice({
      id: `system:${active}`, icon: active, at: new Date().toISOString(),
      ...(active === "login"
        ? { title: "Entre novamente na conta", summary: "Seus dados continuam neste aparelho. Toque para entrar e voltar a sincronizar." }
        : { title: "Não foi possível sincronizar", summary: "Suas mudanças estão salvas neste aparelho e o app continua tentando." }),
    });
    if (active === "login") { show(); return undefined; }
    const timer = setTimeout(show, SYNC_GRACE_MS);
    return () => clearTimeout(timer);
  }, [active]);
  const id = notice?.id;
  const dismiss = useCallback(() => setDismissed(id), [id]);
  return { ...(notice && active && notice.id === `system:${active}` && dismissed !== notice.id ? { notice } : {}), dismiss };
}
