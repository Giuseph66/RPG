import { useMemo, useState } from "react";

import { AppModal, Button } from "@components/ui";

import { SPELL_SCHOOL_LABELS, formatSpellLevel } from "./mapping";
import type { SheetSpellOption } from "./types";
import { spellBrief } from "../spell-info";
import type { SpellInfoLookup } from "../spell-info";
import { copyCost, type WizardBookEntry, type WizardBookOperationKind, type WizardBookSummary } from "./wizard-book-adapter";
import styles from "./wizard-book.module.css";

type StatusFilter = "all" | "prepared" | "unprepared" | "ritual";

interface BookFilterState {
  readonly query: string;
  readonly circle: string;
  readonly status: StatusFilter;
}

const INITIAL_FILTER: BookFilterState = { query: "", circle: "all", status: "all" };

function formatHours(hours: number): string {
  return `${hours.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h`;
}

function BookFilters({ filter, onChange, maxCircle }: { readonly filter: BookFilterState; readonly onChange: (next: BookFilterState) => void; readonly maxCircle: number }) {
  return (
    <div className={styles.filters} role="search">
      <label className={styles.filterField}><span>Buscar</span><input type="search" value={filter.query} placeholder="Nome da magia" onChange={(event) => onChange({ ...filter, query: event.currentTarget.value })} /></label>
      <label className={styles.filterField}><span>Círculo</span>
        <select value={filter.circle} onChange={(event) => onChange({ ...filter, circle: event.currentTarget.value })}>
          <option value="all">Todos</option>
          {Array.from({ length: Math.max(1, maxCircle) }, (_, index) => <option key={index + 1} value={String(index + 1)}>{index + 1}º círculo</option>)}
        </select>
      </label>
      <label className={styles.filterField}><span>Situação</span>
        <select value={filter.status} onChange={(event) => onChange({ ...filter, status: event.currentTarget.value as StatusFilter })}>
          <option value="all">Todas</option>
          <option value="prepared">Preparadas</option>
          <option value="unprepared">Não preparadas</option>
          <option value="ritual">Rituais</option>
        </select>
      </label>
    </div>
  );
}

function matches(entry: WizardBookEntry, name: string, filter: BookFilterState): boolean {
  if (filter.query.trim() && !name.toLowerCase().includes(filter.query.trim().toLowerCase())) return false;
  if (filter.circle !== "all" && entry.level !== Number(filter.circle)) return false;
  if (filter.status === "prepared") return entry.prepared;
  if (filter.status === "unprepared") return !entry.prepared;
  if (filter.status === "ritual") return entry.ritual;
  return true;
}

function Badges({ entry }: { readonly entry: WizardBookEntry }) {
  return (
    <span className={styles.badges}>
      {entry.prepared ? <span className={[styles.badge, styles.badgePrepared].join(" ")}>Preparada</span> : null}
      {entry.ritual ? <span className={[styles.badge, styles.badgeRitual].join(" ")}>{entry.prepared ? "Ritual" : "Ritual · sem preparar"}</span> : null}
      <span className={styles.badge}>{entry.origin === "learned" ? "Aprendida" : entry.origin === "copied" ? "Copiada" : "Origem anterior"}</span>
    </span>
  );
}

export interface WizardGrimoireProps {
  readonly summary: WizardBookSummary;
  readonly options: ReadonlyMap<string, SheetSpellOption>;
  readonly spellInfo?: SpellInfoLookup;
  readonly onManage?: () => void;
}

