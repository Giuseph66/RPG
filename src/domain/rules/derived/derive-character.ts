import { type Character, type ClassLevel, type ProgressionHistoryEntry } from "@domain/contracts/character";
import { RACIAL_SPELLS } from "@domain/character/evolution/racial-spells";
import { type Explanation, type CharacterDerived, type Contribution, type SkillDerived, type AbilityScoreDerived, type SavingThrowDerived, type AttackOption, type SpellcastingSourceDerived, type ResourceCapacityDerived } from "@domain/contracts/derived";
import { type RulePack } from "@domain/contracts/definitions/rulepack";
import { isCustomEquipmentId, type EquipmentDefinition } from "@domain/contracts/definitions/equipment";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { type DefinitionRef, type EntityId } from "@domain/contracts/ids";
import { asCentimeters, type Ability, type Centimeters, type Skill, type SourceRef } from "@domain/contracts/primitives";
import { type RuleContext } from "@domain/contracts/rules";
import { deriveEquipmentImpact } from "@domain/inventory/impact";
import { composeCharacterRuleContent } from "@domain/character/creation/optional-rules";
import { type CreatureStatBlock } from "@domain/creatures";
import {
  ABILITIES,
  SKILL_ABILITY,
  SKILLS,
  abilityModifier,
  applyNumericModifiers,
  collectRules,
  matchingModifiers,
  proficiencyBonusForLevel,
  type AppliedModifier,
} from "../core/modifiers";

const skillDefaultAbility = (skill: Skill): Ability => SKILL_ABILITY[skill];

function contribution(sourceRef: SourceRef | DefinitionRef, amount: number | undefined, description: string): Contribution {
  return { sourceRef, amount, description };
}

function explanation<T>(value: T, contributions: readonly Contribution[]): Explanation<T> {
  return { value, contributions };
}

function sourceRef(pack: RulePack): SourceRef {
  return pack.manifest.sourceRefs[0] ?? {
    sourceId: pack.manifest.id,
    chapter: "Rules Engine",
    section: "valor derivado",
  };
}

function totalLevel(character: Character): Result<number, AppError> {
  let total = 0;
  for (const entry of character.classes) {
    if (!Number.isInteger(entry.level) || entry.level < 1 || entry.level > 20) {
      return err(appError.validation("classes.level", `Nível de classe fora do domínio 1–20: ${entry.level}.`));
    }
    total += entry.level;
  }
  if (total < 1 || total > 20) return err(appError.validation("classes", `Nível total fora do domínio 1–20: ${total}.`));
  return ok(total);
}

function validateRuleset(character: Character, pack: RulePack): Result<true, AppError> {
  if (!pack?.manifest || !pack.progression || !pack.races || !pack.classes || !pack.backgrounds || !pack.equipment) {
    return err(appError.validation("rulePack", "Rule pack incompleto para derivação."));
  }
  if (character.rulesetRef.id !== pack.manifest.id || character.rulesetRef.version !== pack.manifest.version) {
    return err(appError.missingRuleset(character.rulesetRef, "O personagem e o rule pack não apontam para a mesma versão."));
  }
  if (!character.abilityGeneration || !character.abilityGeneration.baseScores) {
    return err(appError.validation("abilityGeneration.baseScores", "Valores-base de habilidade ausentes."));
  }
  for (const ability of ABILITIES) {
    const score = character.abilityGeneration.baseScores[ability];
    if (!Number.isFinite(score) || !Number.isInteger(score) || score < 1 || score > 30) {
      return err(appError.validation(`abilityGeneration.baseScores.${ability}`, `Valor de habilidade inválido: ${score}.`));
    }
  }
  return ok(true);
}

function equippedArmor(character: Character, pack: RulePack): Result<{
  readonly armor?: EquipmentDefinition;
  readonly shield?: EquipmentDefinition;
  readonly categories: ReadonlySet<string>;
}, AppError> {
  const armor: EquipmentDefinition[] = [];
  const shields: EquipmentDefinition[] = [];
  for (const item of character.inventory) {
    if (item.equippedState !== "equipped") continue;
    if (item.equipmentRef.rulesetId !== pack.manifest.id) {
      return err(appError.missingRuleset({ id: item.equipmentRef.rulesetId, version: pack.manifest.version }, "Referência estrangeira em inventory.equipmentRef."));
    }
    const definition = pack.equipment.get(item.equipmentRef.entityId);
    // Item avulso da campanha ainda não sincronizado (ou removido): a ficha segue sem ele em vez de quebrar.
    if (!definition && isCustomEquipmentId(String(item.equipmentRef.entityId))) continue;
    if (!definition) return err(appError.notFound("equipment", String(item.equipmentRef.entityId)));
    if (definition.category !== "armor" || !definition.armor) continue;
    if (definition.armor.armorCategory === "shield") shields.push(definition);
    else armor.push(definition);
  }
  if (armor.length > 1) return err(appError.unresolvedRule("Mais de uma armadura está equipada; a fonte não define uma precedência."));
  if (shields.length > 1) return err(appError.unresolvedRule("Mais de um escudo está empunhado; a fonte não define uma precedência."));
  const categories = new Set<string>();
  if (armor[0]?.armor) categories.add(armor[0].armor.armorCategory);
  if (shields[0]?.armor) categories.add(shields[0].armor.armorCategory);
  return ok({ armor: armor[0], shield: shields[0], categories });
}

