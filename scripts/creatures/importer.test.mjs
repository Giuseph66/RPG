import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { extractRecords, fingerprint, importCreatures, namesFromSourceText, normalizeCreature, normalizeName, readExistingBaseline } from "./importer.mjs";

const source = (id, path, extra = {}) => ({ id, path, name: id, license: "CC0", redistributable: true, ...extra });
function fiveTools(name, id = name.toLowerCase().replaceAll(" ", "-"), overrides = {}) {
  return { name, id, source: "TEST", size: ["M"], type: "beast", alignment: ["N"], ac: [{ ac: 12 }], hp: { average: 11, formula: "2d8+2" }, speed: { walk: 30 }, str: 12, dex: 14, con: 12, int: 2, wis: 12, cha: 6, cr: "1/2", trait: [{ name: "Atenção", entries: ["Texto da fonte."] }], action: [{ name: "Mordida", entries: ["Ataque da fonte."] }], ...overrides };
}

const DM_2024_URL = "https://apisearch.thedmstoolkit.com/api/2024/monsters";
const DM_2024_RESTRICTIONS = ["attribution", "applies only to /api/2024/monsters (SRD 5.2); not /api/legacy or /api/expanded"];
const dm2024Source = (id, extra = {}) => source(id, "unused.json", {
  adapter: "dm-toolkit",
  url: DM_2024_URL,
  license: "CC BY 4.0 (D&D SRD 5.2)",
  licenseStatus: "verified",
  restrictions: DM_2024_RESTRICTIONS,
  redistributable: true,
  ...extra,
});
function assertDm2024SourceRef(ref) {
  assert.equal(ref.licenseStatus, "verified");
  assert.equal(ref.url, DM_2024_URL);
  assert.equal(ref.license, "CC BY 4.0 (D&D SRD 5.2)");
  assert.deepEqual(ref.restrictions, DM_2024_RESTRICTIONS);
  assert.ok(ref.restrictions.some((item) => item.includes("applies only to /api/2024/monsters")));
  assert.ok(ref.restrictions.some((item) => item.includes("not /api/legacy or /api/expanded")));
  assert.equal(ref.url.includes("/api/legacy"), false);
  assert.equal(ref.url.includes("/api/expanded"), false);
}

test("normaliza nome e extrai listas 5etools/Open5e", () => {
  assert.equal(normalizeName("  Águia-Gigante  "), "aguia gigante");
  assert.equal(extractRecords({ monster: [fiveTools("Lobo")] }, "5etools").adapter, "5etools");
  assert.equal(extractRecords({ results: [{ name: "Lobo" }] }, "open5e").records.length, 1);
});

test("normaliza apenas aliases textuais inequívocos de tipo e preserva o original", () => {
  const swarm = normalizeCreature(fiveTools("Swarm", "swarm", { type: "Swarm of Tiny Beasts" }), source("5etools", "unused.json"));
  assert.equal(swarm.statBlock.creatureType, "beast");
  assert.equal(swarm.statBlock.sourceText.typeOriginal, "Swarm of Tiny Beasts");
  const choice = normalizeCreature(fiveTools("Choice", "choice", { type: { type: { choose: ["beast", "humanoid"] } } }), source("5etools", "unused.json"));
  assert.equal(choice.omission.reason, "missing-required-fields");
  assert.equal(choice.omission.fields.includes("creatureType"), true);
});

test("aceita HP especial numérico publicado sem calcular valor", () => {
  const converted = normalizeCreature(fiveTools("Exact HP", "exact-hp", { hp: { special: "58" }, cr: "3" }), source("5etools", "unused.json"));
  assert.equal(converted.statBlock.hitPoints.average, 58);
  assert.equal(converted.statBlock.sourceText.hitPointsSpecial, "58");
});

test("recusa habilidade negativa como atributo sem fabricar um valor", () => {
  const converted = normalizeCreature(fiveTools("Atributo inválido", "negative-ability", { str: -9 }), source("5etools", "unused.json"));
  assert.equal(converted.omission.reason, "missing-required-fields");
  assert.ok(converted.omission.fields.includes("abilityScores"));
});

test("preserva ND dinâmico como null sem inventar valor", () => {
  const converted = normalizeCreature(fiveTools("Companheiro escalável", "scaling-companion", { cr: "same as the character level" }), source("5etools", "unused.json"));
  assert.equal(converted.statBlock.challengeRating, null);
  assert.equal(converted.statBlock.sourceText.challengeRatingOriginal, "same as the character level");
});

