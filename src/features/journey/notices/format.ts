import { CREATURE_FIELD_LABELS, type CreatureField, type CreatureKind } from "@domain/campaign/creatures";
import { noticeKey, type RevealNotice } from "@domain/campaign/creatures/reveal-notices";

/** Aviso pronto para a tela, com o nome que o jogador conhece. */
export interface RevealNoticeView extends RevealNotice {
  readonly title: string;
  readonly kind: CreatureKind;
}

/** Item exibido na pilha, no sino e na tela de notificações, venha do mestre ou do próprio app. */
export interface NoticeItem {
  readonly id: string;
  readonly icon: CreatureKind | "login" | "sync" | "alerts" | "guess" | "journal" | "proposal" | "item" | "participant" | "character";
  readonly title: string;
  readonly summary: string;
  readonly at: string;
}

const labels = (fields: readonly CreatureField[]): string => fields.map((field) => CREATURE_FIELD_LABELS[field]).join(", ");

export function noticeSummary(notice: RevealNotice): string {
  if (notice.isNew && notice.revealed.length === 0) return "Algo novo cruzou seu caminho";
  return [
    notice.revealed.length ? `${notice.isNew ? "Nova criatura" : "Revelado"}: ${labels(notice.revealed)}` : "",
    notice.updated.length ? `Atualizado: ${labels(notice.updated)}` : "",
  ].filter(Boolean).join(" · ");
}

export const revealItem = (notice: RevealNoticeView): NoticeItem => ({ id: noticeKey(notice), icon: notice.kind, title: notice.title, summary: noticeSummary(notice), at: notice.at });

/** "20/12/2026 às 11:32:05", no fuso do aparelho. */
export function formatRevealedAt(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })} às ${date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
}

/** Título do grupo na tela: "Hoje", "Ontem" ou a data por extenso. */
export function formatDay(at: string, now: Date = new Date()): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "Sem data";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return "Hoje";
  if (date.toDateString() === yesterday.toDateString()) return "Ontem";
  return date.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

/** Arrastou o bastante para o lado, ou deu um peteleco rápido (px/ms). */
export function shouldDismissSwipe(distance: number, width: number, elapsedMs: number): boolean {
  const travelled = Math.abs(distance);
  return travelled >= Math.max(72, width * 0.3) || (travelled >= 32 && travelled / Math.max(elapsedMs, 1) >= 0.6);
}
