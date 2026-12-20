import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";
import styles from "./Skeleton.module.css";

export interface ScreenSkeletonProps {
  /** Texto lido por leitores de tela; continua no DOM, invisível na tela. */
  readonly label: string;
  /** Quantidade de cartões secundários abaixo do bloco principal. */
  readonly cards?: number;
}

/** Esqueleto de carregamento de tela: mostra a forma do conteúdo enquanto a rota abre. */
export function ScreenSkeleton({ label, cards = 3 }: ScreenSkeletonProps) {
  return (
    <section className={styles.root} aria-live="polite" aria-busy="true">
      <VisuallyHidden as="h1">{label}</VisuallyHidden>
      <div className={styles.title} aria-hidden="true" />
      <div className={styles.subtitle} aria-hidden="true" />
      <div className={styles.hero} aria-hidden="true" />
      <div className={styles.grid} aria-hidden="true">
        {Array.from({ length: cards }, (_, index) => <div key={index} className={styles.card} />)}
      </div>
    </section>
  );
}
