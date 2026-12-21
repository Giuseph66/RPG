import { useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { X } from "@phosphor-icons/react";
import type { CompendiumDetail } from "@application/compendium";
import { CompendiumDetailPanel } from "@features/compendium";
import styles from "./collaboration.module.css";

/** Texto da regra, o mesmo painel da aba Regras; sem catálogo, avisa em vez de ficar vazio. */
export function ConditionInfoBody({ detail }: { readonly detail: CompendiumDetail | undefined }) {
  return detail ? <CompendiumDetailPanel detail={detail} /> : <p className={styles.infoEmpty}>Este catálogo ainda não tem o texto desta regra.</p>;
}

export interface FloatingInfoCardProps {
  readonly title: string;
  readonly detail: CompendiumDetail | undefined;
  readonly start: { readonly x: number; readonly y: number };
  readonly onClose: () => void;
}

/** Explicação solta pela tela: arrasta pelo cabeçalho (o botão fechar não arrasta). */
export function FloatingInfoCard({ title, detail, start, onClose }: FloatingInfoCardProps) {
  const [position, setPosition] = useState(start);
  const drag = useRef<{ readonly pointerX: number; readonly pointerY: number; readonly originX: number; readonly originY: number } | undefined>(undefined);

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
    drag.current = { pointerX: event.clientX, pointerY: event.clientY, originX: position.x, originY: position.y };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const origin = drag.current;
    if (!origin) return;
    const x = Math.min(Math.max(0, origin.originX + event.clientX - origin.pointerX), window.innerWidth - 120);
    const y = Math.min(Math.max(0, origin.originY + event.clientY - origin.pointerY), window.innerHeight - 48);
    setPosition({ x, y });
  }

  function endDrag() {
    drag.current = undefined;
  }

  return (
    <section className={styles.floatCard} aria-label={title} style={{ left: position.x, top: position.y }}>
      <header className={styles.floatHeader} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
        <strong>{title}</strong>
        <button type="button" className={styles.floatClose} aria-label={`Fechar ${title}`} onClick={onClose}><X size={16} aria-hidden="true" /></button>
      </header>
      <div className={styles.floatBody}>
        <ConditionInfoBody detail={detail} />
      </div>
    </section>
  );
}
