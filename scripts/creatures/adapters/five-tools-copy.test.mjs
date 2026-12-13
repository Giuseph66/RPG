import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { resolveFiveToolsCopies, fiveToolsKey } from "./five-tools-copy.mjs";

const fixture = async (name) => JSON.parse(await readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));

const base = {
  name: "Kuo-toa",
  source: "MM",
  size: ["M"],
  type: "humanoid",
  ac: [13],
  hp: { average: 18, formula: "4d8" },
  speed: { walk: 30 },
  str: 13,
  dex: 10,
  con: 11,
  int: 10,
  wis: 10,
  cha: 9,
  cr: "1/4",
  languages: [],
  trait: [{ name: "Sticky", entries: ["the kuo-toa"] }],
  action: [{ name: "Spear", entries: ["the kuo-toa attacks."] }],
  spellcasting: [{ spells: { "1": { spells: ["{@spell teleport}"] } }, will: ["{@spell light}"] }],
};

test("case-insensitive global lookup crosses files and preserves child overrides", () => {
  const result = resolveFiveToolsCopies({ files: [
    { sourceRef: "mm.json", data: { monster: [base] } },
    { sourceRef: "adventure.json", data: { monster: [{ name: "Ougalop", source: "OotA", _copy: { name: "Kuo-Toa", source: "MM", _mod: { "*": { mode: "replaceTxt", replace: "the kuo-toa", with: "Ougalop", flags: "i" } } }, size: ["M"] }] } },
  ] });
  assert.equal(fiveToolsKey("Kuo-Toa", "mm"), "kuo-toa|mm");
  assert.equal(result.errors.length, 0);
  const record = result.records.find((entry) => entry.name === "Ougalop");
  assert.equal(record.ac[0], 13);
  assert.equal(record.trait[0].entries[0], "Ougalop");
  assert.equal(record.action[0].entries[0], "Ougalop attacks.");
  assert.equal(result.audit.resolvedCopies, 1);
});

test("aplica renameArr e replaceName sem alterar o conteúdo das ações", () => {
  const result = resolveFiveToolsCopies({ files: [{ data: { monster: [
    { ...base, name: "Storm Giant", source: "MM", action: [{ name: "Greatsword", entries: ["same text"] }, { name: "Old Action", entries: ["keep"] }] },
    { name: "Renamed Giant", source: "BOOK", _copy: { name: "Storm Giant", source: "MM", _mod: {
      action: [
        { mode: "renameArr", renames: { rename: "Old Action", with: "New Action" } },
        { mode: "replaceName", replace: "Greatsword", with: "Greatbat" },
      ],
    } } },
  ] } }] });
  assert.equal(result.errors.length, 0);
  const record = result.records.find((entry) => entry.name === "Renamed Giant");
  assert.deepEqual(record.action.map((action) => action.name), ["Greatbat", "New Action"]);
  assert.equal(record.action[0].entries[0], "same text");
});

test("fixtures five-tools-copy cobrem lookup cross-file e cópia aninhada", async () => {
  const result = resolveFiveToolsCopies({ files: [
    { sourceRef: "five-tools-copy-mm.json", data: await fixture("five-tools-copy-mm.json") },
    { sourceRef: "five-tools-copy-adventure.json", data: await fixture("five-tools-copy-adventure.json") },
  ] });
  assert.equal(result.errors.length, 0);
  assert.equal(result.records.find((entry) => entry.name === "Nested Ougalop").ac[0], 13);
  assert.equal(result.audit.resolvedCopies, 2);
});

test("aplica template real com _root, _mod e variáveis resolvidas", async () => {
  const result = resolveFiveToolsCopies({
    files: [
      { sourceRef: "five-tools-copy-mm.json", data: await fixture("five-tools-copy-mm.json") },
      { sourceRef: "template-child.json", data: { monster: [{ name: "Dwarf Copy", source: "BOOK", _copy: { name: "Kuo-toa", source: "MM", _templates: [{ name: "Mountain Dwarf", source: "PHB" }] } }] } },
    ],
    templates: await fixture("five-tools-copy-template.json"),
  });
  assert.equal(result.errors.length, 0);
  const record = result.records.find((entry) => entry.name === "Dwarf Copy");
  assert.deepEqual(record.size, ["M"]);
  assert.equal(record.type.type, "humanoid");
  assert.equal(record.speed.walk, 25);
  assert.deepEqual(record.senses, ["darkvision 60 ft."]);
  assert.deepEqual(record.languages, ["Dwarvish"]);
  assert.equal(record.trait.at(-1).entries[0], "The dwarf copy has advantage on saving throws against poison.");
});

