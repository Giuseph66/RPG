/**
 * Adapter DM Toolkit. Formato textual 5e: velocidade/sentidos/imunidades como strings,
 * ações como [{name, desc}]. Mesma saída do adapter Open5e v2.
 * Limitação: sem payload real versionado no repo; chaves aceitas em snake_case/camelCase.
 */
import { DAMAGE_TYPES, SKILLS, abilityKey, challenge, compact, conditionList, creatureType, damageList, ftToCm, httpsUrl, isObject, label, num, parseDice, parseSensesText, parseSpeedText, size, str, trait } from "./common.mjs";

const pick = (raw, ...keys) => keys.map((k) => raw?.[k]).find((v) => v !== undefined && v !== null);

function unwrap(raw) {
  const data = isObject(raw?.data) ? raw.data : raw;
  const properties = isObject(data?.properties) ? data.properties : data;
  return { data, properties };
}

function textEntry(value, index, prefix) {
  if (typeof value === "string") {
    const text = value.trim(); if (!text) return undefined;
    const split = text.match(/^([^.!?]+)[.!?]\s*(.*)$/s);
    return trait({ name: split?.[1]?.trim() || `${prefix}-${index + 1}`, desc: split?.[2]?.trim() || text }, index, prefix);
  }
  if (!isObject(value)) return undefined;
  return trait({ name: value.name ?? value.Name, desc: value.desc ?? value.Desc ?? value.description ?? value.Description ?? value.text }, index, prefix);
}

function entryObject(value, index, prefix) {
  if (typeof value === "string") {
    const entry = textEntry(value, index, prefix);
    return entry ? { name: entry.name, desc: entry.description } : undefined;
  }
  if (!isObject(value)) return undefined;
  const name = str(value.name ?? value.Name) ?? `${prefix}-${index + 1}`;
  const desc = str(value.desc ?? value.Desc ?? value.description ?? value.Description ?? value.text) ?? name;
  return { ...value, name, desc };
}

function parseJsonList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return [];
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
}

function parseTextList(value) {
  if (Array.isArray(value)) return value;
  if (isObject(value) && Array.isArray(value.list)) return value.list;
  return [];
}

function legendaryUses(value) {
  for (const entry of parseTextList(value)) {
    const match = String(entry).match(/(?:uses|take)\D{0,20}(\d+)/i);
    if (match) return Number(match[1]);
  }
  return undefined;
}

function stringMap(value, accept) {
  const out = {}, rest = {};
  const entries = isObject(value) ? Object.entries(value) : String(value ?? "").split(",").map((p) => p.trim().match(/^([a-z -]+?)\s*([+-]\d+)$/i)).filter(Boolean).map((m) => [m[1], m[2]]);
  for (const [k, v] of entries) { const key = accept(k), n = num(String(v).replace(/^\+/, "")); if (n === undefined) continue; if (key) out[key] = n; else rest[k] = String(v); }
  return { out, rest };
}

function action(item, index, prefix) {
  const source = entryObject(item, index, prefix); if (!source) return undefined;
  const base = trait(source, index, prefix); if (!base) return undefined;
  const text = base.description;
  const hit = text.match(/(?:([+-]\d+)\s+to hit|attack roll\s*:\s*([+-]\d+))/i), directHit = num(source.attack_bonus ?? source.attackBonus ?? source.to_hit_mod ?? source["Hit Bonus"]);
  const reach = text.match(/reach\s+(\d+)\s*ft/i), directReach = num(source.reach) ?? num(String(source.Reach ?? "").match(/\d+/)?.[0]);
  const range = text.match(/range\s+(\d+)(?:\/\d+)?\s*ft/i), directRange = num(source.range) ?? num(String(source.Range ?? "").match(/\d+/)?.[0]);
  const damage = [];
  for (const m of text.matchAll(/\(([^)]*\d+\s*d\s*\d+[^)]*)\)\s+([a-z]+)\s+damage/gi)) {
    const type = m[2].toLowerCase(), { formula, flatBonus } = parseDice(m[1]);
    if (DAMAGE_TYPES.has(type) && formula) damage.push(compact({ formula, flatBonus, damageType: type }));
  }
  const directFormula = parseDice(source.damage ?? source.Damage);
  const directType = str(source.damage_type ?? source.damageType ?? source["Damage Type"])?.toLowerCase();
  if (directType && DAMAGE_TYPES.has(directType) && directFormula.formula) damage.push(compact({ formula: directFormula.formula, flatBonus: directFormula.flatBonus, damageType: directType }));
  const recharge = text.length && base.name.match(/\((Recharge [^)]+)\)/i)?.[1];
  const usage = base.name.match(/\((\d+\/Day[^)]*)\)/i)?.[1] ?? str(source.usage);
  return compact({
    ...base,
    attackBonus: hit ? Number(hit[1] ?? hit[2]) : directHit,
    reachCm: reach ? ftToCm(Number(reach[1])) : directReach !== undefined ? ftToCm(directReach) : undefined,
    rangeCm: range ? ftToCm(Number(range[1])) : directRange !== undefined ? ftToCm(directRange) : undefined,
    damage, recharge: recharge || undefined, usage,
    ...(hit ? {} : { requiresManualResolution: true }),
  });
}