function numeric(
  initial: number,
  modifiers: readonly AppliedModifier[],
  base: readonly Contribution[],
): Result<Explanation<number>, AppError> {
  const result = applyNumericModifiers(initial, modifiers, base);
  return result.ok ? ok(explanation(result.value.value, result.value.contributions)) : result;
}

function scoreDerived(
  character: Character,
  pack: RulePack,
  modifiers: readonly AppliedModifier[],
): Result<readonly AbilityScoreDerived[], AppError> {
  const baseSource = sourceRef(pack);
  const values: AbilityScoreDerived[] = [];
  for (const ability of ABILITIES) {
    const base = character.abilityGeneration.baseScores[ability];
    const scoreMods = matchingModifiers(modifiers, { kind: "ability-score", ability });
    const scoreResult = numeric(base, scoreMods, [
      contribution(baseSource, base, `valor-base de ${ability}`),
    ]);
    if (!scoreResult.ok) return scoreResult;
    const modMods = matchingModifiers(modifiers, { kind: "ability-modifier", ability });
    const modifierResult = numeric(abilityModifier(scoreResult.value.value), modMods, [
      ...scoreResult.value.contributions,
      contribution(baseSource, abilityModifier(scoreResult.value.value), `floor((${scoreResult.value.value}−10)/2)`),
    ]);
    if (!modifierResult.ok) return modifierResult;
    values.push({ ability, score: scoreResult.value, modifier: modifierResult.value });
  }
  return ok(values);
}

function modifierByAbility(scores: readonly AbilityScoreDerived[], ability: Ability): Explanation<number> {
  const found = scores.find((entry) => entry.ability === ability);
  // scoreDerived always emits all six abilities; keeping this guard avoids a silent default if it changes.
  if (!found) throw new Error(`Habilidade derivada ausente: ${ability}`);
  return found.modifier;
}

function deriveSkills(
  scores: readonly AbilityScoreDerived[],
  rules: DerivedRules,
  abilityCheckBonuses: readonly { readonly ability: Ability; readonly bonus: Explanation<number> }[],
  form?: CreatureStatBlock,
): Result<readonly SkillDerived[], AppError> {
  const result: SkillDerived[] = [];
  for (const skill of SKILLS) {
    const abilityMod = modifierByAbility(scores, skillDefaultAbility(skill));
    const proficient = rules.skillProficiencies.has(skill) || rules.expertise.has(skill);
    const expertise = rules.expertise.has(skill);
    const skillMods = matchingModifiers(rules.modifiers, { kind: "skill", skill });
    const abilityCheckBonus = abilityCheckBonuses.find((entry) => entry.ability === skillDefaultAbility(skill))?.bonus;
    const pb = rules.proficiencyBonus;
    const characterValue = numeric(
      abilityMod.value + (abilityCheckBonus?.value ?? 0) + (proficient ? pb : 0) + (expertise ? pb : 0),
      skillMods,
      [
        ...abilityMod.contributions,
        ...(abilityCheckBonus?.contributions ?? []),
        contribution(rules.proficiencySource, proficient ? pb : 0, proficient ? (expertise ? "proficiência aplicada duas vezes (expertise)" : "bônus de proficiência") : "sem proficiência"),
      ],
    );
    if (!characterValue.ok) return characterValue;
    const formBonus = form?.skills?.[skill];
    const useFormBonus = formBonus !== undefined && formBonus > characterValue.value.value;
    const value = useFormBonus
      ? ok(explanation(formBonus, [contribution({ rulesetId: rules.passiveSource.sourceId, entityId: form!.id }, formBonus, `bônus de ${skill} publicado no bloco da forma; prevalece sobre o bônus do personagem`)]))
      : characterValue;
    if (!value.ok) return value;
    const passiveMods = matchingModifiers(rules.modifiers, { kind: "passive-score", skill });
    const passive = numeric(
      10 + value.value.value,
      passiveMods,
      [contribution(rules.passiveSource, 10, "base da Percepção passiva"), ...value.value.contributions],
    );
    if (!passive.ok) return passive;
    const advantage = [...skillMods, ...passiveMods].some(({ modifier }) => modifier.operator === "grant-advantage");
    const disadvantage = [...skillMods, ...passiveMods].some(({ modifier }) => modifier.operator === "grant-disadvantage");
    const passiveValue = advantage === disadvantage ? passive.value : {
      ...passive.value,
      value: passive.value.value + (advantage ? 5 : -5),
      contributions: [...passive.value.contributions, contribution(rules.passiveSource, advantage ? 5 : -5, advantage ? "vantagem na Percepção passiva" : "desvantagem na Percepção passiva")],
    };
    result.push({ skill, modifier: value.value, proficient: proficient || formBonus !== undefined, expertise, passiveScore: passiveValue });
  }
  return ok(result);
}

