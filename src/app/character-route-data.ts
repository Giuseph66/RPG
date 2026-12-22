/**
 * Dados resolvidos do rule pack para a rota da ficha. Os componentes de feature não
 * consultam o pack: recebem listas e totais prontos daqui.
 */
import type { Character } from "@domain/contracts/character";
import type { CharacterDerived } from "@domain/contracts/derived";
import type { RulePack } from "@domain/contracts/definitions/rulepack";
import type { DefinitionRef } from "@domain/contracts/ids";
import { INACTIVE_ITEM_TAG } from "@domain/campaign/items";
import { isCustomEquipmentId } from "@domain/contracts/definitions/equipment";
import type { InventoryCarrying, InventoryCatalogOption, InventoryItemView } from "@features/inventory";
import type { ActionAttackRoll, ActionRestInfo, ActionSpellRoll } from "@features/actions";
import { DAMAGE_LABELS } from "@features/character/sheet/mapping";
import { DICE_FACES, type Ability, type DiceFaces } from "@domain/contracts/primitives";
import type { SheetEquipmentInfo, SheetSpellOption, SheetTraitRow } from "@features/character/sheet";
import { ABILITY_LABELS, LANGUAGE_LABELS, PROFICIENCY_LABELS, SKILL_LABELS, formatRef } from "@features/character/creation/mapping";
import type { SpellInfo, SpellInfoLookup } from "@features/character/spell-info";
import { carryingCapacityGrams, encumbranceThresholdsGrams } from "@data/rules/encumbrance";
import { TASHA_ADDITIONAL_WIZARD_SPELL_IDS, TASHA_WIZARD_OPTIONAL_PACK_ID, TASHA_WIZARD_PUBLISHED_SPELL_IDS } from "@data/classes/tasha-wizard";
import { TASHA_WIZARD_PUBLISHED_SPELLS } from "@data/classes/tasha-wizard-spells";
import type { SpellDefinition } from "@domain/contracts/definitions/spell";
import { composeCharacterRuleContent } from "@domain/character/creation/optional-rules";
import { XANATHAR_SOURCE_ID } from "@data/rulepacks/manifest";
import { EXTRACTED_PHB_SPELLS } from "@data/spells/spells-book-catalog";
import { OPTION_GROUPS } from "@data/evolution/options";
import { SUBCLASS_CASTING } from "@domain/character/evolution/spell-tables";
import type { FeatureInfo, FeatureInfoLookup, RacialUnlock, SubclassInfo, SubclassInfoLookup } from "@features/character/evolution";