const list = (raw, ...keys) => { const v = pick(raw, ...keys); return Array.isArray(v) ? v : []; };

export function adaptDmToolkit(raw, context = {}) {
  const { data, properties } = unwrap(raw);
  raw = properties;
  const unmapped = [], sourceText = {};
  const name = str(pick(data, "name", "title")) ?? str(pick(raw, "name", "title"));
  const sourceEntryId = str(pick(data, "id", "slug", "key")) ?? str(pick(raw, "id", "slug", "key")) ?? undefined;
  for (const [key, value] of [["description", data?.description], ["description_md", data?.description_md]]) if (str(value)) sourceText[key] = str(value);
  for (const [key, value] of [["initiative", raw?.initiative], ["creatureSubtype", raw?.creatureSubtype], ["gear", raw?.gear], ["xpInLair", raw?.xpInLair]]) if (value !== undefined && value !== null && str(String(value))) sourceText[key] = String(value);
  if (isObject(raw?.sourceMeta)) sourceText.sourceMeta = JSON.stringify(raw.sourceMeta);

  const scores = isObject(raw?.stats) ? raw.stats : isObject(raw?.ability_scores ?? raw?.abilityScores) ? (raw.ability_scores ?? raw.abilityScores) : raw;
  const abilityScores = {};
  for (const k of ["str", "dex", "con", "int", "wis", "cha", "strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"]) { const key = abilityKey(k), n = num(scores?.[k] ?? scores?.[k.toUpperCase()]); if (n !== undefined) abilityScores[key] = n; }

  const saves = stringMap(pick(raw, "saving_throws", "savingThrows", "saves", "Saving Throws"), abilityKey);
  const skillsParsed = stringMap(pick(raw, "skills", "Skills"), (k) => { const s = k.trim().toLowerCase().replaceAll(" ", "-").replaceAll("_", "-"); return SKILLS.has(s) ? s : undefined; });
  for (const [k, v] of Object.entries(skillsParsed.rest)) sourceText[`skill:${k}`] = v;

  const damage = {};
  for (const [field, out, alt] of [["damage_vulnerabilities", "damageVulnerabilities", "damageVulnerabilities"], ["damage_resistances", "damageResistances", "damageResistances"], ["damage_immunities", "damageImmunities", "damageImmunities"]]) {
    const value = pick(raw, field, alt);
    const { typed, rest } = damageList(value);
    if (typed?.length) damage[out] = typed;
    // Texto composto ("bludgeoning from nonmagical attacks") não cabe no enum: preservar integral.
    if (rest?.length) sourceText[field] = typeof value === "string" ? value : rest.join(", ");
  }

  const sensesRaw = pick(raw, "senses", "Senses");
  let senses, passive = num(pick(raw, "passive_perception", "passivePerception", "Passive Perception"));
  if (typeof sensesRaw === "string") { const p = parseSensesText(sensesRaw); senses = p.senses; passive ??= p.passivePerception; if (p.rest.length) sourceText.senses = p.rest.join(", "); }
  else if (isObject(sensesRaw)) { passive ??= num(sensesRaw.passive_perception ?? sensesRaw.passivePerception); senses = Object.entries(sensesRaw).filter(([k, v]) => !["passive_perception", "passivePerception"].includes(k) && num(v) > 0).map(([kind, v]) => ({ kind, rangeCm: ftToCm(num(v)) })); }

  const speedRaw = pick(raw, "speed", "Speed");
  const speeds = typeof speedRaw === "string" ? parseSpeedText(speedRaw) : isObject(speedRaw) ? Object.fromEntries([
    ...Object.entries({ walk: "walkCm", climb: "climbCm", swim: "swimCm", fly: "flyCm", burrow: "burrowCm" }).filter(([k]) => num(speedRaw[k]) > 0).map(([k, f]) => [f, ftToCm(num(speedRaw[k]))]),
    ...(speedRaw.hover === true ? [["hover", true]] : []),
  ]) : {};

  const ac = pick(raw, "armor_class", "armorClass", "ac", "AC");
  const acObject = Array.isArray(ac) ? ac.find((item) => isObject(item)) : isObject(ac) ? ac : undefined;
  const acValue = acObject ? pick(acObject, "value", "ac", "armorClass") : ac;
  const acNumber = num(acValue) ?? num(String(acValue ?? "").match(/^\d+/)?.[0]);
  const acNote = typeof acValue === "string" ? str(acValue.match(/\(([^)]+)\)/)?.[1]) : str(acObject?.name ?? acObject?.desc ?? acObject?.description) ?? str(pick(raw, "armor_desc", "armorDesc"));
  if (ac !== undefined && acNumber === undefined) sourceText.armorClass = typeof ac === "string" ? ac : JSON.stringify(ac);
  const hp = pick(raw, "hit_points", "hitPoints", "hp", "HP");
  const hpObject = Array.isArray(hp) ? hp.find((item) => isObject(item)) : isObject(hp) ? hp : undefined;
  const hpNumber = hpObject ? num(hpObject.average ?? hpObject.value ?? hpObject.hp) : num(hp) ?? num(String(hp ?? "").match(/^\d+/)?.[0]);
  const hitDice = str(pick(raw, "hit_dice", "hitDice")) ?? (isObject(hp) ? str(hp.formula) : typeof hp === "string" ? str(hp.match(/\(([^)]+)\)/)?.[1]) : undefined);
  if (hitDice && hpNumber === undefined) sourceText.hitDice = hitDice;

  const langRaw = pick(raw, "languages", "Languages");
  const languages = Array.isArray(langRaw) ? langRaw.map(label).filter(Boolean) : isObject(langRaw) ? (Array.isArray(langRaw.data) ? langRaw.data.map(label).filter(Boolean) : str(langRaw.as_string) ? [str(langRaw.as_string)] : []) : str(langRaw) ? [str(langRaw)] : [];

  const legendaryRaw = pick(raw, "legendary_actions", "legendaryActions");
  const challengeRaw = pick(raw, "challenge_rating", "challengeRating", "challenge", "cr", "Challenge Rating");
  const cr = isObject(challengeRaw) ? pick(challengeRaw, "rating", "value", "cr", "crValue") : challengeRaw;
  const sourceTraits = list(raw, "traits", "special_abilities", "specialAbilities").length ? list(raw, "traits", "special_abilities", "specialAbilities") : parseJsonList(pick(raw, "data-Traits"));
  const actionsRaw = pick(raw, "actions");
  const sourceActions = parseTextList(actionsRaw).length ? parseTextList(actionsRaw) : parseJsonList(actionsRaw);
  if (actionsRaw !== undefined && sourceActions.length === 0) sourceText.actions = typeof actionsRaw === "string" ? actionsRaw : JSON.stringify(actionsRaw);
  const legacyActions = parseJsonList(pick(raw, "data-Actions"));
  const sourceReactions = list(raw, "reactions");
  const legacyLegendary = parseJsonList(pick(raw, "data-Legendary Actions"));
  const legendaryEntries = parseTextList(legendaryRaw).length ? parseTextList(legendaryRaw) : parseJsonList(legendaryRaw).length ? parseJsonList(legendaryRaw) : legacyLegendary;
  const hasLegendaryHeader = typeof legendaryEntries[0] === "string" && /legendary action|can take \d+/i.test(legendaryEntries[0]);
  const explicitLegendaryUses = num(pick(raw, "legendary_actions_per_turn", "legendaryActionsPerTurn", "data-LANum"));
  const legendaryActionsPerTurn = explicitLegendaryUses ?? (hasLegendaryHeader ? legendaryUses(legendaryEntries) : undefined);
  const legendaryDescription = str(pick(raw, "legendary_desc", "legendaryDescription")) ?? (hasLegendaryHeader ? legendaryEntries[0] : undefined);
  const legendaryStart = hasLegendaryHeader ? 1 : 0;
  for (const [key, value] of [["legendary_desc", raw?.legendary_desc], ["legendary_actions_per_turn", raw?.legendary_actions_per_turn]]) {
    if (value !== undefined && value !== null && !sourceText[key]) sourceText[key] = typeof value === "string" ? value : JSON.stringify(value);
  }

  const statBlock = compact({
    name,
    creatureType: creatureType(pick(raw, "creatureType", "type", "Type")),
    size: size(pick(raw, "size", "Size")),
    alignment: str(pick(raw, "alignment", "Alignment")),
    armorClass: acNumber,
    armorClassNote: acNote,
    hitPoints: hpNumber !== undefined ? compact({ average: hpNumber, hitDice }) : undefined,
    speeds,
    abilityScores,
    savingThrows: Object.keys(saves.out).length ? saves.out : undefined,
    skills: Object.keys(skillsParsed.out).length ? skillsParsed.out : undefined,
    ...damage,
    conditionImmunities: conditionList(pick(raw, "condition_immunities", "conditionImmunities")),
    senses,
    passivePerception: passive,
    languages,
    challengeRating: cr === undefined ? undefined : challenge({ text: typeof cr === "string" ? cr : undefined, decimal: typeof cr === "number" ? cr : undefined }),
    experiencePoints: num(pick(raw, "xp", "experience_points", "experiencePoints", "data-XP")),
    proficiencyBonus: num(pick(raw, "proficiency_bonus", "proficiencyBonus")),
    traits: sourceTraits.map((t, i) => textEntry(t, i, "trait")).filter(Boolean),
    actions: [...sourceActions, ...legacyActions].map((a, i) => action(a, i, "action")).filter(Boolean),
    bonusActions: list(raw, "bonus_actions", "bonusActions").map((a, i) => action(a, i, "bonus")).filter(Boolean),
    reactions: sourceReactions.map((a, i) => action(a, i, "reaction")).filter(Boolean),
    legendaryActions: legendaryEntries.length ? compact({ actionsPerTurn: legendaryActionsPerTurn, description: legendaryDescription, actions: legendaryEntries.slice(legendaryStart).map((a, i) => action(a, i, "legendary")).filter(Boolean) }) : undefined,
  });

  for (const [index, rawAction] of [...sourceActions, ...legacyActions].entries()) {
    const object = isObject(rawAction) ? rawAction : {};
    const formula = parseDice(object.damage ?? object.Damage);
    const type = str(object.damage_type ?? object.damageType ?? object["Damage Type"])?.toLowerCase();
    if (formula.formula && (!type || !DAMAGE_TYPES.has(type))) sourceText[`actionDamage.${index}`] = JSON.stringify(rawAction);
  }

  const candidates = [pick(raw, "image", "image_url", "imageUrl", "img_url", "token_url", "tokenUrl", "Token"), pick(data, "image", "image_url", "imageUrl", "img_url", "token_url", "tokenUrl")];
  const imageUrl = candidates.map(httpsUrl).find(Boolean);
  if (!imageUrl && candidates.some(str)) unmapped.push("image:not-https");

  const sourceName = str(pick(data, "source", "book")) ?? str(pick(raw, "source", "book"));
  return {
    sourceEntryId, name, statBlock,
    ...(imageUrl ? { image: { url: imageUrl } } : {}),
    source: compact({ sourceId: context.sourceId, sourceName, url: str(pick(data, "url", "source_url")) ?? str(pick(raw, "url", "source_url")), publisher: label(data?.publisher), section: name }),
    ...(Object.keys(sourceText).length ? { sourceText } : {}),
    unmapped,
  };
}