function deriveAbilityCheckBonuses(
  scores: readonly AbilityScoreDerived[],
  rules: DerivedRules,
  pack: RulePack,
): Result<readonly { readonly ability: Ability; readonly bonus: Explanation<number> }[], AppError> {
  const values = new Map<Ability, { value: number; contributions: Contribution[] }>(ABILITIES.map((ability) => [ability, { value: 0, contributions: [] }]));
  for (const feature of rules.features) {
    for (const effect of feature.effects) {
      if (effect.kind !== "ability-check-bonus") continue;
      if (effect.minimum !== undefined && (!Number.isInteger(effect.minimum) || effect.minimum < 0)) {
        return err(appError.validation(`features.${feature.id}.abilityCheckBonus.minimum`, "O mínimo de bônus em teste de atributo precisa ser um inteiro não negativo."));
      }
      const sourceAbility = modifierByAbility(scores, effect.modifierAbility);
      const amount = Math.max(sourceAbility.value, effect.minimum ?? 0);
      const target = values.get(effect.ability);
      if (!target) return err(appError.validation(`features.${feature.id}.abilityCheckBonus.ability`, "A habilidade de destino do bônus é inválida."));
      target.value += amount;
      target.contributions.push(contribution(
        { rulesetId: pack.manifest.id, entityId: feature.id },
        amount,
        `${feature.name}: bônus em testes de ${effect.ability.toUpperCase()} baseado em ${effect.modifierAbility.toUpperCase()} (mínimo ${effect.minimum ?? 0})`,
      ));
    }
  }
  return ok(ABILITIES.map((ability) => {
    const value = values.get(ability)!;
    return { ability, bonus: explanation(value.value, value.contributions) };
  }));
}

/**
 * Defesa sem Armadura (Bárbaro, Monge): sem armadura, a CA pode ser 10 + DES + outro modificador.
 * Vale a maior entre a CA comum e cada fórmula elegível; o escudo só soma quando a fórmula o permite.
 */
function unarmoredDefense(
  base: Explanation<number>,
  worn: { readonly armor?: EquipmentDefinition; readonly shield?: EquipmentDefinition },
  features: DerivedRules["features"],
  scores: readonly AbilityScoreDerived[],
  dexterity: Explanation<number>,
  shieldContribution: readonly Contribution[],
  pack: RulePack,
): Explanation<number> {
  if (worn.armor) return base;
  let best = base;
  for (const feature of features) {
    for (const effect of feature.effects) {
      if (effect.kind !== "unarmored-defense" || (worn.shield && !effect.allowsShield)) continue;
      const featureRef = { rulesetId: pack.manifest.id, entityId: feature.id };
      const extras = effect.abilities.map((ability) => ({ ability, modifier: modifierByAbility(scores, ability).value }));
      const shield = worn.shield ? shieldContribution : [];
      const baseValue = effect.base ?? 10;
      const value = baseValue + dexterity.value + extras.reduce((sum, entry) => sum + entry.modifier, 0) + shield.reduce((sum, entry) => sum + (entry.amount ?? 0), 0);
      if (value <= best.value) continue;
      best = explanation(value, [
        contribution(featureRef, baseValue, `${feature.name}: CA base sem armadura`),
        contribution(featureRef, dexterity.value, "modificador de Destreza"),
        ...extras.map((entry) => contribution(featureRef, entry.modifier, `${feature.name}: modificador de ${entry.ability.toUpperCase()}`)),
        ...shield,
      ]);
    }
  }
  return best;
}

type DerivedRules = ReturnType<typeof collectRules> extends Result<infer T, AppError> ? T & {
  readonly proficiencyBonus: number;
  readonly proficiencySource: SourceRef;
  readonly passiveSource: SourceRef;
} : never;

function deriveSaves(
  scores: readonly AbilityScoreDerived[],
  rules: DerivedRules,
  form?: CreatureStatBlock,
): Result<readonly SavingThrowDerived[], AppError> {
  const result: SavingThrowDerived[] = [];
  for (const ability of ABILITIES) {
    const base = modifierByAbility(scores, ability);
    const proficient = rules.savingThrowProficiencies.has(ability);
    const characterSave = numeric(
      base.value + (proficient ? rules.proficiencyBonus : 0),
      matchingModifiers(rules.modifiers, { kind: "saving-throw", ability }),
      [...base.contributions, contribution(rules.proficiencySource, proficient ? rules.proficiencyBonus : 0, proficient ? "proficiência em resistência" : "sem proficiência")],
    );
    if (!characterSave.ok) return characterSave;
    const formBonus = form?.savingThrows?.[ability];
    const useFormBonus = formBonus !== undefined && formBonus > characterSave.value.value;
    const save = useFormBonus
      ? ok(explanation(formBonus, [contribution({ rulesetId: rules.passiveSource.sourceId, entityId: form!.id }, formBonus, `bônus de resistência de ${ability} publicado no bloco da forma; prevalece sobre o bônus do personagem`)]))
      : characterSave;
    if (!save.ok) return save;
    result.push({ ability, modifier: save.value, proficient: proficient || formBonus !== undefined });
  }
  return ok(result);
}

