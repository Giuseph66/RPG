import { adaptDmToolkit } from "./dm-toolkit.mjs";
import { adaptOpen5eV2 } from "./open5e-v2.mjs";

export { adaptDmToolkit, adaptOpen5eV2 };

export const ADAPTERS = { "open5e-v2": adaptOpen5eV2, "dm-toolkit": adaptDmToolkit };

/** Despacha por nome; lança para adapter desconhecido em vez de adivinhar o formato. */
export function adaptCreature(adapter, raw, context) {
  const fn = ADAPTERS[adapter];
  if (!fn) throw new Error(`Adapter desconhecido: ${adapter}`);
  return fn(raw, context);
}
