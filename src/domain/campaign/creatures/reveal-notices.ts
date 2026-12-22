/**
 * Avisos de revelação: o que o mestre mostrou a este jogador e ele ainda não abriu.
 *
 * Comparação pura entre o que o aparelho já conhecia (`seen`) e os avistamentos atuais. Só guarda
 * IDs, nomes de campo e impressões curtas do conteúdo: o texto revelado nunca sai do avistamento.
 */

import type { CreatureField, CreatureSighting } from "./index";

/** Avisos empilhados na tela ao mesmo tempo; os mais antigos continuam no sino. */
export const MAX_STACKED_NOTICES = 3;
/** Revelações guardadas para a tela de notificações. */
export const MAX_HISTORY = 60;

const FIELD_ORDER: readonly CreatureField[] = ["name", "kind", "markers", "image", "appearance", "race", "description", "hitPoints", "armorClass", "abilities", "statBlock"];

export interface RevealNotice {
  readonly creatureId: string;
  /** Primeira vez que a criatura aparece para o jogador. */
  readonly isNew: boolean;
  /** Campos mostrados pela primeira vez. */
  readonly revealed: readonly CreatureField[];
  /** Campos que o jogador já via e o mestre alterou. */
  readonly updated: readonly CreatureField[];
  /** Momento em que o mestre revelou (`updatedAt` do avistamento). */
  readonly at: string;
  /** Saiu da pilha da tela por excesso; segue contando no sino. */
  readonly stashed?: true;
}

interface SeenSighting {
  readonly at: string;
  readonly fields: Readonly<Partial<Record<CreatureField, string>>>;
  /** O avistamento sumiu da lista. Se voltar com o mesmo horário, não é novidade. */
  readonly hidden?: true;
}

export interface RevealLedger {
  readonly version: 1;
  readonly seen: Readonly<Record<string, SeenSighting>>;
  /** Do mais recente ao mais antigo. */
  readonly notices: readonly RevealNotice[];
  /** Tudo o que já foi avisado, visto ou dispensado; dispensar nunca apaga daqui. Ausente em registros antigos. */
  readonly history?: readonly RevealNotice[];
}

