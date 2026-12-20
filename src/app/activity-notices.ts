import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { activityNoticeKey, buildActivityRecords, clearActivity, dismissActivity, reconcileActivity, type ActivityLedger, type ActivityNotice } from "@domain/campaign/activity-notices";
import { guessCount } from "@domain/campaign/creatures";
import type { AccountId, Uuid } from "@domain/contracts/ids";
import { activityLedgerKey, readActivityLedger, writeActivityLedger } from "@infrastructure/preferences";
import type { FeatureRegistry } from "./feature-registry";

/** Aviso com o nome que o mestre conhece para quem agiu. */
export interface ActivityNoticeView extends ActivityNotice {
  readonly actorName: string;
}

export interface ActivityNotices {
  readonly notices: readonly ActivityNoticeView[];
  readonly history: readonly ActivityNoticeView[];
  /** Aviso que o mestre pediu para abrir; a tela de destino o consome e limpa. */
  readonly focused?: ActivityNotice;
  readonly focus: (notice: ActivityNotice) => void;
  readonly clearFocus: () => void;
  readonly dismiss: (key: string) => void;
  readonly clearAll: () => void;
}

const NONE: ActivityNotices = { notices: [], history: [], focus: () => undefined, clearFocus: () => undefined, dismiss: () => undefined, clearAll: () => undefined };
export const ActivityFocusContext = createContext<ActivityNotices>(NONE);
export const useActivityFocus = (): ActivityNotices => useContext(ActivityFocusContext);

interface ActivityInput {
  readonly registry?: FeatureRegistry;
  readonly campaignId?: Uuid;
  readonly viewerId?: AccountId;
  /** Só o mestre recebe: quem age na mesa são os jogadores. */
  readonly enabled: boolean;
  /** A nuvem já foi lida nesta sessão; antes disso a lista vazia não serve de ponto de partida. */
  readonly ready: boolean;
  readonly refreshKey?: object;
  /** Chegou durante a sessão. A primeira leitura nunca conta. */
  readonly onArrive?: (arrived: readonly ActivityNoticeView[]) => void;
}

interface State {
  readonly key: string;
  readonly ledger: ActivityLedger;
  readonly names: ReadonlyMap<string, string>;
}

const fallbackName = (accountId: string) => `Jogador ${accountId.slice(0, 6)}`;
const viewOf = (state: State | undefined, list: readonly ActivityNotice[] = []): readonly ActivityNoticeView[] =>
  list.map((notice) => ({ ...notice, actorName: state?.names.get(notice.actorId) ?? fallbackName(notice.actorId) }));