function deriveHp(
  character: Character,
  scores: readonly AbilityScoreDerived[],
  pack: RulePack,
  modifiers: readonly AppliedModifier[],
): Result<Explanation<number>, AppError> {
  const expected = new Set<string>();
  for (const classLevel of character.classes) for (let level = 1; level <= classLevel.level; level += 1) expected.add(`${classLevel.classId}:${level}`);
  const gains = new Map<string, ProgressionHistoryEntry>();
  for (const entry of character.progressionHistory) {
    const key = `${entry.classId}:${entry.level}`;
    if (gains.has(key)) return err(appError.validation("progressionHistory", `Ganho de PV duplicado para ${key}.`));
    gains.set(key, entry);
  }
  for (const key of expected) if (!gains.has(key)) return err(appError.unresolvedRule(`Ganho de PV ausente para ${key}.`));
  const contributions: Contribution[] = [];
  let base = 0;
  const con = modifierByAbility(scores, "con");
  const perLevel = matchingModifiers(modifiers, { kind: "hit-points-per-level" });
  for (const [key, entry] of gains) {
    if (!expected.has(key)) return err(appError.validation("progressionHistory", `Ganho de PV fora dos níveis declarados: ${key}.`));
    if (!Number.isInteger(entry.hitPointGain.amount) || entry.hitPointGain.amount < 1) return err(appError.validation("progressionHistory.hitPointGain.amount", `Ganho de PV inválido: ${entry.hitPointGain.amount}.`));
    const applicable = perLevel.filter(({ modifier }) => modifier.target.kind === "hit-points-per-level"
      && (!modifier.target.classRef || modifier.target.classRef.entityId === entry.classId));
    const raw = entry.hitPointGain.amount + con.value;
    const breakdown = [
      contribution({ rulesetId: pack.manifest.id, entityId: entry.classId }, entry.hitPointGain.amount, `ganho de PV registrado no nível ${entry.level}`),
      ...(con.value === 0 ? [] : [contribution(sourceRef(pack), con.value, `CON no ganho do nível ${entry.level}`)]),
    ];
    const gain = numeric(raw, applicable, breakdown);
    if (!gain.ok) return gain;
    const amount = Math.max(1, gain.value.value);
    base += amount;
    contributions.push(...gain.value.contributions);
    if (amount > gain.value.value) contributions.push(contribution(sourceRef(pack), amount - gain.value.value, "ganho mínimo de PV por nível"));
  }
  return numeric(base, matchingModifiers(modifiers, { kind: "hit-points-max" }), contributions);
}

function deriveSpeed(
  character: Character,
  pack: RulePack,
  modifiers: readonly AppliedModifier[],
  formBase?: {
    readonly speeds: Readonly<Partial<Record<CharacterDerived["speedsCm"][number]["kind"], number>>>;
    readonly sourceRef: DefinitionRef;
  },
): Result<CharacterDerived["speedsCm"], AppError> {
  const race = formBase ? undefined : pack.races.get(character.raceRef.entityId);
  if (!formBase && !race) return err(appError.notFound("race", String(character.raceRef.entityId)));
  const kinds = ["walk", "fly", "swim", "climb", "burrow"] as const;
  const values = new Map<string, { readonly value: number; readonly contributions: readonly Contribution[] }>();
  const result: { readonly kind: (typeof kinds)[number]; readonly value: Explanation<Centimeters> }[] = [];
  for (const kind of kinds) {
    const copied = kind === "walk" ? [] : matchingModifiers(modifiers, { kind: "speed-copy", speedKind: kind, from: "walk" });
    const directFormSpeed = formBase?.speeds[kind];
    const copiedFormSpeed = formBase && copied.length > 0 ? values.get("walk")?.value : undefined;
    const base = formBase
      ? Math.max(directFormSpeed ?? 0, copiedFormSpeed ?? 0)
      : kind === "walk" ? Number(race!.speedCm) : copied.length > 0 ? values.get("walk")?.value : 0;
    if (base === undefined) return err(appError.unresolvedRule(`Deslocamento ${kind} tenta copiar caminhada antes de sua derivação.`));
    const baseContributions = formBase
      ? directFormSpeed !== undefined && directFormSpeed >= (copiedFormSpeed ?? 0)
        ? [contribution(formBase.sourceRef, directFormSpeed, `deslocamento ${kind} do bloco da forma`)]
        : copiedFormSpeed !== undefined
          ? [...(values.get("walk")?.contributions ?? []), ...copied.map(({ modifier, scope }) => contribution(modifier.sourceRef, base, `${scope}: copia caminhada efetiva`))]
          : []
      : kind === "walk"
      ? [contribution({ rulesetId: pack.manifest.id, entityId: race!.id }, base, "deslocamento de caminhada da raça")]
      : copied.length > 0
        ? [...(values.get("walk")?.contributions ?? []), ...copied.map(({ modifier, scope }) => contribution(modifier.sourceRef, base, `${scope}: copia caminhada efetiva`))]
        : [];
    const speedModifiers = matchingModifiers(modifiers, { kind: "speed", speedKind: kind });
    if (base === 0 && speedModifiers.length === 0 && copied.length === 0) continue;
    const speed = numeric(base, speedModifiers, baseContributions);
    if (!speed.ok) return speed;
    const entry = { value: speed.value.value, contributions: speed.value.contributions };
    values.set(kind, entry);
    result.push({ kind, value: { ...speed.value, value: asCentimeters(speed.value.value) } });
  }
  return ok(result);
}

