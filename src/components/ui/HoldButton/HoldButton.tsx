import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";

import styles from "./HoldButton.module.css";

export interface HoldButtonProps {
  readonly children: ReactNode;
  /** Chamado uma vez, quando a pessoa segura até o fim. Soltar antes cancela. */
  readonly onHoldComplete: () => void;
  /** Avisa quem desenha uma animação junto com o botão. */
  readonly onHoldingChange?: (holding: boolean) => void;
  readonly durationMs?: number;
  readonly busy?: boolean;
  readonly disabled?: boolean;
  /** Instrução lida por leitores de tela. */
  readonly hint?: string;
  readonly className?: string;
}

/** Botão de ação séria: só dispara depois de segurar (ponteiro, Espaço ou Enter) pelo tempo todo. */
export function HoldButton({ children, onHoldComplete, onHoldingChange, durationMs = 1400, busy = false, disabled = false, hint = "Segure para confirmar.", className }: HoldButtonProps) {
  const hintId = useId();
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const callbacks = useRef({ onHoldComplete, onHoldingChange });
  callbacks.current = { onHoldComplete, onHoldingChange };
  const blocked = busy || disabled;

  const stop = () => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    setHolding(false);
    callbacks.current.onHoldingChange?.(false);
  };
  const start = () => {
    if (blocked || timer.current !== undefined) return;
    setHolding(true);
    callbacks.current.onHoldingChange?.(true);
    timer.current = setTimeout(() => {
      stop();
      callbacks.current.onHoldComplete();
    }, durationMs);
  };

  useEffect(() => () => { if (timer.current !== undefined) clearTimeout(timer.current); }, []);

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button === 0) start();
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) start();
  };
  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === " " || event.key === "Enter") stop();
  };

  return (
    <>
      <button
        type="button"
        className={[styles.button, className].filter(Boolean).join(" ")}
        style={{ "--hold-duration": `${durationMs}ms` } as CSSProperties}
        data-holding={holding}
        aria-busy={busy || undefined}
        aria-describedby={hintId}
        disabled={blocked}
        onPointerDown={handlePointerDown}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={stop}
        onContextMenu={(event) => event.preventDefault()}
      >
        <span className={styles.fill} data-full={busy} aria-hidden="true" />
        <span className={styles.label}>{children}</span>
      </button>
      <span id={hintId} hidden>{hint}</span>
    </>
  );
}
