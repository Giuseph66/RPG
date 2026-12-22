import { useId, useRef } from "react";
import type { MouseEvent, ReactNode, RefObject } from "react";
import { X } from "@phosphor-icons/react";

import { IconButton } from "../../IconButton/IconButton";
import { useModalBehavior } from "../internal/useModalBehavior";
import styles from "./AppModal.module.css";

export interface AppModalProps {
  open: boolean;
  /** Required accessible name for the dialog. */
  title: string;
  onClose: () => void;
  children: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Closes when clicking the backdrop. Defaults to true. */
  dismissOnBackdrop?: boolean;
  footer?: ReactNode;
  describedById?: string;
  /** Extra class on the dialog surface, for feature-specific skins. */
  className?: string;
  /** Extra class on the backdrop, for responsive dialog placement. */
  backdropClassName?: string;
  /** Ocupa a tela inteira no celular (cobre barra e navegação); no desktop fica um diálogo alto. */
  fullScreen?: boolean;
  /** Optional actions rendered immediately before the close control. */
  headerActions?: ReactNode;
  /** Optional action rendered before the title, at the leading (left) edge of the header. */
  leadingAction?: ReactNode;
  /** Optional class for feature-specific close-control styling. */
  closeClassName?: string;
  /** Optional class for feature-specific title styling. */
  titleClassName?: string;
  /**
   * Companion card rendered beside the dialog (its own surface, own title and close control).
   * It shares the dialog's focus trap and inert background, so both stay interactive together.
   * Callers show the same content inline when there is no room for a second card.
   */
  aside?: { title: string; children: ReactNode; onClose?: () => void; className?: string };
  /** Card lateral à esquerda do diálogo (ex.: anotações do mestre); mesmo formato de `aside`. */
  asideStart?: { title: string; children: ReactNode; onClose?: () => void; className?: string };
  /** Painéis livres (ex.: explicações arrastáveis): ficam dentro do palco, então entram no foco e na inércia do diálogo. */
  floating?: ReactNode;
}

/**
 * Focal edit/review surface. Not built on `<dialog>`: the jsdom 29.1.1
 * pinned in this repo has an empty `HTMLDialogElement` implementation
 * (`showModal`/`close` are `undefined`) and does not implement `inert`
 * either — see `feedback/internal/focusUtils.ts` for the verification
 * notes. This uses a plain `role="dialog"` container with a manual focus
 * trap instead, which is both real-browser-correct and testable in jsdom.
 */
export function AppModal({
  open,
  title,
  onClose,
  children,
  initialFocusRef,
  dismissOnBackdrop = true,
  footer,
  describedById,
  className,
  backdropClassName,
  fullScreen = false,
  headerActions,
  leadingAction,
  closeClassName,
  titleClassName,
  aside,
  asideStart,
  floating,
}: AppModalProps) {
  const titleId = useId();
  const asideTitleId = useId();
  const asideStartTitleId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  // Com um card ao lado, o foco e a inércia do fundo cobrem os dois; o foco inicial vai ao diálogo.
  const staged = Boolean(aside || asideStart || floating);
  useModalBehavior(staged ? stageRef : containerRef, { open, onClose, initialFocusRef: initialFocusRef ?? (staged ? containerRef : undefined) });

  if (!open) return null;

  function handleBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (!dismissOnBackdrop) return;
    if (event.target === event.currentTarget || event.target === stageRef.current) {
      onClose();
    }
  }

  const dialog = (
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedById}
        tabIndex={-1}
        className={[styles.dialog, fullScreen ? styles.dialogFull : "", className].filter(Boolean).join(" ")}
      >
        <div className={styles.header}>
          {leadingAction ? <div className={styles.leadingAction}>{leadingAction}</div> : null}
          <h2 id={titleId} className={[styles.title, titleClassName ?? ""].filter(Boolean).join(" ")}>
            {title}
          </h2>
          <div className={styles.headerActions}>
            {headerActions}
            <IconButton className={closeClassName} label="Fechar" icon={<X size={20} weight="bold" />} onClick={onClose} />
          </div>
        </div>
        <div className={styles.body}>{children}</div>
        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </div>
  );

  return (
    <div className={[styles.backdrop, fullScreen ? styles.backdropFull : "", backdropClassName ?? ""].filter(Boolean).join(" ")} onClick={handleBackdropClick}>
      {staged ? (
        <div ref={stageRef} className={styles.stage}>
          {dialog}
          {aside ? <aside aria-labelledby={asideTitleId} className={[styles.dialog, styles.aside, aside.className].filter(Boolean).join(" ")}>
            <div className={styles.header}>
              <h2 id={asideTitleId} className={styles.title}>{aside.title}</h2>
              {aside.onClose ? <div className={styles.headerActions}><IconButton label={`Fechar ${aside.title}`} icon={<X size={20} weight="bold" />} onClick={aside.onClose} /></div> : null}
            </div>
            <div className={styles.body}>{aside.children}</div>
          </aside> : null}
          {asideStart ? <aside aria-labelledby={asideStartTitleId} className={[styles.dialog, styles.aside, styles.asideStart, asideStart.className].filter(Boolean).join(" ")}>
            <div className={styles.header}>
              <h2 id={asideStartTitleId} className={styles.title}>{asideStart.title}</h2>
              {asideStart.onClose ? <div className={styles.headerActions}><IconButton label={`Fechar ${asideStart.title}`} icon={<X size={20} weight="bold" />} onClick={asideStart.onClose} /></div> : null}
            </div>
            <div className={styles.body}>{asideStart.children}</div>
          </aside> : null}
          {floating}
        </div>
      ) : dialog}
    </div>
  );
}
