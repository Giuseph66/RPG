import { useState } from "react";
import { PencilSimple } from "@phosphor-icons/react";

import styles from "./session.module.css";

/**
 * Nome do combate, editável no próprio lugar: o nome padrão ("Combate 2") já vem escrito e selecionado ao focar.
 * Enter ou sair do campo grava; Esc desiste. Escrever o nome padrão de volta é o mesmo que não ter nome.
 */
export function CombatName({ value, fallback, label = "Nome do combate", onCommit }: {
  readonly value: string;
  readonly fallback: string;
  readonly label?: string;
  /** Recebe o texto novo, ou vazio quando voltou ao padrão. */
  readonly onCommit: (name: string) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const shown = draft ?? (value || fallback);
  const commit = () => {
    if (draft === undefined) return;
    setDraft(undefined);
    const next = draft.trim();
    const name = next === fallback ? "" : next;
    if (name !== value) onCommit(name);
  };
  return <span className={styles.combatNameField}>
    <input type="text" className={styles.combatNameInput} aria-label={label} maxLength={80} value={shown} placeholder={fallback}
      onChange={(event) => setDraft(event.currentTarget.value)} onFocus={(event) => event.currentTarget.select()} onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
        if (event.key === "Escape") { setDraft(undefined); event.currentTarget.blur(); }
      }} />
    <PencilSimple className={styles.combatNameIcon} size={15} aria-hidden="true" />
  </span>;
}
