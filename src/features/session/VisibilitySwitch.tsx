import styles from "./session.module.css";

/** Visibilidade de um combate para os jogadores: ligado = visível; desligado = oculto. */
export function VisibilitySwitch({ visible, onChange }: { readonly visible: boolean; readonly onChange: (visible: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={visible} aria-label="Visível para os jogadores" data-visible={visible || undefined}
    className={styles.visibilitySwitch} onClick={() => onChange(!visible)}>
    <span className={styles.switchTrack} aria-hidden="true"><span className={styles.switchThumb} /></span>
    <span className={styles.switchLabel}>{visible ? "Visível" : "Oculto"}</span>
  </button>;
}
