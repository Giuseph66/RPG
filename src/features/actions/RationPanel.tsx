/**
 * Atalho de "Rações de viagem" na aba Ações: mostra quantas sobraram e baixa uma por toque,
 * sem precisar abrir o Inventário. Não inventa regra: só calcula a pilha e a quantidade
 * restante; quem grava a mudança é `onEatRation` (a mesma operação de quantidade do inventário).
 */
import { useState } from "react";
import { GiMeat } from "react-icons/gi";

import { Button, InlineStatus } from "@components/ui";
import type { Character } from "@domain/contracts/character";
import type { ActionsRationRequest } from "./types";
import styles from "./actions.module.css";

/** Id do equipamento padrão "Rações de viagem (1 dia)" no catálogo do Livro do Jogador. */
export const RATIONS_EQUIPMENT_ID = "rations";

export interface RationStack {
  /** Soma de todas as pilhas de ração padrão que o personagem carrega. */
  readonly total: number;
  /** Pilha que perde a próxima unidade (a primeira com quantidade positiva), se houver. */
  readonly target?: ActionsRationRequest;
}

/** Só a ração padrão (`rations`); itens de campanha com outro id ficam de fora de propósito. */
export function rationStackOf(character: Pick<Character, "inventory">): RationStack {
  const stacks = character.inventory.filter((item) => String(item.equipmentRef.entityId) === RATIONS_EQUIPMENT_ID && Number.isInteger(item.quantity) && item.quantity > 0);
  const total = stacks.reduce((sum, item) => sum + item.quantity, 0);
  const first = stacks[0];
  return { total, ...(first ? { target: { itemId: first.id, quantity: first.quantity } } : {}) };
}

function rationsLabel(count: number): string {
  return `${count} ${count === 1 ? "ração" : "rações"}`;
}

export function RationPanel({ character, onEatRation }: { readonly character: Pick<Character, "inventory">; readonly onEatRation?: (request: ActionsRationRequest) => void }) {
  const [confirmation, setConfirmation] = useState<string>();
  const { total, target } = rationStackOf(character);
  const empty = total === 0 || !target;
  const disabledReason = empty
    ? "Você não tem mais rações. Compre ou adicione no inventário."
    : !onEatRation ? "Não é possível alterar o inventário desta ficha." : undefined;

  const eat = () => {
    if (!target || !onEatRation) return;
    onEatRation(target);
    setConfirmation(`Ração consumida. Restam ${total - 1}.`);
  };

  return <div className={styles.rations}>
    <div className={styles.rationsHead}>
      <span className={styles.rationsIcon} aria-hidden="true"><GiMeat /></span>
      <span className={styles.rationsCopy}>
        <strong>{empty ? "Sem rações" : rationsLabel(total)}</strong>
        <small>{empty ? "Nada para comer na mochila." : "Rações de viagem (1 dia cada)."}</small>
      </span>
    </div>
    <Button size="lg" className={styles.rationsButton} disabled={Boolean(disabledReason)} disabledReason={disabledReason} onClick={eat}>Comer ração (−1)</Button>
    {disabledReason ? <p className={styles.rationsNote}>{disabledReason}</p> : null}
    {confirmation ? <InlineStatus tone="success">{confirmation}</InlineStatus> : null}
  </div>;
}
