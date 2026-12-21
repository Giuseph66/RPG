import { useState } from "react";

import { Button, ConfirmModal, InlineStatus, Input } from "@components/ui";
import { combatTitle, nextCombatNumber, type CampaignSession } from "@domain/session";
import type { AccountId, Uuid } from "@domain/contracts/ids";
import type { SessionService } from "@application/session";
import { ArrowCounterClockwise, CaretDown, Check, CircleNotch, FlagCheckered, Play, Trash } from "@phosphor-icons/react";

import { Combats } from "./Combats";
import { Attendance } from "./Attendance";
import type { SessionCharacterOption, SessionPanelProps } from "./types";
import { customTitle, useSessionAutosave, type AutosaveState, type SessionWriteQueue, type TextField } from "./useSessionAutosave";
import styles from "./session.module.css";

const STATUS_LABEL: Record<CampaignSession["status"], string> = { planned: "Planejada", active: "Em andamento", ended: "Encerrada" };

function shortDate(value: string | undefined): string | undefined {
  const date = value ? new Date(value) : undefined;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }) : undefined;
}

function SaveState({ state, error, onRetry }: { readonly state: AutosaveState; readonly error?: string; readonly onRetry: () => void }) {
  if (state === "error") return <div className={styles.saveError}><InlineStatus tone="error" assertive>{`Não deu para salvar. ${error ?? ""}`.trim()}</InlineStatus><Button size="sm" variant="secondary" onClick={onRetry}>Tentar de novo</Button></div>;
  return <p className={styles.saveState} data-state={state} role="status">
    {state === "saving" ? <><CircleNotch size={15} aria-hidden="true" /> Salvando…</> : state === "saved" ? <><Check size={15} weight="bold" aria-hidden="true" /> Salvo</> : null}
  </p>;
}

/**
 * Resumos antigos eram uma cópia das anotações (encerrar copiava o texto para o resumo). O jogador não pode ler
 * anotações do mestre, então uma cópia exata delas não conta como resumo.
 */
export function playerSummary(item: Pick<CampaignSession, "notes" | "summary">): string {
  return item.summary.trim() && item.summary !== item.notes ? item.summary : "";
}

export interface SessionCardProps {
  readonly item: CampaignSession;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly service: SessionService;
  readonly accountId: AccountId;
  readonly characters: readonly SessionCharacterOption[];
  readonly npcs: NonNullable<SessionPanelProps["npcs"]>;
  readonly npcLabels?: SessionPanelProps["npcLabels"];
  readonly canManage: boolean;
  readonly queue: SessionWriteQueue;
  readonly onSaved: (session: CampaignSession) => void;
  readonly onDeleted: (id: Uuid) => void;
}

type Confirm = "finish-combat" | "reopen-session" | "delete-session";