/** Seção "Grimório" da ficha: lista legível e filtrável; rituais aparecem mesmo sem estar preparados. */
export function WizardGrimoire({ summary, options, spellInfo, onManage }: WizardGrimoireProps) {
  const [filter, setFilter] = useState<BookFilterState>(INITIAL_FILTER);
  const entries = useMemo(() => [...summary.learned, ...summary.legacy, ...summary.copied].sort((a, b) => a.level - b.level), [summary]);
  const nameOf = (id: string) => options.get(id)?.name ?? id;
  const visible = entries.filter((entry) => matches(entry, nameOf(entry.spellId), filter));
  const levels = [...new Set(visible.map((entry) => entry.level))].sort((a, b) => a - b);
  return (
    <section className={styles.grimoire} aria-label="Grimório">
      <h3 className={styles.title}>Grimório<span>{entries.length} magias · {summary.rituals.length} rituais</span>{onManage ? <Button size="sm" variant="secondary" onClick={onManage}>Gerenciar grimório</Button> : null}</h3>
      <p className={styles.counters}>
        <span>Aprendidas <strong>{summary.learnQuota.used}/{summary.learnQuota.max}</strong></span>
        {summary.legacy.length > 0 ? <span>Origem anterior <strong>{summary.legacy.length}</strong></span> : null}
        <span>Copiadas <strong>{summary.copied.length}</strong></span>
        <span className={summary.prepareLimit !== undefined && summary.preparedCount > summary.prepareLimit ? styles.over : undefined}>Preparadas <strong>{summary.preparedCount}{summary.prepareLimit !== undefined ? `/${summary.prepareLimit}` : ""}</strong></span>
      </p>
      {entries.length === 0 ? <p className={styles.muted}>Grimório vazio. Abra Gerenciar para aprender ou copiar magias.</p> : (
        <>
          <BookFilters filter={filter} onChange={setFilter} maxCircle={summary.maxCircle} />
          {visible.length === 0 ? <p className={styles.muted}>Nenhuma magia do grimório com esses filtros.</p> : levels.map((level) => (
            <div key={level} className={styles.group}>
              <h4>{formatSpellLevel(level)}</h4>
              <ul className={styles.list}>
                {visible.filter((entry) => entry.level === level).map((entry) => {
                  const option = options.get(entry.spellId);
                  const info = spellInfo?.(entry.spellId);
                  return (
                    <li key={entry.spellId} className={[styles.row, entry.prepared ? styles.rowPrepared : ""].join(" ")}>
                      <span className={styles.rowName}>{nameOf(entry.spellId)}</span>
                      <span className={styles.rowMeta}>{option ? SPELL_SCHOOL_LABELS[option.school] ?? option.school : ""}{info ? ` · ${info.castingTime}` : ""}</span>
                      <Badges entry={entry} />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </>
      )}
      {summary.legacy.length > 0 ? <p className={styles.hint}>“Origem anterior”: magias gravadas antes de a ficha registrar se foram aprendidas ou copiadas. Por segurança contam na cota de aprendizado.</p> : null}
      <p className={styles.hint}>Truques de Mago: {summary.cantrips.known}/{summary.cantrips.expected}{summary.cantrips.known !== summary.cantrips.expected ? " — divergente da tabela de classe; ajuste na evolução ou com o mestre." : "."}</p>
    </section>
  );
}

export interface WizardBookManagerModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly summary: WizardBookSummary;
  /** Magias da lista de Mago disponíveis no catálogo (a lista já vem filtrada por `classes` incluindo "wizard"). */
  readonly wizardOptions: readonly SheetSpellOption[];
  readonly spellInfo?: SpellInfoLookup;
  /** Escola da subclasse (ex.: "evocation"); magia dessa escola custa metade para copiar. */
  readonly specialistSchool?: string;
  /** Ordem dos Escribas com Pena Mágica: tempo sugerido de cópia de 2 min por círculo (preço normal). */
  readonly wizardlyQuill?: boolean;
  readonly canEdit: boolean;
  /** Aplica a operação sobre a ficha gravada mais recente e devolve a mensagem para o jogador. */
  readonly onOperate: (spellId: string, kind: WizardBookOperationKind) => string;
}

/** Gerenciador específico de Mago: aprender, copiar, preparar e reparar fichas antigas, sempre sobre a ficha atual. */
export function WizardBookManagerModal({ open, onClose, summary, wizardOptions, spellInfo, specialistSchool, wizardlyQuill = false, canEdit, onOperate }: WizardBookManagerModalProps) {
  const [filter, setFilter] = useState<BookFilterState>(INITIAL_FILTER);
  const [message, setMessage] = useState<string>();
  const byId = useMemo(() => new Map(wizardOptions.map((option) => [String(option.ref.entityId), option])), [wizardOptions]);
  const book = useMemo(() => [...summary.learned, ...summary.legacy, ...summary.copied].sort((a, b) => a.level - b.level), [summary]);
  const inBook = new Set(book.map((entry) => entry.spellId));
  const nameOf = (id: string) => byId.get(id)?.name ?? id;
  const candidates = wizardOptions.filter((option) => option.level >= 1 && option.level <= summary.maxCircle && !inBook.has(String(option.ref.entityId)));
  const visibleBook = book.filter((entry) => matches(entry, nameOf(entry.spellId), filter));
  const visibleCandidates = candidates.filter((option) => {
    if (filter.query.trim() && !option.name.toLowerCase().includes(filter.query.trim().toLowerCase())) return false;
    if (filter.circle !== "all" && option.level !== Number(filter.circle)) return false;
    if (filter.status === "ritual") return option.ritual;
    return filter.status === "all";
  });
  const quotaFull = summary.learnQuota.used >= summary.learnQuota.max;
  const prepareFull = summary.prepareLimit !== undefined && summary.preparedCount >= summary.prepareLimit;
  const run = (action: () => string) => setMessage(action());

  return (
    <AppModal open={open} title="Grimório do Mago" onClose={onClose} className={styles.modal} footer={<div className={styles.footer}><Button variant="primary" onClick={onClose}>Concluir</Button></div>}>
      <p className={styles.counters}>
        <span>Cota de aprendizado <strong>{summary.learnQuota.used}/{summary.learnQuota.max}</strong></span>
        <span className={summary.prepareLimit !== undefined && summary.preparedCount > summary.prepareLimit ? styles.over : undefined}>Preparadas <strong>{summary.preparedCount}{summary.prepareLimit !== undefined ? `/${summary.prepareLimit}` : ""}</strong></span>
        <span className={summary.cantrips.known !== summary.cantrips.expected ? styles.over : undefined}>Truques <strong>{summary.cantrips.known}/{summary.cantrips.expected}</strong></span>
        <span>Círculo máx. <strong>{summary.maxCircle}º</strong></span>
      </p>
      <p className={styles.hint}>Aprender usa a cota do Mago (6 no 1º nível, +2 por nível). Copiar de pergaminho ou grimório achado não usa a cota. Esta tela não altera truques.</p>
      <BookFilters filter={filter} onChange={setFilter} maxCircle={summary.maxCircle} />
      {message ? <p className={styles.status} role="status">{message}</p> : null}

      {summary.orphanPrepared.length > 0 ? (
        <section className={styles.section} aria-label="Preparadas fora do grimório">
          <h3 className={styles.title}>Reparar ficha<span>{summary.orphanPrepared.length}</span></h3>
          <p className={styles.hint}>Estas magias estão preparadas mas não constam no grimório (ficha criada antes do grimório). Nada é apagado. Escolha como a magia entrou no grimório (aprender usa a cota; copiar não) ou desmarque a preparação.</p>
          <ul className={styles.list}>
            {summary.orphanPrepared.map((entry) => (
              <li key={entry.spellId} className={styles.row}>
                <span className={styles.rowName}>{nameOf(entry.spellId)}</span>
                <span className={styles.rowMeta}>{formatSpellLevel(entry.level)}</span>
                {canEdit ? <span className={styles.actions}>
                  <Button size="sm" variant="secondary" disabled={quotaFull} aria-label={`Aprender ${nameOf(entry.spellId)} (preparada)`} onClick={() => run(() => onOperate(entry.spellId, "learn"))}>Aprender</Button>
                  <Button size="sm" variant="secondary" aria-label={`Copiar ${nameOf(entry.spellId)} (preparada)`} onClick={() => run(() => onOperate(entry.spellId, "copy"))}>Copiar</Button>
                  <Button size="sm" variant="ghost" aria-label={`Desmarcar ${nameOf(entry.spellId)} (preparada)`} onClick={() => run(() => onOperate(entry.spellId, "unprepare"))}>Desmarcar</Button>
                </span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={styles.section} aria-label="No grimório">
        <h3 className={styles.title}>No grimório<span>{visibleBook.length}</span></h3>
        {visibleBook.length === 0 ? <p className={styles.muted}>Nenhuma magia no grimório com esses filtros.</p> : (
          <ul className={styles.list}>
            {visibleBook.map((entry) => {
              const info = spellInfo?.(entry.spellId);
              return (
                <li key={entry.spellId} className={[styles.row, entry.prepared ? styles.rowPrepared : ""].join(" ")}>
                  <span className={styles.rowName}>{nameOf(entry.spellId)}</span>
                  <span className={styles.rowMeta}>{formatSpellLevel(entry.level)}{byId.get(entry.spellId) ? ` · ${SPELL_SCHOOL_LABELS[byId.get(entry.spellId)!.school] ?? byId.get(entry.spellId)!.school}` : ""}</span>
                  <Badges entry={entry} />
                  {info ? <span className={styles.brief}>{spellBrief(info.description.join(" "))}</span> : null}
                  {canEdit ? (
                    <span className={styles.actions}>
                      {entry.prepared
                        ? <Button size="sm" variant="ghost" aria-label={`Desmarcar ${nameOf(entry.spellId)}`} onClick={() => run(() => onOperate(entry.spellId, "unprepare"))}>Desmarcar</Button>
                        : <Button size="sm" variant="secondary" disabled={prepareFull} aria-label={`Preparar ${nameOf(entry.spellId)}`} onClick={() => run(() => onOperate(entry.spellId, "prepare"))}>Preparar</Button>}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {canEdit ? (
        <section className={styles.section} aria-label="Adicionar ao grimório">
          <h3 className={styles.title}>Adicionar ao grimório<span>{visibleCandidates.length}</span></h3>
          <p className={styles.hint}>Cópia: 2 h e 50 po por círculo; metade para magia da sua escola. {wizardlyQuill ? "Com a Pena Mágica, o tempo sugerido é 2 min por círculo; o preço em ouro continua o normal. " : ""}Valores sugeridos — o mestre decide e confirma; nada é debitado automaticamente.</p>
          {visibleCandidates.length === 0 ? <p className={styles.muted}>{filter.status === "all" ? "Nenhuma magia disponível com esses filtros." : "Use a situação “Todas” para ver magias fora do grimório."}</p> : (
            <ul className={styles.list}>
              {visibleCandidates.map((option) => {
                const id = String(option.ref.entityId);
                const cost = copyCost(option.level, specialistSchool !== undefined && option.school === specialistSchool, wizardlyQuill);
                return (
                  <li key={id} className={styles.row}>
                    <span className={styles.rowName}>{option.name}</span>
                    <span className={styles.rowMeta}>{formatSpellLevel(option.level)} · {SPELL_SCHOOL_LABELS[option.school] ?? option.school}{option.ritual ? " · ritual" : ""}</span>
                    <span className={styles.brief}>Cópia sugerida: {cost.minutes !== undefined ? `${cost.minutes} min (Pena Mágica)` : formatHours(cost.hours)} e {cost.gold.toLocaleString("pt-BR")} po{cost.gold < 50 * option.level ? " (metade, escola do mago)" : ""}</span>
                    <span className={styles.actions}>
                      <Button size="sm" variant="secondary" disabled={quotaFull} aria-label={`Aprender ${option.name}`} onClick={() => run(() => onOperate(id, "learn"))}>Aprender</Button>
                      <Button size="sm" variant="ghost" aria-label={`Copiar ${option.name}`} onClick={() => run(() => onOperate(id, "copy"))}>Copiar</Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
      {quotaFull && canEdit ? <p className={styles.hint}>Cota de aprendizado cheia: novas magias entram só por cópia até o próximo nível de Mago.</p> : null}
    </AppModal>
  );
}
