/** Adapter para os 330 Markdown de monstros do repositório Your5e. */
import { DAMAGE_TYPES, SKILLS, abilityKey, challenge, compact, conditionList, creatureType, damageList, ftToCm, isObject, parseDice, parseSensesText, parseSpeedText, size, slug, str, trait } from "./common.mjs";

function cleanInline(value) {
  return String(value ?? "")
    .replace(/!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, "$1")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, label) => label ?? target)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`]/g, "")
    .replace(/\\([\\[\]().])/g, "$1")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function sections(markdown) {
  const result = {};
  const matches = [...String(markdown).matchAll(/^##\s+(.+)$/gm)];
  for (const [index, match] of matches.entries()) {
    const start = match.index + match[0].length;
    const end = matches[index + 1]?.index ?? markdown.length;
    result[cleanInline(match[1])] = markdown.slice(start, end).trim();
  }
  return result;
}

function lineValue(markdown, label) {
  const match = String(markdown).match(new RegExp(`^-\\s*\\*\\*${label}\\*\\*\\s+(.+)$`, "mi"));
  return match ? cleanInline(match[1]) : undefined;
}

function parseStats(markdown) {
  const lines = String(markdown).split(/\r?\n/).filter((line) => line.includes("|") && !/^\s*\|[-| :]+\|\s*$/.test(line));
  const header = lines.find((line) => /\bStr\./.test(line));
  const score = lines.find((line) => /\*\*Score\*\*/i.test(line));
  const saves = lines.find((line) => /\*\*Saving Throw\*\*/i.test(line));
  if (!header || !score) return { abilityScores: {}, savingThrows: {} };
  const cells = (line) => line.split("|").slice(1, -1).map((cell) => cleanInline(cell));
  const abilities = cells(header).map((cell) => abilityKey(cell.replace(/\.$/, "").toLowerCase()));
  const values = cells(score).map((cell) => Number(cell));
  const abilityScores = {};
  for (const [index, key] of abilities.entries()) if (key && Number.isFinite(values[index])) abilityScores[key] = values[index];
  const savingThrows = {};
  if (saves) for (const [index, key] of abilities.entries()) {
    const value = Number(cells(saves)[index]);
    if (key && Number.isFinite(value)) savingThrows[key] = value;
  }
  return { abilityScores, savingThrows };
}

function parseSkills(value) {
  const skills = {};
  for (const part of String(value ?? "").split(",")) {
    const match = part.trim().match(/^(.+?)\s+([+-]\d+)$/);
    if (!match) continue;
    const key = match[1].trim().toLowerCase().replaceAll(" ", "-");
    if (SKILLS.has(key)) skills[key] = Number(match[2]);
  }
  return skills;
}

function parseDamageAndConditions(label, value, sourceText) {
  const parts = String(value ?? "").split(";").map(cleanInline).filter(Boolean);
  const damage = damageList(parts[0]);
  const damageKey = { Vulnerabilities: "damageVulnerabilities", Resistances: "damageResistances", Immunities: "damageImmunities" }[label];
  if (damage.rest?.length) sourceText[`${label.toLowerCase()}Text`] = damage.rest.join(", ");
  const result = { ...(damage.typed?.length ? { [damageKey]: damage.typed } : {}) };
  if (label === "Immunities" && parts.slice(1).length) result.conditionImmunities = conditionList(parts.slice(1).join(","));
  return result;
}

function entries(section) {
  const starts = [...String(section ?? "").matchAll(/(?:^|\n)\s*_\*\*(.+?)\.\*\*_\s*/g)];
  return starts.map((match, index) => {
    const start = match.index + match[0].length;
    const end = starts[index + 1]?.index ?? String(section).length;
    return { name: cleanInline(match[1]), description: cleanInline(String(section).slice(start, end).replace(/\n>\s*\[!image\][\s\S]*$/i, "")) };
  }).filter((entry) => entry.description);
}

function action(entry, index, prefix) {
  const description = entry.description;
  const hit = description.match(/(?:attack roll|to hit)\s*:?\s*([+-]\d+)/i);
  const reach = description.match(/reach\s+(\d+)\s*ft/i);
  const range = description.match(/range\s+(\d+)(?:\/\d+)?\s*ft/i);
  const damage = [];
  for (const match of description.matchAll(/\(([^)]*\d+\s*d\s*\d+[^)]*)\)\s+([a-z]+)\s+damage/gi)) {
    const damageType = match[2].toLowerCase(), parsed = parseDice(match[1]);
    if (DAMAGE_TYPES.has(damageType) && parsed.formula) damage.push(compact({ formula: parsed.formula, flatBonus: parsed.flatBonus, damageType }));
  }
  const recharge = entry.name.match(/\((Recharge[^)]*)\)/i)?.[1];
  const usage = entry.name.match(/\((\d+\/Day[^)]*)\)/i)?.[1];
  return compact({
    ...trait({ name: entry.name, desc: description }, index, prefix),
    attackBonus: hit ? Number(hit[1]) : undefined,
    reachCm: reach ? ftToCm(Number(reach[1])) : undefined,
    rangeCm: range ? ftToCm(Number(range[1])) : undefined,
    damage,
    recharge,
    usage,
    ...(!hit ? { requiresManualResolution: true } : {}),
  });
}

function spellcasting(entry) {
  const description = entry.description;
  const ability = description.match(/using\s+(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+as the spellcasting ability/i)?.[1];
  const spells = [...description.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)].map((match) => cleanInline(match[1]));
  return compact({
    description,
    ...(abilityKey(ability?.toLowerCase()) ? { ability: abilityKey(ability.toLowerCase()) } : {}),
    saveDc: Number(description.match(/spell save DC\s+(\d+)/i)?.[1]) || undefined,
    attackBonus: Number(description.match(/([+-]\d+)\s+to hit with spell attacks/i)?.[1]) || undefined,
    ...(spells.length ? { spells: [...new Set(spells)] } : {}),
  });
}

function imageInfo(markdown, context, sourceText, unmapped) {
  const match = String(markdown).match(/\[!image\]\s*\[([^\]]+)\]\(([^)]+)\)(?:\s+_by\s+([^_]+)_)?/i);
  if (!match) return undefined;
  const [, name, relative, attribution] = match;
  sourceText.imagePath = relative;
  if (attribution) sourceText.imageAttribution = attribution.trim();
  if (!context.imageBaseUrl) { unmapped.push("image:local-relative"); return undefined; }
  try { return { url: new URL(relative, context.imageBaseUrl).href, ...(attribution ? { attribution: attribution.trim() } : {}) }; } catch { unmapped.push("image:invalid-url"); return undefined; }
}

export function adaptYour5eMarkdown(markdown, context = {}) {
  const text = String(markdown ?? "");
  const unmapped = [], sourceText = {};
  const name = text.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const subtitleRaw = text.match(/^_(.+)_$/m)?.[1]?.trim();
  if (subtitleRaw) sourceText.subtitle = subtitleRaw;
  const subtitle = subtitleRaw ? cleanInline(subtitleRaw) : "";
  const sizeMatch = subtitle.match(/^(Tiny|Small|Medium|Large|Huge|Gargantuan)(?:\s+or\s+(Tiny|Small|Medium|Large|Huge|Gargantuan))?\s+(.+?)(?:,\s*(.+))?$/i);
  const sizeValue = size(sizeMatch?.[1]);
  if (sizeMatch?.[2]) { sourceText.sizeOriginal = sizeMatch[0]; unmapped.push("size:multiple"); }
  const typeText = sizeMatch?.[3]?.replace(/\s*\(.*/, "").trim();
  const isSwarm = /\bswarm of\b/i.test(typeText ?? "");
  const swarmType = typeText?.match(/\b(beasts?|undead|aberrations?|celestials?|constructs?|dragons?|elementals?|fey|fiends?|giants?|humanoids?|monstrosities?|oozes?|plants?)\b/i)?.[1];
  const typeValue = creatureType(typeText) ?? creatureType(swarmType) ?? (isSwarm ? "beast" : undefined);
  if (isSwarm) sourceText.typeOriginal = typeText;
  if (!name) return { sourceEntryId: context.sourceEntryId ?? undefined, name: undefined, statBlock: {}, source: compact({ sourceId: context.sourceId, sourceName: context.sourceName ?? "Your5e Monsters" }), sourceText, unmapped: ["missing:name"] };
  const acRaw = lineValue(text, "AC"), ac = Number(acRaw?.match(/\d+/)?.[0]);
  const hpRaw = lineValue(text, "HP"), hpMatch = hpRaw?.match(/(\d+)(?:\s*\(([^)]+)\))?/);
  const speedRaw = lineValue(text, "Speed");
  const stats = parseStats(text);
  const sourceRefs = {};
  const damage = {};
  for (const label of ["Vulnerabilities", "Resistances", "Immunities"]) {
    const value = lineValue(text, label);
    Object.assign(damage, parseDamageAndConditions(label, value, sourceText));
  }
  const sensesRaw = lineValue(text, "Senses"), sensesResult = parseSensesText(sensesRaw ? cleanInline(sensesRaw) : "");
  const languagesRaw = lineValue(text, "Languages");
  const crRaw = lineValue(text, "CR"), cr = crRaw?.match(/^(\d+(?:\/\d+)?)/)?.[1];
  const xp = crRaw?.match(/XP\s+([\d,]+)/i)?.[1];
  const pb = crRaw?.match(/PB\s+([+-]?\d+)/i)?.[1];
  const initiative = lineValue(text, "Initiative");
  if (initiative) sourceText.initiative = initiative;
  const gear = lineValue(text, "Gear");
  if (gear) sourceText.gear = gear;
  if (sizeMatch?.[3]?.match(/\(([^)]+)\)/)) sourceText.creatureSubtype = sizeMatch[3].match(/\(([^)]+)\)/)[1];
  const sectionMap = sections(text);
  const traitEntries = entries(sectionMap.Traits);
  const actionEntries = entries(sectionMap.Actions);
  const bonusEntries = entries(sectionMap["Bonus Actions"]);
  const reactionEntries = entries(sectionMap.Reactions);
  const legendarySection = sectionMap["Legendary Actions"];
  const legendaryEntries = entries(legendarySection);
  const legendaryHeader = cleanInline(legendarySection?.match(/^\s*_([^\n]+)_/m)?.[1]);
  const legendaryPerTurn = Number(legendaryHeader?.match(/Uses:\s*(\d+)/i)?.[1]) || undefined;
  const spellEntry = [...actionEntries, ...traitEntries].find((entry) => entry.name.toLowerCase() === "spellcasting");
  const image = imageInfo(text, context, sourceText, unmapped);
  const statBlock = compact({
    name,
    creatureType: typeValue,
    size: sizeValue,
    alignment: sizeMatch?.[4],
    ...(isSwarm ? { isSwarm: true } : {}),
    armorClass: Number.isFinite(ac) ? ac : undefined,
    hitPoints: hpMatch ? compact({ average: Number(hpMatch[1]), hitDice: hpMatch[2]?.replaceAll(" ", "") }) : undefined,
    speeds: speedRaw ? parseSpeedText(speedRaw) : undefined,
    abilityScores: stats.abilityScores,
    savingThrows: Object.keys(stats.savingThrows).length ? stats.savingThrows : undefined,
    skills: Object.keys(parseSkills(lineValue(text, "Skills"))).length ? parseSkills(lineValue(text, "Skills")) : undefined,
    ...damage,
    conditionImmunities: damage.conditionImmunities,
    senses: sensesResult.senses.length ? sensesResult.senses : undefined,
    passivePerception: sensesResult.passivePerception,
    languages: languagesRaw ? languagesRaw.split(/[;,]/).map((value) => cleanInline(value)).filter(Boolean) : undefined,
    challengeRating: cr ? challenge({ text: cr }) : undefined,
    experiencePoints: xp ? Number(xp.replaceAll(",", "")) : undefined,
    proficiencyBonus: pb ? Number(pb) : undefined,
    traits: traitEntries.filter((entry) => entry.name.toLowerCase() !== "spellcasting").map((entry, index) => trait({ name: entry.name, desc: entry.description }, index, "trait")),
    ...(spellEntry ? { spellcasting: spellcasting(spellEntry) } : {}),
    actions: actionEntries.map((entry, index) => action(entry, index, "action")),
    bonusActions: bonusEntries.map((entry, index) => action(entry, index, "bonus")),
    reactions: reactionEntries.map((entry, index) => action(entry, index, "reaction")),
    legendaryActions: legendaryEntries.length ? { actionsPerTurn: legendaryPerTurn, description: legendaryHeader, actions: legendaryEntries.map((entry, index) => action(entry, index, "legendary")) } : undefined,
    ...(gear ? { additionalInfo: { gear } } : {}),
  });
  return {
    sourceEntryId: context.sourceEntryId ?? slug(name),
    name,
    statBlock,
    ...(image ? { image } : {}),
    source: compact({ sourceId: context.sourceId ?? "your5e", sourceName: context.sourceName ?? "Your5e Monsters", url: context.url, license: context.license, section: name }),
    ...(Object.keys(sourceText).length ? { sourceText } : {}),
    unmapped,
  };
}

export async function adaptYour5eFile(filePath, context = {}) {
  const markdown = await (await import("node:fs/promises")).readFile(filePath, "utf8");
  return adaptYour5eMarkdown(markdown, { ...context, filePath });
}
