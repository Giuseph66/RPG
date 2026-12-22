/**
 * Avisos do mestre: o que os jogadores fizeram na mesa e ele ainda não viu.
 *
 * Compara, a cada sincronização, o que a mesa tem agora com o que este aparelho já conhecia. Só guarda
 * chaves, horários e o rótulo curto do que mudou (nome da criatura, título do diário...); o conteúdo
 * escrito pelo jogador continua nos registros da campanha.
 */

import { MAX_HISTORY, MAX_STACKED_NOTICES } from "./creatures/reveal-notices";

export type ActivityKind = "guess" | "journal" | "creature-proposal" | "item-proposal" | "participant" | "character";
export const ACTIVITY_KINDS: readonly ActivityKind[] = ["guess", "journal", "creature-proposal", "item-proposal", "participant", "character"];

/** Edição de algo que já foi avisado só avisa de novo depois deste intervalo: o diário salva a cada pausa na digitação. */
export const QUIET_MS = 10 * 60_000;
const MAX_SEEN = 600;

/** Uma coisa que um jogador fez, como a mesa a vê agora. */
export interface ActivityRecord {
  /** Estável entre leituras: `guess:<id>`, `journal:<id>`... */
  readonly key: string;
  readonly kind: ActivityKind;
  readonly actorId: string;
  /** Criatura do palpite, conta do participante... o que a tela abre. */
  readonly subjectId?: string;
  /** Nome da criatura, título do diário, nome do item ou da ficha. */
  readonly label: string;
  readonly at: string;
  /** Muda quando o registro muda. */
  readonly digest: string;
}

export interface ActivityNotice {
  readonly key: string;
  readonly kind: ActivityKind;
  readonly actorId: string;
  readonly subjectId?: string;
  readonly label: string;
  readonly at: string;
  /** O jogador mexeu de novo em algo que já tinha avisado. */
  readonly updated: boolean;
  readonly stashed?: true;
}

export interface ActivityLedger {
  readonly version: 1;
  readonly seen: Readonly<Record<string, { readonly digest: string; readonly at: string }>>;
  /** Esperando o mestre ver, do mais recente ao mais antigo. */
  readonly notices: readonly ActivityNotice[];
  /** Tudo o que já foi avisado, visto ou dispensado. */
  readonly history: readonly ActivityNotice[];
}

/** Mesma ocorrência, esteja ela esperando, vista ou dispensada. */
export const activityNoticeKey = (notice: Pick<ActivityNotice, "key" | "at">): string => `${notice.key}@${notice.at}`;

const noticeOf = (record: ActivityRecord, updated: boolean): ActivityNotice => ({
  key: record.key, kind: record.kind, actorId: record.actorId, ...(record.subjectId ? { subjectId: record.subjectId } : {}), label: record.label, at: record.at, updated,
});

function settle(notices: readonly ActivityNotice[]): readonly ActivityNotice[] {
  let stacked = 0;
  return [...notices].sort((a, b) => b.at.localeCompare(a.at)).map(({ stashed: _stashed, ...notice }) => {
    stacked += 1;
    return stacked > MAX_STACKED_NOTICES ? { ...notice, stashed: true as const } : notice;
  });
}

/**
 * Atualiza o registro com o que a mesa tem agora. Sem registro anterior, o que já existe vira ponto de partida
 * silencioso (e entra no histórico como visto). Devolve o mesmo objeto quando nada mudou.
 */
export function reconcileActivity(ledger: ActivityLedger | undefined, records: readonly ActivityRecord[]): ActivityLedger {
  const seen: Record<string, { digest: string; at: string }> = { ...(ledger?.seen ?? {}) };
  const pending = new Map((ledger?.notices ?? []).map((notice) => [notice.key, notice]));
  const history = new Map((ledger?.history ?? records.map((record) => noticeOf(record, false))).map((notice) => [notice.key, notice]));
  const present = new Set<string>();
  for (const record of records) {
    present.add(record.key);
    const previous = ledger?.seen[record.key];
    seen[record.key] = { digest: record.digest, at: record.at };
    if (!ledger || previous?.digest === record.digest) continue;
    const last = history.get(record.key);
    const quiet = previous !== undefined && last !== undefined && Date.parse(record.at) - Date.parse(last.at) < QUIET_MS;
    if (quiet) {
      // Mexeu de novo logo em seguida: segue o mesmo aviso, sem alertar outra vez.
      for (const map of [pending, history]) {
        const current = map.get(record.key);
        if (current) map.set(record.key, { ...current, label: record.label });
      }
      continue;
    }
    const notice = noticeOf(record, previous !== undefined);
    pending.set(record.key, notice);
    history.set(record.key, notice);
  }
  // Proposta aprovada ou apagada deixa de pedir atenção; o histórico fica.
  for (const key of [...pending.keys()]) if (!present.has(key)) pending.delete(key);
  const trimmed = Object.entries(seen);
  const kept = trimmed.length > MAX_SEEN ? Object.fromEntries(trimmed.sort(([, a], [, b]) => b.at.localeCompare(a.at)).slice(0, MAX_SEEN)) : seen;
  const next: ActivityLedger = {
    version: 1, seen: kept, notices: settle([...pending.values()]),
    history: [...history.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_HISTORY).map(({ stashed: _stashed, ...notice }) => notice),
  };
  return ledger && JSON.stringify(ledger) === JSON.stringify(next) ? ledger : next;
}

