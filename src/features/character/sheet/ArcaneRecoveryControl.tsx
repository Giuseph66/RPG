import { useState } from "react";

import type { Character } from "@domain/contracts/character";
import type { Uuid } from "@domain/contracts/ids";

import { ARCANE_RECOVERY_ID, arcaneRecoveryBudget, recoverableSlots, wizardLevelOf } from "./wizard-book-adapter";
import styles from "./wizard-book.module.css";

export interface ArcaneRecoveryControlProps {
  readonly character: Character;
  /** Usos por dia vindos da derivação; padrão 1. */
  readonly capacity?: number;
  readonly canEdit: boolean;
  /** Aplica a recuperação sobre a ficha gravada mais recente e devolve a mensagem para o jogador. */
  readonly onRestore: (request: { readonly shortRestConfirmed: boolean; readonly poolIds: readonly Uuid[]; readonly capacity?: number }) => string;
}

/** Recuperação Arcana: uma vez por dia, depois de um descanso curto que o jogador/mestre confirma. Nada é automático. */
export function ArcaneRecoveryControl({ character, capacity, canEdit, onRestore }: ArcaneRecoveryControlProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<Uuid>>(new Set());
  const [message, setMessage] = useState<string>();
  const resource = character.resources.find((entry) => String(entry.definitionRef.entityId) === ARCANE_RECOVERY_ID);
  const level = wizardLevelOf(character);
  if (!resource || level < 1) return null;
  const uses = capacity ?? 1;
  const used = resource.spent >= uses;
  const remainingUses = Math.max(0, uses - resource.spent);
  const budget = arcaneRecoveryBudget(level);
  const slots = recoverableSlots(character);
  const total = slots.filter((slot) => chosen.has(slot.poolId)).reduce((sum, slot) => sum + slot.slotLevel, 0);
  const toggle = (slot: Uuid) => setChosen((current) => { const next = new Set(current); if (next.has(slot)) next.delete(slot); else next.add(slot); return next; });
  // Ids de espaços que sumiram da ficha (outra edição) não contam na soma nem seguem no pedido.
  const poolIds = slots.filter((slot) => chosen.has(slot.poolId)).map((slot) => slot.poolId);
  const ready = canEdit && confirmed && !used && poolIds.length > 0 && total <= budget;

  return (
    <section className={styles.arcane} aria-label="Recuperação Arcana">
      <h3 className={styles.title}>Recuperação Arcana<span>{used ? "usada hoje" : "disponível"}</span></h3>
      <p className={styles.hint}>Uma vez por dia, ao terminar um descanso curto: recupere espaços gastos de Conjuração até {budget} {budget === 1 ? "círculo somado" : "círculos somados"}, nenhum de 6º círculo ou maior. Volta no descanso longo.</p>
      <p className={styles.hint}>Saldo: {remainingUses} {remainingUses === 1 ? "uso restante" : "usos restantes"} hoje. O espaço só volta depois da confirmação do descanso curto.</p>
      {canEdit && !used ? (
        <>
          <label className={styles.confirm}><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.currentTarget.checked)} /> <span>Descanso curto concluído (confirmado pelo jogador/mestre)</span></label>
          {slots.length === 0 ? <p className={styles.muted}>Nenhum espaço de Conjuração gasto para recuperar.</p> : (
            <fieldset className={styles.slotChoices} disabled={!confirmed}>
                <legend>Espaços gastos <strong>{total}/{budget} círculos</strong></legend>
              {slots.map((slot, index) => (
                <label key={slot.poolId} className={styles.slotChoice}>
                  <input type="checkbox" checked={chosen.has(slot.poolId)} onChange={() => toggle(slot.poolId)} />
                  <span>{slot.slotLevel}º círculo <small>#{index + 1}</small></span>
                </label>
              ))}
            </fieldset>
          )}
          {total > budget ? <p className={styles.status} role="alert">Os círculos escolhidos somam {total}; o máximo é {budget}.</p> : null}
          <button type="button" className={styles.action} disabled={!ready} onClick={() => { setMessage(onRestore({ shortRestConfirmed: confirmed, poolIds, capacity: uses })); setChosen(new Set()); setConfirmed(false); }}>Recuperar espaços</button>
        </>
      ) : null}
      {message ? <p className={styles.status} role="status">{message}</p> : null}
    </section>
  );
}
