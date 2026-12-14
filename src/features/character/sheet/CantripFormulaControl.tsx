import { useState } from "react";

import type { Character } from "@domain/contracts/character";

import type { SheetSpellOption } from "./types";
import { cantripFormulasActive, wizardSourceOf } from "./wizard-book-adapter";
import styles from "./wizard-book.module.css";

export interface CantripFormulaControlProps {
  readonly character: Character;
  readonly options: ReadonlyMap<string, SheetSpellOption>;
  readonly canEdit: boolean;
  /** Aplica a troca sobre a ficha gravada mais recente e devolve a mensagem para o jogador. */
  readonly onSwap: (request: { readonly longRestConfirmed: boolean; readonly oldSpellId: string; readonly newSpellId: string }) => string;
}

/** Formulação de Truques (Tasha): só aparece com a opção ativa; a troca exige descanso longo confirmado por quem joga. */
export function CantripFormulaControl({ character, options, canEdit, onSwap }: CantripFormulaControlProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [oldId, setOldId] = useState("");
  const [newId, setNewId] = useState("");
  const [message, setMessage] = useState<string>();
  const source = wizardSourceOf(character);
  if (!source || !canEdit || !cantripFormulasActive(character)) return null;
  const known = source.knownSpellRefs.map((ref) => String(ref.entityId)).filter((id) => options.get(id)?.level === 0);
  const candidates = [...options.values()].filter((option) => option.level === 0 && option.classes?.includes("wizard") && !source.knownSpellRefs.some((ref) => String(ref.entityId) === String(option.ref.entityId)));
  const ready = confirmed && oldId !== "" && newId !== "";
  return (
    <section className={styles.arcane} aria-label="Formulação de Truques">
      <h3 className={styles.title}>Formulação de Truques<span>Tasha</span></h3>
      <p className={styles.hint}>Ao terminar um descanso longo, consultando o grimório, você pode trocar um truque conhecido por outro da lista de mago. A ficha não rastreia o descanso: confirme abaixo.</p>
      <label className={styles.confirm}><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.currentTarget.checked)} /> <span>Descanso longo concluído (confirmado pelo jogador/mestre)</span></label>
      <label className={styles.filterField}><span>Trocar</span>
        <select value={oldId} disabled={!confirmed} onChange={(event) => setOldId(event.currentTarget.value)}>
          <option value="">Truque atual</option>
          {known.map((id) => <option key={id} value={id}>{options.get(id)?.name ?? id}</option>)}
        </select>
      </label>
      <label className={styles.filterField}><span>Por</span>
        <select value={newId} disabled={!confirmed} onChange={(event) => setNewId(event.currentTarget.value)}>
          <option value="">Novo truque</option>
          {candidates.map((option) => <option key={String(option.ref.entityId)} value={String(option.ref.entityId)}>{option.name}</option>)}
        </select>
      </label>
      <button type="button" className={styles.action} disabled={!ready} onClick={() => { setMessage(onSwap({ longRestConfirmed: confirmed, oldSpellId: oldId, newSpellId: newId })); setConfirmed(false); setOldId(""); setNewId(""); }}>Trocar truque</button>
      {message ? <p className={styles.status} role="status">{message}</p> : null}
    </section>
  );
}