test("preserva status de licença e restrições na rastreabilidade", () => {
  const converted = normalizeCreature(fiveTools("Licensed Lobo"), source("source", "unused.json", { licenseStatus: "unknown", restrictions: ["do not redistribute"] }));
  assert.equal(converted.statBlock.sourceRefs[0].licenseStatus, "unknown");
  assert.deepEqual(converted.statBlock.sourceRefs[0].restrictions, ["do not redistribute"]);
});

test("converte bloco estruturado sem inventar campos ausentes", () => {
  const converted = normalizeCreature(fiveTools("Lobo"), source("5etools", "unused.json"), 0);
  assert.equal(converted.name, "Lobo");
  assert.deepEqual(converted.statBlock.speeds, { walkCm: 914 });
  assert.deepEqual(converted.statBlock.challengeRating, { numerator: 1, denominator: 2 });
  assert.equal(converted.statBlock.armorClass, 12);
  assert.equal(converted.statBlock.traits[0].description, "Texto da fonte.");
  assert.equal(converted.statBlock.sourceRefs[0].sourceId, "5etools");
});

test("preserva campos estruturados de SRD sem perder texto composto", () => {
  const converted = normalizeCreature({
    id: "srd:adult-black-dragon",
    name: "Adult Black Dragon",
    type: "dragon",
    size: "Huge",
    armor_class: 19,
    hp_max: 195,
    hp_formula: "17d12+85",
    cr: "14",
    stat_block_json: {
      ability_scores: { str: 23, dex: 14, con: 21, int: 14, wis: 13, cha: 17 },
      damage_immunities: ["acid"],
      saving_throws: { dex: 7, con: 10, wis: 6, cha: 8 },
      senses: { blindsight: 60, darkvision: 120, passive_perception: 21 },
      actions: [
        { name: "Bite", attack_bonus: 11, damage: [{ dice: "2d10+1d8+6", type: "piercing" }], description: "Hit: 17 piercing plus acid." },
        { name: "Claw", attack_bonus: 11, damage: [{ dice: "2d6+6", type: "slashing" }], description: "Hit: 13 slashing." },
      ],
      legendary_actions: { per_round: 3, description: "Three legendary actions.", actions: [{ name: "Detect", cost: 1, description: "Perception check." }] },
    },
  }, source("srd", "unused.json", { imageLicense: "CC BY 4.0" }));
  assert.equal(converted.statBlock.damageImmunities[0], "acid");
  assert.equal(converted.statBlock.senses[0].rangeCm, 1829);
  assert.equal(converted.statBlock.actions[0].attackBonus, 11);
  assert.equal(converted.statBlock.actions[0].requiresManualResolution, true);
  assert.deepEqual(converted.statBlock.actions[1].damage[0], { formula: { quantity: 2, faces: 6 }, flatBonus: 6, damageType: "slashing" });
  assert.equal(converted.statBlock.legendaryActions.actionsPerTurn, 3);
  assert.equal(converted.statBlock.sourceText["action.bite.damage"].includes("2d10+1d8+6"), true);
});

test("aceita schemas Open5e com objetos, nomes completos e imagens remotas", () => {
  const converted = normalizeCreature({
    slug: "open5e-dragon",
    name: "Open Dragon",
    type: { name: "dragon" },
    size: { name: "Large" },
    armor_class: 17,
    hit_points: 100,
    speed: { walk: 30, fly: 80 },
    ability_scores: { strength: 20, dexterity: 12, constitution: 18, intelligence: 10, wisdom: 11, charisma: 15 },
    challenge_rating: "8",
    illustration: "https://cdn.example.invalid/open-dragon.png",
    properties: { imageUrl: "https://cdn.example.invalid/ignored-by-illustration.png" },
    actions: [{ name: "Claw", attack_bonus: 7, damage_dice: "2d6+5", damage_type: "slashing", description: "A claw attack." }],
  }, source("open5e", "unused.json", { imageLicense: "CC BY 4.0" }));
  assert.equal(converted.statBlock.creatureType, "dragon");
  assert.equal(converted.statBlock.abilityScores.str, 20);
  assert.equal(converted.statBlock.actions[0].damage[0].damageType, "slashing");
  assert.equal(converted.image.url, "https://cdn.example.invalid/open-dragon.png");
});