function deriveAttacks(
  character: Character,
  pack: RulePack,
  scores: readonly AbilityScoreDerived[],
  rules: DerivedRules,
  worn: { readonly armor?: EquipmentDefinition; readonly shield?: EquipmentDefinition },
): Result<readonly AttackOption[], AppError> {
  const result: AttackOption[] = [];
  // Artes Marciais só vale sem armadura e sem escudo (LdJ p. 103).
  const martialArtsFeature = worn.armor || worn.shield ? undefined : rules.features.find((feature) => feature.effects.some((effect) => effect.kind === "martial-arts"));
  const martialArts = martialArtsFeature?.effects.find((effect): effect is Extract<typeof effect, { kind: "martial-arts" }> => effect.kind === "martial-arts");
  const bestOf = (first: Ability, second: Ability): Ability => modifierByAbility(scores, first).value >= modifierByAbility(scores, second).value ? first : second;
  /**
   * Arma à distância (Livro do Jogador, tabela de armas): as de munição (arcos, bestas, funda, zarabatana) e as
   * de arremesso que não são de combate corpo a corpo (dardo, rede). Adaga, azagaia, lança etc. arremessadas
   * continuam sendo armas corpo a corpo, então Arquearia não vale para elas.
   */
  const RANGED_WITHOUT_AMMUNITION = new Set(["dart", "net"]);
  const isRangedWeapon = (definition: EquipmentDefinition): boolean =>
    Boolean(definition.weapon?.properties.includes("ammunition")) || RANGED_WITHOUT_AMMUNITION.has(String(definition.id));
  const isMonkWeapon = (definition: EquipmentDefinition): boolean => {
    if (!martialArts || !definition.weapon) return false;
    if (martialArts.extraMonkWeaponIds.includes(String(definition.id))) return true;
    const melee = !definition.weapon.rangeCm || definition.weapon.properties.includes("thrown");
    return definition.weapon.proficiencyCategory === "simple" && melee && !definition.weapon.properties.some((property) => property === "two-handed" || property === "heavy");
  };
  const average = (die: { quantity: number; faces: number }) => die.quantity * (die.faces + 1) / 2;
  for (const item of character.inventory) {
    if (item.equippedState !== "equipped") continue;
    const definition = pack.equipment.get(item.equipmentRef.entityId);
    if (!definition?.weapon) continue;
    const weapon = definition.weapon;
    const monkWeapon = isMonkWeapon(definition);
    let ability: Ability;
    if (monkWeapon) ability = bestOf("str", "dex");
    else if (weapon.abilityPolicy.kind === "fixed") ability = weapon.abilityPolicy.ability;
    else if (weapon.abilityPolicy.kind === "spellcasting-ability") return err(appError.unresolvedRule(`Arma "${definition.id}" requer uma fonte de conjuração explícita.`));
    else {
      const first = modifierByAbility(scores, weapon.abilityPolicy.abilities[0]);
      const second = modifierByAbility(scores, weapon.abilityPolicy.abilities[1]);
      ability = first.value >= second.value ? weapon.abilityPolicy.abilities[0] : weapon.abilityPolicy.abilities[1];
    }
    const abilityValue = modifierByAbility(scores, ability);
    const categoryProficient = [...rules.proficiencyRefs].some((ref) => {
      const value = String(ref.entityId);
      return value === String(definition.id)
        || value === `proficiency.${String(definition.id)}`
        || value === `proficiency.${weapon.proficiencyCategory}-weapons`;
    });
    const attack = numeric(
      abilityValue.value + (categoryProficient ? rules.proficiencyBonus : 0),
      matchingModifiers(rules.modifiers, { kind: "attack-roll", weapon: isRangedWeapon(definition) ? "ranged" : "melee" }),
      [...abilityValue.contributions, contribution(rules.proficiencySource, categoryProficient ? rules.proficiencyBonus : 0, categoryProficient ? "proficiência com a arma" : "sem proficiência com a arma")],
    );
    if (!attack.ok) return attack;
    // Bônus de dano (ex.: item avulso da campanha) entra uma vez, no primeiro dano da arma.
    const damageBonus = numeric(abilityValue.value, matchingModifiers(rules.modifiers, { kind: "damage-roll" }), abilityValue.contributions);
    if (!damageBonus.ok) return damageBonus;
    result.push({
      sourceRef: item.equipmentRef,
      attackModifier: attack.value,
      damageParts: weapon.damageParts.map((part, index) => ({
        // Arma de monge: usa o dado marcial no lugar do dano normal quando ele for maior.
        expression: monkWeapon && martialArts && index === 0 && average(martialArts.die) > average(part.expression) ? martialArts.die : part.expression,
        damageType: part.damageType,
        modifierBonus: index === 0 ? damageBonus.value : explanation(abilityValue.value, abilityValue.contributions),
      })),
    });
  }
  if (martialArts && martialArtsFeature) {
    const ability = modifierByAbility(scores, bestOf("str", "dex"));
    const attack = numeric(
      ability.value + rules.proficiencyBonus,
      matchingModifiers(rules.modifiers, { kind: "attack-roll", weapon: "melee" }),
      [...ability.contributions, contribution(rules.proficiencySource, rules.proficiencyBonus, "proficiência com ataque desarmado")],
    );
    if (!attack.ok) return attack;
    result.push({
      sourceRef: { rulesetId: pack.manifest.id, entityId: martialArtsFeature.id },
      label: "Ataque desarmado (Artes Marciais)",
      attackModifier: attack.value,
      damageParts: [{ expression: martialArts.die, damageType: "bludgeoning", modifierBonus: explanation(ability.value, ability.contributions) }],
    });
  }
  return ok(result);
}