export function dismissActivity(ledger: ActivityLedger, key: string): ActivityLedger {
  const notices = ledger.notices.filter((notice) => notice.key !== key);
  return notices.length === ledger.notices.length ? ledger : { ...ledger, notices: settle(notices) };
}

export function clearActivity(ledger: ActivityLedger): ActivityLedger {
  return ledger.notices.length === 0 ? ledger : { ...ledger, notices: [] };
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isNotice = (value: unknown): boolean => record(value) && typeof value.key === "string" && typeof value.actorId === "string" && typeof value.label === "string" &&
  typeof value.at === "string" && typeof value.updated === "boolean" && ACTIVITY_KINDS.includes(value.kind as ActivityKind);

/** Confere o que veio do armazenamento do aparelho antes de usar. */
export function isActivityLedger(value: unknown): value is ActivityLedger {
  return record(value) && value.version === 1 && record(value.seen) &&
    Object.values(value.seen).every((entry) => record(entry) && typeof entry.digest === "string" && typeof entry.at === "string") &&
    Array.isArray(value.notices) && value.notices.every(isNotice) && Array.isArray(value.history) && value.history.every(isNotice);
}

// ---------------------------------------------------------------------------------------------
// Fontes: o que cada coleção da mesa vira em registros de atividade.

export interface ActivitySources {
  /** A conta do mestre: o que ele mesmo fez nunca vira aviso. */
  readonly selfId: string;
  readonly guesses: readonly { readonly id: string; readonly creatureId: string; readonly accountId: string; readonly revision: number; readonly updatedAt: string; readonly filled: boolean }[];
  readonly creatureNames: ReadonlyMap<string, string>;
  readonly journal: readonly { readonly id: string; readonly title: string; readonly authorId?: string; readonly updatedAt: string }[];
  readonly creatureProposals: readonly { readonly id: string; readonly proposedBy: string; readonly status: string; readonly name: string; readonly revision: number; readonly updatedAt: string }[];
  readonly itemProposals: readonly { readonly id: string; readonly proposedBy: string; readonly status: string; readonly name: string; readonly revision: number; readonly updatedAt: string }[];
  readonly participants: readonly { readonly accountId: string; readonly role: string; readonly status: string; readonly createdAt: string }[];
  readonly characters: readonly { readonly id: string; readonly name: string; readonly ownerUid?: string; readonly castSheet?: boolean; readonly updatedAt: string }[];
}

export function buildActivityRecords(sources: ActivitySources): readonly ActivityRecord[] {
  const others = (actorId: string | undefined): actorId is string => actorId !== undefined && actorId !== "" && actorId !== sources.selfId;
  const records: ActivityRecord[] = [];
  for (const guess of sources.guesses) {
    if (!others(guess.accountId) || !guess.filled) continue;
    records.push({ key: `guess:${guess.id}`, kind: "guess", actorId: guess.accountId, subjectId: guess.creatureId, label: sources.creatureNames.get(guess.creatureId) ?? "uma criatura", at: guess.updatedAt, digest: String(guess.revision) });
  }
  for (const entry of sources.journal) {
    if (!others(entry.authorId)) continue;
    records.push({ key: `journal:${entry.id}`, kind: "journal", actorId: entry.authorId, label: entry.title.trim() || "Sem título", at: entry.updatedAt, digest: entry.updatedAt });
  }
  for (const proposal of sources.creatureProposals) {
    if (!others(proposal.proposedBy) || proposal.status !== "pending") continue;
    records.push({ key: `creature-proposal:${proposal.id}`, kind: "creature-proposal", actorId: proposal.proposedBy, label: proposal.name, at: proposal.updatedAt, digest: String(proposal.revision) });
  }
  for (const proposal of sources.itemProposals) {
    if (!others(proposal.proposedBy) || proposal.status !== "pending") continue;
    records.push({ key: `item-proposal:${proposal.id}`, kind: "item-proposal", actorId: proposal.proposedBy, label: proposal.name, at: proposal.updatedAt, digest: String(proposal.revision) });
  }
  for (const member of sources.participants) {
    if (!others(member.accountId) || member.role !== "player" || member.status !== "active") continue;
    records.push({ key: `participant:${member.accountId}`, kind: "participant", actorId: member.accountId, label: "", at: member.createdAt, digest: "1" });
  }
  for (const sheet of sources.characters) {
    if (!others(sheet.ownerUid) || sheet.castSheet) continue;
    // Só a ficha nova interessa: o resumo muda a cada ponto de vida gasto.
    records.push({ key: `character:${sheet.id}`, kind: "character", actorId: sheet.ownerUid, label: sheet.name, at: sheet.updatedAt, digest: "1" });
  }
  return records;
}
