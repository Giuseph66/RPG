import { useRef, useState, type PointerEvent } from "react";
import { X } from "@phosphor-icons/react";

import { IconButton, LiveRegion, useLiquidGlass } from "@components/ui";
import { shouldDismissSwipe, type NoticeItem } from "./format";
import { NoticeContent } from "./NoticeContent";
import styles from "./notices.module.css";

/** Folga antes de tratar o gesto como arraste: abaixo disso continua sendo um toque. */
const DRAG_SLOP = 8;
const LEAVE_MS = 180;

interface RevealToastProps {
  readonly notice: NoticeItem;
  /** 0 é o aviso da frente; os demais só aparecem atrás dele. */
  readonly depth: number;
  readonly onOpen: (id: string) => void;
  readonly onDismiss: (id: string) => void;
  /** Presente só quando há mais de um aviso na pilha. */
  readonly onClearAll?: () => void;
}

function RevealToast({ notice, depth, onOpen, onDismiss, onClearAll }: RevealToastProps) {
  const surface = useRef<HTMLElement>(null);
  const glass = useLiquidGlass(surface);
  const gesture = useRef<{ readonly id: number; readonly x: number; readonly time: number; dragging: boolean }>(undefined);
  const dragged = useRef(false);
  const [offset, setOffset] = useState(0);
  const [leaving, setLeaving] = useState<-1 | 1>();
  const leave = (direction: -1 | 1) => {
    if (leaving) return;
    setLeaving(direction);
    setTimeout(() => onDismiss(notice.id), LEAVE_MS);
  };
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (leaving || (event.pointerType === "mouse" && event.button !== 0)) return;
    dragged.current = false;
    gesture.current = { id: event.pointerId, x: event.clientX, time: event.timeStamp, dragging: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    const distance = event.clientX - current.x;
    if (!current.dragging) {
      if (Math.abs(distance) < DRAG_SLOP) return;
      current.dragging = true;
      dragged.current = true;
      // Só captura depois que virou arraste: capturar antes roubaria o clique dos botões.
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    setOffset(distance);
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    gesture.current = undefined;
    if (!current?.dragging) return;
    const distance = event.clientX - current.x;
    if (shouldDismissSwipe(distance, event.currentTarget.offsetWidth, event.timeStamp - current.time)) leave(distance < 0 ? -1 : 1);
    else setOffset(0);
  };
  const front = depth === 0;
  const transform = leaving ? `translateX(${leaving * 115}%)` : front ? (offset ? `translateX(${offset}px)` : undefined) : `translateY(${depth * 0.45}rem) scale(${1 - depth * 0.04})`;
  return <article
    ref={surface}
    className={`${styles.toast} ${glass.className}`}
    data-dragging={offset !== 0 && !leaving ? "" : undefined}
    data-leaving={leaving ? "" : undefined}
    data-depth={depth}
    inert={!front}
    style={{ ...glass.style, zIndex: 3 - depth, ...(transform ? { transform } : {}) }}
    onPointerDown={onPointerDown}
    onPointerMove={onPointerMove}
    onPointerUp={onPointerUp}
    onPointerCancel={() => { gesture.current = undefined; setOffset(0); }}
    onClickCapture={(event) => {
      if (!dragged.current) return;
      dragged.current = false;
      event.preventDefault();
      event.stopPropagation();
    }}
  >
    {glass.filter}
    <button type="button" className={styles.open} onClick={() => onOpen(notice.id)}>
      <NoticeContent item={notice} />
    </button>
    <IconButton label={`Dispensar aviso de ${notice.title}`} icon={<X size={16} weight="bold" />} variant="ghost" size="sm" className={styles.dismiss} onClick={() => leave(1)} />
    {onClearAll ? <button type="button" className={styles.clear} onClick={onClearAll}>Limpar todas</button> : null}
  </article>;
}

export interface RevealToastsProps {
  /** Avisos da pilha, do mais recente ao mais antigo (no máximo três). */
  readonly notices: readonly NoticeItem[];
  readonly onOpen: (id: string) => void;
  readonly onDismiss: (id: string) => void;
  readonly onClearAll: () => void;
}

/** Pilha discreta abaixo do cabeçalho: fica até o jogador abrir, arrastar para o lado ou dispensar. */
export function RevealToasts({ notices, onOpen, onDismiss, onClearAll }: RevealToastsProps) {
  const latest = notices[0];
  return <>
    <LiveRegion message={latest ? `Notificação. ${latest.title}. ${latest.summary}.` : ""} />
    {latest ? <section className={styles.stack} aria-label="Notificações recentes">
      {notices.map((notice, depth) => <RevealToast key={notice.id} notice={notice} depth={depth} onOpen={onOpen} onDismiss={onDismiss} {...(depth === 0 && notices.length > 1 ? { onClearAll } : {})} />)}
    </section> : null}
  </>;
}