test("preserva chaves 5etools de resistência, conjuração e ações lendárias", () => {
  const converted = normalizeCreature({
    name: "Vampire Infernalist",
    type: { type: "undead", tags: ["wizard"] },
    size: ["S", "M"],
    ac: [16],
    hp: { average: 172, formula: "23d8 + 69" },
    speed: { walk: 40, fly: 40 },
    str: 19, dex: 16, con: 17, int: 20, wis: 16, cha: 18,
    resist: ["fire", "necrotic", "poison"],
    conditionImmune: ["poisoned"],
    senses: ["Darkvision 120 ft. (unimpeded)"],
    passive: 18,
    cr: { cr: "14", xpLair: 13000 },
    spellcasting: [{ name: "Spellcasting", headerEntries: ["Uses Intelligence."], ability: "int", will: ["{@spell detect magic}"] }],
    legendary: [{ name: "Teleport", entries: ["The vampire teleports."] }],
  }, source("5etools", "unused.json"));
  assert.equal(converted.statBlock.tags[0], "wizard");
  assert.deepEqual(converted.statBlock.damageResistances, ["fire", "necrotic", "poison"]);
  assert.equal(converted.statBlock.conditionImmunities[0], "poisoned");
  assert.equal(converted.statBlock.spellcasting.ability, "int");
  assert.equal(converted.statBlock.spellcasting.spells[0], "{@spell detect magic}");
  assert.match(converted.statBlock.sourceText.legendaryActions, /Teleport/);
});

test("normaliza wrappers 5etools de resistências e velocidade fly sem perder notas", () => {
  const converted = normalizeCreature({
    ...fiveTools("Wrapped Beast", "wrapped-beast"),
    speed: { walk: 30, fly: { number: 60, condition: "hover" } },
    resist: [{ resist: ["fire", "cold"], note: "while raging", cond: true }],
    immune: [{ immune: ["poison"], note: "from source" }],
    conditionImmune: [{ conditionImmune: ["poisoned"], note: "while focused" }],
    legendary: [{ name: "Detect", entries: ["The beast looks around."] }],
    legendaryActionsLair: 4,
  }, source("5etools", "unused.json"));
  assert.equal(converted.statBlock.speeds.flyCm, 1829);
  assert.equal(converted.statBlock.speeds.hover, true);
  assert.deepEqual(converted.statBlock.damageResistances, ["fire", "cold"]);
  assert.deepEqual(converted.statBlock.damageImmunities, ["poison"]);
  assert.deepEqual(converted.statBlock.conditionImmunities, ["poisoned"]);
  assert.equal(converted.statBlock.legendaryActions, undefined);
  assert.equal(converted.statBlock.sourceText.damageResistances, "while raging");
  assert.equal(converted.statBlock.sourceText.legendaryActionsLair, "4");
});

test("integra adapter Open5e v2, atribuindo ID e rastreabilidade no importador", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "open5e.json");
  const fixture = JSON.parse(await readFile("scripts/creatures/adapters/fixtures/open5e-v2-aboleth.json", "utf8"));
  await writeFile(path, JSON.stringify({ results: [fixture] }));
  const result = await importCreatures({ sources: [source("open5e-fixture", path, { adapter: "open5e-v2" })] });
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].id, "imported-open5e-fixture-srd-aboleth");
  assert.equal(result.records[0].statBlock.sourceRefs[0].section, "Aboleth");
  assert.equal(result.records[0].image.url, "https://example.test/aboleth.webp");
});

test("aceita challenge_rating numérico da API Open5e atual sem inventar ND", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "open5e-current.json");
  const fixture = JSON.parse(await readFile("scripts/creatures/adapters/fixtures/open5e-v2-aboleth.json", "utf8"));
  delete fixture.challenge_rating_text; delete fixture.challenge_rating_decimal; fixture.challenge_rating = 11;
  await writeFile(path, JSON.stringify({ results: [fixture] }));
  const result = await importCreatures({ sources: [source("open5e-current", path, { adapter: "open5e-v2" })] });
  assert.equal(result.records.length, 1);
  assert.deepEqual(result.records[0].statBlock.challengeRating, { numerator: 11, denominator: 1 });
});

