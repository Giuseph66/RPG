import type { Ability, Skill } from "@domain/contracts/primitives";
import type { CreationSummary } from "@domain/character/creation";
import { SKILL_ABILITY } from "@domain/rules/core";

/** Bônus de proficiência no 1º nível, o único nível da criação. */
const PROFICIENCY_BONUS = 2;

export interface SkillValue {
  readonly id: Skill;
  readonly ability: Ability;
  readonly value: number;
  readonly proficient: boolean;
  readonly expertise: boolean;
  /** Duas fontes dão a mesma proficiência: uma escolha está sendo desperdiçada. */
  readonly repeated: boolean;
  /** De onde vem a proficiência (raça, classe, antecedente…). */
  readonly from: string;
}

export const signed = (value: number): string => (value >= 0 ? `+${value}` : `−${Math.abs(value)}`);

/** As 18 perícias com o valor que a ficha teria agora: modificador do atributo + proficiência (em dobro na especialização). */
export function skillValues(summary: CreationSummary): readonly SkillValue[] {
  return (Object.keys(SKILL_ABILITY) as Skill[]).map((id) => {
    const ability = SKILL_ABILITY[id];
    const line = summary.skills.find((entry) => entry.id === id);
    const modifier = summary.abilities.find((entry) => entry.ability === ability)?.modifier ?? 0;
    const expertise = Boolean(line?.expertise);
    return {
      id, ability, expertise,
      proficient: Boolean(line),
      value: modifier + (line ? PROFICIENCY_BONUS * (expertise ? 2 : 1) : 0),
      repeated: !expertise && new Set((line?.sources ?? []).map((source) => `${source.kind}:${source.name}`)).size > 1,
      from: [...new Set((line?.sources ?? []).map((source) => source.name))].join(" · "),
    };
  });
}
