import { Backpack, BellRinging, BookOpen, ChatCircleDots, CloudSlash, IdentificationCard, Lightbulb, SignIn, UserPlus } from "@phosphor-icons/react";
import type { ReactNode } from "react";

import type { CreatureKind } from "@domain/campaign/creatures";
import { CreatureKindIcon } from "../creatures/shared";
import { formatRevealedAt, type NoticeItem } from "./format";
import styles from "./notices.module.css";

const SYSTEM_ICONS: Readonly<Record<string, ReactNode>> = {
  login: <SignIn size={18} weight="duotone" aria-hidden="true" />,
  sync: <CloudSlash size={18} weight="duotone" aria-hidden="true" />,
  alerts: <BellRinging size={18} weight="duotone" aria-hidden="true" />,
  guess: <ChatCircleDots size={18} weight="duotone" aria-hidden="true" />,
  journal: <BookOpen size={18} weight="duotone" aria-hidden="true" />,
  proposal: <Lightbulb size={18} weight="duotone" aria-hidden="true" />,
  item: <Backpack size={18} weight="duotone" aria-hidden="true" />,
  participant: <UserPlus size={18} weight="duotone" aria-hidden="true" />,
  character: <IdentificationCard size={18} weight="duotone" aria-hidden="true" />,
};

/** Miolo comum: ícone, título, o que mudou e quando. */
export function NoticeContent({ item }: { readonly item: NoticeItem }) {
  return <>
    <span className={styles.icon}>{SYSTEM_ICONS[item.icon] ?? <CreatureKindIcon kind={item.icon as CreatureKind} size={18} />}</span>
    <span className={styles.text}>
      <strong>{item.title}</strong>
      <span className={styles.summary}>{item.summary}</span>
      <time dateTime={item.at}>{formatRevealedAt(item.at)}</time>
    </span>
  </>;
}