test("desembrulha envelope DM Toolkit e preserva URL de imagem", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "dm-toolkit.json");
  const fixture = JSON.parse(await readFile("scripts/creatures/adapters/fixtures/dm-toolkit-2024-aboleth.json", "utf8"));
  await writeFile(path, JSON.stringify(fixture));
  const result = await importCreatures({ sources: [source("dm-fixture", path, { adapter: "dm-toolkit" })] });
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].id, "imported-dm-fixture-aboleth");
  assert.equal(result.records[0].statBlock.actions[0].attackBonus, 9);
  assert.equal(result.records[0].image.url, "https://media.example.test/aboleth.jpeg");
});

test("envelope realista de lista DM Toolkit {count, results} preserva rastreabilidade do endpoint 2024", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "dm-toolkit-list.json");
  const fixture = JSON.parse(await readFile("scripts/creatures/adapters/fixtures/dm-toolkit-2024-aboleth.json", "utf8"));
  await writeFile(path, JSON.stringify({ count: 1, results: [fixture] }));
  const result = await importCreatures({ sources: [{ ...dm2024Source("dm-envelope"), path }] });
  assert.deepEqual(result.audit.errors ?? [], []);
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].id, "imported-dm-envelope-aboleth");
  assert.equal(result.records[0].statBlock.armorClass, 17);
  assert.equal(result.records[0].statBlock.sourceRefs.length, 1);
  assertDm2024SourceRef(result.records[0].statBlock.sourceRefs[0]);
});

test("DM Toolkit 2024: une só fichas canônicas idênticas e mantém homônimos divergentes", async () => {
  const fixture = JSON.parse(await readFile("scripts/creatures/adapters/fixtures/dm-toolkit-2024-aboleth.json", "utf8"));
  const homonym = structuredClone(fixture);
  homonym.data.properties.ac = 12;
  homonym.data.properties.maxHitPoints = 99;
  homonym.data.properties.hp = 99;
  const dm = (id, record) => dm2024Source(id, { records: [record] });

  // Fingerprint público das fichas já importadas: cópias exatas iguais, homônimo divergente diferente.
  const copyA = normalizeCreature(fixture, dm("dm-toolkit-2024-a", fixture), 0);
  const copyB = normalizeCreature(fixture, dm("dm-toolkit-2024-b", fixture), 0);
  const divergent = normalizeCreature(homonym, dm("dm-toolkit-2024-c", homonym), 0);
  assert.ok(copyA.fingerprint && copyB.fingerprint && divergent.fingerprint);
  assert.equal(copyA.fingerprint, copyB.fingerprint);
  assert.notEqual(copyA.fingerprint, divergent.fingerprint);
  assert.equal(copyA.fingerprint, fingerprint(copyA.statBlock));
  assert.equal(divergent.fingerprint, fingerprint(divergent.statBlock));

  const result = await importCreatures({ sources: [dm("dm-toolkit-2024-a", fixture), dm("dm-toolkit-2024-b", fixture), dm("dm-toolkit-2024-c", homonym)] });
  assert.equal(result.records.length, 2);
  const exact = result.records.filter((record) => record.statBlock.armorClass === 17);
  const variant = result.records.filter((record) => record.statBlock.armorClass === 12);
  assert.equal(exact.length, 1);
  assert.equal(variant.length, 1);
  assert.equal(exact[0].fingerprint, copyA.fingerprint);
  assert.equal(variant[0].fingerprint, divergent.fingerprint);
  assert.notEqual(exact[0].fingerprint, variant[0].fingerprint);
  assert.deepEqual(exact[0].statBlock.sourceRefs.map((ref) => ref.sourceId).sort(), ["dm-toolkit-2024-a", "dm-toolkit-2024-b"]);
  for (const ref of [...exact[0].statBlock.sourceRefs, ...variant[0].statBlock.sourceRefs]) assertDm2024SourceRef(ref);
  assert.equal(variant[0].statBlock.sourceRefs.length, 1);
  assert.equal(result.duplicates.filter((entry) => entry.reason === "identical-canonical-merged").length, 1);
  assert.ok(result.collisions.some((entry) => entry.reason === "ambiguous-name-retained"));
});

