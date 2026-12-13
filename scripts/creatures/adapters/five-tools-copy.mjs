/**
 * Resolve 5etools `monster._copy` records without changing the source data.
 *
 * This module deliberately returns an audit instead of silently approximating
 * an unsupported copy operation. The main importer can then withhold records
 * whose stat block would not be faithful.
 */

const COPY_MODES = new Set([
  "replaceTxt",
  "replaceArr",
  "renameArr",
  "replaceName",
  "appendArr",
  "prependArr",
  "insertArr",
  "removeArr",
  "appendIfNotExistsArr",
  "replaceSpells",
  "addSpells",
  "removeSpells",
  "addSkills",
  "setProp",
  "addSenses",
  "maxSize",
  "scalarMultXp",
  "scalarMultProp",
  "prefixSuffixStringProp",
  "scalarAddProp",
  "scalarAddHit",
  "scalarAddDc",
]);

const COPY_ENTRY_PROPS = ["action", "bonus", "reaction", "trait", "legendary", "mythic", "variant", "spellcasting", "actionHeader", "bonusHeader", "reactionHeader", "legendaryHeader", "mythicHeader"];
const PRESERVE_BASE_PROPS = new Set([
  "page",
  "otherSources",
  "referenceSources",
  "srd",
  "srd52",
  "basicRules",
  "basicRules2024",
  "reprintedAs",
  "hasFluff",
  "hasFluffImages",
  "hasToken",
  "tokenCredit",
  "tokenCustom",
  "foundryTokenScale",
  "altArt",
  "_versions",
  // Monster-specific preserve requirements from DataUtil.monster.
  "legendaryGroup",
  "environment",
  "soundClip",
  "variant",
  "dragonCastingColor",
  "familiar",
]);

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const clone = (value) => (typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value)));

