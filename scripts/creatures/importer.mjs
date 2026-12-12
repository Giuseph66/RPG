#!/usr/bin/env node

/** Deterministic offline importer. Reads only explicitly supplied local JSON. */
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { adaptCreature } from "./adapters/index.mjs";
import { resolveFiveToolsCopies, fiveToolsKey } from "./adapters/five-tools-copy.mjs";
import { adaptYour5e } from "./adapters/your5e-index.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CONFIG = resolve(HERE, "sources.json");
const DEFAULT_OUTPUT = resolve(process.env.RPG_CREATURE_OUTPUT_DIR ?? "/tmp", "rpg-creatures-catalog.json");
const DEFAULT_REPORT = resolve(process.env.RPG_CREATURE_OUTPUT_DIR ?? "/tmp", "rpg-creatures-report.json");
const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
const CREATURE_TYPES = new Set(["aberration", "beast", "celestial", "construct", "dragon", "elemental", "fey", "fiend", "giant", "humanoid", "monstrosity", "ooze", "plant", "undead"]);
const SIZES = new Set(["tiny", "small", "medium", "large", "huge", "gargantuan"]);
const OMISSION_CLASSES = ["metadata-only", "dynamic-statblock", "unsupported-union/enum", "unresolved-inheritance", "missing-required-fields"];
const DISPLAY_NAME_OVERRIDES = new Map([
  ["homebrew-creature-jollyproxi-wierdmageddon|8 Ball", "Ball 8"],
]);

function resolveConfiguredPath(value) {
  const path = String(value ?? "");
  if (path.includes("${RPG_CREATURE_STAGING}")) {
    const staging = process.env.RPG_CREATURE_STAGING;
    return staging ? resolve(path.replaceAll("${RPG_CREATURE_STAGING}", staging)) : path;
  }
  return resolve(path);
}

async function expandSourceDirectories(entries = []) {
  const expanded = [];
  for (const entry of entries) {
    let files;
    try { files = await readdir(resolveConfiguredPath(entry.path)); }
    catch { expanded.push({ ...entry, path: entry.path }); continue; }
    const extensions = Array.isArray(entry.extensions) && entry.extensions.length ? entry.extensions : [".json"];
    const candidates = files.filter((file) => extensions.some((extension) => file.endsWith(extension)) && !["index.json", "summary.json"].includes(file) && (!entry.filePrefix || file.startsWith(entry.filePrefix))).sort();
    for (const file of candidates) expanded.push({ ...entry, id: `${entry.id}-${slugify(file.replace(/\.[^.]+$/i, ""))}`, name: `${entry.name ?? entry.id}: ${file}`, path: `${String(entry.path).replace(/\/$/, "")}/${file}`, reportPath: `${String(entry.reportPath ?? entry.path).replace(/\/$/, "")}/${file}` });
  }
  return expanded;
}

export function normalizeName(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

export function slugify(value) {
  return normalizeName(value).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "sem-id";
}

function sha256(value) { return createHash("sha256").update(value).digest("hex"); }
function asObject(value) { return value && typeof value === "object" && !Array.isArray(value) ? value : undefined; }
function asString(value) { return typeof value === "string" && value.trim() ? value.trim() : undefined; }
function asNumber(value) { return typeof value === "number" && Number.isFinite(value) ? value : undefined; }

function firstNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") { const match = value.match(/-?\d+(?:\.\d+)?/); return match ? Number(match[0]) : undefined; }
  if (Array.isArray(value)) for (const item of value) { const number = firstNumber(item); if (number !== undefined) return number; }
  if (asObject(value)) return firstNumber(value.ac ?? value.value ?? Object.values(value));
  return undefined;
}

function textFromEntries(value) {
  if (typeof value === "string") return value.replace(/\{@[^\s}]+\s+([^}|]+)(?:\|[^}]*)?\}/g, "$1").replace(/\{@[^}]+\}/g, "");
  if (Array.isArray(value)) return value.map(textFromEntries).filter(Boolean).join(" ");
  const object = asObject(value); if (!object) return "";
  const heading = asString(object.name);
  const body = textFromEntries(object.entries ?? object.entry ?? object.desc ?? object.description);
  return [heading, body].filter(Boolean).join(". ");
}

function normalizeType(raw) {
  const value = typeof raw === "string" ? raw : asObject(raw)?.type ?? asObject(raw)?.name;
  const nested = asObject(value);
  const chosen = nested?.type;
  if (asObject(chosen)?.choose?.length === 1) return normalizeType(chosen.choose[0]);
  if (typeof chosen === "string") raw = chosen;
  const type = asString(typeof raw === "string" ? raw : value)?.toLocaleLowerCase("en-US");
  if (!type) return undefined;
  const base = type.split(/[,(\/]/, 1)[0].trim();
  const normalized = /\bswarm\b.*\bundead\b/.test(type) ? "undead" : /\bswarm\b.*\bbeasts?\b/.test(type) ? "beast" : {
    swarm: "beast", fae: "fey", human: "humanoid", wyvern: "dragon", goblinoid: "humanoid", oni: "giant", golem: "construct", kobold: "humanoid", verbeeg: "giant",
    "terrestrial animal": "beast", "aquatic animal": "beast", semiaquatic: "beast", "semiaquatic animal": "beast", "winged animal": "beast",
  }[base] ?? base;
  return CREATURE_TYPES.has(normalized) ? normalized : undefined;
}

function normalizeSize(raw) {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const text = asString(value)?.toLocaleLowerCase("en-US") ?? asString(asObject(value)?.name)?.toLocaleLowerCase("en-US");
  const normalized = { t: "tiny", s: "small", m: "medium", l: "large", h: "huge", g: "gargantuan" }[text] ?? text;
  return SIZES.has(normalized) ? normalized : undefined;
}

function parseChallenge(raw) {
  const value = raw?.cr ?? raw?.challenge_rating ?? raw?.challengeRating ?? raw?.challenge;
  if (value === null || value === "—" || value === "-") return null;
  if (value === undefined) return undefined;
  if (typeof value === "object") {
    const numerator = asNumber(value.numerator), denominator = asNumber(value.denominator);
    if (numerator !== undefined && denominator !== undefined) return { numerator, denominator };
    return value.cr !== undefined ? parseChallenge({ cr: value.cr }) : value.value !== undefined ? parseChallenge({ cr: value.value }) : value.rating !== undefined ? parseChallenge({ cr: value.rating }) : undefined;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    if (Number.isInteger(value)) return { numerator: value, denominator: 1 };
    return { numerator: Math.round(value * 100), denominator: 100 };
  }
  const text = asString(value); if (!text) return undefined;
  const fraction = text.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fraction) return { numerator: Number(fraction[1]), denominator: Number(fraction[2]) };
  if (/\b(?:unknown|var(?:ies|iable)|same\s+as|depends?|according\s+to|per\s+(?:character|class|level)|see\s+)/i.test(text)) return null;
  const number = Number(text);
  if (!Number.isFinite(number)) return undefined;
  return Number.isInteger(number) ? { numerator: number, denominator: 1 } : { numerator: Math.round(number * 100), denominator: 100 };
}

function parseSpeedNumber(value) {
  if (typeof value === "number") return Math.round(value * 30.48);
  if (asObject(value)) return parseSpeedNumber(value.number ?? value.value ?? value.speed ?? value.distance);
  const text = asString(value); if (!text) return undefined;
  const match = text.match(/(\d+(?:\.\d+)?)\s*(?:ft|feet|pés?|m|metros?)/i); if (!match) return undefined;
  const amount = Number(match[1]); return /(?:ft|feet|pés?)/i.test(match[0]) ? Math.round(amount * 30.48) : Math.round(amount * 100);
}

function parseSpeeds(raw) {
  const source = asObject(raw?.speed) ?? {}, result = {};
  const fields = { walk: "walkCm", climb: "climbCm", swim: "swimCm", fly: "flyCm", burrow: "burrowCm" };
  for (const [key, field] of Object.entries(fields)) {
    const number = parseSpeedNumber(source[key]); if (number !== undefined) result[field] = number;
    const condition = asString(asObject(source[key])?.condition); if (condition && /hover/i.test(condition)) result.hover = true;
  }
  if (typeof source.hover === "boolean") result.hover = source.hover;
  if (Object.keys(result).length === 0 && typeof raw?.speed === "string") {
    for (const [key, field] of Object.entries(fields)) {
      const match = raw.speed.match(new RegExp(`${key}[^\\d]*(\\d+(?:\\.\\d+)?)\\s*(ft|feet|m|metros?)`, "i"));
      if (match) result[field] = /ft|feet/i.test(match[2]) ? Math.round(Number(match[1]) * 30.48) : Math.round(Number(match[1]) * 100);
    }
    if (Object.keys(result).length === 0) result.sourceText = raw.speed;
  }
  return result;
}