test("preserva somente campos monster-specific explicitamente solicitados", () => {
  const parent = {
    ...base,
    name: "Horned Devil",
    source: "MM",
    legendaryGroup: { name: "Horned Devil", source: "MM" },
    environment: ["infernal"],
    soundClip: { type: "internal", path: "bestiary/horned-devil.opus" },
    variant: [{ type: "variant", name: "Summon Devil" }],
    dragonCastingColor: "red",
    familiar: true,
  };
  const result = resolveFiveToolsCopies({ files: [{ data: { monster: [
    parent,
    { name: "Bitter Breath", source: "BGDIA", _copy: { name: "Horned Devil", source: "MM" } },
    { name: "Preserved Devil", source: "BOOK", _copy: { name: "Horned Devil", source: "MM", _preserve: { legendaryGroup: true } } },
  ] } }] });
  assert.equal(result.errors.length, 0);
  const bitter = result.records.find((entry) => entry.name === "Bitter Breath");
  assert.equal(bitter.legendaryGroup, undefined);
  assert.equal(bitter.environment, undefined);
  assert.equal(bitter.soundClip, undefined);
  assert.equal(bitter.variant, undefined);
  assert.equal(bitter.dragonCastingColor, undefined);
  assert.equal(bitter.familiar, undefined);
  assert.deepEqual(result.records.find((entry) => entry.name === "Preserved Devil").legendaryGroup, parent.legendaryGroup);
});

test("resolve cópias internas reais do template.json antes de aplicar monster templates", () => {
  const result = resolveFiveToolsCopies({
    files: [{ data: { monster: [
      { ...base, name: "Veteran", source: "MM", type: { type: "humanoid", tags: ["any race"] } },
      { name: "Axe of Mirabar Soldier", source: "SKT", _copy: { name: "Veteran", source: "MM", _templates: [{ name: "Shield Dwarf", source: "PHB" }] } },
    ] } }],
    templates: {
      _meta: { internalCopies: ["monsterTemplate"] },
      monsterTemplate: [
        {
          name: "Mountain Dwarf",
          source: "PHB",
          apply: { _root: { type: { type: "humanoid", tags: [{ tag: "dwarf", prefix: "Mountain" }] } } },
        },
        {
          name: "Shield Dwarf",
          source: "PHB",
          _copy: {
            name: "Mountain Dwarf",
            source: "PHB",
            _mod: { _: { mode: "setProp", prop: "apply._root.type", value: { type: "humanoid", tags: [{ tag: "dwarf", prefix: "Shield" }] } } },
          },
        },
      ],
    },
  });
  assert.equal(result.errors.length, 0);
  assert.deepEqual(result.records.find((entry) => entry.name === "Axe of Mirabar Soldier").type, {
    type: "humanoid",
    tags: [{ tag: "dwarf", prefix: "Shield" }],
  });
});

test("reproduz shortName/title_short_name do upstream para nomes reais", () => {
  const result = resolveFiveToolsCopies({ files: [{ data: { monster: [
    { ...base, name: "Drow Acolyte", source: "OotA", trait: [] },
    { ...base, name: "Gundren Rockseeker", source: "LMoP", isNamedCreature: true, trait: [] },
    { name: "Drow Acolyte", source: "OotA-variant", _copy: { name: "Drow Acolyte", source: "OotA", _templates: [{ name: "Drow Text", source: "TEST" }] } },
    { name: "Gundren Rockseeker", source: "LMoP-variant", _copy: { name: "Gundren Rockseeker", source: "LMoP", _templates: [{ name: "Drow Text", source: "TEST" }] } },
  ] } }], templates: { monsterTemplate: [{
    name: "Drow Text",
    source: "TEST",
    apply: { _mod: { trait: { mode: "appendArr", items: { name: "Text", entries: ["<$title_short_name$> / <$short_name$>"] } } } },
  }] } });
  assert.equal(result.errors.length, 0);
  assert.equal(result.records.find((entry) => entry.source === "OotA-variant").trait.at(-1).entries[0], "The drow acolyte / the drow acolyte");
  assert.equal(result.records.find((entry) => entry.source === "LMoP-variant").trait.at(-1).entries[0], "Gundren / Gundren");
});

test("aplica template Reduced Threat com escala de HP, XP e fórmula", async () => {
  const result = resolveFiveToolsCopies({
    files: [
      { sourceRef: "five-tools-copy-mm.json", data: await fixture("five-tools-copy-mm.json") },
      { sourceRef: "template-child.json", data: { monster: [{ name: "Reduced Kuo", source: "TftYP", _copy: { name: "Kuo-toa", source: "MM", _templates: [{ name: "Reduced Threat", source: "TftYP" }] } }] } },
    ],
    templates: await fixture("five-tools-copy-template.json"),
  });
  assert.equal(result.errors.length, 0);
  const record = result.records.find((entry) => entry.name === "Reduced Kuo");
  assert.equal(record.hp.average, 9);
  assert.equal(record.hp.formula, "floor((4d8) ÷ 2)");
  assert.deepEqual(record.cr, { cr: "1/4", xp: 25 });
  assert.equal(record.trait[0].name, "Reduced Threat");
});

