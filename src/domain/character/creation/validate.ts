import { type CharacterDraft, type CharacterDraftPartial } from "@domain/contracts/character";
import { type DefinitionRef, type EntityId } from "@domain/contracts/ids";
import { type ChoiceDefinition, type ChoiceSelection, type Ability } from "@domain/contracts/primitives";
import { type ClassDefinition } from "@domain/contracts/definitions/class";
import { type RulePack } from "@domain/contracts/definitions/rulepack";
import { racePrerequisitesMet } from "@domain/character/race-prerequisite";
import { creationChoiceLimit } from "./limits";
import { bonusCantripListOf, expandedSpellIds, level1BonusCantripChoice } from "@domain/character/evolution/spell-rules";
import { asCreationCatalog, type CreationCatalogInput, type CreationCatalog, type CreationIssue, type CreationValidationReport, ABILITIES } from "./model";
import { composeOptionalRuleContent } from "./optional-rules";

const standardArray = [8, 10, 12, 13, 14, 15];
const skills = new Set(["athletics", "acrobatics", "sleight-of-hand", "stealth", "arcana", "history", "investigation", "nature", "religion", "animal-handling", "insight", "medicine", "perception", "survival", "performance", "deception", "intimidation", "persuasion"]);
const wizardEquipmentOptions: Readonly<Record<string, ReadonlySet<string>>> = {
  "wizard.equipment.weapon": new Set(["quarterstaff", "dagger"]),
  "wizard.equipment.focus": new Set(["component-pouch", "arcane-focus-rod", "arcane-focus-staff", "arcane-focus-crystal", "arcane-focus-orb", "arcane-focus-wand"]),
  "wizard.equipment.pack": new Set(["scholar-pack", "explorer-pack"]),
};
const abilityIds = new Set(ABILITIES);

const issue = (code: CreationIssue["code"], field: string, message: string, sourceRefs?: CreationIssue["sourceRefs"]): CreationIssue => ({ code, field, message, ...(sourceRefs?.length ? { sourceRefs } : {}) });
const refKey = (ref: DefinitionRef): string => `${String(ref.rulesetId)}:${String(ref.entityId)}`;
const local = (ref: DefinitionRef, pack: RulePack): boolean => ref.rulesetId === pack.manifest.id;

function selectedFor(choice: ChoiceDefinition, selections: readonly ChoiceSelection[]): ChoiceSelection | undefined {
  return selections.find((selection) => selection.choiceId === choice.id);
}