function nonEmpty(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** Case-insensitive identity used only for `_copy` lookup; source data stays unchanged. */
export function fiveToolsKey(name, source) {
  const n = nonEmpty(name);
  const s = nonEmpty(source);
  return n && s ? `${n.normalize("NFC").toLocaleLowerCase("en-US")}|${s.normalize("NFC").toLocaleLowerCase("en-US")}` : undefined;
}

function entriesFromDocument(data) {
  if (Array.isArray(data)) return data;
  if (!isObject(data)) return [];
  for (const key of ["monster", "monsters", "creatures", "results"]) if (Array.isArray(data[key])) return data[key];
  return [];
}

function refsFromFiles(files) {
  return (files ?? []).flatMap((file, fileIndex) => entriesFromDocument(file?.data ?? file).map((record, recordIndex) => ({
    id: `${fileIndex}:${recordIndex}`,
    record,
    fileIndex,
    recordIndex,
    sourceRef: file?.sourceRef ?? file?.path ?? `file-${fileIndex + 1}`,
  })));
}

function failure(code, ref, message, details = {}) {
  return { code, key: fiveToolsKey(ref?.record?.name, ref?.record?.source), name: ref?.record?.name, source: ref?.record?.source, path: `${ref?.sourceRef ?? "input"}#${ref?.recordIndex ?? 0}`, message, ...details };
}

function itemName(value) {
  return isObject(value) ? nonEmpty(value.name) : typeof value === "string" ? value : undefined;
}

function listValue(value) {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function sameValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function abilityModifier(score) {
  const value = Number(score);
  return Number.isFinite(value) ? Math.floor((value - 10) / 2) : 0;
}

function challengeNumber(value) {
  const raw = isObject(value) ? value.cr ?? value.value : value;
  if (typeof raw === "string" && raw.includes("/")) {
    const [numerator, denominator] = raw.split("/").map(Number);
    return denominator ? numerator / denominator : 0;
  }
  const number = Number(raw);
  return Number.isFinite(number) ? number : 0;
}

function proficiencyBonus(cr) {
  const number = challengeNumber(cr);
  return Math.max(2, Math.floor((number - 1) / 4) + 2);
}

function shortName(record, { titleCase = false } = {}) {
  const name = String(record?.name ?? "");
  const isNamedCreature = Boolean(record?.isNamedCreature);
  const prefix = isNamedCreature ? "" : titleCase ? "The " : "the ";
  if (record?.shortName === true) return `${prefix}${name}`;

  if (record?.shortName) {
    const value = String(record.shortName);
    if (!prefix && titleCase) return value.replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase("en-US"));
    return `${prefix}${isNamedCreature ? value : value.toLowerCase()}`;
  }

  const base = name
    .split(",")[0]
    .replace(/(?:adult|ancient|young) \w+ (dragon|dracolich)/giu, "$1");
  const value = isNamedCreature ? base.split(" ")[0] : base.toLowerCase();
  return `${prefix}${value}`;
}

function resolveVariableString(value, record) {
  return value.replace(/<\$(?<variable>[^$]+)\$>/gu, (match, variable) => {
    const [mode, detail] = variable.split("__");
    const ability = detail?.toLowerCase();
    if (mode === "name") return record.name ?? match;
    if (mode === "short_name") return shortName(record);
    if (mode === "title_short_name") return shortName(record, { titleCase: true });
    if (mode === "spell_dc" || mode === "dc") return String(8 + abilityModifier(record[ability]) + proficiencyBonus(record.cr));
    if (mode === "to_hit") return signed(proficiencyBonus(record.cr) + abilityModifier(record[ability]));
    if (mode === "damage_mod") {
      const modifier = abilityModifier(record[ability]);
      return modifier === 0 ? "" : modifier > 0 ? ` + ${modifier}` : ` - ${Math.abs(modifier)}`;
    }
    if (mode === "damage_avg" || mode === "size_mult") {
      let expression = detail ?? "";
      expression = expression.replace(/\b(str|dex|con|int|wis|cha)\b/giu, (key) => String(abilityModifier(record[key.toLowerCase()])));
      const size = Array.isArray(record.size) ? record.size[0] : record.size;
      const sizeMultiplier = { L: 2, H: 3, G: 4 }[size] ?? 1;
      expression = expression.replace(/\bsize_mult\b/gu, String(sizeMultiplier)).replace(/[^-+/*0-9().]/gu, "");
      if (!expression) return match;
      try {
        // The expression is restricted to arithmetic characters immediately above.
        return String(Math.floor(Function(`return (${expression})`)()));
      } catch {
        return match;
      }
    }
    return match;
  });
}

function resolveVariables(value, record) {
  if (typeof value === "string") return resolveVariableString(value, record);
  if (Array.isArray(value)) return value.map((item) => resolveVariables(item, record));
  if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, resolveVariables(child, record)]));
  return value;
}

function replaceString(value, operation) {
  const needle = operation.replace;
  const replacement = operation.with ?? "";
  if (typeof needle !== "string" || typeof replacement !== "string") throw new Error("replaceTxt exige replace/with string");
  const flags = `g${typeof operation.flags === "string" ? operation.flags.replaceAll("g", "") : ""}`;
  const expression = new RegExp(needle, flags);
  if (operation.tagInsensitive) return value.replace(expression, replacement);
  return value.split(/(\{@[^}]+\})/g).map((part) => part.startsWith("{@") ? part : part.replace(expression, replacement)).join("");
}

function replaceTextInEntries(array, operation) {
  const properties = Array.isArray(operation.props) ? operation.props : [null, "entries", "headerEntries", "footerEntries"];
  const visit = (value) => {
    if (typeof value === "string") return replaceString(value, operation);
    if (Array.isArray(value)) return value.map(visit);
    if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, visit(child)]));
    return value;
  };
  return array.map((entry) => {
    if (typeof entry === "string") return properties.includes(null) ? replaceString(entry, operation) : entry;
    if (!isObject(entry)) return entry;
    const copy = clone(entry);
    for (const property of properties) if (property !== null && copy[property] !== undefined) copy[property] = visit(copy[property]);
    return copy;
  });
}

function arrayFor(record, property, path) {
  if (!Array.isArray(record[property])) throw new Error(`${path}: propriedade ${property} não é array`);
  return record[property];
}

function replaceArray(record, property, operation, path) {
  const array = arrayFor(record, property, path);
  const replace = operation.replace;
  const matcher = replace?.regex ? new RegExp(replace.regex, replace.flags || "") : undefined;
  const index = replace?.index !== undefined ? replace.index : array.findIndex((item) => matcher ? matcher.test(itemName(item) ?? item) : itemName(item) === replace || item === replace);
  const matchIndex = replace?.index !== undefined ? replace.index : index;
  const replacements = listValue(operation.items).map(clone);
  if (matchIndex < 0 || matchIndex >= array.length) throw new Error(`${path}: replaceArr não encontrou ${JSON.stringify(operation.replace)}`);
  record[property] = [...array.slice(0, matchIndex), ...replacements, ...array.slice(matchIndex + 1)];
}

function renameArray(record, property, operation, path) {
  const array = arrayFor(record, property, path);
  const requested = listValue(operation.renames);
  if (!requested.length || requested.some((item) => !isObject(item) || typeof item.rename !== "string" || typeof item.with !== "string")) {
    throw new Error(`${path}: renameArr exige renames.rename/with`);
  }
  let changed = 0;
  const next = array.map((item) => {
    const currentName = itemName(item);
    const rename = requested.find((candidate) => candidate.rename === currentName);
    if (!rename) return item;
    changed += 1;
    if (isObject(item)) return { ...clone(item), name: rename.with };
    if (typeof item === "string") return rename.with;
    return item;
  });
  if (changed === 0 && !operation.force) throw new Error(`${path}: renameArr não encontrou ${JSON.stringify(requested.map((item) => item.rename))}`);
  record[property] = next;
}

function replaceName(record, property, operation, path) {
  const array = arrayFor(record, property, path);
  if (typeof operation.replace !== "string" || typeof operation.with !== "string") throw new Error(`${path}: replaceName exige replace/with string`);
  let changed = 0;
  const next = array.map((item) => {
    if (itemName(item) !== operation.replace) return item;
    changed += 1;
    if (isObject(item)) return { ...clone(item), name: operation.with };
    if (typeof item === "string") return operation.with;
    return item;
  });
  if (changed === 0 && !operation.force) throw new Error(`${path}: replaceName não encontrou ${JSON.stringify(operation.replace)}`);
  record[property] = next;
}

function removeArray(record, property, operation, path) {
  const array = arrayFor(record, property, path);
  const names = operation.names !== undefined ? listValue(operation.names) : undefined;
  const items = operation.items !== undefined ? listValue(operation.items) : undefined;
  if (!names && !items) throw new Error(`${path}: removeArr exige names ou items`);
  const matches = (item) => names ? names.some((name) => itemName(item) === name) : items.some((candidate) => sameValue(item, candidate));
  const next = array.filter((item) => !matches(item));
  if (next.length === array.length && !operation.force) throw new Error(`${path}: removeArr não encontrou ${JSON.stringify(names ?? items)}`);
  record[property] = next;
}

function appendArray(record, property, operation, path, prepend = false) {
  const array = Array.isArray(record[property]) ? record[property] : [];
  const values = listValue(operation.items).map(clone);
  record[property] = prepend ? [...values, ...array] : [...array, ...values];
}

function insertArray(record, property, operation, path) {
  const array = arrayFor(record, property, path);
  if (!Number.isInteger(operation.index) || operation.index < 0 || operation.index > array.length) throw new Error(`${path}: insertArr exige índice válido`);
  const values = listValue(operation.items).map(clone);
  record[property] = [...array.slice(0, operation.index), ...values, ...array.slice(operation.index)];
}

function appendIfNotExists(record, property, operation, path) {
  const array = Array.isArray(record[property]) ? record[property] : [];
  const values = listValue(operation.items).map(clone);
  for (const value of values) if (!array.some((item) => sameValue(item, value))) array.push(value);
  record[property] = array;
}

function setPath(record, property, value) {
  const parts = String(property).split(".").filter(Boolean);
  if (!parts.length) throw new Error("setProp exige prop");
  let cursor = record;
  for (const part of parts.slice(0, -1)) {
    if (!isObject(cursor[part])) cursor[part] = {};
    cursor = cursor[part];
  }
  const leaf = parts.at(-1);
  cursor[leaf] = clone(value);
}

function spellcastingEntries(record, path, name) {
  if (!Array.isArray(record.spellcasting) || !record.spellcasting.length) throw new Error(`${path}: spellcasting ausente`);
  if (name !== undefined) {
    const match = record.spellcasting.find((entry) => entry.name === name);
    if (!match) throw new Error(`${path}: spellcasting não encontrado (${name})`);
    return [match];
  }
  return [record.spellcasting[0]];
}

function spellArrays(entry, group, level, path, create = false) {
  if (group === "spells") {
    if (!isObject(entry.spells)) {
      if (!create) return [];
      entry.spells = {};
    }
    if (!isObject(entry.spells[level])) {
      if (!create) return [];
      entry.spells[level] = { spells: [] };
    }
    if (!Array.isArray(entry.spells[level].spells)) {
      if (!create) return [];
      entry.spells[level].spells = [];
    }
    return [entry.spells[level].spells];
  }
  if (level === undefined) return Array.isArray(entry[group]) ? [entry[group]] : create ? (entry[group] = [], [entry[group]]) : [];
  if (!isObject(entry[group])) {
    if (!create) return [];
    entry[group] = {};
  }
  if (!Array.isArray(entry[group][level])) {
    if (!create) return [];
    entry[group][level] = [];
  }
  return [entry[group][level]];
}

function spellSpecs(operation) {
  return Object.entries(operation).filter(([key]) => key !== "mode");
}

const SKILL_ABILITIES = {
  acrobatics: "dex", "animal-handling": "wis", arcana: "int", athletics: "str", deception: "cha", history: "int", insight: "wis", intimidation: "cha", investigation: "int", medicine: "wis", nature: "int", perception: "wis", performance: "cha", persuasion: "cha", religion: "int", "sleight-of-hand": "dex", stealth: "dex", survival: "wis",
};

function signed(value) {
  return value >= 0 ? `+${value}` : String(value);
}

function applySkills(record, operation) {
  if (!isObject(operation.skills)) throw new Error("addSkills exige skills");
  record.skill = isObject(record.skill) ? { ...record.skill } : {};
  for (const [skill, mode] of Object.entries(operation.skills)) {
    const ability = SKILL_ABILITIES[skill];
    const score = Number(record[ability]);
    const rank = Number(mode);
    if (!ability || !Number.isFinite(score) || !Number.isFinite(rank)) throw new Error(`addSkills não consegue calcular ${skill}`);
    const total = rank * proficiencyBonus(record.cr) + Math.floor((score - 10) / 2);
    if (record.skill[skill] === undefined || Number(record.skill[skill]) < total) record.skill[skill] = signed(total);
  }
}

function applySenses(record, operation) {
  const requested = listValue(operation.senses);
  record.senses = Array.isArray(record.senses) ? [...record.senses] : [];
  for (const sense of requested) {
    if (!isObject(sense) || typeof sense.type !== "string" || !Number.isFinite(Number(sense.range))) throw new Error("addSenses exige type/range");
    const pattern = new RegExp(`^${sense.type}\\s+(\\d+)\\s*(?:ft\\.?|feet)?`, "i");
    const index = record.senses.findIndex((value) => typeof value === "string" && pattern.test(value));
    if (index < 0) record.senses.push(`${sense.type} ${sense.range} ft.`);
    else {
      const match = pattern.exec(record.senses[index]);
      if (match && Number(match[1]) < Number(sense.range)) record.senses[index] = `${sense.type} ${sense.range} ft.`;
    }
  }
}

function applyMaxSize(record, operation) {
  const sizes = Array.isArray(record.size) ? record.size : [];
  const order = ["T", "S", "M", "L", "H", "G"];
  const maxIndex = order.indexOf(operation.max);
  if (maxIndex < 0 || !sizes.length) return;
  const allowed = sizes.filter((size) => order.indexOf(size) >= 0 && order.indexOf(size) <= maxIndex);
  record.size = allowed.length ? allowed : [operation.max];
}

function applyScalarProperty(record, property, operation, multiply = false) {
  const target = record[property];
  if (!isObject(target)) return;
  const fields = operation.prop === "*" ? Object.keys(target) : [operation.prop];
  for (const field of fields) {
    if (target[field] === undefined) continue;
    const current = Number(target[field]);
    if (!Number.isFinite(current)) continue;
    const next = multiply ? current * Number(operation.scalar) : current + Number(operation.scalar);
    target[field] = typeof target[field] === "string" ? signed(next) : operation.floor ? Math.floor(next) : next;
  }
}

function mapStrings(value, transform) {
  if (typeof value === "string") return transform(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, transform));
  if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, mapStrings(child, transform)]));
  return value;
}

function applyScalarTag(record, property, operation, tag) {
  if (!Array.isArray(record[property])) return;
  const expression = tag === "hit" ? /\{@hit\s+([-+]?\d+)\}/gu : /\{@dc\s+(\d+)([^}]*)\}/gu;
  record[property] = mapStrings(record[property], (text) => text.replace(expression, (full, value, suffix = "") => {
    const next = Number(value) + Number(operation.scalar);
    return tag === "hit" ? `{@hit ${next}}` : `{@dc ${next}${suffix}}`;
  }));
}

const XP_BY_CR = { "0": 10, "1/8": 25, "1/4": 50, "1/2": 100, "1": 200, "2": 450, "3": 700, "4": 1100, "5": 1800, "6": 2300, "7": 2900, "8": 3900, "9": 5000, "10": 5900, "11": 7200, "12": 8400, "13": 10000, "14": 11500, "15": 13000, "16": 15000, "17": 18000, "18": 20000, "19": 22000, "20": 25000, "21": 33000, "22": 41000, "23": 50000, "24": 62000, "25": 75000, "26": 90000, "27": 105000, "28": 120000, "29": 135000, "30": 155000 };

function applyScalarXp(record, operation) {
  const cr = isObject(record.cr) ? record.cr.cr : record.cr;
  const base = isObject(record.cr) && Number.isFinite(Number(record.cr.xp)) ? Number(record.cr.xp) : XP_BY_CR[String(cr)];
  if (base === undefined) return;
  record.cr = isObject(record.cr) ? { ...record.cr } : { cr };
  const value = base * Number(operation.scalar);
  record.cr.xp = operation.floor ? Math.floor(value) : value;
}

function applySpellOperation(record, operation, mode, path) {
  const entries = spellcastingEntries(record, path, operation.name);
  let changed = 0;
  for (const [group, specification] of spellSpecs(operation)) {
    const levels = group === "will" || group === "weekly" || group === "monthly" ? [[undefined, specification]] : Object.entries(specification ?? {});
    for (const [level, wanted] of levels) {
      const arrays = entries.flatMap((entry) => spellArrays(entry, group, level, path, mode === "addSpells"));
      if (!arrays.length) continue;
      for (const target of arrays) {
        if (mode === "addSpells") {
          const additions = group === "spells" ? listValue(wanted?.spells) : listValue(wanted);
          for (const spell of additions) if (!target.includes(spell)) { target.push(clone(spell)); changed += 1; }
          if (group === "spells") target.sort((left, right) => String(left).localeCompare(String(right), "en", { sensitivity: "base" }));
        } else if (mode === "removeSpells") {
          const removals = listValue(wanted);
          const next = target.filter((spell) => !removals.includes(spell));
          changed += target.length - next.length;
          target.splice(0, target.length, ...next);
        } else {
          for (const replacement of listValue(wanted)) {
            if (!isObject(replacement) || typeof replacement.replace !== "string" || typeof replacement.with !== "string") throw new Error(`${path}: replaceSpells exige replace/with`);
            let replaced = false;
            for (let index = 0; index < target.length; index += 1) if (target[index] === replacement.replace) { target[index] = replacement.with; replaced = true; changed += 1; }
            if (!replaced) throw new Error(`${path}: magia não encontrada (${replacement.replace})`);
            target.sort((left, right) => String(left).localeCompare(String(right), "en", { sensitivity: "base" }));
          }
        }
      }
    }
  }
  if (mode !== "addSpells" && changed === 0) throw new Error(`${path}: operação de magias não alterou nenhum item`);
}

function applyOperation(record, property, operation, path) {
  if (operation === "remove") {
    if (property === "*" || property === "_") throw new Error(`${path}: remove sem propriedade alvo`);
    delete record[property];
    return;
  }
  if (!isObject(operation) || typeof operation.mode !== "string") throw new Error(`${path}: operação inválida`);
  const mode = operation.mode;
  if (!COPY_MODES.has(mode)) throw new Error(`${path}: modo não implementado ${mode}`);
  if (mode === "replaceTxt") {
    if (property === "*") {
      for (const targetProperty of COPY_ENTRY_PROPS) if (Array.isArray(record[targetProperty])) record[targetProperty] = replaceTextInEntries(record[targetProperty], operation);
    } else {
      const array = arrayFor(record, property, path);
      record[property] = replaceTextInEntries(array, operation);
    }
    return;
  }
  if (mode === "replaceArr") return replaceArray(record, property, operation, path);
  if (mode === "renameArr") return renameArray(record, property, operation, path);
  if (mode === "replaceName") return replaceName(record, property, operation, path);
  if (mode === "appendArr") return appendArray(record, property, operation, path);
  if (mode === "prependArr") return appendArray(record, property, operation, path, true);
  if (mode === "insertArr") return insertArray(record, property, operation, path);
  if (mode === "removeArr") return removeArray(record, property, operation, path);
  if (mode === "appendIfNotExistsArr") return appendIfNotExists(record, property, operation, path);
  if (mode === "setProp") return setPath(record, operation.prop, operation.value);
  if (mode === "addSkills") {
    applySkills(record, operation);
    return;
  }
  if (mode === "addSenses") {
    applySenses(record, operation);
    return;
  }
  if (mode === "maxSize") {
    applyMaxSize(record, operation);
    return;
  }
  if (mode === "scalarMultXp") {
    applyScalarXp(record, operation);
    return;
  }
  if (mode === "scalarMultProp") {
    applyScalarProperty(record, property, operation, true);
    return;
  }
  if (mode === "scalarAddProp") {
    applyScalarProperty(record, property, operation, false);
    return;
  }
  if (mode === "prefixSuffixStringProp") {
    const target = isObject(record[property]) ? record[property] : undefined;
    if (target && typeof target[operation.prop] === "string") target[operation.prop] = `${operation.prefix ?? ""}${target[operation.prop]}${operation.suffix ?? ""}`;
    return;
  }
  if (mode === "scalarAddHit" || mode === "scalarAddDc") {
    applyScalarTag(record, property, operation, mode === "scalarAddHit" ? "hit" : "dc");
    return;
  }
  return applySpellOperation(record, operation, mode, path);
}

function applyMods(record, mod, ref) {
  if (!mod) return;
  if (!isObject(mod)) throw new Error("_mod deve ser objeto");
  const resolvedMod = resolveVariables(clone(mod), record);
  const ordered = Object.entries(mod).sort(([left], [right]) => {
    const rank = (property) => property === "_" ? 1 : property === "*" ? 2 : 0;
    return rank(left) - rank(right);
  });
  for (const [property] of ordered) {
    const rawOperations = resolvedMod[property];
    const operations = Array.isArray(rawOperations) ? rawOperations : [rawOperations];
    for (const [index, operation] of operations.entries()) applyOperation(record, property, operation, `${ref.record.name}|${ref.record.source}._copy._mod.${property}[${index}]`);
  }
}

function mergeCopy(base, child) {
  const copyMeta = child._copy ?? {};
  const merged = {};
  for (const [key, value] of Object.entries(base)) {
    if (PRESERVE_BASE_PROPS.has(key) && !copyMeta._preserve?.["*"] && !copyMeta._preserve?.[key] && child[key] === undefined) continue;
    merged[key] = clone(value);
  }
  for (const [key, value] of Object.entries(child)) {
    if (key === "_copy") continue;
    if (value === null) delete merged[key];
    else merged[key] = clone(value);
  }
  return merged;
}

function templateList(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.monsterTemplate)) return value.monsterTemplate;
  return [];
}

function templateKey(name, source) {
  return fiveToolsKey(name, source);
}

/**
 * `template.json` has its own `_meta.internalCopies` chain. The upstream
 * loader resolves this chain before monster copies select a template; callers
 * of this small adapter generally pass the raw JSON, so resolve it here.
 */
function resolveInternalTemplates(value) {
  const templates = templateList(value);
  if (!templates.length) return [];

  const byKey = new Map(templates.map((template) => [templateKey(template?.name, template?.source), template]));
  const memo = new Map();
  const active = [];

  function resolve(template) {
    const key = templateKey(template?.name, template?.source);
    if (!key) return undefined;
    if (memo.has(key)) return memo.get(key);
    if (active.includes(key)) return undefined;
    active.push(key);

    let result;
    const copy = template?._copy;
    if (!copy) result = clone(template);
    else {
      const parent = byKey.get(templateKey(copy.name, copy.source));
      const resolvedParent = parent ? resolve(parent) : undefined;
      if (resolvedParent) {
        result = mergeCopy(resolvedParent, template);
        if (copy._mod) applyMods(result, copy._mod, {
          record: template,
          sourceRef: "template.json",
          recordIndex: templates.indexOf(template),
        });
      }
    }

    active.pop();
    if (result) memo.set(key, result);
    return result;
  }

  return templates.map(resolve).filter(Boolean);
}

function applyTemplates(merged, child, templates, ref) {
  const requested = child._copy?._templates;
  if (!Array.isArray(requested) || !requested.length) return undefined;
  const available = new Map(templateList(templates).map((template) => [templateKey(template.name, template.source), template]));
  const selected = [];
  for (const item of requested) {
    const template = available.get(templateKey(item?.name, item?.source));
    if (!template) throw failure("template-missing", ref, `template não encontrado: ${item?.name}|${item?.source}`, { template: `${item?.name}|${item?.source}` });
    selected.push(template);
  }
  const childProperties = new Set(Object.keys(child));
  let mergedMod = child._copy?._mod ? clone(child._copy._mod) : undefined;
  for (const template of selected) {
    const root = template.apply?._root;
    if (isObject(root)) for (const [key, value] of Object.entries(root)) if (!childProperties.has(key)) merged[key] = clone(value);
    const templateMod = template.apply?._mod;
    if (!isObject(templateMod)) continue;
    if (!mergedMod) mergedMod = clone(templateMod);
    else for (const [key, value] of Object.entries(templateMod)) mergedMod[key] = [...listValue(mergedMod[key]), ...listValue(clone(value))];
  }
  return mergedMod;
}

/**
 * Resolve all records from local 5etools-shaped documents.
 * Input: [{sourceRef, data: {monster: [...]}}]. Output records are faithful
 * source-shaped objects; withheld copies are listed in `errors`.
 */
export function resolveFiveToolsCopies({ files = [], documents = files, templates } = {}) {
  const refs = refsFromFiles(documents);
  const resolvedTemplates = resolveInternalTemplates(templates);
  const byKey = new Map();
  for (const ref of refs) {
    const key = fiveToolsKey(ref.record?.name, ref.record?.source);
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), ref]);
  }
  const memo = new Map();
  const active = [];
  const errors = [];

  function resolveRef(ref) {
    if (memo.has(ref.id)) return memo.get(ref.id);
    if (active.some((item) => item.id === ref.id)) return { error: failure("copy-cycle", ref, "ciclo encontrado em _copy", { chain: active.map((item) => fiveToolsKey(item.record.name, item.record.source)) }) };
    active.push(ref);
    let result;
    try {
      const raw = ref.record;
      if (!isObject(raw) || !nonEmpty(raw.name) || !nonEmpty(raw.source)) throw failure("missing-identity", ref, "registro sem name/source");
      if (!raw._copy) result = { record: clone(raw) };
      else {
        const target = raw._copy;
        if (target._templates && !resolvedTemplates.length) throw failure("templates-not-provided", ref, "_copy._templates exige monsterTemplate real", { templates: clone(target._templates) });
        const targetKey = fiveToolsKey(target.name, target.source);
        const candidates = targetKey ? byKey.get(targetKey) ?? [] : [];
        if (!targetKey || !candidates.length) throw failure("copy-target-missing", ref, `alvo _copy não encontrado: ${target.name}|${target.source}`, { target: `${target.name}|${target.source}` });
        if (candidates.length > 1) throw failure("copy-target-ambiguous", ref, `alvo _copy ambíguo: ${target.name}|${target.source}`, { target: targetKey, candidates: candidates.map((candidate) => candidate.sourceRef) });
        const parent = resolveRef(candidates[0]);
        if (parent.error) throw failure("copy-target-invalid", ref, "alvo _copy não pode ser resolvido", { target: targetKey, cause: parent.error });
        const merged = mergeCopy(parent.record, raw);
        const mergedMod = applyTemplates(merged, raw, resolvedTemplates, ref);
        applyMods(merged, mergedMod ?? target._mod, ref);
        result = { record: merged, copiedFrom: targetKey };
      }
    } catch (error) {
      result = { error: error?.code ? error : failure("copy-error", ref, error instanceof Error ? error.message : String(error)) };
    }
    active.pop();
    memo.set(ref.id, result);
    return result;
  }

  const records = [];
  let resolvedCopies = 0;
  for (const ref of refs) {
    const key = fiveToolsKey(ref.record?.name, ref.record?.source);
    const candidates = key ? byKey.get(key) ?? [] : [];
    if (candidates.length > 1) {
      errors.push(failure("duplicate-key", ref, `name+source duplicado: ${key}`, { candidates: candidates.map((candidate) => candidate.sourceRef) }));
      continue;
    }
    const result = resolveRef(ref);
    if (result.record) {
      records.push(result.record);
      if (ref.record?._copy) resolvedCopies += 1;
    }
    else errors.push(result.error);
  }
  const errorCodes = {};
  for (const error of errors) errorCodes[error.code] = (errorCodes[error.code] ?? 0) + 1;
  const copied = refs.filter((ref) => ref.record?._copy).length;
  return {
    records,
    errors,
    audit: {
      input: refs.length,
      copied,
      resolvedCopies,
      passthrough: refs.length - copied,
      withheld: errors.length,
      errorCodes,
      output: records.length,
    },
  };
}

export { COPY_MODES };