/** Itens concretos do catálogo (sem escolhas abstratas como "símbolo sagrado à escolha"). */
export function equipmentCatalog(pack: RulePack | undefined): readonly InventoryCatalogOption[] {
  if (!pack) return [];
  return [...pack.equipment.values()]
    .filter((definition) => !(definition.tags as readonly string[]).includes("background-grant") && !definition.name.includes("(à escolha)"))
    .map((definition) => ({
      equipmentRef: { rulesetId: pack.manifest.id, entityId: definition.id },
      name: definition.name,
      category: definition.category,
      unitWeightGrams: definition.weightKnown === false ? undefined : definition.weightGrams,
      unitValueCp: definition.valueKnown === false ? undefined : definition.valueCp,
      stackable: definition.stackable,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export function equipmentInfo(pack: RulePack | undefined, entityId: string): SheetEquipmentInfo | undefined {
  const definition = pack?.equipment.get(entityId as never);
  return definition ? { category: definition.category, weightGrams: Number(definition.weightGrams) } : undefined;
}

export function hasDruidLevelTwo(character: Character, pack?: RulePack): boolean {
  return character.classes.some((entry) => {
    if (entry.level < 2) return false;
    const id = String(entry.classId).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
    const name = pack?.classes.get(entry.classId)?.name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
    return id === "druid" || id.endsWith(".druid") || name === "druida" || name === "druid";
  });
}

/** Linhas do inventário com nome, peso e valor resolvidos; `summaryById` traz os bônus dos itens da campanha. */
export function inventoryViewsFor(character: Character, pack: RulePack | undefined, summaryById: ReadonlyMap<string, string>): readonly InventoryItemView[] {
  return character.inventory.map((item) => {
    const id = String(item.equipmentRef.entityId);
    const definition = pack?.equipment.get(item.equipmentRef.entityId);
    const bonusSummary = summaryById.get(id);
    return {
      item,
      name: definition?.name ?? item.customName ?? (isCustomEquipmentId(id) ? "Item da campanha indisponível" : id),
      ...(definition?.tags.includes(INACTIVE_ITEM_TAG) ? { inactive: true } : {}),
      category: definition?.category,
      unitWeightGrams: definition?.weightKnown === false ? undefined : definition?.weightGrams,
      unitValueCp: definition?.valueKnown === false ? undefined : definition?.valueCp,
      properties: definition?.properties,
      consumable: definition?.consumable,
      ...(definition?.description ? { description: definition.description } : {}),
      ...(definition?.modifiers?.length ? { canEquip: true } : {}),
      ...(bonusSummary ? { bonusSummary } : {}),
    };
  });
}

/** Peso total do inventário, capacidade do livro (7,5 kg × Força) e limiares da Sobrecarga. */
export function carryingFor(character: Character, derived: CharacterDerived | undefined, pack: RulePack | undefined): InventoryCarrying | undefined {
  const strength = derived?.abilityScores.find((entry) => entry.ability === "str")?.score.value;
  if (strength === undefined || !pack) return undefined;
  const unknownWeightCount = character.inventory.reduce((sum, item) => sum + (pack.equipment.get(item.equipmentRef.entityId)?.weightKnown === false ? item.quantity : 0), 0);
  const totalGrams = character.inventory.reduce((sum, item) => sum + Number(pack.equipment.get(item.equipmentRef.entityId)?.weightGrams ?? 0) * item.quantity, 0);
  return {
    totalGrams,
    ...(unknownWeightCount ? { unknownWeightCount } : {}),
    capacityGrams: carryingCapacityGrams(strength),
    ...encumbranceThresholdsGrams(strength),
    strengthScore: strength,
  };
}

const SCHOOL_BY_PT: ReadonlyArray<readonly [RegExp, string]> = [
  [/^a?bjura/, "abjuration"], [/^conjura/, "conjuration"], [/^adivinha/, "divination"], [/^encant/, "enchantment"],
  [/^evoca/, "evocation"], [/^ilus/, "illusion"], [/^necro/, "necromancy"], [/^transmuta/, "transmutation"],
];

function schoolKey(schoolPtBr: string): string {
  const normalized = schoolPtBr.trim().toLowerCase();
  return SCHOOL_BY_PT.find(([pattern]) => pattern.test(normalized))?.[1] ?? normalized;
}

/**
 * Magias da lista das classes conjuradoras do personagem, até o maior círculo de espaço
 * disponível. Usa o catálogo completo extraído do capítulo 11; o rule pack, quando cobre
 * a magia, fornece o mesmo id (as refs continuam resolvíveis pelo Rules Engine).
 */
export function spellOptionsFor(character: Character, basePack: RulePack | undefined): readonly SheetSpellOption[] {
  if (!basePack) return [];
  const composed = composeCharacterRuleContent(basePack, character);
  const pack = composed.ok ? composed.value : basePack;
  const bonusKnown = new Map<string, Set<string>>();
  const possessed = character.castingSources.flatMap((source) => [
    ...(source.knownSpellRefs ?? []),
    ...(source.preparedSpellRefs ?? []),
    ...(source.spellbookRefs ?? []),
  ]);
  const preparedSelections = character.preparedSelections ?? [];
  const possessedIds = new Set([
    ...possessed.map((ref) => String(ref.entityId)),
    ...preparedSelections.map((selection) => String(selection.spellRef.entityId)),
  ]);
  const classIds = new Set(character.castingSources.map((source) => String(source.grantingRef.entityId)));
  const hasWizardSource = character.castingSources.some((source) => String(source.grantingRef.entityId) === "wizard");
  const extractedById = new Map(EXTRACTED_PHB_SPELLS.map((spell) => [spell.id, spell]));
  const expanded = new Map<string, Set<string>>();
  const addExpanded = (id: string, owner: string) => expanded.set(id, new Set([...(expanded.get(id) ?? []), owner]));
  character.classes.forEach((entry) => {
    const subclass = entry.subclassId ? pack.subclasses.get(entry.subclassId) : undefined;
    const listOwner = SUBCLASS_CASTING[String(entry.subclassId)]?.spellListClassId ?? String(entry.classId);
    for (const grant of (subclass?.spellGrants ?? []).filter((candidate) => !candidate.alwaysPrepared && candidate.level <= entry.level)) {
      const id = String(grant.spellRef.entityId);
      addExpanded(id, listOwner);
      if (grant.knownWithoutCount) bonusKnown.set(id, new Set([...(bonusKnown.get(id) ?? []), String(entry.classId)]));
    }
  });
  // Cavaleiro Místico e Trapaceiro Arcano usam a lista de Mago, embora sua
  // concessão seja identificada pela subclasse em grantingRef.
  if (["eldritch-knight", "arcane-trickster"].some((id) => classIds.has(id))) classIds.add("wizard");
  const maxSlot = character.spellSlots.reduce((max, slot) => Math.max(max, slot.slotLevel), 0);
  // Magias Adicionais de Mago (Tasha p. 68): só com o pack ligado e só a allowlist; "wizard" é acrescentado a `classes` apenas nelas.
  // Opt-in vale por `selectedSupplementIds` (mesmo sem registro de opção automática) ou por seleção de opção do pack.
  const tashaWizard = hasWizardSource && ((character.selectedSupplementIds ?? []).some((id) => String(id) === TASHA_WIZARD_OPTIONAL_PACK_ID) || (character.optionalRuleSelections ?? []).some((selection) => String(selection.supplementId) === TASHA_WIZARD_OPTIONAL_PACK_ID));
  const tashaIds = new Set<string>(tashaWizard ? TASHA_ADDITIONAL_WIZARD_SPELL_IDS : []);
  const additionalRangerSpellIds = new Set(character.optionalRuleSelections?.filter((selection) => String(selection.optionId) === "ranger.optional-additional-spells").flatMap((selection) => (selection.selectedSpellRefs ?? []).map((ref) => String(ref.entityId))) ?? []);
  const base = EXTRACTED_PHB_SPELLS
    .filter((spell) => (spell.classes.some((classId) => classIds.has(classId)) || (classIds.has("ranger") && additionalRangerSpellIds.has(spell.id)) || tashaIds.has(spell.id) || expanded.has(spell.id) || expanded.has(String(pack.spells.get(spell.id as never)?.id ?? "")) || possessedIds.has(spell.id)) && (spell.level <= maxSlot || possessedIds.has(spell.id)))
    .map((spell) => {
      const structured = pack.spells.get(spell.id as never);
      const id = String(structured?.id ?? spell.id);
      const classes = [...spell.classes.map(String)];
      const expandedOwners = new Set([...(expanded.get(spell.id) ?? []), ...(expanded.get(id) ?? [])]);
      for (const owner of expandedOwners) if (!classes.includes(owner)) classes.push(owner);
      if (tashaIds.has(spell.id) && !classes.includes("wizard")) classes.push("wizard");
      if (additionalRangerSpellIds.has(id) && !classes.includes("ranger")) classes.push("ranger");
      return {
        ref: { rulesetId: pack.manifest.id, entityId: (structured?.id ?? spell.id) as never },
        name: structured?.name ?? spell.name,
        level: spell.level,
        school: structured?.school ?? schoolKey(spell.schoolPtBr),
        ritual: spell.ritual,
        concentration: structured?.concentration ?? /concentra/i.test(spell.duration),
        classes,
      };
    });
  const legacy = [...possessedIds]
    .filter((id) => !extractedById.has(id))
    .map((id) => {
      const definition = pack.spells.get(id as never);
      if (!definition) return undefined;
      return {
        ref: { rulesetId: pack.manifest.id, entityId: definition.id }, name: definition.name, level: definition.level,
        school: definition.school, ritual: definition.ritual, concentration: definition.concentration, classes: definition.classes.map(String),
      };
    }).filter((option): option is NonNullable<typeof option> => option !== undefined);
  // Sete magias publicadas pelo pack Tasha (fora de EXTRACTED_PHB_SPELLS): só com opt-in; sem duplicar ids já listados.
  const published: SheetSpellOption[] = [];
  if (tashaWizard) {
    const composed = composeCharacterRuleContent(pack, character);
    if (composed.ok) {
      const seen = new Set(base.map((option) => String(option.ref.entityId)));
      for (const id of TASHA_WIZARD_PUBLISHED_SPELL_IDS) {
        const definition = composed.value.spells.get(id as never);
        if (!definition || seen.has(id) || definition.level > maxSlot) continue;
        seen.add(id);
        published.push({ ref: { rulesetId: pack.manifest.id, entityId: definition.id }, name: definition.name, level: definition.level, school: definition.school, ritual: definition.ritual, concentration: definition.concentration, classes: definition.classes.map(String) });
      }
    }
  }
  if (classIds.has("ranger")) {
    for (const id of additionalRangerSpellIds) {
      const definition = pack.spells.get(id as never);
      if (!definition || definition.level > maxSlot || extractedById.has(id) || possessedIds.has(id)) continue;
      published.push({ ref: { rulesetId: pack.manifest.id, entityId: definition.id }, name: definition.name, level: definition.level, school: definition.school, ritual: definition.ritual, concentration: definition.concentration, classes: definition.classes.map(String) });
    }
  }
  const unique = new Map<string, SheetSpellOption>();
  for (const option of [...base, ...legacy, ...published]) unique.set(String(option.ref.entityId), option);
  for (const definition of pack.spells.values()) {
    const id = String(definition.id);
    if (unique.has(id) || !definition.sourceRefs.some((source) => source.sourceId === XANATHAR_SOURCE_ID)) continue;
    const classes = [...new Set([...definition.classes.map(String), ...(expanded.get(id) ?? [])])];
    if (!possessedIds.has(id) && (definition.level > maxSlot || !classes.some((classId) => classIds.has(classId)))) continue;
    unique.set(id, {
      ref: { rulesetId: pack.manifest.id, entityId: definition.id },
      name: definition.name, level: definition.level, school: definition.school,
      ritual: definition.ritual, concentration: definition.concentration, classes,
    });
  }
  return [...unique.values()].map((option) => {
    const owners = bonusKnown.get(String(option.ref.entityId));
    return owners ? { ...option, bonusKnownClassIds: [...owners] } : option;
  }).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, "pt-BR"));
}

/** Junta as linhas quebradas do PDF; parágrafo novo só após frase encerrada em linha curta. */
function reflow(text: string): string[] {
  const paragraphs: string[] = [];
  let current = "";
  for (const line of text.split("\n").map((entry) => entry.trim()).filter(Boolean)) {
    // Hífen no fim da linha é quebra de palavra composta do PDF ("corpo-a-" + "corpo").
    current = !current ? line : current.endsWith("-") ? `${current}${line}` : `${current} ${line}`;
    if (/[.!?:]$/.test(line) && line.length < 48) { paragraphs.push(current); current = ""; }
  }
  if (current) paragraphs.push(current);
  return paragraphs;
}

/** Evolução de truque fica no corpo do texto ("...quando você alcança o 5° nível"). */
function cantripScaling(paragraphs: readonly string[]): string | undefined {
  return paragraphs.flatMap((paragraph) => paragraph.split(/(?<=\.)\s+/)).find((sentence) => /\d+\s*[°º]\s*n[íi]vel/i.test(sentence) && /aument|alcan|dois|tr[êe]s|quatro/i.test(sentence));
}

const SCHOOL_LABEL_PT: Readonly<Record<string, string>> = {
  abjuration: "Abjuração", conjuration: "Conjuração", divination: "Adivinhação", enchantment: "Encantamento",
  evocation: "Evocação", illusion: "Ilusão", necromancy: "Necromancia", transmutation: "Transmutação",
};

/** SpellInfo dos complementos: campos estruturados, resumo narrativo e referência da fonte. */
function publishedSpellInfo(definition: SpellDefinition): SpellInfo {
  const range = definition.range.kind === "distance"
    ? definition.range.distanceCm === undefined ? "Distância não informada" : `${(definition.range.distanceCm / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} m`
    : definition.range.kind === "touch" ? "Toque" : definition.range.kind === "special" ? "Especial" : "Pessoal";
  const unit = (amount: number, one: string, many: string) => `${amount} ${amount === 1 ? one : many}`;
  const duration = definition.duration;
  const time = duration.kind === "instantaneous" ? "Instantânea"
    : duration.kind === "rounds" ? duration.amount === undefined ? "Duração não informada" : unit(duration.amount, "rodada", "rodadas")
    : duration.kind === "minutes" ? duration.amount === undefined ? "Duração não informada" : unit(duration.amount, "minuto", "minutos")
    : duration.kind === "hours" ? duration.amount === undefined ? "Duração não informada" : unit(duration.amount, "hora", "horas")
    : duration.kind === "until-dispelled" ? "Até ser dissipada" : "Especial";
  const timed = duration.kind === "instantaneous" ? time : definition.concentration ? `Concentração, até ${time}` : time;
  const parts = [definition.components.verbal ? "V" : "", definition.components.somatic ? "S" : "", definition.components.material ? `M (${definition.components.material.descriptionSummary})` : ""].filter(Boolean);
  const narrative = definition.effects.flatMap((effect) => "description" in effect ? [effect.description] : []);
  const higher = definition.higherLevels.kind === "custom" ? definition.higherLevels.description : undefined;
  const page = definition.sourceRefs[0]?.printedPage;
  const source = definition.sourceRefs[0]?.sourceId === XANATHAR_SOURCE_ID ? "Guia de Xanathar" : "Tasha — Caldeirão de Tudo";
  const castingTime = definition.castingTime;
  return {
    name: definition.name, level: definition.level, school: SCHOOL_LABEL_PT[definition.school] ?? definition.school,
    castingTime: castingTime.kind === "action" ? "1 ação" : castingTime.kind === "bonus-action" ? "1 ação bônus" : castingTime.kind === "reaction" ? "1 reação" : castingTime.kind === "minutes" ? unit(castingTime.amount ?? 1, "minuto", "minutos") : unit(castingTime.amount ?? 1, "hora", "horas"),
    range, components: parts.join(", "), duration: timed, ritual: definition.ritual, description: narrative,
    ...(higher ? { higherLevels: higher } : {}),
    source: `${source}${page ? `, p. ${page}` : ""}`,
  };
}

const spellInfoByPack =new WeakMap<RulePack, SpellInfoLookup>();

/** Descrição do livro por id de magia (criação e ficha); registros estruturados são achados pelo nome. */
export function spellInfoFor(pack: RulePack | undefined): SpellInfoLookup {
  const memo = pack ? spellInfoByPack.get(pack) : undefined;
  if (memo) return memo;
  const cache = new Map<string, SpellInfo | undefined>();
  const lookup: SpellInfoLookup = (spellId) => {
    if (cache.has(spellId)) return cache.get(spellId);
    const name = pack?.spells.get(spellId as never)?.name;
    const book = EXTRACTED_PHB_SPELLS.find((spell) => spell.id === spellId) ?? (name ? EXTRACTED_PHB_SPELLS.find((spell) => spell.name.localeCompare(name, "pt-BR", { sensitivity: "base" }) === 0) : undefined);
    let info: SpellInfo | undefined;
    if (book) {
      const paragraphs = reflow(book.description);
      const scaling = book.level === 0 && !book.higherLevels ? cantripScaling(paragraphs) : undefined;
      // A evolução do truque sai do corpo do texto para não aparecer duas vezes.
      const description = scaling ? paragraphs.map((paragraph) => paragraph.replace(scaling, "").trim()).filter(Boolean) : paragraphs;
      const higherLevels = book.higherLevels ? reflow(book.higherLevels).join(" ").replace(/^Em N[íi]veis Superiores\.\s*/i, "") : scaling;
      info = {
        name: book.name, level: book.level, school: book.schoolPtBr, castingTime: book.castingTime, range: book.range,
        components: book.components, duration: book.duration, ritual: book.ritual, description,
        ...(higherLevels ? { higherLevels } : {}),
        source: `Livro do Jogador, p. ${book.source.printedPage}`,
      };
    }
    // As magias dos complementos possuem resumo estruturado e referência próprios.
    if (!info) {
      const definition = pack?.spells.get(spellId as never);
      const published = definition?.sourceRefs.some((source) => source.sourceId === XANATHAR_SOURCE_ID) ? definition : TASHA_WIZARD_PUBLISHED_SPELLS.find((entry) => String(entry.id) === spellId);
      if (published) info = publishedSpellInfo(published);
    }
    cache.set(spellId, info);
    return info;
  };
  if (pack) spellInfoByPack.set(pack, lookup);
  return lookup;
}

export function conditionOptionsFor(pack: RulePack | undefined): readonly { readonly ref: DefinitionRef; readonly name: string }[] {
  if (!pack) return [];
  return [...pack.conditions.values()]
    .map((condition) => ({ ref: { rulesetId: pack.manifest.id, entityId: condition.id }, name: condition.name }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

const DAMAGE_TYPE_WORDS = /de dano (\w+)/i;

function abilityModifier(derived: CharacterDerived, ability: Ability): number {
  return derived.abilityScores.find((entry) => entry.ability === ability)?.modifier.value ?? 0;
}

function asFaces(value: number): DiceFaces | undefined {
  return (DICE_FACES as readonly number[]).includes(value) ? value as DiceFaces : undefined;
}

/** Armas equipadas com bônus e dano derivados pela ficha, mais o ataque desarmado. */
export function attackRollsFor(character: Character, derived: CharacterDerived | undefined, pack: RulePack | undefined): readonly ActionAttackRoll[] {
  if (!derived) return [];
  const weapons = derived.attacks.map((attack, index) => {
    const part = attack.damageParts[0];
    const name = pack?.equipment.get(attack.sourceRef.entityId)?.name ?? String(attack.sourceRef.entityId);
    return {
      id: `weapon:${index}:${String(attack.sourceRef.entityId)}`,
      name,
      attackBonus: attack.attackModifier.value,
      ...(part ? { damage: { quantity: part.expression.quantity, faces: part.expression.faces, modifier: part.modifierBonus.value, typeLabel: DAMAGE_LABELS[part.damageType] } } : {}),
    };
  });
  // Livro do Jogador, cap. 9: ataque desarmado usa FOR + proficiência e causa 1 + FOR de dano.
  const strength = abilityModifier(derived, "str");
  const unarmed = { id: "unarmed", name: "Ataque desarmado", attackBonus: strength + derived.proficiencyBonus.value, fixedDamage: `${Math.max(1, 1 + strength)} de dano contundente` };
  return character ? [...weapons, unarmed] : weapons;
}

/** Nomes das armas carregadas mas não equipadas (para sugerir equipar na ficha). */
export function unequippedWeaponsFor(character: Character, pack: RulePack | undefined): readonly string[] {
  if (!pack) return [];
  return character.inventory
    .filter((item) => item.equippedState !== "equipped" && pack.equipment.get(item.equipmentRef.entityId)?.category === "weapon")
    .map((item) => item.customName || pack.equipment.get(item.equipmentRef.entityId)?.name || String(item.equipmentRef.entityId));
}

/**
 * Magias conhecidas/preparadas com o que dá para rolar, lido do texto do livro (cap. 11):
 * ataque mágico, teste de resistência (CD e atributo) e o primeiro dado de dano ou cura.
 * Truques escalam nos níveis 5, 11 e 17; "+ seu modificador de habilidade de conjuração"
 * soma o atributo da fonte.
 */
export function spellRollsFor(character: Character, derived: CharacterDerived | undefined, pack: RulePack | undefined): readonly ActionSpellRoll[] {
  if (!derived) return [];
  const totalLevel = character.classes.reduce((sum, entry) => sum + entry.level, 0);
  const cantripTier = 1 + Number(totalLevel >= 5) + Number(totalLevel >= 11) + Number(totalLevel >= 17);
  const rolls: ActionSpellRoll[] = [];
  const seen = new Set<string>();
  for (const source of character.castingSources) {
    const casting = derived.spellcastingSources.find((entry) => entry.castingSourceId === source.id);
    const abilityMod = abilityModifier(derived, source.ability);
    for (const ref of [...source.knownSpellRefs, ...source.preparedSpellRefs, ...source.spellbookRefs]) {
      const id = String(ref.entityId);
      if (seen.has(id)) continue;
      seen.add(id);
      const book = EXTRACTED_PHB_SPELLS.find((spell) => spell.id === id);
      const name = pack?.spells.get(ref.entityId)?.name ?? book?.name ?? id;
      const level = book?.level ?? pack?.spells.get(ref.entityId)?.level ?? 0;
      const text = (book?.description ?? "").replace(/\s+/g, " ");
      const attackBonus = casting?.spellAttackModifier.value ?? abilityMod + derived.proficiencyBonus.value;
      const roll: { -readonly [K in keyof ActionSpellRoll]: ActionSpellRoll[K] } = { id, name, level };

      const weaponDie = text.match(/dado de dano da arma se torna um d(\d+)/i);
      if (weaponDie) {
        // Bordão Místico e afins: a arma usa o atributo de conjuração no ataque e no dano.
        const faces = asFaces(Number(weaponDie[1]));
        roll.attackBonus = attackBonus;
        if (faces) roll.effect = { kind: "damage", quantity: 1, faces, modifier: abilityMod, typeLabel: "contundente" };
        rolls.push(roll);
        continue;
      }
      if (/ataque [^.]{0,40}com magia/i.test(text)) roll.attackBonus = attackBonus;
      const save = text.match(/teste de resist[êe]ncia de (\p{L}+)/iu);
      if (save) {
        roll.saveAbility = save[1];
        roll.saveDc = casting?.spellSaveDc.value ?? 8 + derived.proficiencyBonus.value + abilityMod;
      }
      const sentence = text.split(/(?<=\.)\s/).find((part) => /\d+d\d+/.test(part));
      const dice = sentence?.match(/(\d+)d(\d+)(?:\s*\+\s*(\d+))?/);
      const faces = dice ? asFaces(Number(dice[2])) : undefined;
      if (dice && faces && sentence) {
        const healing = /recupera|pontos de vida/i.test(sentence) && !/de dano/i.test(sentence);
        const flat = dice[3] ? Number(dice[3]) : 0;
        const withAbility = /modificador de habilidade de conjura/i.test(sentence) ? abilityMod : 0;
        const scales = level === 0 && /aumenta em \d+d\d+ quando voc[êe] alcan[çc]a o 5/i.test(text);
        roll.effect = {
          kind: healing ? "healing" : "damage",
          quantity: Number(dice[1]) * (scales ? cantripTier : 1),
          faces,
          modifier: flat + withAbility,
          ...(healing ? {} : { typeLabel: sentence.match(DAMAGE_TYPE_WORDS)?.[1] }),
        };
      }
      rolls.push(roll);
    }
  }
  return rolls.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, "pt-BR"));
}

/**
 * O que cada descanso devolve (cap. 8, p.188): Dados de Vida por classe, recursos gastos com
 * gatilho de descanso curto/longo, espaços de magia e exaustão.
 */
export function restInfoFor(character: Character, derived: CharacterDerived | undefined, pack: RulePack | undefined): ActionRestInfo | undefined {
  if (!derived || !pack) return undefined;
  const hitDice = character.classes.map((entry) => {
    const spent = character.hitDiceSpent.find((candidate) => candidate.classId === entry.classId);
    const faces = spent?.hitDie ?? pack.classes.get(entry.classId)?.hitDie;
    return faces ? { classId: String(entry.classId), className: pack.classes.get(entry.classId)?.name ?? String(entry.classId), faces, available: Math.max(0, entry.level - (spent?.spent ?? 0)), total: entry.level } : undefined;
  }).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  const totalLevel = character.classes.reduce((sum, entry) => sum + entry.level, 0);
  const spentHitDice = character.hitDiceSpent.reduce((sum, entry) => sum + entry.spent, 0);
  const recovers = (trigger: "short-rest" | "long-rest") => character.resources.flatMap((resource) => {
    const definition = pack.resources.get(resource.definitionRef.entityId);
    if (!definition || resource.spent <= 0 || !definition.recoveryTriggers.some((candidate) => candidate.kind === trigger || (trigger === "long-rest" && candidate.kind === "short-rest"))) return [];
    return [`${definition.name} (${resource.spent} ${resource.spent === 1 ? "uso" : "usos"})`];
  });
  return {
    hitDice,
    constitutionModifier: abilityModifier(derived, "con"),
    maxHitPoints: derived.hitPointsMax.value,
    longRestHitDice: Math.min(spentHitDice, Math.floor(totalLevel / 2)),
    shortRecovers: recovers("short-rest"),
    longRecovers: recovers("long-rest"),
    spentSpellSlots: character.spellSlots.reduce((sum, slot) => sum + slot.spent, 0),
    spentPactSlots: character.spellSlots.filter((slot) => slot.kind === "pact").reduce((sum, slot) => sum + slot.spent, 0),
    exhaustion: character.conditions.filter((condition) => condition.definitionRef.entityId === "exhaustion").reduce((max, condition) => Math.max(max, condition.severity ?? 0), 0),
  };
}

/** Deslocamento de caminhada derivado (já com condições e armadura), em centímetros. */
export function walkSpeedFor(derived: CharacterDerived | undefined): number | undefined {
  return derived?.speedsCm.find((entry) => entry.kind === "walk")?.value.value;
}


const CLASS_SLUG: Readonly<Record<string, string>> = { barbarian: "barbaro", bard: "bardo", warlock: "bruxo", cleric: "clerigo", druid: "druida", sorcerer: "feiticeiro", fighter: "guerreiro", rogue: "ladino", wizard: "mago", monk: "monge", paladin: "paladino", ranger: "patrulheiro" };
const slug = (name: string): string => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export interface FeatureTextBlock { readonly id: string; readonly text: string; readonly printedPages: readonly number[] }

/** Textos do livro para as características e opções de evolução; `blocks` vem de `PHB_FEATURE_DESCRIPTIONS.featureBlocks`. */
export function featureInfoFor(pack: RulePack | undefined, blocks: readonly FeatureTextBlock[]): FeatureInfoLookup {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const optionKeys = new Map<string, string | undefined>(OPTION_GROUPS.flatMap((group) => group.options.map((option) => [`${group.id}.${option.id}`, option.descKey] as const)));
  return (featureId) => {
    const feature = pack?.features.get(featureId as never);
    if (!feature) return undefined;
    const keys = optionKeys.has(featureId)
      ? [optionKeys.get(featureId)].filter((key): key is string => Boolean(key))
      : featureId.includes("-feature-level-")
        ? feature.name.split(" / ").map((name) => `${featureId.split("-feature-level-")[0]}.${slug(name)}`)
        : [`${CLASS_SLUG[featureId.split(".")[0]] ?? featureId.split(".")[0]}.${slug(feature.name)}`];
    const found = keys.map((key) => byId.get(key)).filter((block): block is FeatureTextBlock => Boolean(block));
    if (found.length === 0) {
      const source = feature.sourceRefs.find((entry) => entry.sourceId === XANATHAR_SOURCE_ID);
      if (!source) return undefined;
      const paragraphs = feature.effects.flatMap((effect) => effect.kind === "narrative" ? [effect.description] : []);
      return { name: feature.name, paragraphs, source: `Guia de Xanathar, p. ${source.printedPage}` };
    }
    const paragraphs = found.flatMap((block) => reflow(block.text.split("\n").slice(1).join("\n")));
    const page = found[0].printedPages[0];
    const info: FeatureInfo = { name: feature.name, paragraphs: paragraphs.filter((paragraph) => !/^\d+$/.test(paragraph)), ...(page ? { source: `Livro do Jogador, p. ${page}` } : {}) };
    return info;
  };
}

const TRAIT_CHOICE_LABELS: Readonly<Record<string, string>> = {
  "ability-score-increase": "Aumento de atributo", "skill-proficiency": "Perícia", "tool-proficiency": "Ferramenta", language: "Idioma", cantrip: "Truque", spell: "Magia",
};

/**
 * Linhas do painel "Raça e talentos" da ficha: a raça, os traços fixos, o que o jogador escolheu nela
 * (atributos, perícia, idioma…) e os talentos. Sem isto a ficha não mostrava em lugar nenhum o que o
 * Humano variante escolheu.
 */
export function traitRowsFor(pack: RulePack | undefined, character: Character): readonly SheetTraitRow[] {
  if (!pack) return [];
  // Raças de suplemento (Humano variante, Fada) ficam fora do pack base.
  const optional = [...(pack.optionalRulePacks?.values() ?? [])];
  const race = pack.races.get(character.raceRef.entityId) ?? optional.flatMap((supplement) => supplement.races ?? []).find((entry) => entry.id === character.raceRef.entityId);
  if (!race) return [];
  const subraceId = character.subraceRef?.entityId;
  const subrace = subraceId ? pack.subraces.get(subraceId) ?? optional.flatMap((supplement) => supplement.subraces ?? []).find((entry) => entry.id === subraceId) : undefined;
  const labelOf = (id: string): string => (SKILL_LABELS as Record<string, string>)[id] ?? (ABILITY_LABELS as Record<string, string>)[id] ?? LANGUAGE_LABELS[id] ?? PROFICIENCY_LABELS[id]
    ?? pack.spells.get(id as never)?.name ?? pack.features.get(id as never)?.name ?? formatRef(id);
  const rows: SheetTraitRow[] = [{ label: "Raça", value: subrace ? `${race.name} · ${subrace.name}` : race.name, rule: { category: "race", title: race.name, entityId: String(race.id) }, race: true }];
  const traits = [...race.traits, ...(subrace?.traits ?? [])].map((trait) => trait.name);
  if (traits.length) rows.push({ label: "Traços", value: traits.join(" · "), race: true });
  const selections = [...character.choices, ...character.classes.flatMap((entry) => entry.choices)];
  const selected = new Map(selections.map((selection) => [selection.choiceId, selection]));
  for (const choice of [...race.choices, ...(subrace?.choices ?? [])]) {
    const label = TRAIT_CHOICE_LABELS[choice.kind];
    const ids = selected.get(choice.id)?.selectedIds ?? [];
    if (!label || ids.length === 0) continue;
    rows.push({ label, value: ids.map((ref) => choice.kind === "ability-score-increase" ? `${labelOf(String(ref.entityId))} +1` : labelOf(String(ref.entityId))).join(", "), race: true });
  }
  // Talentos de qualquer origem (raça ou aumento de atributo trocado por talento), na mesma regra que a derivação usa.
  const seen = new Set<string>();
  for (const selection of selections) for (const ref of selection.selectedIds) {
    const feat = pack.feats.get(ref.entityId);
    if (!feat || seen.has(String(feat.id))) continue;
    seen.add(String(feat.id));
    rows.push({ label: "Talento", value: feat.name, rule: { category: "feat", title: feat.name, entityId: String(feat.id) } });
  }
  return rows;
}

/** Características raciais que dependem do nível total (magias do Drow e do Tiefling, sopro do Draconato). */
export function racialTraitsFor(pack: RulePack | undefined, character: Character): readonly RacialUnlock[] {
  if (!pack) return [];
  const race = pack.races.get(character.raceRef.entityId);
  const subrace = character.subraceRef ? pack.subraces.get(character.subraceRef.entityId) : undefined;
  const traits = [...(race?.traits ?? []), ...(subrace?.traits ?? [])];
  return traits.flatMap((trait) => trait.modifiers.flatMap((modifier) => {
    if (modifier.predicate.kind !== "min-total-level" || modifier.predicate.level <= 1) return [];
    const description = modifier.target.kind === "custom" ? modifier.target.description : trait.description;
    return [{ name: trait.name, description, level: modifier.predicate.level }];
  }));
}

export interface ClassTextSection { readonly className: string; readonly text: string }

/** Parágrafos que o livro escreve logo após o título da subclasse, até o próximo título em caixa alta. */
function introAfterHeading(text: string, subclassName: string): readonly string[] {
  const target = subclassName.toUpperCase();
  const lines = text.split("\n").map((line) => line.trim());
  const start = lines.findIndex((line) => line === target || (line.length >= 10 && target.startsWith(line) && line === line.toUpperCase()));
  if (start < 0) return [];
  const body: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const heading = line.length > 3 && line === line.toUpperCase() && /[A-ZÀ-Ú]{3}/.test(line) && !/\d/.test(line) && line.length < 60;
    if (heading) break;
    if (!/^\d+$/.test(line)) body.push(line);
  }
  return reflow(body.join("\n"));
}

/** Introdução e características por nível de cada subclasse, para decidir antes de escolher. */
const SMALL_WORDS = new Set(["da", "de", "do", "das", "dos", "e", "a", "o", "em", "com", "para", "no", "na"]);
/** "Caminho Da Floresta" vira "Caminho da Floresta": preposições em minúscula, exceto no início. */
function titleCase(name: string): string {
  return name.split(" ").map((word, index) => (index > 0 && SMALL_WORDS.has(word.toLowerCase()) ? word.toLowerCase() : word)).join(" ");
}

export interface SubclassTextBlock { readonly id: string; readonly name: string; readonly text: string }

export function subclassInfoFor(pack: RulePack | undefined, sections: readonly ClassTextSection[], blocks: readonly SubclassTextBlock[]): SubclassInfoLookup {
  const cache = new Map<string, SubclassInfo | undefined>();
  return (subclassId) => {
    if (cache.has(subclassId)) return cache.get(subclassId);
    const subclass = pack?.subclasses.get(subclassId as never);
    let info: SubclassInfo | undefined;
    if (subclass && pack) {
      const className = pack.classes.get(subclass.classId)?.name;
      const section = sections.find((entry) => entry.className === className);
      // O nível de cada característica está no texto ("A partir do 6° nível…"); entram só os blocos com nível.
      const features = blocks.filter((block) => block.id.startsWith(`${subclassId}.`)).flatMap((block) => {
        const opening = block.text.split("\n").slice(1, 5);
        // Tabelas de magias por nível ("Nível de Druida / Magias") não são características.
        if (/^N[íi]vel d/i.test(opening[0] ?? "")) return [];
        const level = /(\d+)\s*[°º]/.exec(opening.join(" "))?.[1];
        if (!level) return [];
        const paragraphs = reflow(block.text.split("\n").slice(1).join("\n")).filter((paragraph) => !/^\d+$/.test(paragraph));
        return [{ level: Number(level), name: titleCase(block.name), paragraphs }];
      }).sort((a, b) => a.level - b.level);
      const intro = section ? introAfterHeading(section.text, subclass.name) : [];
      if (subclass.sourceRefs.some((source) => source.sourceId === XANATHAR_SOURCE_ID)) {
        const granted = subclass.featureGrants.flatMap((grant) => {
          const feature = pack.features.get(grant.featureRef.entityId);
          if (!feature) return [];
          const paragraphs = feature.effects.flatMap((effect) => effect.kind === "narrative" ? [effect.description] : []);
          return [{ level: grant.level, name: feature.name, paragraphs }];
        });
        info = { name: subclass.name, intro, features: granted };
      } else if (intro.length > 0 || features.length > 0) info = { name: subclass.name, intro, features };
    }
    cache.set(subclassId, info);
    return info;
  };
}