test("aplica replace/append/remove/insert e ordem das operações", () => {
  const result = resolveFiveToolsCopies({ files: [{ sourceRef: "source.json", data: { monster: [
    { ...base, action: [{ name: "Spear", entries: ["old"] }, { name: "Remove", entries: ["remove"] }] },
    { name: "Variant", source: "BOOK", _copy: { name: "Kuo-toa", source: "MM", _mod: {
      action: [{ mode: "replaceArr", replace: "Spear", items: { name: "Claw", entries: ["claw"] } },
        { mode: "appendArr", items: { name: "Added", entries: ["added"] } },
        { mode: "removeArr", names: "Claw" }],
      trait: { mode: "appendArr", items: { name: "New", entries: ["new"] } },
      languages: { mode: "appendIfNotExistsArr", items: ["Common"] },
    } } },
  ] } }] });
  assert.equal(result.errors.length, 0);
  const record = result.records.find((entry) => entry.name === "Variant");
  assert.deepEqual(record.action.map((entry) => entry.name), ["Remove", "Added"]);
  assert.equal(record.trait.at(-1).name, "New");
  assert.deepEqual(record.languages, ["Common"]);
});

test("aplica wildcard replaceTxt depois dos mods específicos e alcança listas aninhadas", () => {
  const result = resolveFiveToolsCopies({ files: [{ sourceRef: "source.json", data: { monster: [
    { ...base, action: [{ name: "Spear", entries: [{ type: "list", items: [{ type: "itemSub", entry: "the sword" }] }] }] },
    { name: "Dagger Variant", source: "BOOK", _copy: { name: "Kuo-toa", source: "MM", _mod: {
      "*": { mode: "replaceTxt", replace: "sword", with: "dagger", flags: "i" },
      action: { mode: "replaceArr", replace: "Spear", items: { name: "Longsword", entries: ["the sword"] } },
    } } },
  ] } }] });
  assert.equal(result.errors.length, 0);
  const action = result.records.find((entry) => entry.name === "Dagger Variant").action[0];
  assert.equal(action.name, "Longsword");
  assert.equal(action.entries[0], "the dagger");
});

test("resolve operações de magias e addSkills", () => {
  const result = resolveFiveToolsCopies({ files: [{ sourceRef: "source.json", data: { monster: [
    base,
    { name: "Mage Variant", source: "BOOK", _copy: { name: "Kuo-toa", source: "MM", _mod: {
      _: [
        { mode: "replaceSpells", spells: { "1": [{ replace: "{@spell teleport}", with: "{@spell fly}" }] } },
        { mode: "addSpells", will: ["{@spell invisibility}"] },
        { mode: "addSkills", skills: { arcana: 1 } },
      ],
    } } },
  ] } }] });
  assert.equal(result.errors.length, 0);
  const record = result.records.find((entry) => entry.name === "Mage Variant");
  assert.deepEqual(record.spellcasting[0].spells["1"].spells, ["{@spell fly}"]);
  assert.deepEqual(record.spellcasting[0].will, ["{@spell light}", "{@spell invisibility}"]);
  assert.equal(record.skill.arcana, "+2");
});

test("nested copies resolvem em cadeia e cópias cíclicas são recusadas", () => {
  const result = resolveFiveToolsCopies({ files: [{ sourceRef: "chain.json", data: { monster: [
    { ...base, name: "A", source: "BOOK" },
    { name: "B", source: "BOOK", _copy: { name: "A", source: "BOOK" } },
    { name: "C", source: "BOOK", _copy: { name: "B", source: "BOOK" } },
    { name: "Cycle A", source: "BOOK", _copy: { name: "Cycle B", source: "BOOK" } },
    { name: "Cycle B", source: "BOOK", _copy: { name: "Cycle A", source: "BOOK" } },
  ] } }] });
  assert.equal(result.records.some((entry) => entry.name === "C"), true);
  assert.equal(result.errors.some((error) => error.code === "copy-cycle" || error.cause?.code === "copy-cycle"), true);
  assert.equal(result.records.some((entry) => entry.name === "Cycle A"), false);
});

test("não emite registro fiel quando encontra template ou operação desconhecida", () => {
  const result = resolveFiveToolsCopies({ files: [{ sourceRef: "unsupported.json", data: { monster: [
    base,
    { name: "Template Child", source: "BOOK", _copy: { name: "Kuo-toa", source: "MM", _templates: [{ name: "Skeleton", source: "DMG" }] } },
    { name: "Unknown Mode", source: "BOOK", _copy: { name: "Kuo-toa", source: "MM", _mod: { action: { mode: "notImplemented", items: [] } } } },
  ] } }] });
  assert.equal(result.records.some((entry) => entry.name === "Template Child"), false);
  assert.equal(result.records.some((entry) => entry.name === "Unknown Mode"), false);
  assert.equal(result.errors.some((error) => error.code === "templates-not-provided"), true);
  assert.equal(result.errors.some((error) => error.code === "copy-error" && /não implementado/.test(error.message)), true);
});
