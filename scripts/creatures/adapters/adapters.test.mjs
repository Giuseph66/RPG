import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { adaptCreature, adaptDmToolkit, adaptOpen5eV2 } from "./index.mjs";

const fixture = async (name) => JSON.parse(await readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));

test("Open5e v2: campos escalares, ND, velocidades e sentidos", async () => {
  const r = adaptOpen5eV2(await fixture("open5e-v2-aboleth.json"));
  const s = r.statBlock;
  assert.equal(r.sourceEntryId, "srd_aboleth");
  assert.equal(s.creatureType, "aberration");
  assert.equal(s.size, "large");
  assert.equal(s.armorClass, 17);
  assert.equal(s.armorClassNote, "natural armor");
  assert.deepEqual(s.hitPoints, { average: 135, hitDice: "18d10+36" });
  assert.deepEqual(s.challengeRating, { numerator: 10, denominator: 1 });
  assert.deepEqual(s.speeds, { walkCm: 305, swimCm: 1219 }); // fly 0 não é inventado
  assert.deepEqual(s.senses, [{ kind: "darkvision", rangeCm: 3658 }]); // blindsight 0 omitido
  assert.equal(s.passivePerception, 20);
  assert.deepEqual(s.savingThrows, { con: 6, int: 8, wis: 6 }); // null ignorado
  assert.deepEqual(s.skills, { history: 12, perception: 10 });
  assert.equal(s.experiencePoints, 5900);
  assert.equal(r.source.sourceId, "srd");
  assert.equal(r.source.license, "Open Gaming License");
  assert.equal(r.source.url, "https://api.open5e.com/v2/creatures/srd_aboleth/");
});

test("Open5e v2: ações estruturadas, lendárias, uso e preservação de texto", async () => {
  const s = adaptOpen5eV2(await fixture("open5e-v2-aboleth.json")).statBlock;
  const tentacle = s.actions.find((a) => a.name === "Tentacle");
  assert.equal(tentacle.attackBonus, 9);
  assert.equal(tentacle.reachCm, 305);
  assert.deepEqual(tentacle.damage, [{ formula: { quantity: 2, faces: 6 }, flatBonus: 5, damageType: "bludgeoning" }]);
  assert.match(tentacle.description, /12 \(2d6 \+ 5\) bludgeoning/);
  assert.equal(s.actions.find((a) => a.name === "Multiattack").requiresManualResolution, true);
  assert.equal(s.actions.find((a) => a.name.startsWith("Enslave")).usage, "per_day 3");
  assert.equal(s.legendaryActions.actions.length, 2);
  assert.equal(s.legendaryActions.actions[1].usage, "cost 2");
  assert.equal("actionsPerTurn" in s.legendaryActions, false);
  assert.equal(s.traits.length, 2);
  assert.deepEqual(s.languages, ["Deep Speech"]);
  assert.equal("reactions" in s, false);
});

test("Open5e v2: imagem https, sem baixar; http vira unmapped", async () => {
  const raw = await fixture("open5e-v2-aboleth.json");
  assert.deepEqual(adaptOpen5eV2(raw).image, { url: "https://example.test/aboleth.webp" });
  const insecure = adaptOpen5eV2({ ...raw, images: [{ url: "http://x.test/a.png" }] });
  assert.equal(insecure.image, undefined);
  assert.deepEqual(insecure.unmapped, ["image:not-https"]);
});

test("Open5e v2: illustration relativa vira URL absoluta sem download", async () => {
  const r = adaptOpen5eV2({ name: "Illustrated", illustration: { file_url: "/static/img/object_illustrations/monsters/aboleth.png", alt_text: "Aboleth" } });
  assert.deepEqual(r.image, { url: "https://api.open5e.com/static/img/object_illustrations/monsters/aboleth.png" });
  assert.equal(r.sourceText.imageAlt, "Aboleth");
});

test("Open5e v2: imunidades tipadas vs texto composto, sem inventar campos", () => {
  const r = adaptOpen5eV2({ key: "x", name: "Golem", damage_immunities: ["poison", "bludgeoning from nonmagical attacks"], condition_immunities: [{ name: "Charmed", key: "charmed" }], nonmagical_attack_immunity: true });
  assert.deepEqual(r.statBlock.damageImmunities, ["poison"]);
  assert.equal(r.sourceText.damage_immunities, "bludgeoning from nonmagical attacks");
  assert.equal(r.sourceText.nonmagicalAttackImmunity, "true");
  assert.deepEqual(r.statBlock.conditionImmunities, ["charmed"]);
  for (const missing of ["armorClass", "hitPoints", "challengeRating", "size", "creatureType", "senses", "actions"]) assert.equal(missing in r.statBlock, false, missing);
});

test("Open5e v2: ND fracionário e ND ausente", () => {
  assert.deepEqual(adaptOpen5eV2({ name: "A", challenge_rating_decimal: "0.125" }).statBlock.challengeRating, { numerator: 1, denominator: 8 });
  assert.deepEqual(adaptOpen5eV2({ name: "A", challenge_rating_text: "1/4", challenge_rating_decimal: "0.250" }).statBlock.challengeRating, { numerator: 1, denominator: 4 });
  assert.equal(adaptOpen5eV2({ name: "A", challenge_rating_text: "—" }).statBlock.challengeRating, null);
});