test("aplica override persistente de display sem mudar a identidade da fonte", async () => {
  const result = await importCreatures({ sources: [source("homebrew-creature-jollyproxi-wierdmageddon", "unused.json", { adapter: "5etools", records: [fiveTools("8 Ball", "8 Ball")] })] });
  assert.equal(result.records.length, 1);
  const record = result.records[0];
  assert.equal(record.id, "imported-homebrew-creature-jollyproxi-wierdmageddon-8-ball");
  assert.equal(record.name, "Ball 8");
  assert.equal(record.statBlock.name, "Ball 8");
  assert.equal(record.sourceEntryId, "8 Ball");
  assert.equal(record.statBlock.sourceRefs[0].section, "8 Ball");
  assert.equal(record.fingerprint, fingerprint(record.statBlock));
});

test("converte propriedades rotuladas do DM Toolkit legacy sem perder o mapa original", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "aboleth-legacy.json");
  await writeFile(path, JSON.stringify({ slug: "aboleth", name: "Aboleth", properties: { AC: "17 (Natural Armor)", HP: "135 (18d10+36)", STR: 21, DEX: 9, CON: 15, INT: 18, WIS: 15, CHA: 18, Size: "Large", Type: "aberration", Speed: "10 ft., swim 40 ft.", "Challenge Rating": 10, "data-Traits": JSON.stringify([{ Name: "Amphibious", Desc: "Breathes air and water." }]), "data-Actions": JSON.stringify([{ Name: "Tentacle", "Hit Bonus": "9", Damage: "2d6 + 5", "Damage Type": "bludgeoning", Desc: "One target." }]) } }));
  const result = await importCreatures({ sources: [source("dm-legacy-fixture", path, { adapter: "dm-toolkit" })] });
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].statBlock.armorClass, 17);
  assert.equal(result.records[0].statBlock.hitPoints.average, 135);
  assert.equal(result.records[0].statBlock.actions[0].attackBonus, 9);
  assert.match(result.records[0].statBlock.sourceText.legacyProperties, /Challenge Rating/);
});

test("integra Your5e Markdown sem baixar imagem e atribui ID determinístico", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "aboleth.md");
  await writeFile(path, await readFile("scripts/creatures/adapters/your5e-aboleth.md", "utf8"));
  const result = await importCreatures({ sources: [source("your5e-fixture", path, { adapter: "your5e", format: "markdown", imageBaseUrl: "https://raw.githubusercontent.com/your5e/monsters/main/Monsters/" })] });
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].id, "imported-your5e-fixture-aboleth");
  assert.equal(result.records[0].statBlock.legendaryActions.actions[0].name, "Lash");
  assert.equal(result.records[0].image.url, "https://raw.githubusercontent.com/your5e/monsters/main/Monsters/images/Aboleth.png");
});

test("converte registro D&D 5e API com proficiências, lendárias e imagem relativa", () => {
  const converted = normalizeCreature({
    index: "aboleth", name: "Aboleth", size: "Large", type: "aberration", armor_class: [{ type: "natural", value: 17 }], hit_points: 135, hit_dice: "18d10", speed: { walk: "10 ft.", swim: "40 ft." },
    strength: 21, dexterity: 9, constitution: 15, intelligence: 18, wisdom: 15, charisma: 18, challenge_rating: 10,
    proficiencies: [{ value: 6, proficiency: { index: "saving-throw-con" } }, { value: 10, proficiency: { index: "skill-perception" } }],
    legendary_actions: [{ name: "Detect", desc: "Looks around.", damage: [] }], image: "/api/images/monsters/aboleth.png",
  }, source("dnd5e-api", "unused.json", { imageBaseUrl: "https://www.dnd5eapi.co" }));
  assert.equal(converted.statBlock.savingThrows.con, 6);
  assert.equal(converted.statBlock.skills.perception, 10);
  assert.equal(converted.statBlock.legendaryActions, undefined);
  assert.match(converted.statBlock.sourceText.legendaryActions, /Detect/);
  assert.equal(converted.image.url, "https://www.dnd5eapi.co/api/images/monsters/aboleth.png");
});

test("normaliza nomes de perícias e preserva salvamento especial fora do domínio", () => {
  const converted = normalizeCreature(fiveTools("Perícias compostas", "compound-proficiencies", {
    skill: { "animal handling": 4, "sleight of hand": 6, "not a skill": 9 },
    save: { dexterity: 5, special: 12 },
  }), source("5etools", "unused.json"));
  assert.deepEqual(converted.statBlock.skills, { "animal-handling": 4, "sleight-of-hand": 6 });
  assert.deepEqual(converted.statBlock.savingThrows, { dex: 5 });
  assert.match(converted.statBlock.sourceText.skillsUnmapped, /not a skill/);
  assert.match(converted.statBlock.sourceText.savingThrowsUnmapped, /special/);
});