function parseArmorClass(raw) {
  const value = raw?.ac ?? raw?.armor_class ?? raw?.armorClass;
  if (typeof value === "number") return { armorClass: value };
  if (Array.isArray(value)) { const first = value.find((item) => firstNumber(item) !== undefined); if (first !== undefined) return { armorClass: firstNumber(first), armorClassNote: textFromEntries(first) }; }
  const number = firstNumber(value); return number === undefined ? {} : { armorClass: number };
}

function parseHitPoints(raw) {
  const hp = asObject(raw?.hp), special = asString(hp?.special), specialAverage = special && /^\d+(?:\.\d+)?$/.test(special) ? Number(special) : undefined, average = firstNumber(hp?.average ?? raw?.hit_points ?? raw?.hitPoints ?? raw?.hp_max) ?? specialAverage;
  if (average === undefined) return special ? { hitPointsSpecial: special } : {};
  const hitDice = asString(hp?.formula ?? hp?.hitDice ?? raw?.hit_dice ?? raw?.hitDice ?? raw?.hp_formula);
  return { hitPoints: { average, ...(hitDice ? { hitDice } : {}) }, ...(special ? { hitPointsSpecial: special } : {}) };
}

function parseAbilities(raw) {
  const values = {};
  const fullNames = { str: "strength", dex: "dexterity", con: "constitution", int: "intelligence", wis: "wisdom", cha: "charisma" };
  const scores = asObject(raw?.abilityScores) ?? asObject(raw?.ability_scores);
  for (const ability of ABILITIES) {
    const value = firstNumber(raw?.[ability] ?? raw?.[fullNames[ability]] ?? scores?.[ability] ?? scores?.[fullNames[ability]]);
    // Ability scores are non-negative in the domain. A malformed/source
    // placeholder (for example a published `str: -9`) is not a modifier and
    // must not be promoted as a valid score.
    if (value !== undefined && value >= 0) values[ability] = value;
  }
  return values;
}

function parseTraits(raw, key) {
  const values = raw?.[key]; if (!Array.isArray(values)) return undefined;
  return values.flatMap((item, index) => {
    const object = asObject(item) ?? {}, name = asString(object.name) ?? `${key}-${index + 1}`;
    const description = textFromEntries(object.entries ?? object.entry ?? object.desc ?? object.description);
    return description ? [{ id: `${slugify(name)}-${index + 1}`, name, description }] : [];
  });
}

const DAMAGE_TYPES = new Set(["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"]);

function parseDistanceCm(value) {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value * 30.48);
  const text = asString(value); if (!text) return undefined;
  const match = text.match(/(\d+(?:\.\d+)?)\s*(ft|feet|foot|m|meters?|metros?|pés?)/i); if (!match) return undefined;
  return /m|meter|metro/i.test(match[2]) ? Math.round(Number(match[1]) * 100) : Math.round(Number(match[1]) * 30.48);
}

function normalizeDamageType(value) {
  if (asObject(value)) value = value.name ?? value.index ?? value.type;
  const normalized = normalizeName(value).replace(/\s+damage$/i, "");
  return DAMAGE_TYPES.has(normalized) ? normalized : undefined;
}

function parseDamageFormula(value) {
  const text = asString(value)?.replace(/[()]/g, "").replace(/\s+/g, ""); if (!text) return undefined;
  const match = text.match(/^(\d+)d(\d+)(?:([+-])(\d+))?$/i); if (!match) return undefined;
  return { formula: { quantity: Number(match[1]), faces: Number(match[2]) }, ...(match[3] ? { flatBonus: match[3] === "-" ? -Number(match[4]) : Number(match[4]) } : {}) };
}

function parseDamageEntries(raw) {
  const values = Array.isArray(raw) ? raw : raw ? [raw] : [], entries = [], unmodeled = [];
  for (const item of values) {
    const object = asObject(item) ?? {}, damageType = normalizeDamageType(object.type ?? object.damage_type ?? object.damageType);
    const formula = parseDamageFormula(object.dice ?? object.formula ?? object.damage_dice);
    const flatBonus = asNumber(object.flatBonus ?? object.flat_bonus);
    if (!damageType || (!formula && flatBonus === undefined)) { unmodeled.push(item); continue; }
    entries.push({ ...(formula ?? {}), ...(flatBonus !== undefined && !formula ? { flatBonus } : {}), damageType, ...(formula && flatBonus !== undefined && !formula.flatBonus ? { flatBonus } : {}) });
  }
  return { entries, unmodeled };
}

function parseNumericMap(value, aliases = {}) {
  const object = asObject(value), result = {}; if (!object) return result;
  for (const [key, raw] of Object.entries(object)) { const number = firstNumber(raw), normalized = aliases[key] ?? key; if (number !== undefined) result[normalized] = number; }
  return result;
}

const SKILLS = new Set(["acrobatics", "animal-handling", "arcana", "athletics", "deception", "history", "insight", "intimidation", "investigation", "medicine", "nature", "perception", "performance", "persuasion", "religion", "sleight-of-hand", "stealth", "survival"]);
const SKILL_ALIASES = { "animal handling": "animal-handling", "animal_handling": "animal-handling", "sleight of hand": "sleight-of-hand", "sleight_of_hand": "sleight-of-hand" };

function normalizeSkillKey(value) {
  const key = normalizeName(value).replaceAll(" ", "-");
  return SKILLS.has(key) ? key : SKILL_ALIASES[normalizeName(value)] ?? undefined;
}

function parseSkills(value, sourceText) {
  const object = asObject(value), result = {}, unmapped = {}; if (!object) return result;
  for (const [key, raw] of Object.entries(object)) {
    const number = firstNumber(raw); if (number === undefined) continue;
    const normalized = normalizeSkillKey(key);
    if (normalized) result[normalized] = number; else unmapped[key] = raw;
  }
  if (Object.keys(unmapped).length) sourceText.skillsUnmapped = JSON.stringify(unmapped);
  return result;
}

function parseAbilityMap(value, sourceText, label) {
  const object = asObject(value), result = {}, unmapped = {}; if (!object) return result;
  const aliases = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
  for (const [key, raw] of Object.entries(object)) {
    const number = firstNumber(raw), normalized = aliases[normalizeName(key)] ?? normalizeName(key);
    if (number === undefined) continue;
    if (ABILITIES.includes(normalized)) result[normalized] = number; else unmapped[key] = raw;
  }
  if (Object.keys(unmapped).length) sourceText[`${label}Unmapped`] = JSON.stringify(unmapped);
  return result;
}

function parseProficiencies(raw, sourceText = {}) {
  const savingThrows = {}, skills = {};
  for (const entry of Array.isArray(raw) ? raw : []) {
    const index = asString(asObject(entry?.proficiency)?.index);
    const value = firstNumber(entry?.value); if (!index || value === undefined) continue;
    if (index.startsWith("saving-throw-")) {
      const key = index.slice("saving-throw-".length).replaceAll("_", "-");
      if (ABILITIES.includes(key)) savingThrows[key] = value; else sourceText.savingThrowsUnmapped = JSON.stringify({ key, value });
    } else if (index.startsWith("skill-")) {
      const key = normalizeSkillKey(index.slice("skill-".length));
      if (key) skills[key] = value; else sourceText.skillsUnmapped = JSON.stringify({ key: index.slice("skill-".length), value });
    }
  }
  return { savingThrows, skills };
}

function parseDamageList(raw) {
  const normalized = [], sourceText = [];
  const visit = (value) => {
    const type = normalizeDamageType(value);
    if (type) { normalized.push(type); return; }
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (asObject(value)) {
      const nested = value.resist ?? value.immune ?? value.vulnerable ?? value.conditionImmune ?? value.damageType ?? value.type ?? value.special ?? value.name ?? value.index;
      if (nested !== undefined) visit(nested); else sourceText.push(JSON.stringify(value));
      const note = value.note ?? value.preNote ?? value.postNote;
      if (asString(note)) sourceText.push(note);
      return;
    }
    if (asString(value)) sourceText.push(asString(value));
  };
  visit(raw);
  return { values: [...new Set(normalized)], sourceText };
}

function parseConditionList(raw) {
  const values = [], sourceText = [];
  const visit = (value) => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (asObject(value)) { visit(value.conditionImmune ?? value.condition ?? value.type ?? value.name ?? value.index); const note = value.note ?? value.preNote ?? value.postNote; if (asString(note)) sourceText.push(asString(note)); return; }
    if (asString(value)) values.push(asString(value));
  };
  visit(raw);
  return { values: [...new Set(values)], sourceText };
}

