import { activityNoticeKey, type ActivityNotice } from "@domain/campaign/activity-notices";
import type { NoticeItem } from "./format";

/** Aviso do mestre pronto para a tela: quem fez e o que fez, com o horário. */
export function activitySummary(notice: ActivityNotice): string {
  const label = notice.label;
  switch (notice.kind) {
    case "guess": return `${notice.updated ? "Atualizou o palpite" : "Deu um palpite"} sobre ${label}`;
    case "journal": return `${notice.updated ? "Atualizou no diário" : "Escreveu no diário"}: ${label}`;
    case "creature-proposal": return `${notice.updated ? "Alterou a sugestão de" : "Sugeriu"} um animal: ${label}`;
    case "item-proposal": return `${notice.updated ? "Alterou a sugestão de" : "Sugeriu"} um item: ${label}`;
    case "participant": return "Entrou na mesa";
    case "character": return `Vinculou a ficha ${label}`;
  }
}

const ICONS = { guess: "guess", journal: "journal", "creature-proposal": "proposal", "item-proposal": "item", participant: "participant", character: "character" } as const;

export const activityItem = (notice: ActivityNotice & { readonly actorName: string }): NoticeItem => ({
  id: activityNoticeKey(notice), icon: ICONS[notice.kind], title: notice.actorName, summary: activitySummary(notice), at: notice.at,
});

/** Onde cada aviso do mestre abre. */
export const ACTIVITY_ROUTES: Readonly<Record<ActivityNotice["kind"], string>> = {
  guess: "/journey/npcs",
  journal: "/journey/journal",
  "creature-proposal": "/journey/npcs",
  "item-proposal": "/journey/items",
  participant: "/journey/participants",
  character: "/character",
};