function deriveResources(
  character: Character,
  pack: RulePack,
  scores: readonly AbilityScoreDerived[],
  total: number,
  proficiencyBonus: number,
  modifiers: readonly AppliedModifier[],
): Result<readonly ResourceCapacityDerived[], AppError> {
  const result: ResourceCapacityDerived[] = [];
  for (const state of character.resources) {
    if (state.definitionRef.rulesetId !== pack.manifest.id) return err(appError.missingRuleset({ id: state.definitionRef.rulesetId, version: pack.manifest.version }, "Referência estrangeira em resources.definitionRef."));
    const definition = pack.resources.get(state.definitionRef.entityId);
    if (!definition) return err(appError.notFound("resource", String(state.definitionRef.entityId)));
    const capacityRule = definition.capacityRule;
    let base: number;
    let baseContribution: Contribution;
    switch (capacityRule.kind) {
      case "fixed":
        base = capacityRule.amount;
        baseContribution = contribution(state.definitionRef, base, "capacidade fixa do recurso");
        break;
      case "proficiency-bonus":
        base = proficiencyBonus;
        baseContribution = contribution(state.definitionRef, base, "bônus de proficiência do nível total");
        break;
      case "by-class-level": {
        const classLevel = character.classes.find((entry) => entry.classId === capacityRule.classRef.entityId);
        if (!classLevel) return err(appError.unresolvedRule(`Recurso "${definition.id}" depende de uma classe ausente no personagem.`));
        const entries = capacityRule.amountsByLevel.filter((entry) => entry.level <= classLevel.level).sort((a, b) => b.level - a.level);
        if (!entries[0]) return err(appError.unresolvedRule(`Capacidade do recurso "${definition.id}" ausente para o nível de classe ${classLevel.level}.`));
        base = entries[0].count;
        baseContribution = contribution(state.definitionRef, base, `capacidade do recurso no nível de classe ${classLevel.level}`);
        break;
      }
      case "ability-modifier": {
        const ability = scores.find((entry) => entry.ability === capacityRule.ability);
        if (!ability) return err(appError.unresolvedRule(`Habilidade da capacidade "${definition.id}" ausente.`));
        base = Math.max(capacityRule.minimum ?? Number.NEGATIVE_INFINITY, ability.modifier.value);
        baseContribution = contribution(state.definitionRef, base, "capacidade baseada em modificador de habilidade");
        break;
      }
      case "by-total-level-formula":
        return err(appError.unresolvedRule(`Fórmula de capacidade do recurso "${definition.id}" não tem operador executável.`));
      default: {
        const exhaustive: never = capacityRule;
        void exhaustive;
        return err(appError.unresolvedRule(`Regra de capacidade do recurso "${definition.id}" não suportada.`));
      }
    }
    const capacity = numeric(base, matchingModifiers(modifiers, { kind: "resource-capacity", resourceRef: state.definitionRef }), [baseContribution]);
    if (!capacity.ok) return capacity;
    result.push({ definitionRef: state.definitionRef, capacity: capacity.value });
  }
  void total;
  return ok(result);
}

function deriveSpells(
  character: Character,
  pack: RulePack,
  scores: readonly AbilityScoreDerived[],
  rules: DerivedRules,
): Result<readonly SpellcastingSourceDerived[], AppError> {
  const result: SpellcastingSourceDerived[] = [];
  for (const state of character.castingSources) {
    if (state.grantingRef.rulesetId !== pack.manifest.id) {
      return err(appError.missingRuleset({ id: state.grantingRef.rulesetId, version: pack.manifest.version }, "Referência estrangeira em castingSources.grantingRef."));
    }
    const racial = RACIAL_SPELLS[String(state.grantingRef.entityId)];
    const raceSource = pack.races.get(character.raceRef.entityId)?.spellcastingSources?.find((entry) => entry.id === state.grantingRef.entityId);
    const featureSource = pack.features.get(state.grantingRef.entityId)?.spellcastingSource;
    const source = pack.classes.get(state.grantingRef.entityId)?.spellcasting ?? pack.subclasses.get(state.grantingRef.entityId)?.spellcasting
      ?? (raceSource || racial || featureSource ? { ability: state.ability, kind: "known" as const, progressionType: "none-with-feature" as const, ritualCasting: false, spellcastingFocusAllowed: false } : undefined);
    if (!source) return err(appError.unresolvedRule(`Origem de conjuração "${state.grantingRef.entityId}" sem descritor de conjuração suportado.`));
    const ability = modifierByAbility(scores, state.ability);
    const target = { kind: "spell-save-dc" as const, castingSourceRef: state.grantingRef };
    const save = numeric(8 + rules.proficiencyBonus + ability.value, matchingModifiers(rules.modifiers, target), [
      contribution(rules.passiveSource, 8, "base da CD de resistência de magia"),
      contribution(rules.proficiencySource, rules.proficiencyBonus, "bônus de proficiência"),
      ...ability.contributions,
    ]);
    if (!save.ok) return save;
    const attack = numeric(rules.proficiencyBonus + ability.value, matchingModifiers(rules.modifiers, { kind: "spell-attack-modifier", castingSourceRef: state.grantingRef }), [
      contribution(rules.proficiencySource, rules.proficiencyBonus, "bônus de proficiência"),
      ...ability.contributions,
    ]);
    if (!attack.ok) return attack;
    result.push({ castingSourceId: state.id, spellSaveDc: save.value, spellAttackModifier: attack.value });
  }
  return ok(result);
}