function validateChoice(
  choice: ChoiceDefinition,
  selection: ChoiceSelection | undefined,
  pack: RulePack,
  bundles: CreationCatalog["equipmentBundles"],
  field: string,
  classId?: string,
  classLevel?: number,
  max = choice.count.max,
  /** Magias que a subclasse acrescenta à lista da classe (lista expandida do patrono). */
  extraSpellIds: ReadonlySet<string> = new Set(),
): CreationIssue[] {
  // Escolhas são opcionais na criação: só o excesso e opções inválidas bloqueiam.
  if (!selection) return [];
  const issues: CreationIssue[] = [];
  if (selection.selectedIds.length > max) {
    issues.push(issue("invalid-choice", field, `Escolha "${choice.id}" aceita no máximo ${max} opções; recebeu ${selection.selectedIds.length}.`, choice.sourceRefs));
  }
  const seen = new Set<string>();
  for (const selected of selection.selectedIds) {
    if (!local(selected, pack)) { issues.push(issue("invalid-reference", field, `A opção "${selected.entityId}" aponta para outro ruleset.`)); continue; }
    const key = String(selected.entityId);
    const wizardAllowed = wizardEquipmentOptions[choice.id];
    if (wizardAllowed && !wizardAllowed.has(key)) {
      issues.push(issue("invalid-choice", field, `Equipamento "${key}" não pertence à escolha "${choice.id}".`, choice.sourceRefs));
      continue;
    }
    if (seen.has(key)) issues.push(issue("duplicate-choice", field, `A opção "${key}" foi escolhida mais de uma vez.`));
    seen.add(key);
    if (choice.optionSet.kind === "explicit" && !choice.optionSet.options.some((option) => refKey(option) === refKey(selected))) {
      issues.push(issue("invalid-choice", field, `A opção "${key}" não pertence à escolha "${choice.id}".`, choice.sourceRefs));
      continue;
    }
    if (choice.optionSet.kind !== "selector") continue;
    const selector = choice.optionSet.selector;
    if (selector.kind === "any-skill" && !skills.has(key)) issues.push(issue("invalid-choice", field, `"${key}" não é uma perícia válida.`));
    if (selector.kind === "any-entity-of-type" && selector.entityType === "equipment" && !pack.equipment.has(selected.entityId) && !(bundles ?? []).some((bundle) => bundle.id === selected.entityId)) {
      issues.push(issue("unresolved-source", field, `Equipamento/pacote "${key}" não está publicado no catálogo disponível.`));
    }
    if (selector.kind === "any-entity-of-type" && selector.entityType === "spell") {
      const spell = pack.spells.get(selected.entityId);
      if (!spell) issues.push(issue("unresolved-source", field, `Magia "${key}" não está coberta pelo catálogo parcial atual.`));
      else {
        if (selector.filterTag && !spell.tags.includes(selector.filterTag)) issues.push(issue("invalid-choice", field, `Magia "${key}" não satisfaz o filtro "${selector.filterTag}".`));
        const classSpellChoice = classId !== undefined && choice.id.startsWith(`${classId}.`) && (choice.kind === "cantrip" || choice.kind === "spell");
        const bonusList = bonusCantripListOf(choice.id);
        if (bonusList && !spell.classes.some((entry) => String(entry) === bonusList)) issues.push(issue("invalid-choice", field, `Magia "${key}" não está na lista de magias de ${bonusList === "druid" ? "druida" : bonusList}.`));
        if (bonusList && spell.level !== 0) issues.push(issue("invalid-choice", field, `Magia "${key}" não é um truque.`));
        if (classSpellChoice && !extraSpellIds.has(key) && !spell.classes.some((entry) => String(entry) === classId)) issues.push(issue("invalid-choice", field, `Magia "${key}" não está disponível para a classe "${classId}".`));
        if (classSpellChoice && choice.kind === "cantrip" && spell.level !== 0) issues.push(issue("invalid-choice", field, `A escolha de truques aceita somente magias de nível 0; "${key}" é nível ${spell.level}.`));
        if (classSpellChoice && choice.kind === "spell" && (spell.level === 0 || (classLevel !== undefined && spell.level > classLevel))) issues.push(issue("invalid-choice", field, `A magia "${key}" excede o nível de magia disponível para a classe (nível ${classLevel ?? 1}).`));
      }
    }
    if ((selector.kind === "any-language" || selector.kind === "any-tool-proficiency") && key.length === 0) issues.push(issue("invalid-choice", field, "A opção não pode ser vazia."));
  }
  return issues;
}

/** Atributos são opcionais; valores ausentes ou 0 são tratados como não preenchidos. */
function abilityIssues(generation: CharacterDraftPartial["abilityGeneration"]): CreationIssue[] {
  if (!generation) return [];
  const values = ABILITIES.map((ability) => generation.baseScores[ability]).filter((value) => value !== undefined && value !== 0);
  if (values.some((value) => !Number.isInteger(value))) return [issue("invalid-ability-scores", "abilityGeneration.baseScores", "Todos os atributos devem ser inteiros.")];
  if (generation.method === "standard-array") {
    const remaining = [...standardArray];
    for (const value of values) {
      const at = remaining.indexOf(value);
      if (at < 0) return [issue("invalid-ability-scores", "abilityGeneration.baseScores", "A matriz padrão usa cada valor de 15, 14, 13, 12, 10 e 8 uma única vez.")];
      remaining.splice(at, 1);
    }
  }
  if (generation.method === "rolled" && values.some((value) => value < 3 || value > 18)) return [issue("invalid-ability-scores", "abilityGeneration.baseScores", "Resultados de 4d6 descartando o menor devem estar entre 3 e 18.")];
  if (generation.method === "point-buy") {
    if (values.some((value) => value < 8 || value > 15)) return [issue("invalid-ability-scores", "abilityGeneration.baseScores", "Compra de pontos aceita valores entre 8 e 15 antes dos bônus raciais.")];
    const cost = values.reduce((sum, value) => sum + ([0, 1, 2, 3, 4, 5, 7, 9][value - 8] ?? Number.NaN), 0);
    if (cost > 27) return [issue("invalid-ability-scores", "abilityGeneration.pointBuyAllocation", `Compra de pontos excedida: custo ${cost}; máximo 27.`)];
  }
  if (generation.method === "manual" && values.some((value) => value < 1 || value > 30)) return [issue("invalid-ability-scores", "abilityGeneration.baseScores", "Atributos manuais devem estar entre 1 e 30.")];
  return [];
}

