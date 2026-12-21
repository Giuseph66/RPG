import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type RefObject, type TouchEvent as ReactTouchEvent } from "react";
import { createPortal } from "react-dom";
import { X } from "@phosphor-icons/react";

import { useEscapeKey } from "../feedback/internal/useEscapeKey";
import { useFocusTrap } from "../feedback/internal/useFocusTrap";
import { isTouchDevice, useLiquidGlass } from "./useLiquidGlass";
import styles from "./GlassSheet.module.css";

/** Raio do cartão em px; o mesmo do CSS, para a refração acompanhar a curva. */
const SHEET_RADIUS = 22;
const EXIT_MS = 170;

type Phase = "open" | "closing";

export interface GlassSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** Linha pequena em caixa-alta acima do título ("Nesta tela", "Filtrar"). */
  readonly eyebrow: string;
  readonly title?: ReactNode;
  /** Rótulo do botão de fechar, lido por leitor de tela. */
  readonly closeLabel?: string;
  /** Para onde o foco volta ao fechar (o botão que abriu). */
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
  /** Largura máxima no desktop/tablet; no celular o cartão fica em ~2/3 da tela. */
  readonly width?: string;
  /** Ao abrir, recebe o foco: por padrão o primeiro botão marcado, senão o primeiro botão. */
  readonly initialFocusSelector?: string;
  /** Rodapé fixo (ações), fora da área que rola. */
  readonly footer?: ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
  /** Falso: some na hora ao fechar (quando a pessoa escolheu algo e a página já vai rolar). */
  readonly animateExit?: boolean;
  readonly panelRef?: RefObject<HTMLDivElement | null>;
  readonly bodyRef?: RefObject<HTMLDivElement | null>;
  readonly children: ReactNode;
}

const prefersReducedMotion = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Cartão de vidro líquido que flutua à direita, sem cobrir a tela inteira: a página continua visível
 * atrás de um escurecimento leve, e tocar fora, Esc ou o X fecham com uma saída curta.
 * Base do índice "Nesta tela" e do filtro do Elenco.
 */
export function GlassSheet({ open, animateExit = true, ...rest }: GlassSheetProps) {
  const [phase, setPhase] = useState<Phase | undefined>(open ? "open" : undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(timer.current);
    if (open) { setPhase("open"); return undefined; }
    if (!phase) return undefined;
    if (!animateExit || prefersReducedMotion()) { setPhase(undefined); return undefined; }
    setPhase("closing");
    timer.current = setTimeout(() => setPhase(undefined), EXIT_MS);
    return () => clearTimeout(timer.current);
    // phase só importa para saber se havia algo aberto; a saída depende de `open`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!phase || typeof document === "undefined") return null;
  return createPortal(<SheetSurface phase={phase} {...rest} />, document.body);
}

/** Separado porque o vidro mede a superfície ao montar: no pai a referência ainda estaria vazia. */
function SheetSurface({ phase, onClose, eyebrow, title, closeLabel = "Fechar", returnFocusRef, width, initialFocusSelector, footer, className, style, panelRef, bodyRef, children }: Omit<GlassSheetProps, "open"> & { readonly phase: Phase }) {
  const ownRef = useRef<HTMLDivElement>(null);
  const ref = panelRef ?? ownRef;
  const glass = useLiquidGlass(ref, SHEET_RADIUS, { refraction: !isTouchDevice() });
  const titleId = useId();
  const active = phase === "open";
  // Arrastar o cartão para a direita (de volta à borda) fecha.
  const swipe = useRef<{ x: number; y: number } | undefined>(undefined);
  const onTouchStart = (event: ReactTouchEvent) => {
    const touch = event.touches[0];
    const field = (event.target as HTMLElement).closest("input, textarea, select");
    swipe.current = touch && event.touches.length === 1 && !field ? { x: touch.clientX, y: touch.clientY } : undefined;
  };
  const onTouchMove = (event: ReactTouchEvent) => {
    const start = swipe.current;
    const touch = event.touches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    if (dy > 36 && dy > dx) swipe.current = undefined;
    else if (dx > 72) { swipe.current = undefined; onClose(); }
  };
  useFocusTrap(ref, active);
  const close = useCallback(() => onClose(), [onClose]);
  useEscapeKey(active, close);

  useEffect(() => {
    const panel = ref.current;
    if (!panel) return undefined;
    const target = panel.querySelector<HTMLElement>(initialFocusSelector ?? "[aria-current='true'], [aria-pressed='true']") ?? panel.querySelector<HTMLElement>("button:not([data-sheet-close]), input");
    (target ?? panel).focus({ preventScroll: true });
    const returnTo = returnFocusRef?.current;
    return () => { if (returnTo?.isConnected) requestAnimationFrame(() => returnTo.focus({ preventScroll: true })); };
    // Só ao montar: depois disso o foco é da pessoa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>
    <div className={styles.scrim} data-state={phase} aria-hidden="true" onClick={close} />
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      data-state={phase}
      className={[glass.className, styles.sheet, className].filter(Boolean).join(" ")}
      style={{ ...glass.style, ...(width ? { "--sheet-width": width } : {}), ...style } as CSSProperties}
    >
      {glass.filter}
      <header className={styles.head}>
        <div id={titleId} className={styles.title}>
          <span className={styles.eyebrow}>{eyebrow}</span>
          {title ? <strong>{title}</strong> : null}
        </div>
        <button type="button" data-sheet-close className={styles.close} aria-label={closeLabel} onClick={close}><X size={16} weight="bold" aria-hidden="true" /></button>
      </header>
      <div ref={bodyRef} className={styles.body}>{children}</div>
      {footer ? <footer className={styles.foot}>{footer}</footer> : null}
    </div>
  </>;
}