/** Uma sessão da mesa: a linha resume; aberta, o mestre edita tudo ali mesmo, sem botão de salvar. */
export function SessionCard({ item, open, onToggle, service, accountId, characters, npcs, npcLabels, canManage, queue, onSaved, onDeleted }: SessionCardProps) {
  const edit = useSessionAutosave({ item, service, accountId, characters, queue, onSaved });
  // O conteúdo só é montado quando aberto pela primeira vez e depois fica: recolher não pode descartar um rascunho.
  const [visited, setVisited] = useState(open);
  if (open && !visited) setVisited(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [confirm, setConfirm] = useState<Confirm>();

  const bodyId = `session-body-${item.id}`;
  const name = customTitle(item);
  const present = characters.filter((character) => edit.isPresent(String(character.id)));
  const date = item.status === "ended" ? shortDate(item.endedAt) : item.status === "active" ? shortDate(item.startedAt) : undefined;
  const summary = playerSummary(item);

  async function run(write: () => ReturnType<SessionService["start"]>) {
    setProblem(undefined);
    const result = await queue(write);
    if (result.ok) onSaved(result.value); else setProblem(result.error.message);
  }
  /**
   * Começar, encerrar e reabrir travam os botões enquanto gravam, e levam antes o que está digitado: sem isso,
   * encerrar guardaria um texto antigo. O combate não espera por nada disso.
   */
  async function changeStatus(write: () => ReturnType<SessionService["start"]>) {
    setBusy(true);
    if (await edit.flush()) await run(write);
    setBusy(false);
    setConfirm(undefined);
  }

  /** Leva o que está digitado antes (nada fica gravando depois de apagada) e só então remove a sessão. */
  async function removeSession() {
    setBusy(true);
    setProblem(undefined);
    if (await edit.flush()) {
      const result = await queue(() => service.delete(item.id, accountId));
      if (result.ok) onDeleted(item.id); else setProblem(result.error.message);
    }
    setBusy(false);
    setConfirm(undefined);
  }

  const textArea = (field: TextField, label: string, hint: string, rows: number, placeholder: string) => {
    const id = `session-${field}-${item.id}`;
    return <div className={styles.notes}>
      <div className={styles.notesHeading}><label htmlFor={id}>{label}</label>{field === "notes" ? <SaveState state={edit.state} error={edit.error} onRetry={() => void edit.flush()} /> : null}</div>
      <textarea id={id} className={styles.textarea} aria-describedby={`${id}-hint`} value={edit.text(field)} rows={rows} placeholder={placeholder} onChange={(event) => edit.setText(field, event.currentTarget.value)} onBlur={edit.leaveField} />
      <p id={`${id}-hint`} className={styles.hint}>{hint}</p>
      {edit.textStale(field) ? <div className={styles.stale}>
        <InlineStatus tone="warning" assertive>{field === "notes" ? "Estas anotações" : "Este resumo"} mudaram em outro aparelho enquanto você escrevia. Qual texto vale?</InlineStatus>
        <div className={styles.actions}><Button size="sm" onClick={() => edit.keepMine(field)}>Ficar com o meu</Button><Button size="sm" variant="secondary" onClick={() => edit.useOther(field)}>Usar o do outro aparelho</Button></div>
      </div> : null}
    </div>;
  };

  return <li className={styles.card} data-status={item.status} data-open={open || undefined}>
    <h2 className={styles.cardHeading}>
      <button type="button" className={styles.cardToggle} aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
        <span className={styles.cardNumber} aria-hidden="true">{item.number}</span>
        <span className={styles.cardCopy}>
          <span className={styles.cardName}><span className={styles.visuallyHidden}>{`Sessão ${item.number}${name ? " · " : ""}`}</span>{name || <span aria-hidden="true">{`Sessão ${item.number}`}</span>}</span>
          <span className={styles.cardMeta}><span className={styles.cardStatus}>{STATUS_LABEL[item.status]}</span>{date ? <span>{date}</span> : null}{present.length ? <span>{present.length} {present.length === 1 ? "presente" : "presentes"}</span> : null}</span>
        </span>
        <CaretDown className={styles.caret} size={18} aria-hidden="true" />
      </button>
    </h2>

    {visited ? <div id={bodyId} className={styles.cardBody} hidden={!open}>
      {canManage ? <>
        <div className={styles.identity}>
          <Input label="Número" type="number" inputMode="numeric" min={1} step={1} value={edit.number} error={edit.numberInvalid ? "Use 1 ou mais" : undefined}
            onChange={(event) => edit.setNumber(event.currentTarget.value)} onBlur={edit.leaveField} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
          <Input label="Nome da sessão" value={edit.title} maxLength={120} placeholder="Ex.: A ponte do troll"
            onChange={(event) => edit.setTitle(event.currentTarget.value)} onBlur={edit.leaveField} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        </div>
        {textArea("notes", "Anotações do mestre", "Estas anotações não aparecem na tela dos jogadores.", 6, "O que aconteceu, segredos, o que ficou pendente…")}
        {textArea("summary", "Resumo para os jogadores", "É só isto que os jogadores leem desta sessão. Escreva depois da noite de jogo.", 3, "Ex.: O grupo atravessou a ponte e encontrou o troll…")}
      </> : summary
        ? <div className={styles.readSummary}><h3>Resumo da sessão</h3><p>{summary}</p></div>
        : <p className={styles.empty}>{item.status === "planned" ? "Esta sessão ainda não aconteceu." : "O mestre ainda não escreveu um resumo desta sessão."}</p>}

      {characters.length ? <Attendance canManage={canManage} characters={characters} present={present} isPresent={(id) => edit.isPresent(id)} onToggle={(id, on) => edit.setPresent(id, on)} /> : null}

      <Combats item={item} characters={characters} present={present} npcs={npcs} npcLabels={npcLabels} canManage={canManage}
        onSave={(encounter) => run(() => service.setEncounter(item.id, accountId, encounter))}
        onFinish={() => setConfirm("finish-combat")}
        onReopen={(combatId) => void run(() => service.reopenCombat(item.id, accountId, combatId))}
        onRename={(combatId, name) => void run(() => service.renameCombat(item.id, accountId, combatId, name))}
        onVisibility={(combatId, visible) => void run(() => service.setCombatVisibility(item.id, accountId, combatId, visible))} />

      {problem ? <InlineStatus tone="error" assertive>{problem}</InlineStatus> : null}
      {canManage ? <footer className={styles.cardFooter}>
        <p className={styles.hint}>{item.status === "planned" ? "Chegou a hora de jogar? Ao começar, você controla os combates por aqui."
          : item.status === "ended" ? "Encerrou sem querer, ou vai continuar? Reabra: anotações e combates continuam aqui."
          : "Acabou por hoje? Dá para reabrir depois, se precisar."}</p>
        <div className={styles.footerActions}>
          {item.status === "planned"
            ? <Button busy={busy} disabled={busy} onClick={() => void changeStatus(() => service.start(item.id, accountId))}><Play size={16} weight="fill" aria-hidden="true" /> Começar sessão</Button>
            : item.status === "ended"
            ? <Button variant="secondary" onClick={() => setConfirm("reopen-session")}><ArrowCounterClockwise size={16} aria-hidden="true" /> Reabrir sessão</Button>
            : <Button variant="secondary" busy={busy} disabled={busy} onClick={() => void changeStatus(() => service.end(item.id, accountId))}><FlagCheckered size={16} aria-hidden="true" /> Encerrar sessão</Button>}
          <Button variant="danger" disabled={busy} onClick={() => setConfirm("delete-session")}><Trash size={16} aria-hidden="true" /> Excluir sessão</Button>
        </div>
      </footer> : null}

      <ConfirmModal open={confirm === "finish-combat"} title="Encerrar combate" targetName={combatTitle(item.encounter ?? {}, nextCombatNumber(item.combats))}
        description="Ele vai para o histórico da sessão, com a ordem de iniciativa e as rodadas. Você pode reabri-lo depois."
        confirmLabel="Encerrar combate" onClose={() => setConfirm(undefined)} onConfirm={() => { setConfirm(undefined); void run(() => service.finishCombat(item.id, accountId)); }} />
      <ConfirmModal open={confirm === "delete-session"} title="Excluir sessão" targetName={`Sessão ${item.number}${name ? ` · ${name}` : ""}`}
        description="Remove a sessão com anotações, resumo, presença e todos os combates. Não dá para desfazer." busy={busy} destructive
        confirmLabel="Excluir sessão" onClose={() => setConfirm(undefined)} onConfirm={() => void removeSession()} />
      <ConfirmModal open={confirm === "reopen-session"} title="Reabrir sessão" targetName={`Sessão ${item.number}${name ? ` · ${name}` : ""}`}
        description="A sessão volta a ficar em andamento. Anotações, presença e combates continuam como estão." busy={busy}
        confirmLabel="Reabrir sessão" onClose={() => setConfirm(undefined)} onConfirm={() => void changeStatus(() => service.reopen(item.id, accountId))} />
    </div> : null}
  </li>;
}
