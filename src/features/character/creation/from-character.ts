import type { Character, CharacterDraftPartial } from "@domain/contracts/character";
import type { RulePack } from "@domain/contracts/definitions/rulepack";

/**
 * Ficha importada → dados da criação, para conferir etapa por etapa. A criação monta o 1º nível: entram identidade,
 * raça, classe (a primeira, no nível 1), antecedente, atributos, as escolhas de 1º nível, complementos e história.
 * Níveis acima, inventário, PV e recursos não entram (vêm da criação e de "Subir de nível").
 */
export function draftPartialFromCharacter(character: Character, pack: RulePack): CharacterDraftPartial {
  const first = character.classes[0];
  const classDefinition = first ? pack.classes.get(first.classId) : undefined;
  const subclassAtFirst = first?.subclassId && classDefinition && classDefinition.subclassSelectionLevel <= 1 ? first.subclassId : undefined;
  return {
    name: character.name,
    ...(character.playerName ? { playerName: character.playerName } : {}),
    raceRef: character.raceRef,
    ...(character.subraceRef ? { subraceRef: character.subraceRef } : {}),
    ...(character.backgroundRef ? { backgroundRef: character.backgroundRef } : {}),
    ...(character.alignment ? { alignment: character.alignment } : {}),
    appearance: character.appearance,
    personalityTraits: character.personalityTraits,
    ideals: character.ideals,
    bonds: character.bonds,
    flaws: character.flaws,
    history: character.history,
    ...(first ? { classes: [{ classId: first.classId, level: 1, choices: [], ...(subclassAtFirst ? { subclassId: subclassAtFirst } : {}) }] } : {}),
    abilityGeneration: character.abilityGeneration,
    choices: character.choices.filter((choice) => choice.grantedAtLevel <= 1),
    ...(character.selectedSupplementIds?.length ? { selectedSupplementIds: character.selectedSupplementIds } : {}),
    ...(character.optionalRuleSelections?.length ? { optionalRuleSelections: character.optionalRuleSelections } : {}),
  };
}