function parseSenses(raw) {
  const source = raw?.senses, senses = [], sourceText = [];
  if (asObject(source)) for (const [kind, value] of Object.entries(source)) {
    if (kind === "passive_perception" || kind === "passivePerception") continue;
    const rangeCm = parseDistanceCm(value);
    if (rangeCm !== undefined) senses.push({ kind, rangeCm });
    else if (asString(value)) senses.push({ kind, description: asString(value) });
    else sourceText.push(`${kind}: ${JSON.stringify(value)}`);
  }
  const textValues = Array.isArray(source) ? source : typeof source === "string" ? [source] : [];
  for (const value of textValues) {
    const text = asString(value); if (!text) continue;
    const match = text.match(/^([a-z ]+?)\s+(\d+(?:\.\d+)?)\s*(?:ft|feet|m|metros?)/i);
    if (match) senses.push({ kind: match[1].trim().toLocaleLowerCase("en-US"), rangeCm: parseDistanceCm(`${match[2]} ${text.match(/(?:ft|feet|m|metros?)/i)?.[0]}`), ...(text.slice(match[0].length).trim() ? { description: text.slice(match[0].length).trim() } : {}) });
    else sourceText.push(text);
  }
  return { senses, sourceText };
}

function parseActionEntries(raw, keys, sourceText = {}) {
  const values = keys.flatMap((key) => Array.isArray(raw?.[key]) ? raw[key] : []).flatMap((value) => value);
  const actions = [];
  for (const [index, item] of values.entries()) {
    const object = asObject(item) ?? {}, name = asString(object.name) ?? `${keys[0]}-${index + 1}`;
    const description = textFromEntries(object.description ?? object.entries ?? object.entry ?? object.desc ?? object.text);
    if (!description) continue;
    const damageRaw = object.damage ?? (object.damage_dice || object.damage_type ? [{ dice: object.damage_dice, type: object.damage_type }] : undefined);
    const parsedDamage = parseDamageEntries(damageRaw);
    const action = {
      id: `${slugify(name)}-${index + 1}`,
      name,
      description,
      ...(firstNumber(object.attack_bonus ?? object.attackBonus) !== undefined ? { attackBonus: firstNumber(object.attack_bonus ?? object.attackBonus) } : {}),
      ...(parseDistanceCm(object.reach) !== undefined ? { reachCm: parseDistanceCm(object.reach) } : {}),
      ...(parseDistanceCm(object.range) !== undefined ? { rangeCm: parseDistanceCm(object.range) } : {}),
      ...(parsedDamage.entries.length ? { damage: parsedDamage.entries } : {}),
      ...(asString(object.recharge) ? { recharge: asString(object.recharge) } : {}),
      ...(asString(object.usage) ? { usage: asString(object.usage) } : {}),
      ...(asObject(object.usage) && (object.usage.type || object.usage.times !== undefined) ? { usage: `${String(object.usage.type ?? "").toLowerCase()}${object.usage.times !== undefined ? ` ${object.usage.times}` : ""}`.trim() } : {}),
      ...(parsedDamage.unmodeled.length ? { requiresManualResolution: true } : {}),
    };
    if (parsedDamage.unmodeled.length) sourceText[`action.${slugify(name)}.damage`] = JSON.stringify(parsedDamage.unmodeled);
    if (object.cost !== undefined) sourceText[`action.${slugify(name)}.cost`] = String(object.cost);
    actions.push(action);
  }
  return actions;
}

function parseSpellcasting(raw, key, innate = false) {
  const values = Array.isArray(raw?.[key]) ? raw[key].filter(asObject) : asObject(raw?.[key]) ? [raw[key]] : [];
  if (!values.length) return undefined;
  const abilityAliases = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
  const value = values[0];
  const ability = abilityAliases[value.ability] ?? value.ability;
  const descriptions = values.map((item) => textFromEntries(item.description ?? item.entries ?? item.headerEntries ?? item.desc) || asString(item.name)).filter(Boolean);
  const description = descriptions.join(" ");
  if (!description) return undefined;
  const spellValues = values.flatMap((item) => [item.spells, item.will, item.daily, item.weekly, item.monthly].flatMap((entry) => Array.isArray(entry) ? entry : asObject(entry) ? Object.values(entry).flat() : []));
  const spells = spellValues.flatMap((spell) => typeof spell === "string" ? [spell] : asString(asObject(spell)?.name) ? [asObject(spell).name] : []);
  const slots = asObject(value.slots) ? parseNumericMap(value.slots) : undefined;
  return { description, ...(typeof ability === "string" && ABILITIES.includes(ability) ? { ability } : {}), ...(firstNumber(value.save_dc ?? value.saveDc) !== undefined ? { saveDc: firstNumber(value.save_dc ?? value.saveDc) } : {}), ...(firstNumber(value.attack_bonus ?? value.attackBonus) !== undefined ? { attackBonus: firstNumber(value.attack_bonus ?? value.attackBonus) } : {}), ...(spells.length ? { spells } : {}), ...(innate ? { innate: true } : {}), ...(slots && Object.keys(slots).length ? { slots } : {}) };
}

function parseLegendaryActions(raw, sourceText) {
  const legacy = Array.isArray(raw?.legendary) ? raw.legendary : Array.isArray(raw?.legendary_actions) ? raw.legendary_actions : Array.isArray(raw?.legendaryActions) ? raw.legendaryActions : undefined;
  const value = asObject(raw?.legendary_actions ?? raw?.legendaryActions);
  if (!value && !legacy) return undefined;
  const actions = parseActionEntries({ actions: legacy ?? value.actions ?? value.options }, ["actions"], sourceText);
  if (legacy && !value) {
    sourceText.legendaryActions = JSON.stringify(legacy);
    if (raw.legendaryActionsLair !== undefined) sourceText.legendaryActionsLair = String(raw.legendaryActionsLair);
    // A bare legacy list does not publish the number of actions per turn. The
    // domain requires that value; retain the complete list as source text
    // instead of inventing the conventional (but unpublished) value of 3.
    return undefined;
  }
  const actionsPerTurn = firstNumber(value.per_round ?? value.perRound ?? value.actionsPerTurn);
  if (actionsPerTurn === undefined) { sourceText.legendaryActions = JSON.stringify(value); return undefined; }
  if (asString(value.description)) sourceText.legendaryActionsDescription = asString(value.description);
  return { actionsPerTurn, actions, ...(asString(value.description) ? { description: asString(value.description) } : {}) };
}

function parseSourceId(context, raw, index) {
  const base = asString(raw?.id ?? raw?.slug ?? raw?.key ?? raw?.name) ?? `entry-${index + 1}`;
  const suffix = asString(raw?.__sourceEntrySuffix);
  return suffix ? `${base}#${suffix}` : base;
}

function sourceReference(context, name) {
  return { sourceId: context.id, sourceName: context.name ?? context.id, ...(context.url ? { url: context.url } : {}), ...(context.license ? { license: context.license } : {}), ...(context.licenseStatus ? { licenseStatus: context.licenseStatus } : {}), ...(Array.isArray(context.restrictions) ? { restrictions: context.restrictions } : {}), chapter: context.chapter ?? context.name ?? context.id, section: name };
}

function applyDisplayNameOverride(record) {
  const displayName = DISPLAY_NAME_OVERRIDES.get(`${record.sourceId}|${record.sourceEntryId}`) ?? DISPLAY_NAME_OVERRIDES.get(`id:${record.id}`);
  if (!displayName || displayName === record.name) return record;
  const statBlock = { ...record.statBlock, name: displayName };
  return { ...record, name: displayName, statBlock, fingerprint: fingerprint(statBlock) };
}