function transformedScores(scores: readonly AbilityScoreDerived[], form: CreatureStatBlock | undefined, rulesetId: RulePack["manifest"]["id"]): readonly AbilityScoreDerived[] {
  if (!form) return scores;
  const ref: DefinitionRef = { rulesetId, entityId: form.id };
  return scores.map((entry) => {
    if (entry.ability !== "str" && entry.ability !== "dex" && entry.ability !== "con") return entry;
    const score = form.abilityScores[entry.ability];
    const modifier = Math.floor((score - 10) / 2);
    return {
      ...entry,
      score: explanation(score, [contribution(ref, score, `valor de ${entry.ability} do bloco da forma`)]),
      modifier: explanation(modifier, [contribution(ref, modifier, `modificador de ${entry.ability} da forma`)]),
    };
  });
}

function transformedSpeeds(
  character: Character,
  form: CreatureStatBlock,
  pack: RulePack,
  modifiers: readonly AppliedModifier[],
): Result<CharacterDerived["speedsCm"], AppError> {
  const speeds = deriveSpeed(character, pack, modifiers, {
    speeds: {
      walk: form.speeds.walkCm,
      fly: form.speeds.flyCm,
      swim: form.speeds.swimCm,
      climb: form.speeds.climbCm,
      burrow: form.speeds.burrowCm,
    },
    sourceRef: { rulesetId: pack.manifest.id, entityId: form.id },
  });
  if (!speeds.ok) return speeds;
  return ok(speeds.value.filter(({ kind }) => kind !== "fly" && kind !== "swim"));
}

function transformedAttacks(form: CreatureStatBlock, rulesetId: RulePack["manifest"]["id"]): readonly AttackOption[] {
  const ref: DefinitionRef = { rulesetId, entityId: form.id };
  return (form.actions ?? []).flatMap((action) => {
    if (action.requiresManualResolution === true || action.attackBonus === undefined) return [];
    if ((action.damage ?? []).some((damage) => damage.requiresManualResolution !== true && !damage.formula && damage.flatBonus !== undefined)) return [];
    const damageParts = (action.damage ?? []).flatMap((damage) => damage.formula && damage.requiresManualResolution !== true ? [{
      expression: damage.formula,
      damageType: damage.damageType,
      modifierBonus: explanation(damage.flatBonus ?? 0, [contribution(ref, damage.flatBonus ?? 0, `${action.name}: bônus publicado no bloco da forma`)]),
    }] : []);
    return damageParts.length === 0 ? [] : [{
      sourceRef: ref,
      label: `${action.name} — ${form.name}`,
      attackModifier: explanation(action.attackBonus, [contribution(ref, action.attackBonus, `${action.name}: bônus de ataque publicado no bloco da forma`)]),
      damageParts,
    }];
  });
}

function directRuleSources(pack: RulePack): { readonly proficiencySource: SourceRef; readonly passiveSource: SourceRef } {
  const source = sourceRef(pack);
  return { proficiencySource: source, passiveSource: source };
}