test("não inventa ações por turno para lendárias Open5e sem limite publicado", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "open5e-legendary.json");
  const fixture = JSON.parse(await readFile("scripts/creatures/adapters/fixtures/open5e-v2-aboleth.json", "utf8"));
  fixture.actions = [{ action_type: "LEGENDARY_ACTION", name: "Teste", desc: "Uma ação lendária.", attacks: [] }];
  await writeFile(path, JSON.stringify({ results: [fixture] }));
  const result = await importCreatures({ sources: [source("open5e-legendary", path, { adapter: "open5e-v2" })] });
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].statBlock.legendaryActions, undefined);
  assert.match(result.records[0].statBlock.sourceText.legendaryActions, /Teste/);
});

test("marca herança 5etools pendente sem descartar silenciosamente", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "copy.json");
  await writeFile(path, JSON.stringify({ monster: [{ ...fiveTools("Copied Beast", "copied"), _copy: { name: "Base Beast" } }] }));
  const result = await importCreatures({ sources: [source("5etools", path, { skipInherited: true })] });
  assert.equal(result.records.length, 0);
  assert.equal(result.audit.pendingInheritance, 1);
  assert.equal(result.omissions[0].reason, "pending-five-tools-inheritance");
  assert.equal(result.omissions[0].classification, "unresolved-inheritance");
  assert.equal(result.audit.omissionsByClass["unresolved-inheritance"], 1);
});

test("classifica DM Toolkit metadata-only e preserva ponte para a fonte", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "metadata-only.json");
  await writeFile(path, JSON.stringify({ slug: "metadata-only", name: "Metadata Beast", properties: { Size: "Medium", Type: "beast", "Challenge Rating": 1, Alignment: "neutral" } }));
  const result = await importCreatures({ sources: [source("dm-toolkit", path, { adapter: "dm-toolkit", reportPath: "dm/details/metadata-only.json" })] });
  assert.equal(result.records.length, 0);
  assert.equal(result.omissions[0].classification, "metadata-only");
  assert.equal(result.omissions[0].sourcePath, "dm/details/metadata-only.json");
  assert.ok(result.omissions[0].sourcePropertyKeys.includes("Challenge Rating"));
  assert.equal(result.audit.omissionsByClass["metadata-only"], 1);
});

test("classifica união publicada sem reduzir Medium or small a um tamanho inventado", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "assassin-2024.json");
  await writeFile(path, JSON.stringify({ results: [{ name: "Assassin", size: "Medium or small", type: "humanoid", armor_class: [{ value: 16 }], hit_points: 97, strength: 11, dexterity: 18, constitution: 14, intelligence: 16, wisdom: 11, charisma: 12, challenge_rating: 8 }] }));
  const result = await importCreatures({ sources: [source("srd-2024", path)] });
  assert.equal(result.records.length, 0);
  assert.equal(result.omissions[0].classification, "unsupported-union/enum");
  assert.deepEqual(result.omissions[0].fields, ["size"]);
});

test("classifica statblock dinâmico sem promover texto a número", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "dynamic.json");
  await writeFile(path, JSON.stringify({ monster: [fiveTools("Dynamic Beast", "dynamic", { hp: "varies" })] }));
  const result = await importCreatures({ sources: [source("dynamic", path)] });
  assert.equal(result.records.length, 0);
  assert.equal(result.omissions[0].classification, "dynamic-statblock");
  assert.deepEqual(result.omissions[0].fields, ["hitPoints"]);
});

test("não trata homônimo parcial como duplicata canônica comprovada", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "partial.json");
  await writeFile(path, JSON.stringify({ monster: [{ name: "Lobo", id: "partial-wolf", type: "beast", size: "Medium", ac: 12, str: 12, dex: 14, con: 12, int: 2, wis: 12, cha: 6, cr: "1/2" }] }));
  const result = await importCreatures({ sources: [source("partial", path)], existing: { names: ["Lobo"] } });
  assert.equal(result.records.length, 0);
  assert.equal(result.omissions.length, 1);
  assert.equal(result.references.length, 1);
  assert.equal(result.references[0].name, "Lobo");
  assert.deepEqual(result.audit.referenceCoverage, { identifiableOmissions: 1, references: 1, omissionsWithoutReference: 0, suppressedExactDuplicates: 0 });
});

