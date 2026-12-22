import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { AppModal, Button, HoldButton, InlineStatus } from "@components/ui";
import type { Uuid } from "@domain/contracts/ids";
import styles from "./unlink-character.module.css";

export const UNLINK_HOLD_MS = 1400;
const DONE_MS = 800;

export interface UnlinkTarget {
  readonly id: Uuid;
  readonly name: string;
  readonly campaignName: string;
  /** Ficha de outro jogador: sai deste aparelho e continua só com ele. */
  readonly playerOwned: boolean;
}

/** Gomo horizontal: o traço começa na ponta direita, que é onde ele abre. */
const FLAT_LINK = "M4 0A20 20 0 0 1-16 20H-54A20 20 0 0 1-54-20H-16A20 20 0 0 1 4 0Z";
/** Gomo atravessado, do mesmo tamanho do outro; é girado 25 graus. */
const CROSS_LINK = "M8-20H46a20 20 0 0 1 0 40H8a20 20 0 0 1 0-40Z";

function LinkStroke({ d, metal, className }: { readonly d: string; readonly metal: string; readonly className?: string }) {
  return <g className={className} fill="none">
    <path d={d} pathLength="100" stroke="#1B120A" strokeWidth="14" />
    <path d={d} pathLength="100" stroke={metal} strokeWidth="10.5" />
    <path d={d} pathLength="100" stroke="#FFF4D8" strokeOpacity=".4" strokeWidth="2" />
  </g>;
}

/** Pede para segurar o botão; os gomos da corrente esticam durante a espera e se soltam quando a ficha sai da campanha. */
export function UnlinkCharacterModal({ target, onClose, onUnlink }: {
  readonly target: UnlinkTarget;
  readonly onClose: () => void;
  /** Devolve a mensagem de erro, ou nada se deu certo. */
  readonly onUnlink: () => Promise<string | undefined>;
}) {
  const descriptionId = useId();
  const metalId = useId();
  const overId = useId();
  const metal = `url(#${metalId})`;
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [phase, setPhase] = useState<"idle" | "holding" | "busy" | "done">("idle");
  const [error, setError] = useState<string>();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (phase !== "done") return undefined;
    const timer = setTimeout(() => closeRef.current(), DONE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const confirm = async () => {
    setPhase("busy");
    setError(undefined);
    const failure = await onUnlink().catch(() => "Não foi possível desvincular. Tente novamente.");
    setError(failure);
    setPhase(failure ? "idle" : "done");
  };

  const locked = phase === "busy";
  return (
    <AppModal
      open
      title="Desvincular ficha"
      onClose={() => { if (!locked) onClose(); }}
      dismissOnBackdrop={!locked}
      initialFocusRef={cancelRef}
      describedById={descriptionId}
      footer={<>
        <Button ref={cancelRef} variant="secondary" disabled={locked || phase === "done"} onClick={onClose}>Cancelar</Button>
        <HoldButton durationMs={UNLINK_HOLD_MS} busy={locked} disabled={phase === "done"} hint="Segure o botão até o fim para desvincular. Soltar antes cancela." onHoldingChange={(holding) => setPhase(holding ? "holding" : "idle")} onHoldComplete={() => void confirm()}>
          {phase === "done" ? "Desvinculada" : phase === "busy" ? "Desvinculando…" : "Segure para desvincular"}
        </HoldButton>
      </>}
    >
      <svg className={styles.link} data-phase={phase} style={{ "--hold-duration": `${UNLINK_HOLD_MS}ms` } as CSSProperties} viewBox="-88 -58 170 92" aria-hidden="true">
        <defs>
          <linearGradient id={metalId} gradientUnits="userSpaceOnUse" x1="0" y1="-26" x2="0" y2="26">
            <stop offset="0" stopColor="#F3DBA8" /><stop offset=".5" stopColor="#BF9052" /><stop offset="1" stopColor="#7A5228" />
          </linearGradient>
          <clipPath id={overId}><rect x="-24" y="-32" width="56" height="32" /></clipPath>
        </defs>
        {/* Engate: o gomo atravessado passa por baixo do horizontal, e só o lado de cima dele volta por cima. */}
        <g transform="rotate(-25)"><LinkStroke className={styles.cross} d={CROSS_LINK} metal={metal} /></g>
        <LinkStroke className={styles.flat} d={FLAT_LINK} metal={metal} />
        <g transform="rotate(-25)"><g className={styles.cross}><g clipPath={`url(#${overId})`}><LinkStroke d={CROSS_LINK} metal={metal} /></g></g></g>
        <path className={styles.sparks} d="M14-22l5-12M24 8l13 3M12 20l6 11" />
      </svg>
      {error ? <InlineStatus tone="error" assertive>{error}</InlineStatus> : null}
      <p className={styles.question}>Tem certeza de que deseja desvincular a ficha de <strong>{target.name}</strong>?</p>
      <p id={descriptionId} className={styles.description}>
        {target.playerOwned
          ? `Ela sai da campanha ${target.campaignName} e deste aparelho, mas continua com o jogador. Para voltar, ele precisa vinculá-la de novo.`
          : `Ela sai da campanha ${target.campaignName}, mas não é apagada. Você pode vinculá-la de novo depois.`}
      </p>
      <span role="status" className={styles.status}>{phase === "done" ? "Ficha desvinculada." : ""}</span>
    </AppModal>
  );
}