test("DM Toolkit: strings 5e viram campos estruturados", async () => {
  const r = adaptDmToolkit(await fixture("dm-toolkit-skeleton.json"), { sourceId: "dmtoolkit" });
  const s = r.statBlock;
  assert.equal(s.armorClass, 13);
  assert.equal(s.armorClassNote, "armor scraps");
  assert.deepEqual(s.hitPoints, { average: 13, hitDice: "2d8 + 4" });
  assert.deepEqual(s.speeds, { walkCm: 914 });
  assert.deepEqual(s.abilityScores, { str: 10, dex: 14, con: 15, int: 6, wis: 8, cha: 5 });
  assert.deepEqual(s.savingThrows, { dex: 4 });
  assert.deepEqual(s.skills, { stealth: 4 });
  assert.equal(r.sourceText["skill:Basket Weaving"], "+2");
  assert.deepEqual(s.senses, [{ kind: "darkvision", rangeCm: 1829 }]);
  assert.equal(s.passivePerception, 9);
  assert.deepEqual(s.challengeRating, { numerator: 1, denominator: 4 });
  assert.deepEqual(s.damageVulnerabilities, ["bludgeoning"]);
  assert.deepEqual(s.damageImmunities, ["poison"]);
  assert.equal(r.sourceText.damage_immunities, "poison, bludgeoning from nonmagical attacks");
  assert.deepEqual(s.conditionImmunities, ["exhaustion", "poisoned"]);
  assert.equal(r.source.sourceName, "Monster Manual");
  assert.equal(r.source.sourceId, "dmtoolkit");
});

test("DM Toolkit: ações extraem ataque/dano do texto e preservam descrição", async () => {
  const s = adaptDmToolkit(await fixture("dm-toolkit-skeleton.json")).statBlock;
  const [sword, bow] = s.actions;
  assert.equal(sword.attackBonus, 4);
  assert.equal(sword.reachCm, 152);
  assert.deepEqual(sword.damage, [{ formula: { quantity: 1, faces: 6 }, flatBonus: 2, damageType: "piercing" }]);
  assert.equal(bow.rangeCm, 2438);
  assert.equal(s.reactions[0].requiresManualResolution, true);
  assert.equal("traits" in s, false); // lista vazia não vira campo
});

test("DM Toolkit: imagem http rejeitada, nome ausente permanece ausente", async () => {
  const r = adaptDmToolkit(await fixture("dm-toolkit-skeleton.json"));
  assert.equal(r.image, undefined);
  assert.deepEqual(r.unmapped, ["image:not-https"]);
  assert.equal(adaptDmToolkit({}).name, undefined);
});

test("DM Toolkit 2024 real: desembrulha data.properties e preserva campos", async () => {
  const r = adaptDmToolkit(await fixture("dm-toolkit-2024-aboleth.json"), { sourceId: "dmtoolkit" });
  const s = r.statBlock;
  assert.equal(r.sourceEntryId, "aboleth");
  assert.equal(s.creatureType, "aberration");
  assert.deepEqual(s.abilityScores, { str: 21, dex: 9, con: 15, int: 18, wis: 15, cha: 18 });
  assert.deepEqual(s.speeds, { walkCm: 305, swimCm: 1219 });
  assert.equal(s.actions[0].attackBonus, 9);
  assert.deepEqual(s.legendaryActions.actionsPerTurn, 3);
  assert.equal(r.image.url, "https://media.example.test/aboleth.jpeg");
  assert.equal(r.sourceText.description_md.startsWith("## Aboleth"), true);
});

test("DM Toolkit legacy real: converte chaves históricas e JSON embutido", async () => {
  const r = adaptDmToolkit(await fixture("dm-toolkit-legacy-aboleth.json"), { sourceId: "dmtoolkit" });
  const s = r.statBlock;
  assert.equal(s.armorClass, 17);
  assert.deepEqual(s.abilityScores, { str: 21, dex: 9, con: 15, int: 18, wis: 15, cha: 18 });
  assert.equal(s.actions[0].attackBonus, 9);
  assert.deepEqual(s.actions[0].damage[0], { formula: { quantity: 2, faces: 6 }, flatBonus: 5, damageType: "bludgeoning" });
  assert.equal(s.legendaryActions.actionsPerTurn, 3);
  assert.equal(r.image.url, "https://media.example.test/aboleth.png");
});

test("DM Toolkit preserva AC/HP estruturados e campos lendários avulsos", () => {
  const r = adaptDmToolkit({ name: "Structured", properties: {
    armor_class: { value: 15, description: "scale mail" },
    hit_points: { value: 20, formula: "3d8 + 6" },
    hit_dice: "3d8 + 6",
    legendary_desc: "Can take one legendary action.",
    legendary_actions_per_turn: 1,
    actions: JSON.stringify([{ Name: "Claw", Damage: "1d6 + 2" }]),
  } });
  assert.equal(r.statBlock.armorClass, 15);
  assert.equal(r.statBlock.armorClassNote, "scale mail");
  assert.deepEqual(r.statBlock.hitPoints, { average: 20, hitDice: "3d8 + 6" });
  assert.equal(r.sourceText.legendary_desc, "Can take one legendary action.");
  assert.equal(r.sourceText.legendary_actions_per_turn, "1");
  assert.match(r.sourceText["actionDamage.0"], /1d6/);
  assert.equal(r.statBlock.actions[0].name, "Claw");
});

test("adaptCreature despacha e recusa adapter desconhecido", () => {
  assert.equal(adaptCreature("open5e-v2", { name: "A" }).name, "A");
  assert.throws(() => adaptCreature("nope", {}), /desconhecido/);
});