/** JSON com chaves ordenadas: a ordem dos campos muda ao passar pela nuvem. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    return `{${Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** FNV-1a de 32 bits: basta para perceber que um campo mudou. */
function fingerprint(value: unknown): string {
  const text = stableJson(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  return (hash >>> 0).toString(36);
}

function fingerprints(sighting: CreatureSighting): Partial<Record<CreatureField, string>> {
  const { statBlock, ...rest } = sighting.revealed;
  const result: Partial<Record<CreatureField, string>> = {};
  for (const [field, value] of Object.entries(rest)) if (value !== undefined) result[field as CreatureField] = fingerprint(value);
  if (sighting.kind !== undefined) result.kind = fingerprint(sighting.kind);
  if (statBlock) {
    // Revelar a imagem também a inclui no bloco; isso não é um bloco diferente.
    const { image: _image, ...block } = statBlock;
    result.statBlock = fingerprint(block);
  }
  return result;
}

const inOrder = (fields: Iterable<CreatureField>): readonly CreatureField[] => {
  const set = new Set(fields);
  return FIELD_ORDER.filter((field) => set.has(field));
};

/** Junta a novidade ao aviso que já esperava, sem os campos que o mestre voltou a esconder. */
export function mergeNotices(previous: RevealNotice | undefined, next: RevealNotice): RevealNotice {
  if (!previous) return next;
  const revealed = inOrder([...previous.revealed, ...next.revealed]);
  return {
    creatureId: next.creatureId,
    isNew: previous.isNew || next.isNew,
    revealed,
    updated: inOrder([...previous.updated, ...next.updated]).filter((field) => !revealed.includes(field)),
    at: next.at > previous.at ? next.at : previous.at,
  };
}

function settle(notices: readonly RevealNotice[]): readonly RevealNotice[] {
  let stacked = 0;
  return [...notices].sort((a, b) => b.at.localeCompare(a.at)).map((notice) => {
    if (notice.stashed) return notice;
    stacked += 1;
    return stacked > MAX_STACKED_NOTICES ? { ...notice, stashed: true as const } : notice;
  });
}

/** Mesma revelação, esteja ela esperando, vista ou dispensada. */
export const noticeKey = (notice: Pick<RevealNotice, "creatureId" | "at">): string => `${notice.creatureId}@${notice.at}`;

/**
 * Compara os avistamentos do jogador com o que o aparelho já conhecia.
 * Sem registro anterior, o que já estava revelado vira ponto de partida silencioso.
 * Devolve o mesmo objeto quando nada mudou.
 */
export function reconcileReveals(ledger: RevealLedger | undefined, sightings: readonly CreatureSighting[]): RevealLedger {
  const seen: Record<string, SeenSighting> = {};
  const pending = new Map((ledger?.notices ?? []).map((notice) => [notice.creatureId, notice]));
  // Sem histórico ainda, o que o jogador já conhece entra como visto: a tela não começa vazia.
  const history = new Map((ledger?.history ?? sightings.map((sighting): RevealNotice => pending.get(String(sighting.creatureId))
    ?? { creatureId: String(sighting.creatureId), isNew: true, revealed: inOrder(Object.keys(fingerprints(sighting)) as CreatureField[]), updated: [], at: sighting.updatedAt }))
    .map((notice) => [noticeKey(notice), notice]));
  for (const sighting of sightings) {
    const id = String(sighting.creatureId);
    const fields = fingerprints(sighting);
    const present = Object.keys(fields) as CreatureField[];
    const previous = ledger?.seen[id];
    seen[id] = { at: sighting.updatedAt, fields };
    if (!ledger) continue;

    const known = previous && (!previous.hidden || previous.at === sighting.updatedAt) ? previous : undefined;
    const revealed = inOrder(present.filter((field) => known?.fields[field] === undefined));
    const updated = known ? inOrder(present.filter((field) => known.fields[field] !== undefined && known.fields[field] !== fields[field])) : [];

    const waiting = pending.get(id);
    if (waiting) {
      const visible = (list: readonly CreatureField[]) => list.filter((field) => fields[field] !== undefined);
      const kept = { ...waiting, revealed: visible(waiting.revealed), updated: visible(waiting.updated) };
      if (kept.isNew || kept.revealed.length || kept.updated.length) pending.set(id, kept);
      else pending.delete(id);
    }
    if (known && revealed.length === 0 && updated.length === 0) continue;
    const current = pending.get(id);
    const merged = mergeNotices(current, { creatureId: id, isNew: !known, revealed, updated, at: sighting.updatedAt });
    pending.set(id, merged);
    if (current) history.delete(noticeKey(current));
    history.set(noticeKey(merged), merged);
  }
  for (const [id, entry] of Object.entries(ledger?.seen ?? {})) {
    if (seen[id]) continue;
    seen[id] = entry.hidden ? entry : { ...entry, hidden: true };
    pending.delete(id);
  }
  const log = [...history.values()].map(({ stashed: _stashed, ...notice }) => notice).sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_HISTORY);
  const next: RevealLedger = { version: 1, seen, notices: settle([...pending.values()]), history: log };
  return ledger && stableJson(ledger) === stableJson(next) ? ledger : next;
}

export function dismissNotice(ledger: RevealLedger, creatureId: string): RevealLedger {
  const notices = ledger.notices.filter((notice) => notice.creatureId !== creatureId);
  return notices.length === ledger.notices.length ? ledger : { ...ledger, notices };
}

export function clearNotices(ledger: RevealLedger): RevealLedger {
  return ledger.notices.length === 0 ? ledger : { ...ledger, notices: [] };
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isFieldList = (value: unknown): boolean => Array.isArray(value) && value.every((field) => (FIELD_ORDER as readonly unknown[]).includes(field));

const isNoticeList = (value: unknown): boolean => Array.isArray(value) && value.every((notice) => record(notice) && typeof notice.creatureId === "string" &&
  typeof notice.isNew === "boolean" && typeof notice.at === "string" && isFieldList(notice.revealed) && isFieldList(notice.updated));

/** Confere o que veio do armazenamento do aparelho antes de usar. */
export function isRevealLedger(value: unknown): value is RevealLedger {
  return record(value) && value.version === 1 && record(value.seen) &&
    Object.values(value.seen).every((entry) => record(entry) && typeof entry.at === "string" && record(entry.fields)) &&
    isNoticeList(value.notices) && (value.history === undefined || isNoticeList(value.history));
}
