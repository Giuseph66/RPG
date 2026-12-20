import { CloudSlash, SignIn } from "@phosphor-icons/react";

import { CreatureKindIcon } from "../creatures/shared";
import { formatRevealedAt, type NoticeItem } from "./format";
import styles from "./notices.module.css";

/** Miolo comum: ícone, título, o que mudou e quando. */
export function NoticeContent({ item }: { readonly item: NoticeItem }) {
  return <>
    <span className={styles.icon}>{item.icon === "login" ? <SignIn size={18} weight="duotone" aria-hidden="true" /> : item.icon === "sync" ? <CloudSlash size={18} weight="duotone" aria-hidden="true" /> : <CreatureKindIcon kind={item.icon} size={18} />}</span>
    <span className={styles.text}>
      <strong>{item.title}</strong>
      <span className={styles.summary}>{item.summary}</span>
      <time dateTime={item.at}>{formatRevealedAt(item.at)}</time>
    </span>
  </>;
}
