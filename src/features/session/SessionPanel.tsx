import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AppModal, Button, InlineStatus, Input } from "@components/ui";
import { asAccountId, type Uuid } from "@domain/contracts/ids";
import type { CampaignSession } from "@domain/session";
import { Plus } from "@phosphor-icons/react";

import { SessionCard } from "./SessionCard";
import type { SessionPanelProps } from "./types";
import type { SessionWriteQueue } from "./useSessionAutosave";
import styles from "./session.module.css";

/** Número mais alto em cima. Começar ou encerrar não muda a sessão de lugar: ela parecia sumir ao pular na lista. */
function sortSessions(sessions: readonly CampaignSession[]): readonly CampaignSession[] {
  return [...sessions].sort((left, right) => right.number - left.number || String(right.createdAt).localeCompare(String(left.createdAt)));
}

export function SessionPanel({ session, authSession, campaignId, characters = [], npcs = [], npcLabels, canManage = false, syncState = "local", syncMessage, syncHydration, onRefreshSync }: SessionPanelProps) {
  const accountId = authSession ? asAccountId(authSession.uid) : session?.localActor?.()?.accountId;
  const [sessions, setSessions] = useState<readonly CampaignSession[]>();
  // `undefined` = ninguém escolheu ainda; `null` = a pessoa recolheu tudo.
  const [openId, setOpenId] = useState<string | null>();
  const [createOpen, setCreateOpen] = useState(false);
  const [number, setNumber] = useState("");
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string>();
  const [loadError, setLoadError] = useState<string>();
  const [retryingSync, setRetryingSync] = useState(false);

  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const queue = useCallback<SessionWriteQueue>((write) => {
    const next = chain.current.then(write, write);
    chain.current = next.catch(() => undefined);
    return next;
  }, []);

  const loadToken = useRef(0);
  const load = useCallback(async () => {
    const token = ++loadToken.current;
    if (!session || !campaignId) { setSessions([]); return; }
    const result = await session.list(campaignId);
    // Só a leitura mais recente vale, e ela nunca desfaz uma gravação mais nova que já está na tela.
    if (token !== loadToken.current) return;
    if (!result.ok) { setLoadError(result.error.message); return; }
    setLoadError(undefined);
    setSessions((known) => result.value.map((item) => { const shown = known?.find((entry) => entry.id === item.id); return shown && shown.revision > item.revision ? shown : item; }));
  }, [session, campaignId]);
  useEffect(() => { setSessions(undefined); setOpenId(undefined); }, [campaignId]);
  useEffect(() => { void load(); }, [load, syncHydration]);

  const sorted = useMemo(() => sortSessions(sessions ?? []), [sessions]);
  const first = sorted.find((item) => item.status === "active") ?? sorted[0];
  const firstId = first ? String(first.id) : undefined;
  // A que está em andamento (ou a mais recente) abre sozinha e fica: uma sessão nova vinda do sync não fecha a que está sendo editada.
  useEffect(() => { if (openId === undefined && firstId) setOpenId(firstId); }, [openId, firstId]);
  const opened = openId === undefined ? firstId : openId;

  const onSaved = useCallback((saved: CampaignSession) => {
    setSessions((known) => known?.map((item) => item.id === saved.id && item.revision <= saved.revision ? saved : item));
  }, []);

  const onDeleted = useCallback((id: Uuid) => {
    setSessions((known) => known?.filter((item) => item.id !== id));
    // A aberta foi apagada: volta a abrir sozinha a em andamento (ou a mais recente).
    setOpenId((current) => current === String(id) ? undefined : current);
  }, []);

  function beginCreate() {
    setNumber(String(Math.max(0, ...(sessions ?? []).map((item) => item.number)) + 1));
    setTitle(""); setCreateError(undefined); setCreateOpen(true);
  }

  async function create() {
    if (!session || !campaignId || !accountId || creating) return;
    const parsed = Number(number);
    if (!Number.isInteger(parsed) || parsed < 1) { setCreateError("Use um número a partir de 1."); return; }
    setCreating(true); setCreateError(undefined);
    const result = await queue(() => session.create({ campaignId, accountId, number: parsed, title: title.trim() || undefined }));
    setCreating(false);
    if (!result.ok) { setCreateError(result.error.message); return; }
    setSessions((known) => [...(known ?? []), result.value]);
    setOpenId(String(result.value.id));
    setCreateOpen(false);
    await load();
  }

  async function retrySync() {
    if (!onRefreshSync) return;
    setRetryingSync(true);
    try { await onRefreshSync(); } finally { setRetryingSync(false); }
  }

  if (!session || !accountId || !campaignId) return <section className={styles.panel} aria-labelledby="session-title"><h1 id="session-title" className={styles.title} tabIndex={-1}>Sessões</h1><InlineStatus tone="info">Entre em uma conta ou escolha uma campanha para ver as sessões.</InlineStatus></section>;

  return <section className={styles.panel} aria-labelledby="session-title">
    <header className={styles.pageHeading}>
      <div><h1 id="session-title" className={styles.title} tabIndex={-1}>Sessões</h1><p className={styles.intro}>{canManage ? "Cada noite de jogo da mesa: planeje a próxima, jogue e guarde o que aconteceu." : "As noites de jogo desta mesa e o que aconteceu em cada uma."}</p></div>
      {canManage ? <Button onClick={beginCreate}><Plus size={17} aria-hidden="true" /> Nova sessão</Button> : null}
    </header>

    {syncState === "offline" ? <InlineStatus tone="warning">Você está sem internet. Tudo fica salvo neste aparelho e vai para a mesa quando a conexão voltar.</InlineStatus>
      : syncState === "local" && canManage ? <p className={styles.hint}>Salvo só neste aparelho. Entre na sua conta para a mesa também ver.</p>
      : syncState === "error" ? <div className={styles.syncError}><InlineStatus tone="error">{`Salvo neste aparelho, mas ainda não chegou à mesa. ${syncMessage ?? ""}`.trim()}</InlineStatus>{onRefreshSync ? <Button size="sm" variant="secondary" busy={retryingSync} disabled={retryingSync} onClick={() => void retrySync()}>Tentar enviar de novo</Button> : null}</div> : null}
    {loadError ? <InlineStatus tone="error">{loadError}</InlineStatus> : null}

    {sessions === undefined ? null : sorted.length === 0
      ? <div className={styles.emptyState}><strong>Nenhuma sessão ainda</strong><p>{canManage ? "Crie a primeira para anotar o que planeja e marcar quem vai jogar." : "Quando o mestre criar uma sessão, ela aparece aqui."}</p></div>
      : <ul className={styles.sessionList}>{sorted.map((item) => <SessionCard key={String(item.id)} item={item} open={opened === String(item.id)} onToggle={() => setOpenId(opened === String(item.id) ? null : String(item.id))}
        service={session} accountId={accountId} characters={characters} npcs={npcs} npcLabels={npcLabels} canManage={canManage} queue={queue} onSaved={onSaved} onDeleted={onDeleted} />)}</ul>}

    <AppModal open={canManage && createOpen} title="Nova sessão" onClose={() => setCreateOpen(false)}>
      <form className={styles.createForm} onSubmit={(event) => { event.preventDefault(); void create(); }}>
        <div className={styles.identity}>
          <Input label="Número" type="number" inputMode="numeric" min={1} value={number} onChange={(event) => setNumber(event.currentTarget.value)} required />
          <Input label="Nome (opcional)" value={title} onChange={(event) => setTitle(event.currentTarget.value)} maxLength={120} placeholder="Ex.: A ponte do troll" />
        </div>
        <p className={styles.hint}>Dá para mudar os dois depois.</p>
        {createError ? <InlineStatus tone="error" assertive>{createError}</InlineStatus> : null}
        <div className={styles.createActions}><Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>Cancelar</Button><Button type="submit" busy={creating} disabled={creating}>Criar sessão</Button></div>
      </form>
    </AppModal>
  </section>;
}