test("constrói URL HTTPS de imagem somente a partir de caminho explícito", () => {
  const converted = normalizeCreature({ ...fiveTools("Wolf", "wolf-image"), images: [{ href: { path: "bestiary/MM/Wolf.webp" } }] }, source("5etools", "unused.json", { imageBaseUrl: "https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main" }));
  assert.equal(converted.image.url, "https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/bestiary/MM/Wolf.webp");
});

test("usa índice de imagens por chave exata name|source e preserva crédito", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "source.json");
  await writeFile(path, JSON.stringify({ monster: [fiveTools("Wolf", "wolf-index", { source: "MM" })] }));
  const result = await importCreatures({
    sources: [source("5etools", path)],
    imageIndex: { imageBaseUrl: "https://raw.example.invalid/", records: new Map([["Wolf|MM", { key: "Wolf|MM", images: [{ url: "https://raw.example.invalid/wolf.webp", credit: "Artist" }], sourceRefs: ["https://source.invalid/fluff.json"] }]]) },
  });
  assert.equal(result.records[0].image.origin, "remote");
  assert.equal(result.records[0].image.attribution, "Artist");
  assert.deepEqual(result.records[0].image.sourceRefs, ["https://source.invalid/fluff.json"]);
});

test("prioriza nomes existentes e mantém relatório de duplicidade", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "source.json");
  await writeFile(path, JSON.stringify({ monster: [fiveTools("Lobo")] }));
  const result = await importCreatures({ sources: [source("open5e", path)], existing: { names: ["Lobo"] } });
  assert.equal(result.records.length, 0);
  assert.equal(result.duplicates[0].reason, "existing-priority");
});

test("não descarta homônimos por fingerprint estatístico isolado", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), first = join(dir, "first.json"), second = join(dir, "second.json");
  const equal = fiveTools("Serpente", "snake");
  await writeFile(first, JSON.stringify({ monster: [equal] }));
  await writeFile(second, JSON.stringify({ results: [equal, fiveTools("Serpente", "snake-variant", { hp: { average: 20, formula: "3d8+6" } })] }));
  const result = await importCreatures({ sources: [source("5etools", first), source("open5e", second)] });
  assert.equal(result.records.length, 2);
  assert.equal(result.duplicates.filter((item) => item.reason === "identical-canonical-merged").length, 1);
  assert.equal(result.collisions.length, 1);
});

test("une fichas canônicas completas entre edições e preserva variantes", async () => {
  const animated = fiveTools("Animated Coffin", "animated-coffin", { source: "AATM", action: [{ name: "Slam", entries: ["The coffin slams."] }] });
  const space2014 = fiveTools("Space Hamster", "space-hamster", { source: "BAM", action: [{ name: "Bite", entries: ["The hamster bites."] }] });
  const spaceCurrent = fiveTools("Space Hamster", "space-hamster", { source: "BAM", action: [{ name: "Bite", entries: ["The hamster bites with a different rule."] }] });
  const result = await importCreatures({ sources: [
    source("5etools-current-bestiary-aatm", "unused.json", { records: [animated] }),
    source("5etools-2014-bestiary-aatm", "unused.json", { records: [animated] }),
    source("homebrew-collection-identical", "unused.json", { records: [animated] }),
    source("5etools-2014-bestiary-bam", "unused.json", { records: [space2014] }),
    source("5etools-current-bestiary-bam", "unused.json", { records: [spaceCurrent] }),
  ] });
  const coffins = result.records.filter((record) => record.name === "Animated Coffin");
  const hamsters = result.records.filter((record) => record.name === "Space Hamster");
  assert.equal(coffins.length, 1);
  assert.equal(coffins[0].sourceId, "5etools-2014-bestiary-aatm");
  assert.equal(coffins[0].statBlock.sourceRefs.length, 3);
  assert.equal(hamsters.length, 2);
  assert.equal(result.duplicates.filter((item) => item.reason === "identical-canonical-merged").length, 2);
  assert.equal(result.collisions.filter((item) => item.name === "Space Hamster").length, 2);
});

