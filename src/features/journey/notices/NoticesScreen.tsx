import { ArrowLeft } from "@phosphor-icons/react";

import { Button } from "@components/ui";
import { formatDay, type NoticeItem } from "./format";
import { NoticeContent } from "./NoticeContent";
import styles from "./notices.module.css";

export interface NoticesScreenProps {
  /** Avisos do próprio app (login, sincronização) ainda sem solução. */
  readonly system: readonly NoticeItem[];
  /** Tudo o que o mestre revelou, do mais recente ao mais antigo. */
  readonly history: readonly NoticeItem[];
  /** Itens do histórico que a pessoa ainda não abriu nem dispensou. */
  readonly unread: ReadonlySet<string>;
  readonly onOpen: (id: string) => void;
  readonly onMarkAllSeen: () => void;
  readonly onBack: () => void;
}

/** Histórico completo: o que foi dispensado sem querer continua aqui e abre de novo com o destaque. */
export function NoticesScreen({ system, history, unread, onOpen, onMarkAllSeen, onBack }: NoticesScreenProps) {
  const days = new Map<string, NoticeItem[]>();
  for (const item of history) {
    const day = formatDay(item.at);
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  const row = (item: NoticeItem, fresh: boolean) => <li key={item.id}>
    <button type="button" className={styles.entry} data-unread={fresh || undefined} onClick={() => onOpen(item.id)}>
      <NoticeContent item={item} />
      {fresh ? <span className={styles.unread}>Não vista</span> : null}
    </button>
  </li>;
  return <section className={styles.screen} aria-labelledby="notices-title">
    <header>
      <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Jornada</Button>
      <h1 id="notices-title">Notificações</h1>
      <p>Tudo o que o mestre revelou para você. Toque para abrir a criatura com a novidade em destaque.</p>
      {unread.size ? <Button size="sm" variant="secondary" onClick={onMarkAllSeen}>Marcar todas como vistas</Button> : null}
    </header>
    {system.length ? <section aria-labelledby="notices-system"><h2 id="notices-system">Precisa de atenção</h2><ul>{system.map((item) => row(item, false))}</ul></section> : null}
    {[...days].map(([day, items], index) => <section key={day} aria-labelledby={`notices-day-${index}`}><h2 id={`notices-day-${index}`}>{day}</h2><ul>{items.map((item) => row(item, unread.has(item.id)))}</ul></section>)}
    {history.length === 0 ? <p className={styles.empty}>Nenhuma revelação ainda. Quando o mestre mostrar algo, fica registrado aqui.</p> : null}
  </section>;
}
