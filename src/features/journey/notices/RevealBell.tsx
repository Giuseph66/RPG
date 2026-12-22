import { useRef, type ReactNode, type RefObject } from "react";
import { Bell, CaretRight, X } from "@phosphor-icons/react";

import { IconButton, useLiquidGlass } from "@components/ui";
import { useEscapeKey } from "@components/ui/feedback/internal/useEscapeKey";
import { useOutsideClick } from "@components/ui/feedback/internal/useOutsideClick";
import type { NoticeItem } from "./format";
import { NoticeContent } from "./NoticeContent";
import styles from "./notices.module.css";

export interface RevealBellProps {
  readonly notices: readonly NoticeItem[];
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onOpen: (id: string) => void;
  readonly onDismiss: (id: string) => void;
  readonly onClearAll: () => void;
  readonly onOpenScreen: () => void;
}

function NoticePanel({ panelRef, children }: { readonly panelRef: RefObject<HTMLDivElement | null>; readonly children: ReactNode }) {
  const glass = useLiquidGlass(panelRef);
  return <div ref={panelRef} className={`${styles.panel} ${glass.className}`} style={glass.style} role="dialog" aria-label="Notificações">{glass.filter}{children}</div>;
}

/** Sino do cabeçalho: número verde do que falta ver, a lista e o caminho para a tela completa. */
export function RevealBell({ notices, open, onOpenChange, onOpen, onDismiss, onClearAll, onOpenScreen }: RevealBellProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const close = () => onOpenChange(false);
  useEscapeKey(open, () => { close(); anchorRef.current?.focus(); });
  useOutsideClick(panelRef, open, close, anchorRef);
  const count = notices.length;
  return <span className={styles.bell}>
    <IconButton ref={anchorRef} label={count ? `Notificações: ${count} ${count === 1 ? "nova" : "novas"}` : "Notificações"} icon={<Bell size={20} weight="duotone" />} variant="ghost" className={styles.bellButton} aria-expanded={open} aria-haspopup="dialog" onClick={() => onOpenChange(!open)} />
    {count ? <span className={styles.count} aria-hidden="true">{count > 9 ? "9+" : count}</span> : null}
    {open ? <NoticePanel panelRef={panelRef}>
      <div className={styles.panelHeading}><strong>Notificações</strong>{count ? <button type="button" className={styles.clear} onClick={() => { onClearAll(); anchorRef.current?.focus(); }}>Limpar todas</button> : null}</div>
      {count ? <ul>{notices.map((item) => <li key={item.id}>
        <button type="button" className={styles.open} onClick={() => { close(); onOpen(item.id); }}><NoticeContent item={item} /></button>
        <IconButton label={`Dispensar aviso de ${item.title}`} icon={<X size={16} weight="bold" />} variant="ghost" size="sm" className={styles.dismiss} onClick={() => onDismiss(item.id)} />
      </li>)}</ul> : <p className={styles.empty}>Nada novo por aqui.</p>}
      <button type="button" className={styles.screenLink} onClick={() => { close(); onOpenScreen(); }}>Abrir tela de notificações <CaretRight size={16} weight="bold" aria-hidden="true" /></button>
    </NoticePanel> : null}
  </span>;
}
