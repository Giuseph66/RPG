import type { Character } from "@domain/contracts/character";

/**
 * PV que a ficha usa agora. Com forma selvagem ativa, valem os PV da forma e o teto da forma (não o PV base);
 * senão, o PV base e o máximo calculado. PV atual nunca aparece acima do máximo: se o máximo caiu (ex.: exaustão),
 * o atual cai junto. Quem mostra ou grava PV pelo Elenco usa este mesmo par.
 */
export function activeHitPoints(character: Pick<Character, "hp" | "transformation">, baseMaximum: number | undefined): { readonly current: number; readonly temporary: number; readonly maximum: number | undefined } {
  const transformation = character.transformation;
  const raw = transformation
    ? { current: transformation.formHp.current, temporary: transformation.formHp.temp, maximum: transformation.formMaximumHitPoints }
    : { current: character.hp.current, temporary: character.hp.temp, maximum: baseMaximum };
  return raw.maximum === undefined ? raw : { ...raw, current: Math.min(raw.current, raw.maximum) };
}
