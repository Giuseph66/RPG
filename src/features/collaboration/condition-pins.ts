/** Onde fica a explicação fixada: lateral direita, lateral esquerda, ou solta pela tela. */
export type PinDock = "left" | "right" | "float";

export interface ConditionPin {
  /** Id da condição (ou do chip em "Aplicar"). */
  readonly id: string;
  readonly dock: PinDock;
}

/**
 * Fixação por clique (botão direito ou do meio). Primeira vai para a direita; a segunda para a esquerda;
 * com as duas laterais ocupadas, a da direita vira flutuante e a nova entra na direita. Fixar de novo a mesma
 * condição fecha a explicação.
 */
export function togglePin(pins: readonly ConditionPin[], id: string): readonly ConditionPin[] {
  if (pins.some((pin) => pin.id === id)) return pins.filter((pin) => pin.id !== id);
  const rightTaken = pins.some((pin) => pin.dock === "right");
  const leftTaken = pins.some((pin) => pin.dock === "left");
  if (!rightTaken) return [...pins, { id, dock: "right" }];
  if (!leftTaken) return [...pins, { id, dock: "left" }];
  return [...pins.map((pin): ConditionPin => (pin.dock === "right" ? { ...pin, dock: "float" } : pin)), { id, dock: "right" }];
}

/** Tirar uma condition da ficha tira a explicação dela; pins de "Aplicar" (ainda não aplicadas) continuam. */
export function unpinRemoved(pins: readonly ConditionPin[], previousIds: readonly string[], nextIds: readonly string[]): readonly ConditionPin[] {
  const removed = previousIds.filter((id) => !nextIds.includes(id));
  return removed.length === 0 ? pins : pins.filter((pin) => !removed.includes(pin.id));
}