export function deriveCharacter(
  character: Character,
  rulePack: RulePack,
  context: RuleContext,
): Result<CharacterDerived, AppError> {
  if (!context || !Array.isArray(context.availableActions) || !Array.isArray(context.tablePolicies)) {
    return err(appError.validation("context", "Contexto de derivação incompleto."));
  }
  const composed = composeCharacterRuleContent(rulePack, character);
  if (!composed.ok) return composed;
  const pack = composed.value;
  const valid = validateRuleset(character, pack);
  if (!valid.ok) return valid;
  const totalResult = totalLevel(character);
  if (!totalResult.ok) return totalResult;
  const total = totalResult.value;
  const form = character.transformation?.formSnapshot;
  const derivationCharacter = form && character.transformation?.equipmentDisposition !== "worn"
    ? { ...character, inventory: character.inventory.map((item) => item.equippedState === "equipped" ? { ...item, equippedState: "stored" as const } : item) }
    : character;
  const armorResult = equippedArmor(derivationCharacter, pack);
  if (!armorResult.ok) return armorResult;
  const rulesResult = collectRules(derivationCharacter, pack, context, total, armorResult.value.categories);
  if (!rulesResult.ok) return rulesResult;
  const proficiencyResult = proficiencyBonusForLevel(total, pack.progression.table);
  if (!proficiencyResult.ok) return proficiencyResult;
  const proficiencyValue = proficiencyResult.value;
  const sources = directRuleSources(pack);
  const rules = { ...rulesResult.value, proficiencyBonus: proficiencyValue, ...sources };
  const pbResult = numeric(proficiencyValue, matchingModifiers(rules.modifiers, { kind: "proficiency-bonus" }), [
    contribution(sources.proficiencySource, proficiencyValue, `bônus de proficiência do nível total ${total}`),
  ]);
  if (!pbResult.ok) return pbResult;
  const effectiveRules = { ...rules, proficiencyBonus: pbResult.value.value };
  const abilitiesResult = scoreDerived(character, pack, effectiveRules.modifiers);
  if (!abilitiesResult.ok) return abilitiesResult;
  const abilities = transformedScores(abilitiesResult.value, form, pack.manifest.id);
  const abilityCheckBonusesResult = deriveAbilityCheckBonuses(abilities, effectiveRules, pack);
  if (!abilityCheckBonusesResult.ok) return abilityCheckBonusesResult;
  const abilityCheckBonuses = abilityCheckBonusesResult.value;
  const skillsResult = deriveSkills(abilities, effectiveRules, abilityCheckBonuses, form);
  if (!skillsResult.ok) return skillsResult;
  const savesResult = deriveSaves(abilities, effectiveRules, form);
  if (!savesResult.ok) return savesResult;
  const dexterity = modifierByAbility(abilities, "dex");
  let initiativeBase = dexterity.value;
  const initiativeSources = [...dexterity.contributions];
  for (const feature of effectiveRules.features) {
    for (const effect of feature.effects) {
      if (effect.kind !== "initiative-bonus") continue;
      const bonus = modifierByAbility(abilities, effect.modifierAbility).value;
      initiativeBase += bonus;
      initiativeSources.push(contribution({ rulesetId: pack.manifest.id, entityId: feature.id }, bonus, feature.name));
    }
  }
  const initiative = numeric(initiativeBase, matchingModifiers(effectiveRules.modifiers, { kind: "initiative" }), initiativeSources);
  if (!initiative.ok) return initiative;
  const strengthScore = abilities.find((entry) => entry.ability === "str")?.score.value;
  if (strengthScore === undefined) return err(appError.unresolvedRule("Habilidade Força não foi derivada."));
  // Inventory impact is the single source for equipped armor/shield math. Its
  // proficiency output receives only explicit refs collected from the sheet;
  // it never assumes proficiency from merely equipping an item.
  const equipmentImpact = deriveEquipmentImpact(derivationCharacter, pack, {
    dexterityModifier: dexterity.value,
    strengthScore,
    proficiencyRefs: effectiveRules.proficiencyRefs,
  });
  if (!equipmentImpact.ok) return equipmentImpact;
  const shieldContribution = equipmentImpact.value.armorClass.contributions.filter(({ description }) => description === "escudo empunhado");
  const formArmorClass = form
    ? explanation(form.armorClass + shieldContribution.reduce((sum, entry) => sum + (entry.amount ?? 0), 0), [
      contribution({ rulesetId: pack.manifest.id, entityId: form.id }, form.armorClass, form.armorClassNote ?? "CA publicada para a forma; já inclui a Destreza e a armadura natural"),
      ...shieldContribution,
    ])
    : undefined;
  const useWornEquipmentArmorClass = formArmorClass !== undefined && character.transformation?.equipmentDisposition === "worn" && equipmentImpact.value.armorClass.value > formArmorClass.value;
  const equipmentArmorClass = unarmoredDefense(equipmentImpact.value.armorClass, armorResult.value, effectiveRules.features, abilities, dexterity, shieldContribution, pack);
  const armorClassBase = formArmorClass
    ? useWornEquipmentArmorClass
      ? equipmentArmorClass
      : formArmorClass
    : equipmentArmorClass;
  const armorClass = numeric(armorClassBase.value, matchingModifiers(effectiveRules.modifiers, { kind: "armor-class" }), armorClassBase.contributions);
  if (!armorClass.ok) return armorClass;
  const hitPoints = deriveHp(character, abilities, pack, effectiveRules.modifiers);
  if (!hitPoints.ok) return hitPoints;
  const speeds = deriveSpeed(character, pack, effectiveRules.modifiers);
  if (!speeds.ok) return speeds;
  const effectiveSpeeds = form ? transformedSpeeds(character, form, pack, effectiveRules.modifiers) : speeds;
  if (!effectiveSpeeds.ok) return effectiveSpeeds;
  const spellcasting = deriveSpells(character, pack, abilities, effectiveRules);
  if (!spellcasting.ok) return spellcasting;
  const resources = deriveResources(character, pack, abilities, total, effectiveRules.proficiencyBonus, effectiveRules.modifiers);
  if (!resources.ok) return resources;
  const attacks = deriveAttacks(character, pack, abilities, effectiveRules, armorResult.value);
  if (!attacks.ok) return attacks;
  const perception = skillsResult.value.find((skill) => skill.skill === "perception");
  if (!perception) return err(appError.unresolvedRule("Perícia Percepção não foi derivada."));
  const abilityScores = abilities;
  const transformedHitPoints = form && character.transformation?.formMaximumHitPoints
    ? explanation(character.transformation.formMaximumHitPoints, [contribution({ rulesetId: pack.manifest.id, entityId: form.id }, character.transformation.formMaximumHitPoints, "PV máximos publicados para a forma")])
    : hitPoints.value;
  return ok({
    characterId: character.id,
    characterRevision: character.revision,
    rulesetRef: character.rulesetRef,
    abilityScores,
    abilityCheckBonuses,
    skills: skillsResult.value,
    savingThrows: savesResult.value,
    armorClass: armorClass.value,
    initiative: initiative.value,
    speedsCm: effectiveSpeeds.value,
    proficiencyBonus: pbResult.value,
    hitPointsMax: transformedHitPoints,
    resourceCapacities: resources.value,
    attacks: form ? transformedAttacks(form, pack.manifest.id) : attacks.value,
    spellcastingSources: spellcasting.value,
    resistanceProfile: {
      resistances: [...new Set([...effectiveRules.resistances, ...(form?.damageResistances ?? [])])],
      immunities: [...new Set([...effectiveRules.immunities, ...(form?.damageImmunities ?? [])])],
      vulnerabilities: [...new Set([...effectiveRules.vulnerabilities, ...(form?.damageVulnerabilities ?? [])])],
      conditionImmunities: [...new Map([...effectiveRules.conditionImmunities, ...(form?.conditionImmunities ?? []).map((entityId) => ({ rulesetId: pack.manifest.id, entityId: entityId as EntityId }))].map((ref) => [`${ref.rulesetId}:${ref.entityId}`, ref])).values()],
    },
    passivePerception: perception.passiveScore,
  });
}