test("IDs permanecem estáveis apesar da ordem das fontes", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), first = join(dir, "first.json"), second = join(dir, "second.json");
  await writeFile(first, JSON.stringify({ monster: [fiveTools("Urso", "bear")] }));
  await writeFile(second, JSON.stringify({ monster: [fiveTools("Coruja", "owl")] }));
  const a = await importCreatures({ sources: [source("b", second), source("a", first)] }), b = await importCreatures({ sources: [source("a", first), source("b", second)] });
  assert.deepEqual(a.records.map((item) => item.id), b.records.map((item) => item.id));
  assert.equal(fingerprint(a.records[0].statBlock), a.records[0].fingerprint);
});

test("fonte sem redistribuição confirmada fica em omissões", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "source.json");
  await writeFile(path, JSON.stringify({ monster: [fiveTools("Dragão", "dragon", { tokenUrl: "https://example.invalid/token.png" })] }));
  const result = await importCreatures({ sources: [source("private", path, { license: undefined, redistributable: false })] });
  assert.equal(result.records.length, 0);
  assert.equal(result.omissions[0].reason, "source-license-unverified");
});

test("mantém referência HTTPS externa sem baixar nem exigir licença de mídia", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "source.json");
  await writeFile(path, JSON.stringify({ monster: [fiveTools("Corvo", "raven", { tokenUrl: "https://example.invalid/token.png" })] }));
  const result = await importCreatures({ sources: [source("licensed", path)] });
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].image.url, "https://example.invalid/token.png");
  assert.equal(result.imageOmissions.length, 0);
});

test("linha de nome do catálogo atual não captura nomes internos", () => {
  const names = namesFromSourceText('    "name": "LOBO",\n        "name": "Mordida",\n    "name": "URSO"');
  assert.deepEqual(names, ["LOBO", "URSO"]);
});

test("lê catálogo estruturado atual e não suprime homônimo só por estatísticas", async () => {
  const baseline = await readExistingBaseline({ paths: ["src/data/creatures/catalog.ts", "src/data/correto/creatures.ts"] });
  assert.equal(baseline.records.length, 95);
  assert.equal(baseline.ids.length, 95);
  assert.ok(baseline.names.includes("ABUTRE"));
  const current = baseline.records[0];
  const speed = current.speeds.walkCm === undefined ? 30 : Math.round(current.speeds.walkCm / 30.48);
  const challenge = current.challengeRating.denominator === 1 ? String(current.challengeRating.numerator) : `${current.challengeRating.numerator}/${current.challengeRating.denominator}`;
  const sourceDir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(sourceDir, "source.json");
  await writeFile(path, JSON.stringify({ monster: [{ name: "Translated Duplicate", id: "translated-duplicate", type: current.creatureType, size: current.size, ac: current.armorClass, hp: { average: current.hitPoints.average, formula: current.hitPoints.hitDice }, speed: { walk: speed }, ...current.abilityScores, cr: challenge }] }));
  const result = await importCreatures({ sources: [source("licensed", path)], existing: baseline });
  assert.equal(result.records.length, 1);
  assert.equal(result.duplicates.length, 0);
  assert.equal(result.collisions.length, 0);
});

test("aplica somente alias explícito para priorizar tradução existente", async () => {
  const dir = await mkdtemp(join(tmpdir(), "creature-import-")), path = join(dir, "source.json");
  await writeFile(path, JSON.stringify({ monster: [fiveTools("Giant Eagle", "giant-eagle")] }));
  const result = await importCreatures({
    sources: [source("licensed", path)],
    existing: { aliases: { "giant eagle": "appendix-a-aguia-gigante" } },
  });
  assert.equal(result.records.length, 0);
  assert.equal(result.duplicates[0].reason, "existing-priority-alias");
  assert.equal(result.duplicates[0].keptId, "appendix-a-aguia-gigante");
});

test("carrega aliases verificados no formato de lista do coordenador", async () => {
  const baseline = await readExistingBaseline({ aliasesPath: "scripts/creature-aliases/aliases.json" });
  assert.equal(baseline.aliases["Giant Eagle"], "appendix-a-aguia-gigante");
  assert.equal(baseline.aliases["Warhorse"], "appendix-a-cavalo-de-guerra");
  assert.equal(baseline.aliases["Crocodile"], "appendix-a-crocodilo");
});