/** O que os jogadores fizeram na mesa e o mestre ainda não viu, lido a cada sincronização. */
export function useActivityNotices({ registry, campaignId, viewerId, enabled, ready, refreshKey, onArrive }: ActivityInput): ActivityNotices {
  const key = enabled && registry && campaignId && viewerId ? activityLedgerKey(String(viewerId), String(campaignId)) : undefined;
  const [state, setState] = useState<State>();
  const [focused, setFocused] = useState<ActivityNotice>();
  const [version, setVersion] = useState(0);
  const onArriveRef = useRef(onArrive);
  onArriveRef.current = onArrive;
  const known = useRef<{ readonly key: string; readonly ids: ReadonlySet<string> }>(undefined);

  useEffect(() => {
    if (!key || !registry || !campaignId || !viewerId) return undefined;
    let active = true;
    const creatures = registry.journey.creatures;
    const items = registry.journey.items;
    const scope = { accountId: viewerId, scope: "all" as const };
    void Promise.all([
      creatures?.listGuesses(campaignId), creatures?.listCreatures(campaignId), registry.journey.listJournalEntries?.(campaignId),
      creatures?.listProposals(campaignId, scope), items?.listProposals(campaignId, scope),
      registry.membership?.listMemberships({ actorId: viewerId, campaignId }), registry.character.list?.(),
    ]).then(([guesses, creatureList, journal, creatureProposals, itemProposals, members, characters]) => {
      if (!active) return;
      const sheets = characters?.ok ? characters.value.filter((sheet) => sheet.campaignId === campaignId && !sheet.castSheet) : [];
      const sources = {
        selfId: String(viewerId),
        guesses: (guesses?.ok ? guesses.value : []).map((guess) => ({ id: guess.id, creatureId: String(guess.creatureId), accountId: String(guess.accountId), revision: Number(guess.revision), updatedAt: guess.updatedAt, filled: guessCount(guess) > 0 })),
        creatureNames: new Map((creatureList?.ok ? creatureList.value : []).map((creature) => [String(creature.id), creature.name])),
        journal: (journal?.ok ? journal.value : []).map((entry) => ({ id: String(entry.id), title: entry.title, ...(entry.authorId ? { authorId: String(entry.authorId) } : {}), updatedAt: entry.updatedAt })),
        creatureProposals: (creatureProposals?.ok ? creatureProposals.value : []).map((proposal) => ({ id: proposal.id, proposedBy: String(proposal.proposedBy), status: proposal.status, name: (proposal.reviewedStatBlock ?? proposal.statBlock).name, revision: Number(proposal.revision), updatedAt: proposal.updatedAt })),
        itemProposals: (itemProposals?.ok ? itemProposals.value : []).map((proposal) => ({ id: proposal.id, proposedBy: String(proposal.proposedBy), status: proposal.status, name: (proposal.reviewedDraft ?? proposal.draft).name, revision: Number(proposal.revision), updatedAt: proposal.updatedAt })),
        participants: (members?.ok ? members.value : []).map((member) => ({ accountId: String(member.accountId), role: member.role, status: member.status, createdAt: member.createdAt })),
        characters: sheets.map((sheet) => ({ id: String(sheet.id), name: sheet.name, ...(sheet.ownerUid ? { ownerUid: sheet.ownerUid } : {}), updatedAt: sheet.updatedAt })),
      };
      // Nome que o mestre reconhece: a ficha que a conta tem na mesa.
      const names = new Map<string, string>();
      for (const sheet of sheets) if (sheet.ownerUid) names.set(sheet.ownerUid, names.has(sheet.ownerUid) ? `${names.get(sheet.ownerUid)} / ${sheet.name}` : sheet.name);
      const previous = readActivityLedger(key);
      if (!previous && !ready) return;
      const ledger = reconcileActivity(previous, buildActivityRecords(sources));
      if (ledger !== previous) writeActivityLedger(key, ledger);
      const next: State = { key, ledger, names };
      const before = known.current?.key === key ? known.current.ids : undefined;
      known.current = { key, ids: new Set(ledger.notices.map(activityNoticeKey)) };
      setState(next);
      const arrived = before ? viewOf(next, ledger.notices.filter((notice) => !before.has(activityNoticeKey(notice)))) : [];
      if (arrived.length > 0) onArriveRef.current?.(arrived);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [campaignId, key, ready, refreshKey, registry, version, viewerId]);

  // Outra aba do mesmo aparelho leu ou limpou os avisos.
  useEffect(() => {
    if (!key) return undefined;
    const onStorage = (event: StorageEvent) => { if (event.key === key) setVersion((value) => value + 1); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);

  const change = useCallback((update: (ledger: ActivityLedger) => ActivityLedger) => {
    if (!key) return;
    const current = readActivityLedger(key);
    if (!current) return;
    const ledger = update(current);
    if (ledger !== current) writeActivityLedger(key, ledger);
    setState((previous) => previous?.key === key ? { ...previous, ledger } : previous);
  }, [key]);
  const dismiss = useCallback((noticeKey: string) => change((ledger) => dismissActivity(ledger, noticeKey)), [change]);
  const clearAll = useCallback(() => change(clearActivity), [change]);
  const clearFocus = useCallback(() => setFocused(undefined), []);

  return useMemo(() => {
    const current = state && state.key === key ? state : undefined;
    return { notices: viewOf(current, current?.ledger.notices), history: viewOf(current, current?.ledger.history), ...(focused ? { focused } : {}), focus: setFocused, clearFocus, dismiss, clearAll };
  }, [clearAll, clearFocus, dismiss, focused, key, state]);
}
