import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { adaptYour5eMarkdown } from "./your5e-markdown.mjs";

const fixture = async (name) => readFile(new URL(`./${name}`, import.meta.url), "utf8");

test("Your5e Zombie: metadados, tabela, imunidades, sentidos e ataque", async () => {
  const result = adaptYour5eMarkdown(await fixture("your5e-zombie.md"), { sourceId: "your5e" });
  const stat = result.statBlock;
  assert.equal(result.sourceEntryId, "zombie");
  assert.equal(stat.creatureType, "undead");
  assert.equal(stat.size, "medium");
  assert.deepEqual(stat.abilityScores, { str: 13, dex: 6, con: 16, int: 3, wis: 6, cha: 5 });
  assert.deepEqual(stat.savingThrows, { str: 1, dex: -2, con: 3, int: -4, wis: 0, cha: -3 });
  assert.deepEqual(stat.damageImmunities, ["poison"]);
  assert.deepEqual(stat.conditionImmunities, ["exhaustion", "poisoned"]);
  assert.deepEqual(stat.senses, [{ kind: "darkvision", rangeCm: 1829 }]);
  assert.equal(stat.passivePerception, 8);
  assert.equal(stat.actions[0].attackBonus, 3);
  assert.deepEqual(stat.actions[0].damage[0], { formula: { quantity: 1, faces: 8 }, flatBonus: 1, damageType: "bludgeoning" });
  assert.equal(result.source.sourceId, "your5e");
});

test("Your5e Aboleth: ações lendárias e imagem local ficam explícitas", async () => {
  const result = adaptYour5eMarkdown(await fixture("your5e-aboleth.md"));
  const stat = result.statBlock;
  assert.equal(stat.actions[0].reachCm, 457);
  assert.equal(stat.legendaryActions.actionsPerTurn, 3);
  assert.equal(stat.legendaryActions.actions[0].name, "Lash");
  assert.equal(result.image, undefined);
  assert.equal(result.sourceText.imagePath, "images/Aboleth.png");
  assert.deepEqual(result.unmapped, ["image:local-relative"]);
  assert.equal(stat.legendaryActions.actions.at(-1).description.includes("[!image]"), false);
});

test("Your5e Lich: subtipo, spellcasting, reação e equipamento", async () => {
  const result = adaptYour5eMarkdown(await fixture("your5e-lich.md"));
  const stat = result.statBlock;
  assert.equal(stat.creatureType, "undead");
  assert.equal(stat.spellcasting.ability, "int");
  assert.equal(stat.spellcasting.saveDc, 20);
  assert.deepEqual(stat.damageResistances, ["cold", "lightning"]);
  assert.deepEqual(stat.damageImmunities, ["necrotic", "poison"]);
  assert.deepEqual(stat.conditionImmunities, ["charmed", "exhaustion", "frightened", "paralyzed", "poisoned"]);
  assert.equal(stat.reactions[0].name, "Protective Magic");
  assert.deepEqual(stat.additionalInfo, { gear: "Component Pouch" });
  assert.equal(result.sourceText.creatureSubtype, "Wizard");
});

test("Your5e swarm: tipo beast e marcador de enxame vêm do subtítulo", async () => {
  const result = adaptYour5eMarkdown(`# Swarm of Bats\n\n_Large Swarm of Tiny Beasts, Unaligned_\n`);
  assert.equal(result.statBlock.creatureType, "beast");
  assert.equal(result.statBlock.isSwarm, true);
  assert.equal(result.sourceText.typeOriginal, "Swarm of Tiny Beasts");
});

test("Your5e imagem remota só é resolvida com base explícita", async () => {
  const markdown = await fixture("your5e-aboleth.md");
  const result = adaptYour5eMarkdown(markdown, { imageBaseUrl: "https://raw.githubusercontent.com/your5e/monsters/main/Monsters/" });
  assert.equal(result.image.url, "https://raw.githubusercontent.com/your5e/monsters/main/Monsters/images/Aboleth.png");
});
