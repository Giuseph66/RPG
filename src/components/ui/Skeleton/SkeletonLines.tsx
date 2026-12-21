import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";
import styles from "./Skeleton.module.css";

export interface SkeletonLinesProps {
  /** Texto lido por leitores de tela. */
  readonly label: string;
  readonly count?: number;
}

/** Esqueleto de lista curta (painéis, filtros): mesmas cores e brilho do esqueleto de tela. */
export function SkeletonLines({ label, count = 3 }: SkeletonLinesProps) {
  return <div className={styles.lines} aria-busy="true" aria-live="polite">
    <VisuallyHidden>{label}</VisuallyHidden>
    {Array.from({ length: count }, (_, index) => <div key={index} className={styles.line} aria-hidden="true" />)}
  </div>;
}