function imageReference(context, raw) {
  const properties = asObject(raw?.properties);
  const illustration = asObject(raw?.illustration)?.url ?? asObject(raw?.illustration)?.href;
  const imageObjects = Array.isArray(raw?.images) ? raw.images : [];
  const explicit = imageObjects.flatMap((item) => {
    const object = asObject(item), href = asObject(object?.href);
    return [object?.url, object?.image, href?.url, href?.href].filter(Boolean);
  });
  const path = imageObjects.map((item) => asObject(asObject(item)?.href)?.path).find((value) => typeof value === "string");
  const base = asString(context.imageBaseUrl);
  const pathUrl = base && path ? `${base.replace(/\/$/, "")}/${path.split("/").map((part) => encodeURIComponent(part)).join("/")}` : undefined;
  const imageKey = `${asString(raw?.name ?? raw?.title) ?? ""}|${asString(raw?.source ?? raw?.sourceId) ?? ""}`;
  const indexed = context.imageIndex?.get?.(imageKey) ?? context.imageIndex?.[imageKey];
  const indexedImage = asObject(indexed)?.images?.[0];
  const indexedUrl = asString(indexedImage?.url) ?? (asString(indexedImage?.path) && base ? `${base.replace(/\/$/, "")}/${indexedImage.path.split("/").map((part) => encodeURIComponent(part)).join("/")}` : undefined);
  let url = asString(raw?.tokenUrl ?? raw?.image ?? raw?.image_url ?? raw?.imageUrl ?? raw?.token ?? raw?.illustration ?? illustration ?? properties?.imageUrl ?? properties?.image_url ?? explicit[0] ?? pathUrl ?? indexedUrl); if (!url) return undefined;
  if (/^\//.test(url) && base) url = `${base.replace(/\/$/, "")}${url}`;
  if (!/^https:\/\//i.test(url)) return { omission: "image-url-not-https" };
  return { url, origin: "remote", sourceId: context.id, ...(context.imageLicense ? { license: context.imageLicense } : {}), ...(context.imageAttribution ?? indexedImage?.credit ? { attribution: context.imageAttribution ?? indexedImage.credit } : {}), ...(Array.isArray(indexed?.sourceRefs) && indexed.sourceRefs.length ? { sourceRefs: indexed.sourceRefs } : {}) };
}

function normalizeDmToolkitLegacyRecord(raw) {
  const properties = asObject(raw?.properties);
  if (!properties || !["AC", "HP", "STR", "Challenge Rating"].some((key) => properties[key] !== undefined)) return raw;
  const mapped = {
    armorClass: properties.AC,
    hitPoints: properties.HP,
    str: properties.STR,
    dex: properties.DEX,
    con: properties.CON,
    int: properties.INT,
    wis: properties.WIS,
    cha: properties.CHA,
    size: properties.Size,
    type: String(properties.Type ?? "").split(/[,(]/, 1)[0].trim().toLowerCase() || undefined,
    alignment: properties.Alignment,
    speed: properties.Speed,
    skills: properties.Skills,
    savingThrows: properties["Saving Throws"],
    senses: properties.Senses,
    languages: properties.Languages,
    challengeRating: properties["Challenge Rating"],
    passivePerception: properties["Passive Perception"],
    xp: properties["data-XP"],
  };
  return { ...raw, properties: { ...properties, ...Object.fromEntries(Object.entries(mapped).filter(([, value]) => value !== undefined)) } };
}

export function extractRecords(document, adapter = "auto") {
  if (typeof document === "string" && adapter === "your5e") return { records: [document], adapter };
  const object = asObject(document), nestedData = asObject(object?.data), values = Array.isArray(document) ? document : object?.monster ?? object?.monsters ?? object?.results ?? object?.creatures ?? (Array.isArray(object?.data) ? object.data : nestedData?.properties || nestedData?.name ? [object.data] : undefined) ?? (adapter === "dm-toolkit" && (object?.name || object?.properties || object?.description) ? [object] : undefined);
  if (!Array.isArray(values)) return { records: [], error: "Nenhuma lista de criaturas reconhecida (monster/results/creatures/data)." };
  return { records: values, adapter: adapter === "auto" ? (object?.monster ? "5etools" : "open5e") : adapter };
}

function normalizeAdapterRecord(raw, context, index) {
  if (!context.adapter || !["open5e-v2", "dm-toolkit", "your5e"].includes(context.adapter)) return undefined;
  let adapted;
  try {
    const adapterContext = { sourceId: context.id, sourceName: context.name, url: context.url, license: context.license, imageBaseUrl: context.imageBaseUrl };
    const adapterRaw = context.adapter === "dm-toolkit" ? normalizeDmToolkitLegacyRecord(raw) : raw;
    adapted = context.adapter === "your5e" ? adaptYour5e(adapterRaw, adapterContext) : adaptCreature(context.adapter, adapterRaw, adapterContext);
  }
  catch (error) { return { omission: { sourceEntryId: parseSourceId(context, raw, index), name: asString(raw?.name ?? raw?.title), reason: "adapter-error", details: error instanceof Error ? error.message : String(error) } }; }
  const name = asString(adapted?.name ?? raw?.name ?? raw?.title);
  if (!name || !asObject(adapted?.statBlock)) return { omission: { sourceEntryId: adapted?.sourceEntryId ?? parseSourceId(context, raw, index), reason: "adapter-missing-stat-block" } };
  const sourceEntryId = asString(adapted.sourceEntryId) ?? parseSourceId(context, raw, index), id = `imported-${slugify(context.id)}-${slugify(sourceEntryId)}`;
  const sourceText = { ...(asObject(adapted.statBlock.sourceText) ?? {}), ...(asObject(adapted.sourceText) ?? {}) };
  if (context.adapter === "dm-toolkit" && asObject(raw?.properties) && ["AC", "HP", "STR", "Challenge Rating"].some((key) => raw.properties[key] !== undefined)) sourceText.legacyProperties = JSON.stringify(raw.properties);
  if (Array.isArray(adapted.unmapped) && adapted.unmapped.length) sourceText.adapterUnmapped = adapted.unmapped.join("; ");
  const adaptedSource = asObject(adapted.source);
  const sourceRef = { ...sourceReference(context, name), ...(adaptedSource ?? {}) , sourceId: adaptedSource?.sourceId ?? context.id, sourceName: adaptedSource?.sourceName ?? context.name ?? context.id, chapter: adaptedSource?.chapter ?? adaptedSource?.section ?? context.chapter ?? context.name ?? context.id, section: adaptedSource?.section ?? name };
  const adaptedStatBlock = { ...adapted.statBlock };
  if (asObject(adaptedStatBlock.legendaryActions) && adaptedStatBlock.legendaryActions.actionsPerTurn === undefined) {
    sourceText.legendaryActions = JSON.stringify(adaptedStatBlock.legendaryActions);
    delete adaptedStatBlock.legendaryActions;
  }
  const adapterChallenge = adaptedStatBlock.challengeRating === undefined ? parseChallenge({ challenge_rating: raw?.challenge_rating, challengeRating: raw?.challengeRating }) : adaptedStatBlock.challengeRating;
  const rawChallenge = raw?.challenge_rating ?? raw?.challengeRating ?? raw?.challenge ?? raw?.cr;
  if (adapterChallenge === null && rawChallenge !== undefined) sourceText.challengeRatingOriginal = typeof rawChallenge === "string" ? rawChallenge : JSON.stringify(rawChallenge);
  const statBlock = { ...adaptedStatBlock, ...(adapterChallenge !== undefined ? { challengeRating: adapterChallenge } : {}), id, name, ...(Object.keys(sourceText).length ? { sourceText } : {}), sourceRefs: [sourceRef] };
  const required = [statBlock.creatureType ? undefined : "creatureType", statBlock.size ? undefined : "size", statBlock.armorClass === undefined ? "armorClass" : undefined, statBlock.hitPoints ? undefined : "hitPoints", Object.keys(statBlock.abilityScores ?? {}).length === ABILITIES.length ? undefined : "abilityScores", statBlock.challengeRating === undefined ? "challengeRating" : undefined].filter(Boolean);
  if (required.length) return { omission: { sourceEntryId, name, id, reason: "missing-required-fields", fields: required } };
  const adaptedImage = asString(adapted.image?.url) ? imageReference(context, { image: adapted.image.url }) : undefined;
  return applyDisplayNameOverride({ id, name, sourceId: context.id, sourceEntryId, statBlock, ...(adaptedImage?.url ? { image: adaptedImage } : {}), ...(adaptedImage?.omission ? { imageOmission: adaptedImage.omission } : {}), fingerprint: fingerprint(statBlock), statFingerprint: statFingerprint(statBlock) });
}

const RAW_FIELD_ALIASES = {
  armorClass: ["armorClass", "armor_class", "armor", "ac", "AC"],
  hitPoints: ["hitPoints", "hit_points", "hp", "HP"],
  abilityScores: ["abilityScores", "ability_scores", "stats", ...ABILITIES, ...ABILITIES.map((key) => ({ str: "strength", dex: "dexterity", con: "constitution", int: "intelligence", wis: "wisdom", cha: "charisma" }[key]))],
  creatureType: ["creatureType", "type", "Type"],
  size: ["size", "Size"],
  challengeRating: ["challengeRating", "challenge_rating", "challenge", "cr", "Challenge Rating"],
};

function rawSourceObjects(raw) {
  const root = asObject(raw) ?? {};
  const data = asObject(root.data);
  const properties = asObject(data?.properties) ?? asObject(root.properties);
  return [root, data, properties].filter(Boolean);
}

function rawFieldValue(raw, aliases) {
  for (const object of rawSourceObjects(raw)) for (const alias of aliases) if (object[alias] !== undefined && object[alias] !== null) return object[alias];
  return undefined;
}

function hasRawValue(value) {
  return value !== undefined && value !== null && !(typeof value === "string" && value.trim() === "") && !(Array.isArray(value) && value.length === 0);
}

function looksDynamic(value) {
  if (typeof value === "string") return /\b(?:var(?:ies|iable)|unknown|same\s+as|depends?|according\s+to|per\s+(?:character|class|level)|(?:character|spell|ranger|barbarian|caregiver.?s?)\s+level|times\s+(?:your|their)|see\s+)/i.test(value) || value.trim() === "—";
  if (Array.isArray(value)) return value.some(looksDynamic);
  if (asObject(value)) return value.special !== undefined || Object.values(value).some(looksDynamic);
  return false;
}

function looksUnionOrEnum(value) {
  if (Array.isArray(value)) return value.length > 1 || value.some((item) => asObject(item)?.choose || asObject(item)?.options);
  if (asObject(value)) return Boolean(value.choose || value.options || value.oneOf || value.anyOf);
  return typeof value === "string" && /\s+or\s+|\|/.test(value);
}

function fieldIsUnparseable(raw, field, value) {
  if (!hasRawValue(value)) return false;
  if (field === "size") return normalizeSize(value) === undefined;
  if (field === "creatureType") return normalizeType(value) === undefined;
  if (field === "challengeRating") return parseChallenge({ challengeRating: value }) === undefined;
  if (field === "armorClass") return parseArmorClass({ ac: value }).armorClass === undefined;
  if (field === "hitPoints") return parseHitPoints({ hp: value }).hitPoints === undefined;
  if (field === "abilityScores") {
    const values = {};
    for (const ability of ABILITIES) {
      const aliases = [ability, { str: "strength", dex: "dexterity", con: "constitution", int: "intelligence", wis: "wisdom", cha: "charisma" }[ability]];
      const candidate = rawSourceObjects(raw).map((object) => aliases.map((alias) => object[alias])).flat().find((candidate) => candidate !== undefined && candidate !== null);
      if (candidate !== undefined && firstNumber(candidate) !== undefined && firstNumber(candidate) >= 0) values[ability] = candidate;
    }
    const nested = asObject(value);
    if (nested) for (const ability of ABILITIES) if (values[ability] === undefined && firstNumber(nested[ability] ?? nested[{ str: "strength", dex: "dexterity", con: "constitution", int: "intelligence", wis: "wisdom", cha: "charisma" }[ability]]) !== undefined) values[ability] = true;
    return Object.keys(values).length < ABILITIES.length;
  }
  return false;
}

function classifyOmission(raw, omission) {
  const reason = omission?.reason;
  const copyError = reason === "pending-five-tools-inheritance" || reason === "five-tools-copy-error" || omission?.code === "copy-error" || String(omission?.code ?? "").startsWith("copy-") || String(omission?.code ?? "").startsWith("template-") || raw?._copy || raw?._mod;
  if (copyError) return "unresolved-inheritance";
  if (reason !== "missing-required-fields") return "missing-required-fields";

  const fields = new Set(omission.fields ?? []);
  const values = Object.fromEntries(Object.entries(RAW_FIELD_ALIASES).map(([field, aliases]) => [field, rawFieldValue(raw, aliases)]));
  const noCoreStats = !hasRawValue(values.armorClass) && !hasRawValue(values.hitPoints) && !hasRawValue(values.abilityScores);
  if (fields.has("armorClass") && fields.has("hitPoints") && fields.has("abilityScores") && noCoreStats) return "metadata-only";
  if (["challengeRating", "armorClass", "hitPoints", "abilityScores"].some((field) => fields.has(field) && looksDynamic(values[field]))) return "dynamic-statblock";
  if (["size", "creatureType", "challengeRating", "armorClass", "hitPoints", "abilityScores"].some((field) => fields.has(field) && (looksUnionOrEnum(values[field]) || fieldIsUnparseable(raw, field, values[field])))) return "unsupported-union/enum";
  return "missing-required-fields";
}

function omissionSourceMetadata(raw) {
  const objects = rawSourceObjects(raw), root = objects[0], properties = objects[objects.length - 1];
  return {
    sourceRecordKeys: Object.keys(root).sort(),
    ...(properties && properties !== root ? { sourcePropertyKeys: Object.keys(properties).sort() } : {}),
  };
}

function scalarReferenceValue(value) {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return undefined;
}

function referenceUrl(source, raw, sourceEntryId) {
  const supplied = rawSourceObjects(raw).map((object) => object.url ?? object.source_url ?? object.sourceUrl).map((value) => asString(value)).find(Boolean);
  if (supplied && /^https:\/\//i.test(supplied)) return supplied;
  if (String(source.id ?? "").startsWith("dm-toolkit-legacy-details-") && sourceEntryId && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(sourceEntryId)) return `https://apisearch.thedmstoolkit.com/api/legacy/monsters/${encodeURIComponent(sourceEntryId)}`;
  return undefined;
}

function referenceFromOmission(raw, source, omission, classification) {
  const sourceEntryId = asString(omission.sourceEntryId) ?? parseSourceId(source, raw, 0);
  const id = asString(omission.id) ?? `imported-${slugify(source.id)}-${slugify(sourceEntryId)}`;
  const objects = rawSourceObjects(raw), root = objects[0], data = asObject(root.data), properties = objects[objects.length - 1];
  const description = objects.map((object) => object.description ?? object.description_md ?? object.desc).map((value) => asString(value)).find(Boolean);
  const publisher = objects.map((object) => object.publisher ?? object.Publisher).map((value) => asString(value)).find(Boolean);
  const book = objects.map((object) => object.book ?? object.Book).map((value) => asString(value)).find(Boolean);
  const knownProperties = {};
  for (const object of [properties, root, data]) for (const [key, value] of Object.entries(object ?? {})) {
    if (/^(?:name|title|description|description_md|desc)$/i.test(key)) continue;
    const scalar = scalarReferenceValue(value);
    if (scalar !== undefined && String(scalar).length <= 2048) knownProperties[key] = scalar;
  }
  const dynamicValues = (omission.fields ?? []).map((field) => [field, rawFieldValue(raw, RAW_FIELD_ALIASES[field] ?? [])]).filter(([, value]) => hasRawValue(value)).map(([field, value]) => `${field}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
  const status = classification === "dynamic-statblock" ? "dynamic" : "metadata";
  const reference = {
    status,
    ...(description ? { description } : {}),
    ...(publisher ? { publisher } : {}),
    ...(book ? { book } : {}),
    ...(Object.keys(knownProperties).length ? { knownProperties } : {}),
    ...(Array.isArray(omission.fields) && omission.fields.length ? { missingFields: omission.fields } : {}),
    ...(dynamicValues.length ? { scalingNotes: dynamicValues.join("; ") } : {}),
    ...(referenceUrl(source, raw, sourceEntryId) ? { sourceUrl: referenceUrl(source, raw, sourceEntryId) } : {}),
  };
  return { id, name: omission.name ?? asString(raw?.name ?? raw?.title) ?? sourceEntryId, sourceId: source.id, sourceEntryId, status, classification, sourcePath: source.reportPath ?? source.path, reference };
}

export function normalizeCreature(raw, context, index = 0) {
  const adapted = normalizeAdapterRecord(raw, context, index); if (adapted) return adapted;
  const name = asString(raw?.name ?? raw?.title);
  if (!name) return { omission: { sourceEntryId: parseSourceId(context, raw, index), reason: "missing-name" } };
  const source = { ...raw, ...(asObject(raw?.stat_block_json) ?? {}) };
  const creatureType = normalizeType(source?.type ?? source?.creatureType), size = normalizeSize(source?.size);
  const { armorClass, armorClassNote } = parseArmorClass(source), { hitPoints, hitPointsSpecial } = parseHitPoints(source), speeds = parseSpeeds(source), abilityScores = parseAbilities(source), challengeRating = parseChallenge(source);
  const missing = [creatureType ? undefined : "creatureType", size ? undefined : "size", armorClass === undefined ? "armorClass" : undefined, hitPoints ? undefined : "hitPoints", Object.keys(abilityScores).length === ABILITIES.length ? undefined : "abilityScores", challengeRating === undefined ? "challengeRating" : undefined].filter(Boolean);
  const sourceEntryId = parseSourceId(context, raw, index), id = `imported-${slugify(context.id)}-${slugify(sourceEntryId)}`;
  if (missing.length > 0) return { omission: { sourceEntryId, name, id, reason: "missing-required-fields", fields: missing } };
  const sourceText = {};
  const typeOriginal = source?.type ?? source?.creatureType;
  if (typeOriginal !== undefined && !creatureType) sourceText.typeOriginal = JSON.stringify(typeOriginal);
  else if (typeof typeOriginal === "string" && typeOriginal.trim().toLocaleLowerCase("en-US") !== creatureType) sourceText.typeOriginal = typeOriginal;
  const challengeOriginal = source?.cr ?? source?.challenge_rating ?? source?.challengeRating ?? source?.challenge;
  if (challengeRating === null && challengeOriginal !== undefined) sourceText.challengeRatingOriginal = typeof challengeOriginal === "string" ? challengeOriginal : JSON.stringify(challengeOriginal);
  if (hitPointsSpecial) sourceText.hitPointsSpecial = hitPointsSpecial;
  const proficiencies = parseProficiencies(source.proficiencies, sourceText);
  const savingThrows = { ...proficiencies.savingThrows, ...parseAbilityMap(source.save ?? source.saving_throws ?? source.savingThrows, sourceText, "savingThrows") };
  const skills = { ...proficiencies.skills, ...parseSkills(source.skill ?? source.skills, sourceText) };
  const damageVulnerabilities = parseDamageList(source.damage_vulnerabilities ?? source.damageVulnerabilities ?? source.vulnerable);
  const damageResistances = parseDamageList(source.damage_resistances ?? source.damageResistances ?? source.resist);
  const damageImmunities = parseDamageList(source.damage_immunities ?? source.damageImmunities ?? source.immune);
  const sensesResult = parseSenses(source);
  for (const [label, values] of [["damageVulnerabilities", damageVulnerabilities.sourceText], ["damageResistances", damageResistances.sourceText], ["damageImmunities", damageImmunities.sourceText], ["senses", sensesResult.sourceText]]) if (values.length) sourceText[label] = values.join("; ");
  for (const [key, value] of Object.entries(source.sourceText ?? source.source_text ?? {})) if (typeof value === "string") sourceText[key] = value;
  for (const key of ["source", "attribution", "initiative_modifier", "initiativeModifier"]) if (source[key] !== undefined && (typeof source[key] === "string" || typeof source[key] === "number")) sourceText[key] = String(source[key]);
  const properties = asObject(source.properties); if (properties) for (const [key, value] of Object.entries(properties)) if (typeof value === "string") sourceText[`properties.${key}`] = value;
  const traits = parseTraits(source, "trait") ?? parseTraits(source, "traits") ?? parseTraits(source, "special_abilities");
  const actions = parseActionEntries(source, ["action", "actions"], sourceText), bonusActions = parseActionEntries(source, ["bonus", "bonus_actions", "bonusActions"], sourceText), reactions = parseActionEntries(source, ["reaction", "reactions"], sourceText);
  const legendaryActions = parseLegendaryActions(source, sourceText);
  const spellcasting = parseSpellcasting(source, "spellcasting"), innateSpellcasting = parseSpellcasting(source, "innate_spellcasting", true) ?? parseSpellcasting(source, "innateSpellcasting", true);
  const conditionValues = source.condition_immunities ?? source.conditionImmunities ?? source.conditionImmune;
  const conditionResult = parseConditionList(conditionValues), conditionImmunities = conditionResult.values;
  if (conditionResult.sourceText.length) sourceText.conditionImmunities = conditionResult.sourceText.join("; ");
  const languages = Array.isArray(source?.languages) ? source.languages.map((value) => typeof value === "string" ? value : asString(asObject(value)?.name)).filter(Boolean) : asString(source?.languages) ? [source.languages] : [];
  const passivePerception = firstNumber(source?.passive ?? source?.passive_perception ?? source?.passivePerception ?? source?.senses?.passive_perception);
  const experiencePoints = firstNumber(source?.xp ?? source?.experience_points ?? source?.experiencePoints);
  const proficiencyBonus = firstNumber(source?.proficiency_bonus ?? source?.proficiencyBonus);
  const lairActions = parseTraits(source, "lair_actions") ?? parseTraits(source, "lairActions"), regionalEffects = parseTraits(source, "regional_effects") ?? parseTraits(source, "regionalEffects");
  const additionalInfo = {};
  for (const key of ["habitat", "organization", "treasure", "equipment", "notes"]) if (asString(source[key])) additionalInfo[key] = asString(source[key]);
  const rawTags = source?.tags ?? asObject(source?.type)?.tags;
  const tags = Array.isArray(rawTags) ? rawTags.map((tag) => typeof tag === "string" ? tag : asString(asObject(tag)?.name)).filter(Boolean) : [];
  const alignment = Array.isArray(source?.alignment) ? source.alignment.join(" ") : asString(source?.alignment);
  const statBlock = { id, name, creatureType, size, ...(tags.length ? { tags } : {}), ...(typeof source?.isSwarm === "boolean" ? { isSwarm: source.isSwarm } : {}), ...(typeof source?.name === "string" && /\bswarm\b|enxame/i.test(source.name) ? { isSwarm: true } : {}), ...(alignment ? { alignment } : {}), armorClass, ...(armorClassNote ? { armorClassNote } : {}), hitPoints, speeds, abilityScores, ...(Object.keys(savingThrows).length ? { savingThrows } : {}), ...(Object.keys(skills).length ? { skills } : {}), ...(damageVulnerabilities.values.length ? { damageVulnerabilities: damageVulnerabilities.values } : {}), ...(damageResistances.values.length ? { damageResistances: damageResistances.values } : {}), ...(damageImmunities.values.length ? { damageImmunities: damageImmunities.values } : {}), ...(conditionImmunities.length ? { conditionImmunities } : {}), ...(sensesResult.senses.length ? { senses: sensesResult.senses } : {}), ...(languages.length ? { languages } : {}), ...(passivePerception !== undefined ? { passivePerception } : {}), challengeRating, ...(experiencePoints !== undefined ? { experiencePoints } : {}), ...(proficiencyBonus !== undefined ? { proficiencyBonus } : {}), ...(traits?.length ? { traits } : {}), ...(spellcasting ? { spellcasting } : {}), ...(innateSpellcasting ? { innateSpellcasting } : {}), ...(actions.length ? { actions } : {}), ...(bonusActions.length ? { bonusActions } : {}), ...(reactions.length ? { reactions } : {}), ...(legendaryActions ? { legendaryActions } : {}), ...(lairActions?.length ? { lairActions } : {}), ...(regionalEffects?.length ? { regionalEffects } : {}), ...(Object.keys(additionalInfo).length ? { additionalInfo } : {}), ...(Object.keys(sourceText).length ? { sourceText } : {}), sourceRefs: [sourceReference(context, name)] };
  const image = imageReference(context, raw);
  return applyDisplayNameOverride({ id, name, sourceId: context.id, sourceEntryId, statBlock, ...(image?.url ? { image } : {}), ...(image?.omission ? { imageOmission: image.omission } : {}), fingerprint: fingerprint(statBlock), statFingerprint: statFingerprint(statBlock) });
}

export function fingerprint(statBlock) {
  const value = { name: normalizeName(statBlock.name), creatureType: statBlock.creatureType, size: statBlock.size, armorClass: statBlock.armorClass, hitPoints: statBlock.hitPoints, abilityScores: statBlock.abilityScores, challengeRating: statBlock.challengeRating };
  return sha256(JSON.stringify(value));
}

function statFingerprint(statBlock) {
  const value = { creatureType: statBlock.creatureType, size: statBlock.size, armorClass: statBlock.armorClass, hitPoints: statBlock.hitPoints, abilityScores: statBlock.abilityScores, challengeRating: statBlock.challengeRating };
  return sha256(JSON.stringify(value));
}

function canonicalize(value, key = "") {
  if (Array.isArray(value)) return value.map((item) => canonicalize(item));
  if (!asObject(value)) return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([property]) => property !== "id" && property !== "sourceRefs" && property !== "image" && !/image|attribution/i.test(property) && !(key === "sourceText" && /^(?:source|sourceId|sourceName)$/i.test(property)))
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([property, child]) => [property, canonicalize(child, property)]));
}

/** Fingerprint complete normalized content, excluding identity/provenance/media only. */
export function canonicalCreatureFingerprint(statBlock) {
  return sha256(JSON.stringify(canonicalize(statBlock)));
}

function sourcePriority(sourceId) {
  const value = String(sourceId ?? "");
  if (value.startsWith("5etools-2014-")) return 0;
  if (value.startsWith("5etools-current-")) return 1;
  return 2;
}

function mergeCanonicalRecords(preferred, other) {
  const sourceRefs = [...(preferred.statBlock.sourceRefs ?? []), ...(other.statBlock.sourceRefs ?? [])];
  const uniqueRefs = [...new Map(sourceRefs.map((ref) => [JSON.stringify(ref), ref])).values()];
  const images = [preferred.image, other.image].filter(Boolean);
  const uniqueImages = [...new Map(images.map((image) => [image.url, image])).values()];
  const sourceText = { ...(preferred.statBlock.sourceText ?? {}) };
  for (const [key, value] of Object.entries(other.statBlock.sourceText ?? {})) {
    if (sourceText[key] === undefined) sourceText[key] = value;
    else if (sourceText[key] !== value) sourceText[`merged.${slugify(other.sourceId)}.${key}`] = value;
  }
  if (uniqueImages.length > 1) sourceText.imageReferences = JSON.stringify(uniqueImages);
  return {
    ...preferred,
    statBlock: { ...preferred.statBlock, ...(Object.keys(sourceText).length ? { sourceText } : {}), sourceRefs: uniqueRefs },
    ...(uniqueImages.length ? { image: uniqueImages[0] } : {}),
  };
}

function sourceIsVerified(source) { return source.redistributable === true && Boolean(source.license); }

function collectAliasPairs(value) {
  if (Array.isArray(value)) return value.flatMap((entry) => {
    if (!asObject(entry)) return [];
    const alias = entry.aliasEnglish ?? entry.alias ?? entry.name;
    const canonical = entry.stableId ?? entry.reusedStableId ?? entry.canonicalId ?? entry.canonical;
    return typeof alias === "string" && (typeof canonical === "string" || typeof canonical === "number") ? [[alias, String(canonical)]] : [];
  });
  if (!asObject(value)) return [];
  const pairs = [];
  if (Array.isArray(value.aliases)) pairs.push(...collectAliasPairs(value.aliases));
  if (Array.isArray(value.bookTextCollapsed)) pairs.push(...collectAliasPairs(value.bookTextCollapsed));
  if (value.aliases || value.bookTextCollapsed) return pairs;
  for (const [alias, canonical] of Object.entries(value)) {
    if (typeof canonical === "string" || typeof canonical === "number") pairs.push([alias, String(canonical)]);
  }
  return pairs;
}

function existingBaseline(existing = {}) {
  const names = new Set((existing.names ?? []).map(normalizeName).filter(Boolean)), ids = new Set((existing.ids ?? []).map(String));
  const aliases = new Map();
  for (const [alias, canonical] of collectAliasPairs(existing.aliases)) {
    const normalized = normalizeName(alias);
    if (normalized) aliases.set(normalized, canonical);
  }
  for (const record of existing.records ?? []) { if (record?.name) names.add(normalizeName(record.name)); if (record?.id) ids.add(String(record.id)); }
  return { names, ids, aliases, readErrors: existing.readErrors ?? [] };
}

export function namesFromSourceText(text) {
  const names = [];
  for (const line of String(text).split(/\r?\n/)) { const match = line.match(/^ {4}["']name["']\s*:\s*["']([^"']+)["']/); if (match) names.push(match[1]); }
  return names;
}

export async function readExistingBaseline(options = {}) {
  const baseline = { names: [...(options.names ?? [])], ids: [...(options.ids ?? [])], records: [...(options.records ?? [])], aliases: { ...(options.aliases ?? {}) } };
  for (const path of options.paths ?? []) try {
    const text = await readFile(path, "utf8");
    baseline.names.push(...namesFromSourceText(text));
    if (path.endsWith("src/data/creatures/catalog.ts") || path.endsWith("/catalog.ts")) {
      const marker = text.indexOf("const parsedCreatures:");
      const start = text.indexOf("= [", marker) + 2;
      const end = text.indexOf("\n\nconst convertSpeeds", start);
      if (marker >= 0 && start > 1 && end > start) {
        const json = text.slice(start, end).trim().replace(/;$/, "").replace(/,\s*([\]}])/g, "$1");
        const records = JSON.parse(json);
        baseline.records.push(...records);
        baseline.ids.push(...records.map((record) => record.id).filter(Boolean));
      }
    }
  } catch (error) { baseline.readErrors ??= []; baseline.readErrors.push({ path, message: error instanceof Error ? error.message : String(error) }); }
  if (options.aliasesPath) try {
    const aliases = JSON.parse(await readFile(options.aliasesPath, "utf8"));
    for (const [alias, canonical] of collectAliasPairs(aliases)) baseline.aliases[alias] = canonical;
  } catch (error) { baseline.readErrors ??= []; baseline.readErrors.push({ path: options.aliasesPath, message: error instanceof Error ? error.message : String(error) }); }
  return baseline;
}

export async function importCreatures({ sources = [], existing = {}, allowUnverified = false, imageIndex } = {}) {
  const baseline = existingBaseline(existing), output = [], omissions = [], referencesById = new Map(), imageOmissions = [], duplicates = [], collisions = [], sourceAudit = [], seenIds = new Map(), seenFingerprints = new Map(), seenNames = new Map();
  const omissionClasses = Object.fromEntries(OMISSION_CLASSES.map((name) => [name, 0]));
  const orderedSources = [...sources].sort((a, b) => String(a.id).localeCompare(String(b.id)) || String(a.path).localeCompare(String(b.path)));
  for (const source of orderedSources) {
    const audit = { id: source.id, name: source.name ?? source.id, path: source.reportPath ?? source.url ?? source.path, ...(source.url ? { url: source.url } : {}), ...(source.license ? { license: source.license } : {}), licenseStatus: source.licenseStatus ?? (sourceIsVerified(source) ? "verified" : source.license ? "declared-not-verified" : "unknown"), restrictions: Array.isArray(source.restrictions) ? source.restrictions : [], adapter: source.adapter ?? "auto", verified: sourceIsVerified(source), input: 0, converted: 0, withheld: 0, pendingInheritance: 0, omissionsByClass: {}, images: 0, errors: [] };
    const recordOmission = (raw, omission) => {
      const classification = classifyOmission(raw, omission);
      const annotated = { sourceId: source.id, sourcePath: source.reportPath ?? source.path, ...(raw ? omissionSourceMetadata(raw) : {}), ...omission, classification };
      omissions.push(annotated);
      if (annotated.name && annotated.sourceEntryId) referencesById.set(annotated.id ?? `imported-${slugify(source.id)}-${slugify(annotated.sourceEntryId)}`, referenceFromOmission(raw, source, annotated, classification));
      omissionClasses[classification] += 1;
      audit.omissionsByClass[classification] = (audit.omissionsByClass[classification] ?? 0) + 1;
      audit.withheld += 1;
      if (classification === "unresolved-inheritance") audit.pendingInheritance += 1;
    };
    if (!source.id || !source.path) { audit.errors.push("source-id-and-path-required"); sourceAudit.push(audit); continue; }
    for (const error of source.resolverErrors ?? []) { audit.errors.push(`five-tools-copy:${error.code ?? "error"}:${error.message ?? ""}`); recordOmission(undefined, { sourceEntryId: error.key ?? error.path, name: error.name, reason: "five-tools-copy-error", code: error.code, details: error }); }
    let document;
    try {
      if (source.records) document = { monster: source.records };
      else {
        const text = await readFile(resolveConfiguredPath(source.path), "utf8");
        document = source.format === "markdown" || source.format === "text" ? text : JSON.parse(text);
      }
    } catch (error) { audit.errors.push(error instanceof Error ? error.message : String(error)); sourceAudit.push(audit); continue; }
    const extracted = extractRecords(document, source.adapter ?? "auto"); if (extracted.error) audit.errors.push(extracted.error);
    const sourceContext = imageIndex ? { ...source, imageIndex: imageIndex.records, imageBaseUrl: source.imageBaseUrl ?? imageIndex.imageBaseUrl } : source;
    for (const [index, raw] of extracted.records.entries()) {
      audit.input += 1;
      if (source.skipInherited && (raw?._copy || raw?._mod)) { recordOmission(raw, { sourceEntryId: parseSourceId(source, raw, index), name: asString(raw?.name ?? raw?.title), reason: "pending-five-tools-inheritance", fields: [raw._copy ? "_copy" : undefined, raw._mod ? "_mod" : undefined].filter(Boolean) }); continue; }
      const normalized = normalizeCreature(raw, sourceContext, index);
      if (normalized.omission) { recordOmission(raw, normalized.omission); continue; }
      audit.converted += 1; const nameKey = normalizeName(normalized.name);
      if (normalized.imageOmission) { imageOmissions.push({ id: normalized.id, name: normalized.name, sourceId: source.id, reason: normalized.imageOmission }); delete normalized.imageOmission; }
      if (normalized.image) audit.images += 1;
      if (baseline.aliases.has(nameKey)) { duplicates.push({ id: normalized.id, name: normalized.name, sourceId: source.id, reason: "existing-priority-alias", keptId: baseline.aliases.get(nameKey) }); audit.withheld += 1; continue; }
      if (baseline.ids.has(normalized.id) || baseline.names.has(nameKey)) { duplicates.push({ id: normalized.id, name: normalized.name, sourceId: source.id, reason: "existing-priority" }); audit.withheld += 1; continue; }
      if (!sourceIsVerified(source) && !allowUnverified) { recordOmission(raw, { id: normalized.id, name: normalized.name, reason: "source-license-unverified" }); continue; }
      const priorId = seenIds.get(normalized.id); if (priorId) { duplicates.push({ id: normalized.id, name: normalized.name, sourceId: source.id, reason: "duplicate-source-id", keptId: priorId }); audit.withheld += 1; continue; }
      const priorFingerprint = seenFingerprints.get(normalized.fingerprint); if (priorFingerprint) collisions.push({ name: normalized.name, sourceId: source.id, keptId: priorFingerprint, candidateId: normalized.id, reason: "same-statistics-retained", statFingerprint: normalized.statFingerprint });
      const priorName = seenNames.get(nameKey); if (priorName) collisions.push({ name: normalized.name, sourceId: source.id, keptId: priorName, candidateId: normalized.id, reason: "ambiguous-name-retained" });
      seenIds.set(normalized.id, normalized.id); seenFingerprints.set(normalized.fingerprint, normalized.id); seenNames.set(nameKey, normalized.id); output.push(normalized);
    }
    sourceAudit.push(audit);
  }
  const canonicalGroups = new Map(), mergedIds = new Set(), canonicalOutput = [];
  for (const candidate of output) {
    const key = `${normalizeName(candidate.name)}|${canonicalCreatureFingerprint(candidate.statBlock)}`;
    const prior = canonicalGroups.get(key);
    if (!prior) {
      canonicalGroups.set(key, { index: canonicalOutput.length, record: candidate });
      canonicalOutput.push(candidate);
      continue;
    }
    const preferred = sourcePriority(candidate.sourceId) < sourcePriority(prior.record.sourceId) ? candidate : prior.record;
    const other = preferred === candidate ? prior.record : candidate;
    const merged = mergeCanonicalRecords(preferred, other);
    canonicalOutput[prior.index] = merged;
    canonicalGroups.set(key, { index: prior.index, record: merged });
    const discarded = preferred === candidate ? prior.record : candidate;
    mergedIds.add(discarded.id);
    duplicates.push({ id: discarded.id, name: discarded.name, sourceId: discarded.sourceId, reason: "identical-canonical-merged", keptId: preferred.id, keptSourceId: preferred.sourceId });
    const sourceAuditEntry = sourceAudit.find((entry) => entry.id === discarded.sourceId);
    if (sourceAuditEntry) sourceAuditEntry.withheld += 1;
  }
  const finalCollisions = collisions.filter((collision) => !mergedIds.has(collision.candidateId));
  canonicalOutput.sort((a, b) => a.id.localeCompare(b.id));
  const references = [...referencesById.values()].sort((left, right) => left.id.localeCompare(right.id));
  const identifiableOmissions = omissions.filter((omission) => Boolean(omission.name && omission.sourceEntryId)).length;
  return { schemaVersion: 1, records: canonicalOutput, references, audit: { input: sourceAudit.reduce((sum, item) => sum + item.input, 0), converted: sourceAudit.reduce((sum, item) => sum + item.converted, 0), accepted: canonicalOutput.length, references: references.length, referenceCoverage: { identifiableOmissions, references: references.length, omissionsWithoutReference: Math.max(0, identifiableOmissions - references.length), suppressedExactDuplicates: 0 }, duplicates: duplicates.length, collisions: finalCollisions.length, omissions: omissions.length, omissionsByClass: omissionClasses, pendingInheritance: sourceAudit.reduce((sum, item) => sum + item.pendingInheritance, 0), images: canonicalOutput.filter((record) => record.image).length, imageOmissions: imageOmissions.length }, sources: sourceAudit, duplicates, collisions: finalCollisions, omissions, imageOmissions, baseline: { names: baseline.names.size, ids: baseline.ids.size, aliases: baseline.aliases.size, readErrors: baseline.readErrors ?? [] } };
}

function parseArgs(args) {
  const result = {};
  for (let index = 0; index < args.length; index += 1) { const arg = args[index]; if (!arg.startsWith("--")) continue; const key = arg.slice(2).replaceAll("-", "_"); if (key === "allow_unverified") result.allowUnverified = true; else if (key === "allow_empty") result.allowEmpty = true; else { result[key] = args[index + 1]; index += 1; } }
  return result;
}

async function resolveFiveToolsSources(sources) {
  const candidates = sources.filter((source) => source.adapter === "5etools" && !source.skipInherited);
  if (!candidates.length) return sources;
  const recordsBySource = new Map(candidates.map((source) => [source.id, []])), errorsBySource = new Map(candidates.map((source) => [source.id, []])), ready = new Set();
  const groups = new Map();
  for (const source of candidates) { const key = source.family ?? source.url ?? source.id; groups.set(key, [...(groups.get(key) ?? []), source]); }
  for (const group of groups.values()) {
    const ownSourceIds = new Set(group.map((source) => source.id));
    const copyLookupFamilies = new Set(group.flatMap((source) => Array.isArray(source.copyLookupFamilies) ? source.copyLookupFamilies : []));
    const lookupSources = [...group, ...candidates.filter((source) => copyLookupFamilies.has(source.family) && !ownSourceIds.has(source.id))];
    const files = [], sourceByRef = new Map(), documentsByRef = new Map(), originByKey = new Map(), ownKeys = new Set();
    let templates;
    const templateSource = group.find((source) => source.templatePath);
    if (templateSource) {
      try { templates = JSON.parse(await readFile(resolveConfiguredPath(templateSource.templatePath), "utf8")); }
      catch { templates = undefined; }
    }
    for (const source of lookupSources) {
      const sourceRef = source.reportPath ?? source.path;
      try {
        const document = source.records ? { monster: source.records } : JSON.parse(await readFile(resolveConfiguredPath(source.path), "utf8"));
        files.push({ sourceRef, data: document }); sourceByRef.set(sourceRef, source); documentsByRef.set(sourceRef, document); ready.add(source.id);
        for (const record of extractRecords(document, "5etools").records) {
          const key = fiveToolsKey(record?.name, record?.source);
          if (!key) continue;
          if (ownSourceIds.has(source.id)) { ownKeys.add(key); if (!originByKey.has(key)) originByKey.set(key, source); }
        }
      } catch { sourceByRef.set(sourceRef, source); }
    }
    if (!files.length) continue;
    const resolved = resolveFiveToolsCopies({ files, templates });
    for (const record of resolved.records) {
      const key = fiveToolsKey(record?.name, record?.source);
      if (!ownKeys.has(key)) continue;
      const source = originByKey.get(key) ?? group[0]; recordsBySource.get(source.id)?.push(record);
    }
    for (const error of resolved.errors) {
      const owner = group.find((source) => String(error.path ?? "").startsWith(String(source.reportPath ?? source.path))) ?? sourceByRef.get(String(error.path ?? "").split("#")[0]);
      if (!owner || !ownSourceIds.has(owner.id)) continue;
      if (error.code === "duplicate-key") {
        const marker = String(error.path ?? "").match(/#(\d+)$/), sourceRef = String(error.path ?? "").replace(/#\d+$/, ""), recordIndex = marker ? Number(marker[1]) : NaN;
        const raw = Number.isInteger(recordIndex) ? extractRecords(documentsByRef.get(sourceRef), "5etools").records[recordIndex] : undefined;
        if (raw) { recordsBySource.get(owner.id)?.push({ ...raw, __sourceEntrySuffix: String(recordIndex + 1) }); continue; }
      }
      errorsBySource.get(owner.id)?.push(error);
    }
  }
  return sources.map((source) => {
    if (!recordsBySource.has(source.id)) return source;
    return ready.has(source.id) ? { ...source, records: recordsBySource.get(source.id), resolverErrors: errorsBySource.get(source.id), skipInherited: false } : source;
  });
}

export async function runCli(args = process.argv.slice(2)) {
  const options = parseArgs(args), configPath = resolve(options.config ?? DEFAULT_CONFIG);
  let config; try { config = JSON.parse(await readFile(configPath, "utf8")); } catch (error) { throw new Error(`Não foi possível ler a configuração ${configPath}: ${error instanceof Error ? error.message : String(error)}`); }
  const existing = await readExistingBaseline({ ...(config.existing ?? {}), aliasesPath: config.existing?.aliasesPath ? resolve(config.existing.aliasesPath) : undefined, paths: config.existing?.paths ?? [resolve(HERE, "../../src/data/creatures/catalog.ts"), resolve(HERE, "../../src/data/correto/creatures.ts")] });
  const configuredSources = [...(config.sources ?? []), ...(await expandSourceDirectories(config.sourceDirectories ?? []))];
  if (configuredSources.length === 0 && !options.allowEmpty) throw new Error("Nenhuma fonte local configurada; recusando substituir catálogo. Forneça sources.json ou use --allow-empty para gerar saída vazia.");
  let imageIndex;
  if (config.imageIndexPath) {
    const imageIndexDocument = JSON.parse(await readFile(resolve(config.imageIndexPath), "utf8"));
    imageIndex = { imageBaseUrl: imageIndexDocument.imageBaseUrl, records: new Map((imageIndexDocument.records ?? []).filter((record) => record?.key).map((record) => [record.key, record])) };
  }
  const resolvedSources = await resolveFiveToolsSources(configuredSources);
  const result = await importCreatures({ sources: resolvedSources, existing, allowUnverified: Boolean(options.allowUnverified), imageIndex });
  if (!options.allowEmpty && result.sources.length > 0 && result.sources.every((source) => source.input === 0)) throw new Error("Nenhuma fonte local pôde ser lida; recusando substituir catálogo. Configure RPG_CREATURE_STAGING ou verifique os caminhos.");
  const outputPath = resolve(options.output ?? DEFAULT_OUTPUT), reportPath = resolve(options.report ?? DEFAULT_REPORT);
  const catalogDocument = { schemaVersion: result.schemaVersion, records: result.records, references: result.references, sources: result.sources, audit: result.audit };
  const reportDocument = { ...result };
  delete reportDocument.records;
  delete reportDocument.references;
  await writeFile(outputPath, `${JSON.stringify(catalogDocument)}\n`);
  await writeFile(reportPath, `${JSON.stringify(reportDocument)}\n`);
  return { outputPath, reportPath, result };
}

if (import.meta.url === `file://${process.argv[1]}`) runCli().then(({ outputPath, reportPath, result }) => { console.log(`accepted=${result.audit.accepted} duplicates=${result.audit.duplicates} collisions=${result.audit.collisions} omissions=${result.audit.omissions}`); console.log(`catalog=${outputPath}`); console.log(`report=${reportPath}`); }).catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
