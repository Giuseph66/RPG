/**
 * Adapter Open5e v2 (`/v2/creatures/`). Entrada: um item de `results`.
 * Saída: { sourceEntryId, name, statBlock (sem id/sourceRefs), image?, source, sourceText?, unmapped }.
 * Campos ausentes ficam ausentes; o que não cabe no domínio vai para sourceText/unmapped.
 */
import { DAMAGE_TYPES, SKILLS, abilityKey, challenge, compact, conditionList, creatureType, damageList, diceFromParts, ftToCm, isObject, label, num, size, str, trait } from "./common.mjs";

const SPEED_KEYS = { walk: "walkCm", climb: "climbCm", swim: "swimCm", fly: "flyCm", burrow: "burrowCm" };
const SENSE_FIELDS = { darkvision_range: "darkvision", blindsight_range: "blindsight", tremorsense_range: "tremorsense", truesight_range: "truesight" };

function imageCandidate(value, resolveRelative = false) {
  const candidate = isObject(value) ? value.file_url ?? value.url ?? value.href : value;
  const url = str(candidate); if (!url) return undefined;
  if (/^https:\/\//i.test(url)) return url;
  if (resolveRelative) try { return new URL(url, "https://api.open5e.com/").href; } catch { return undefined; }
  return undefined;
}

function distanceCm(value, unit) {
  const n = num(value); if (n === undefined) return undefined;
  return /^m(eters?)?$/i.test(unit ?? "") ? Math.round(n * 100) : ftToCm(n);
}

function speeds(raw) {
  const s = raw.speed; if (!isObject(s)) return {};
  const out = {};
  for (const [key, field] of Object.entries(SPEED_KEYS)) if (num(s[key]) > 0) out[field] = distanceCm(s[key], s.unit);
  if (s.hover === true) out.hover = true;
  return out;
}

function senses(raw) {
  const out = [];
  for (const [field, kind] of Object.entries(SENSE_FIELDS)) if (num(raw[field]) > 0) out.push({ kind, rangeCm: ftToCm(num(raw[field])) });
  return out;
}

const dieFaces = (v) => String(v ?? "").replace(/^d/i, "");

function attackDamage(attack) {
  const entries = [];
  const type = label(attack.damage_type)?.toLowerCase();
  const formula = diceFromParts(attack.damage_die_count, dieFaces(attack.damage_die_type));
  const bonus = num(attack.damage_bonus);
  if (type && DAMAGE_TYPES.has(type) && (formula || bonus)) entries.push(compact({ formula, flatBonus: bonus || undefined, damageType: type }));
  const extraType = label(attack.extra_damage_type)?.toLowerCase();
  const extra = diceFromParts(attack.extra_damage_die_count, dieFaces(attack.extra_damage_die_type));
  if (extraType && DAMAGE_TYPES.has(extraType) && extra) entries.push(compact({ formula: extra, flatBonus: num(attack.extra_damage_bonus) || undefined, damageType: extraType }));
  return entries;
}

function action(item, index, prefix) {
  const base = trait(item, index, prefix); if (!base) return undefined;
  const attacks = Array.isArray(item.attacks) ? item.attacks.filter(isObject) : [];
  const first = attacks[0];
  const usage = item.uses_type ? `${String(item.uses_type).toLowerCase()}${num(item.uses_param) !== undefined ? ` ${item.uses_param}` : ""}` : undefined;
  return compact({
    ...base,
    attackBonus: first ? num(first.to_hit_mod) : undefined,
    reachCm: first && num(first.reach) ? ftToCm(num(first.reach)) : undefined,
    rangeCm: first && num(first.range) ? ftToCm(num(first.range)) : undefined,
    damage: attacks.flatMap(attackDamage),
    usage,
    ...(attacks.length === 0 ? { requiresManualResolution: true } : {}),
  });
}

export function adaptOpen5eV2(raw, context = {}) {
  const unmapped = [], sourceText = {};
  const name = str(raw?.name);
  const doc = isObject(raw?.document) ? raw.document : {};
  const sourceEntryId = str(raw?.key) ?? str(raw?.slug) ?? str(raw?.url);

  const abilityScores = {};
  for (const [k, v] of Object.entries(isObject(raw?.ability_scores) ? raw.ability_scores : {})) { const key = abilityKey(k), n = num(v); if (key && n !== undefined) abilityScores[key] = n; }
  const savingThrows = {};
  for (const [k, v] of Object.entries(isObject(raw?.saving_throws) ? raw.saving_throws : {})) { const key = abilityKey(k), n = num(v); if (key && n !== undefined) savingThrows[key] = n; }
  const skills = {};
  for (const [k, v] of Object.entries(isObject(raw?.skill_bonuses) ? raw.skill_bonuses : {})) {
    const key = k.toLowerCase().replaceAll("_", "-"), n = num(v);
    if (n === undefined) continue;
    if (SKILLS.has(key)) skills[key] = n; else sourceText[`skill:${k}`] = String(n);
  }

  const damage = {};
  for (const [field, out] of [["damage_vulnerabilities", "damageVulnerabilities"], ["damage_resistances", "damageResistances"], ["damage_immunities", "damageImmunities"]]) {
    const { typed, rest } = damageList(raw?.[field]);
    if (typed?.length) damage[out] = typed;
    if (rest?.length) sourceText[field] = rest.join(", ");
  }
  if (raw?.nonmagical_attack_immunity === true) sourceText.nonmagicalAttackImmunity = "true";

  const byType = { ACTION: [], BONUS_ACTION: [], REACTION: [], LEGENDARY_ACTION: [] };
  for (const [i, a] of (Array.isArray(raw?.actions) ? raw.actions : []).entries()) {
    const type = String(a?.action_type ?? "ACTION").toUpperCase();
    const converted = action(a, i, "action");
    if (!converted) continue;
    if (type === "LEGENDARY_ACTION" && num(a.legendary_action_cost) !== undefined) converted.usage = `cost ${a.legendary_action_cost}`;
    if (byType[type]) byType[type].push(converted); else { unmapped.push(`actions[${i}].action_type=${type}`); byType.ACTION.push(converted); }
  }

  const traits = (Array.isArray(raw?.traits) ? raw.traits : []).map((t, i) => trait(t, i, "trait")).filter(Boolean);
  const langs = isObject(raw?.languages) ? (Array.isArray(raw.languages.data) ? raw.languages.data.map(label).filter(Boolean) : []) : Array.isArray(raw?.languages) ? raw.languages.map(label).filter(Boolean) : [];
  if (!langs.length && isObject(raw?.languages) && str(raw.languages.as_string)) langs.push(str(raw.languages.as_string));

  if (num(raw?.normal_sight_range)) sourceText.normalSightRange = `${raw.normal_sight_range} ft.`;
  if (str(raw?.category)) sourceText.category = str(raw.category);
  if (Array.isArray(raw?.environments) && raw.environments.length) sourceText.environments = raw.environments.map(label).filter(Boolean).join(", ");
  if (isObject(raw?.illustration)) {
    if (str(raw.illustration.alt_text)) sourceText.imageAlt = str(raw.illustration.alt_text);
    if (str(raw.illustration.attribution)) sourceText.imageAttribution = str(raw.illustration.attribution);
  }

  const hasCr = raw?.challenge_rating_text !== undefined || raw?.challenge_rating_decimal !== undefined;
  const statBlock = compact({
    name,
    creatureType: creatureType(raw?.type),
    size: size(raw?.size),
    alignment: str(raw?.alignment),
    armorClass: num(raw?.armor_class),
    armorClassNote: str(raw?.armor_detail),
    hitPoints: num(raw?.hit_points) !== undefined ? compact({ average: num(raw.hit_points), hitDice: str(raw?.hit_dice) }) : undefined,
    speeds: speeds(raw),
    abilityScores,
    savingThrows: Object.keys(savingThrows).length ? savingThrows : undefined,
    skills: Object.keys(skills).length ? skills : undefined,
    ...damage,
    conditionImmunities: conditionList(raw?.condition_immunities),
    senses: senses(raw),
    passivePerception: num(raw?.passive_perception),
    languages: langs,
    challengeRating: hasCr ? challenge({ text: raw.challenge_rating_text, decimal: raw.challenge_rating_decimal }) : undefined,
    experiencePoints: num(raw?.experience_points),
    proficiencyBonus: num(raw?.proficiency_bonus),
    traits,
    actions: byType.ACTION,
    bonusActions: byType.BONUS_ACTION,
    reactions: byType.REACTION,
    // actionsPerTurn não é publicado pela API v2: não inventar; consumidor decide.
    legendaryActions: byType.LEGENDARY_ACTION.length ? { actions: byType.LEGENDARY_ACTION } : undefined,
  });

  const candidates = [raw?.image, raw?.image_url, raw?.token_image, ...(Array.isArray(raw?.images) ? raw.images.map((i) => (isObject(i) ? i.url ?? i.image : i)) : [])];
  const imageUrl = candidates.map((value) => imageCandidate(value)).find(Boolean) ?? imageCandidate(raw?.illustration, true);
  if (!imageUrl && (candidates.some(str) || raw?.illustration)) unmapped.push("image:not-https");

  return {
    sourceEntryId, name, statBlock,
    ...(imageUrl ? { image: { url: imageUrl } } : {}),
    source: compact({ sourceId: str(doc.key) ?? context.sourceId, sourceName: str(doc.display_name) ?? str(doc.name), url: str(raw?.url), license: str(doc.licenses?.[0]?.name) ?? str(doc.license), publisher: label(doc.publisher), section: name }),
    ...(Object.keys(sourceText).length ? { sourceText } : {}),
    unmapped,
  };
}
