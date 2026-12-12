/** Helpers compartilhados pelos adapters. Nunca inventam valores: ausente permanece ausente. */

export const FT_CM = 30.48;
export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
const ABILITY_ALIASES = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
export const DAMAGE_TYPES = new Set(["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"]);
export const SKILLS = new Set(["acrobatics", "animal-handling", "arcana", "athletics", "deception", "history", "insight", "intimidation", "investigation", "medicine", "nature", "perception", "performance", "persuasion", "religion", "sleight-of-hand", "stealth", "survival"]);
const CREATURE_TYPES = new Set(["aberration", "beast", "celestial", "construct", "dragon", "elemental", "fey", "fiend", "giant", "humanoid", "monstrosity", "ooze", "plant", "undead"]);
const SIZES = new Set(["tiny", "small", "medium", "large", "huge", "gargantuan"]);
const DICE_FACES = new Set([4, 6, 8, 10, 12, 20, 100]);

export const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
export const str = (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
export const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : undefined);
export const ftToCm = (feet) => Math.round(feet * FT_CM);
export const slug = (v) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Aceita string ou {name,key}/{value}. */
export const label = (v) => (isObject(v) ? str(v.name) ?? str(v.key) ?? str(v.value) : str(v));

export function abilityKey(key) {
  const k = String(key).toLowerCase();
  return ABILITIES.includes(k) ? k : ABILITY_ALIASES[k];
}

export function creatureType(v) {
  const t = label(v)?.toLowerCase();
  return t && CREATURE_TYPES.has(t) ? t : undefined;
}

export function size(v) {
  const t = label(v)?.toLowerCase();
  const full = { t: "tiny", s: "small", m: "medium", l: "large", h: "huge", g: "gargantuan" }[t] ?? t;
  return full && SIZES.has(full) ? full : undefined;
}

const CR_DECIMAL = { 0.125: [1, 8], 0.25: [1, 4], 0.5: [1, 2] };
/** ND como fração; null só quando a fonte imprime "—"; undefined quando ausente/ilegível. */
export function challenge({ text, decimal }) {
  const t = str(text) ?? (typeof decimal === "number" ? undefined : str(decimal));
  if (t === "—" || t === "-") return null;
  const frac = t?.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) return { numerator: Number(frac[1]), denominator: Number(frac[2]) };
  const n = num(t) ?? num(decimal);
  if (n === undefined) return undefined;
  if (Number.isInteger(n)) return { numerator: n, denominator: 1 };
  const known = CR_DECIMAL[n];
  return known ? { numerator: known[0], denominator: known[1] } : undefined;
}

/** "poison, fire" / ["poison", {name:"Fire"}] -> tipos tipados + texto que não cabe no enum. */
export function damageList(value) {
  if (value === undefined || value === null) return {};
  const items = (Array.isArray(value) ? value : String(isObject(value) ? value.as_string ?? "" : value).split(/[;,]/)).map(label).filter(Boolean);
  const typed = [], rest = [];
  for (const item of items) (DAMAGE_TYPES.has(item.toLowerCase()) ? typed : rest).push(item);
  return { typed: typed.map((t) => t.toLowerCase()), rest };
}

export function conditionList(value) {
  if (value === undefined || value === null) return undefined;
  const items = (Array.isArray(value) ? value : String(value).split(/[;,]/)).map(label).filter(Boolean);
  return items.length ? items.map((s) => s.toLowerCase()) : undefined;
}

export function diceFromParts(count, faces) {
  const q = num(count), f = num(faces);
  return q !== undefined && q > 0 && f !== undefined && DICE_FACES.has(f) ? { quantity: q, faces: f } : undefined;
}

export function parseDice(text) {
  const m = String(text ?? "").match(/(\d+)\s*d\s*(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (!m) return {};
  return { formula: diceFromParts(m[1], m[2]), flatBonus: m[3] ? Number(m[4]) * (m[3] === "-" ? -1 : 1) : undefined };
}

/** "30 ft., fly 60 ft. (hover), swim 40 ft." */
export function parseSpeedText(text) {
  const out = {}; let matched = false;
  const kinds = { walk: "walkCm", climb: "climbCm", swim: "swimCm", fly: "flyCm", burrow: "burrowCm" };
  for (const part of String(text).split(/[,;]/)) {
    const m = part.trim().match(/^(?:(walk|climb|swim|fly|burrow)\s+)?(\d+)\s*(?:ft\.?|feet)/i);
    if (!m) continue;
    matched = true; out[kinds[(m[1] ?? "walk").toLowerCase()]] = ftToCm(Number(m[2]));
    if (/hover/i.test(part)) out.hover = true;
  }
  return matched ? out : { sourceText: String(text) };
}

/** "darkvision 60 ft., passive Perception 12" */
export function parseSensesText(text) {
  const senses = []; let passivePerception; const rest = [];
  for (const part of String(text).split(/[;,]/).map((p) => p.trim()).filter(Boolean)) {
    const passive = part.match(/^passive\s+perception\s+(\d+)/i);
    if (passive) { passivePerception = Number(passive[1]); continue; }
    const m = part.match(/^([a-z ]+?)\s+(\d+)\s*(?:ft\.?|feet)\b(.*)$/i);
    if (m) {
      const description = str(m[3]?.replace(/^[\s.,;:]+|[\s.,;:]+$/g, ""));
      senses.push({ kind: m[1].trim().toLowerCase(), rangeCm: ftToCm(Number(m[2])), ...(description ? { description } : {}) });
    }
    else rest.push(part);
  }
  return { senses, passivePerception, rest };
}

export function httpsUrl(value) {
  const url = str(value);
  return url && /^https:\/\//i.test(url) ? url : undefined;
}

/** Remove chaves undefined/arrays vazios sem tocar em valores falsy legítimos (0, false, null). */
export function compact(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));
}

export function trait(item, index, prefix) {
  const name = str(item?.name) ?? `${prefix}-${index + 1}`;
  const description = str(item?.desc ?? item?.description ?? item?.text);
  return description ? { id: `${slug(name) || prefix}-${index + 1}`, name, description } : undefined;
}