export function validateCharacterCreation(input: CreationCatalogInput, draft: CharacterDraft): CreationValidationReport {
  const catalog = asCreationCatalog(input);
  const { equipmentBundles } = catalog;
  const partial = draft.partial;
  const issues: CreationIssue[] = [];
  const composed = composeOptionalRuleContent(catalog.rulePack, partial.selectedSupplementIds ?? [], partial.optionalRuleSelections ?? []);
  const pack = composed.ok ? composed.value : catalog.rulePack;
  if (!composed.ok) issues.push(issue("invalid-choice", "field" in composed.error ? composed.error.field : "optionalRuleSelections", composed.error.message));
  for (const pending of draft.pendingValidations) issues.push(issue("unresolved-source", `${pending.step}.${pending.field}`, pending.message));
  if (draft.schemaVersion !== 1) issues.push(issue("invalid-reference", "schemaVersion", "Schema de draft incompatível."));
  if (draft.rulesetRef.id !== pack.manifest.id || draft.rulesetRef.version !== pack.manifest.version) issues.push(issue("invalid-reference", "rulesetRef", "O draft deve apontar para a versão exata do rule pack."));
  if (!partial.raceRef) issues.push(issue("required-choice", "raceRef", "Raça é obrigatória."));
  if (!partial.classes?.length) issues.push(issue("required-choice", "classes", "Uma classe inicial é obrigatória."));
  if (partial.classes && partial.classes.length !== 1) issues.push(issue("invalid-choice", "classes", "Criação inicial aceita exatamente uma classe."));
  issues.push(...abilityIssues(partial.abilityGeneration));

  const race = partial.raceRef && local(partial.raceRef, pack) ? pack.races.get(partial.raceRef.entityId) : undefined;
  if (partial.raceRef && !local(partial.raceRef, pack)) issues.push(issue("invalid-reference", "raceRef", "Raça aponta para outro ruleset."));
  if (partial.raceRef && !race) issues.push(issue("invalid-reference", "raceRef", `Raça "${partial.raceRef.entityId}" não foi encontrada.`));
  if (race) {
    if (partial.subraceRef) {
      if (!local(partial.subraceRef, pack) || !pack.subraces.has(partial.subraceRef.entityId)) issues.push(issue("invalid-reference", "subraceRef", "Sub-raça não encontrada neste ruleset."));
      else if (pack.subraces.get(partial.subraceRef.entityId)?.raceId !== race.id) issues.push(issue("invalid-choice", "subraceRef", "A sub-raça não pertence à raça escolhida."));
    }
    // A racial source with a chosen ability cannot be materialized without its
    // choice: otherwise syncSpellcasting silently omits that source entirely.
    for (const source of race.spellcastingSources ?? []) {
      if (!source.ability && source.abilityChoiceId) {
        const selection = (partial.choices ?? []).find((entry) => entry.choiceId === source.abilityChoiceId);
        if (!selection || selection.selectedIds.length === 0) {
          issues.push(issue("required-choice", `choices.${source.abilityChoiceId}`, `Escolha o atributo de conjuração exigido pela fonte racial (${source.abilityOptions?.join(", ") ?? "opções publicadas"}).`, source.sourceRefs));
        }
      }
    }
  }
  const classEntry = partial.classes?.[0];
  const classRef = (partial as CharacterDraftPartial & { readonly classRef?: DefinitionRef }).classRef;
  if (classRef && !local(classRef, pack)) issues.push(issue("invalid-reference", "classRef", "Classe aponta para outro ruleset."));
  const classDefinition: ClassDefinition | undefined = classEntry && pack.classes.get(classEntry.classId);
  if (classEntry && !classDefinition) issues.push(issue("invalid-reference", "classes[0].classId", `Classe "${classEntry.classId}" não foi encontrada.`));
  if (classEntry && (classEntry.level !== 1 || classEntry.choices.length)) issues.push(issue("invalid-choice", "classes[0]", "A criação inicial deve começar no nível 1 e guardar escolhas no campo choices do draft."));
  if (classDefinition) {
    if (classEntry?.subclassId) {
      const subclass = pack.subclasses.get(classEntry.subclassId);
      if (!subclass) issues.push(issue("invalid-reference", "classes[0].subclassId", "Subclasse não encontrada neste ruleset."));
      else if (subclass.classId !== classDefinition.id) issues.push(issue("invalid-choice", "classes[0].subclassId", "A subclasse não pertence à classe escolhida."));
    }
  }
  if (partial.backgroundRef && (!local(partial.backgroundRef, pack) || !pack.backgrounds.has(partial.backgroundRef.entityId))) issues.push(issue("invalid-reference", "backgroundRef", "Antecedente não encontrado neste ruleset."));
  const background = partial.backgroundRef && pack.backgrounds.get(partial.backgroundRef.entityId);
  const variantId = (partial as CharacterDraftPartial & { readonly backgroundVariantId?: string }).backgroundVariantId;
  if (background && variantId && !background.variants.some((variant) => variant.id === variantId)) issues.push(issue("invalid-choice", "backgroundVariantId", "Variante de antecedente não existe."));

  const choices: ChoiceDefinition[] = [];
  if (race) choices.push(...race.choices);
  if (partial.subraceRef) choices.push(...(pack.subraces.get(partial.subraceRef.entityId)?.choices ?? []));
  if (classDefinition) {
    choices.push(classDefinition.skillChoices, ...classDefinition.initialEquipmentChoices, ...(classDefinition.progression[0]?.choicesGranted ?? []));
    for (const featureRef of classDefinition.progression[0]?.featureRefs ?? []) choices.push(...(pack.features.get(featureRef.entityId)?.choices ?? []));
  }
  // Subclasse escolhida no 1º nível (Clérigo, Bruxo, Feiticeiro): as escolhas da característica do nível 1 valem na criação.
  const level1Subclass = classEntry?.subclassId ? pack.subclasses.get(classEntry.subclassId) : undefined;
  for (const grant of level1Subclass?.featureGrants.filter((entry) => entry.level <= 1) ?? []) choices.push(...(pack.features.get(grant.featureRef.entityId)?.choices ?? []));
  const bonusCantrip = level1BonusCantripChoice(level1Subclass);
  if (bonusCantrip) choices.push(bonusCantrip);
  if (background) choices.push(...background.toolChoices, ...background.languageChoices);
  if (background) for (const grant of background.equipment) if (!pack.equipment.has(grant.equipmentRef.entityId)) issues.push(issue("unresolved-source", "background.equipment", `Equipamento inicial "${grant.equipmentRef.entityId}" não está publicado no catálogo.`));
  const selections = partial.choices ?? [];
  const selectionIds = new Set<string>();
  for (const selection of selections) {
    if (selectionIds.has(selection.choiceId)) issues.push(issue("duplicate-choice", `choices.${selection.choiceId}`, `A escolha "${selection.choiceId}" foi registrada mais de uma vez.`));
    selectionIds.add(selection.choiceId);
  }
  const knownIds = new Set<string>();
  const choicesById = new Map(choices.map((choice) => [choice.id, choice]));
  for (const choice of choices) {
    knownIds.add(choice.id);
    issues.push(...validateChoice(choice, selectedFor(choice, selections), pack, equipmentBundles, `choices.${choice.id}`, classDefinition?.id ? String(classDefinition.id) : undefined, classEntry?.level, creationChoiceLimit(pack, partial, choice).max, expandedSpellIds(pack, classEntry?.subclassId ? String(classEntry.subclassId) : undefined, classEntry?.level ?? 1)));
  }
  for (const selection of selections) {
    if (choicesById.get(selection.choiceId)?.kind !== "feat") continue;
    for (const ref of selection.selectedIds) {
      const feat = pack.feats.get(ref.entityId);
      if (feat && !racePrerequisitesMet(feat.prerequisites, partial, pack)) issues.push(issue("invalid-choice", `choices.${selection.choiceId}`, `A raça escolhida não atende ao pré-requisito de ${feat.name}.`, feat.sourceRefs));
    }
  }
  for (const selection of selections) if (!knownIds.has(selection.choiceId)) issues.push(issue("invalid-choice", `choices.${selection.choiceId}`, `Escolha "${selection.choiceId}" não é concedida por raça, classe, sub-raça ou antecedente.`));

  const proficiencies = new Set<string>();
  const addProficiency = (value: string, field: string) => { if (proficiencies.has(value)) issues.push(issue("duplicate-choice", field, `Proficiência em ${pack.equipment.get(value.replace(/^proficiency\./, "") as EntityId)?.name ?? value} foi concedida mais de uma vez; escolha outra.`)); else proficiencies.add(value); };
  if (race) for (const proficiency of race.proficiencies) addProficiency(String(proficiency.entityId), "proficiencies");
  if (partial.subraceRef) for (const trait of pack.subraces.get(partial.subraceRef.entityId)?.traits ?? []) for (const modifier of trait.modifiers) if (modifier.operator === "grant-proficiency") addProficiency(modifier.id, "proficiencies");
  if (classDefinition) for (const proficiency of classDefinition.initialProficiencies) addProficiency(String(proficiency.entityId), "proficiencies");
  if (background) for (const skill of background.skillProficiencies) addProficiency(skill, "proficiencies");
  for (const selection of selections) {
    if (choicesById.get(selection.choiceId)?.kind === "expertise") continue;
    for (const selected of selection.selectedIds) if (skills.has(String(selected.entityId)) || String(selected.entityId).startsWith("proficiency.")) addProficiency(String(selected.entityId), `choices.${selection.choiceId}`);
  }
  return { valid: issues.length === 0, issues };
}
