import { useId, type ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import styles from "./compendium.module.css";

/**
 * Grupo de resultados que recolhe e expande pelo título (padrão de acordeão: o botão fica dentro do h3).
 * Recolhido, o conteúdo continua montado e só fica oculto, para não perder páginas já carregadas.
 */
export function ResultGroup({ titleId, title, count, collapsed, onToggle, note, children }: {
  readonly titleId: string;
  readonly title: string;
  readonly count: ReactNode;
  readonly collapsed: boolean;
  readonly onToggle: () => void;
  readonly note?: ReactNode;
  readonly children: ReactNode;
}) {
  const bodyId = useId();
  return <section className={styles.resultGroup} aria-labelledby={titleId} data-collapsed={collapsed || undefined}>
    <h3 className={styles.groupHeading}>
      <button type="button" className={styles.groupToggle} aria-expanded={!collapsed} aria-controls={bodyId} onClick={onToggle}>
        <span id={titleId} className={styles.groupTitle}>{title}</span>
        <span className={styles.groupCount}>{count}</span>
        <span className={styles.groupAction}>{collapsed ? "Mostrar" : "Recolher"}<CaretDown className={styles.groupCaret} size={14} weight="bold" aria-hidden="true" /></span>
      </button>
    </h3>
    <div id={bodyId} className={styles.groupBody} hidden={collapsed}>
      {note}
      {children}
    </div>
  </section>;
}
