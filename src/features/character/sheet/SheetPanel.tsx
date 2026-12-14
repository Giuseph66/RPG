import { useId } from "react";
import type { ElementType, ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import type { RuleHintProps } from "@features/compendium";
import styles from "./character-sheet.module.css";

export interface PanelCollapse {
  readonly expanded: boolean;
  /** Id do corpo; o botão do título aponta para ele com aria-controls. */
  readonly controls: string;
  readonly onToggle: () => void;
}

/** Painel ornamentado (borda bronze, título Cinzel) com ação opcional alinhada à direita. */
export function Panel({ heading, headingLevel = 2, action, children, className, hint, anchorId, collapse }: { readonly heading: string; readonly headingLevel?: 1 | 2 | 3 | 4 | 5 | 6; readonly action?: ReactNode; readonly children: ReactNode; readonly className?: string; readonly hint?: RuleHintProps; readonly anchorId?: string; /** Recolhível pelo título; sem ele o painel é fixo. */ readonly collapse?: PanelCollapse }) {
  const headingId = useId();
  const HeadingTag = `h${headingLevel}` as ElementType;
  return (
    <section id={anchorId} className={[styles.panel, className ?? ""].filter(Boolean).join(" ")} aria-labelledby={headingId}>
      <span className={styles.panelCornerTl} aria-hidden="true" />
      <span className={styles.panelCornerTr} aria-hidden="true" />
      <span className={styles.panelCornerBl} aria-hidden="true" />
      <span className={styles.panelCornerBr} aria-hidden="true" />
      <div className={styles.panelHeader}>
        <HeadingTag {...hint} id={headingId} className={styles.panelHeading}>
          {collapse ? (
            <button type="button" className={styles.panelToggle} aria-expanded={collapse.expanded} aria-controls={collapse.controls} onClick={collapse.onToggle}>
              {heading}
              <CaretDown size={16} weight="bold" aria-hidden="true" className={collapse.expanded ? styles.panelCaretOpen : styles.panelCaret} />
            </button>
          ) : heading}
        </HeadingTag>
        {action}
      </div>
      <span className={styles.panelHeadingRule} aria-hidden="true" />
      {collapse && !collapse.expanded ? null : <div id={collapse?.controls} className={styles.panelBody}>{children}</div>}
    </section>
  );
}

