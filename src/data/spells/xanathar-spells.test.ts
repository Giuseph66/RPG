import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DICE_FACES } from "@domain/contracts/primitives";
import { supportsTableResolution } from "@domain/spells";
import { SPELL_DEFINITIONS, findSpell } from "./spells";
import { validateSpellCatalog } from "./validate";
import { rawXanatharSpells, xanatharSpells } from "./xanathar";
import { XANATHAR_SPELL_DAMAGE_PARTS, XANATHAR_SPELL_SPECS } from "./xanathar-spell-specs";

interface DocSpell {
  readonly id: string; readonly nivel: number; readonly ritual: boolean; readonly concentracao: boolean;
  readonly tempo_conjuracao: string; readonly alcance: string; readonly duracao: string; readonly classes: readonly string[];
}
const docs: readonly DocSpell[] = JSON.parse(readFileSync(resolve(process.cwd(), "docs/xanathar/magias.json"), "utf8"));
const classIds: Readonly<Record<string, string>> = {
  Bardo: "bard", Bruxo: "warlock", Clérigo: "cleric", Druida: "druid", Feiticeiro: "sorcerer", Mago: "wizard", Paladino: "paladin", Patrulheiro: "ranger",
};
const byId = (id: string) => {
  const spell = xanatharSpells.find((entry) => entry.id === id);
  if (!spell) throw new Error(`Magia ${id} ausente`);
  return spell;
};

/** Escalonamento que o contrato não expressa; `validateScaling` ainda rejeita espaço acima do base. */
const CUSTOM_SCALING_GAP = [
  "magia-catapulta", "magia-chamado-infernal", "magia-coroa-de-estrelas", "magia-flechas-flamejantes", "magia-invocar-demonio-maior",
  "magia-invocar-demonios-menores", "magia-lamina-sombria", "magia-meteoros-momentaneos-de-melf", "magia-ossos-da-terra",
];

describe("Xanathar — revisão das 95 magias", () => {
  it("cobre exatamente as 95 magias do docs/xanathar, sem ID duplicado nem especificação órfã", () => {
    expect(xanatharSpells).toHaveLength(95);
    expect(docs).toHaveLength(95);
    expect(new Set(xanatharSpells.map((spell) => spell.id)).size).toBe(95);
    expect(xanatharSpells.map((spell) => String(spell.id)).sort()).toEqual(docs.map((entry) => entry.id).sort());
    expect(Object.keys(XANATHAR_SPELL_SPECS).sort()).toEqual(rawXanatharSpells.map((spell) => String(spell.id)).sort());
    expect(SPELL_DEFINITIONS.filter((spell) => String(spell.id).startsWith("magia-") && spell.sourceRefs[0]?.sourceId === "xanathar-guide-to-everything")).toHaveLength(95);
  });

  it("preserva identidade e confere nível, ritual, concentração e classes com o JSON de origem", () => {
    for (const doc of docs) {
      const spell = byId(doc.id);
      expect(spell.level, doc.id).toBe(doc.nivel);
      expect(spell.ritual, doc.id).toBe(doc.ritual);
      expect(spell.concentration, doc.id).toBe(doc.concentracao);
      expect([...spell.classes].map(String).sort(), doc.id).toEqual(doc.classes.map((name) => classIds[name]).sort());
      expect(spell.duration.endTriggers.some((trigger) => trigger.kind === "concentration-ends"), doc.id).toBe(doc.concentracao);
    }
  });

  it("confere tempo de conjuração, alcance e duração com o texto publicado", () => {
    for (const doc of docs) {
      const spell = byId(doc.id);
      const time = doc.tempo_conjuracao;
      const reaction = /reação/.test(time);
      const bonus = /ação bônus/.test(time);
      const long = /(\d+) (minuto|hora)/.exec(time);
      if (reaction) expect(spell.castingTime.kind, doc.id).toBe("reaction");
      else if (bonus) expect(spell.castingTime.kind, doc.id).toBe("bonus-action");
      else if (long) expect(spell.castingTime, doc.id).toMatchObject({ kind: long[2] === "minuto" ? "minutes" : "hours", amount: Number(long[1]) });
      else expect(spell.castingTime.kind, doc.id).toBe("action");

      const meters = /^([\d,]+) (metros|quilômetros)$/.exec(doc.alcance);
      if (doc.alcance === "Pessoal") expect(spell.range.kind, doc.id).toBe("self");
      else if (doc.alcance === "Toque") expect(spell.range.kind, doc.id).toBe("touch");
      else if (meters) expect(spell.range, doc.id).toMatchObject({ kind: "distance", distanceCm: Math.round(Number(meters[1]!.replace(",", ".")) * (meters[2] === "metros" ? 100 : 100000)) });
      else expect(spell.range.kind, doc.id).toBe("special");

      const timed = /(\d+) (minuto|hora)/.exec(doc.duracao);
      if (/^Instant/.test(doc.duracao)) expect(spell.duration.kind, doc.id).toBe("instantaneous");
      else if (doc.duracao === "Especial") expect(spell.duration.kind, doc.id).toBe("special");
      else if (timed) expect(spell.duration, doc.id).toMatchObject({ kind: timed[2] === "minuto" ? "minutes" : "hours", amount: Number(timed[1]) });
      else if (/1 rodada/.test(doc.duracao)) expect(spell.duration, doc.id).toMatchObject({ kind: "rounds", amount: 1 });
    }
  });

  it("mantém todas no caminho resolvido na mesa, sem dano/cura/efeito executável que quebre a conjuração", () => {
    for (const spell of xanatharSpells) {
      expect(spell.automationStatus, String(spell.id)).toBe("assisted");
      expect(spell.pendingDecisionIds, String(spell.id)).toEqual([]);
      expect(spell.damage, String(spell.id)).toEqual([]);
      expect(spell.healing, String(spell.id)).toEqual([]);
      expect(spell.effects, String(spell.id)).toHaveLength(1);
      expect(spell.effects.every((effect) => effect.kind === "narrative"), String(spell.id)).toBe(true);
      expect(spell.targetType.manualResolution, String(spell.id)).toBe(true);
      expect(supportsTableResolution(spell), String(spell.id)).toBe(true);
    }
  });

  it("tem metadados estruturalmente válidos (a fonte Xanathar não é o pack PHB local)", () => {
    const issues = validateSpellCatalog(xanatharSpells).filter((issue) => issue.code !== "foreign-source");
    expect(issues).toEqual([]);
  });

  it("não deixa o escalonamento placeholder: 'none' sem texto, tipado quando possível, custom só nas lacunas conhecidas", () => {
    for (const spell of xanatharSpells) {
      if (spell.higherLevels.kind === "custom") expect(spell.higherLevels.description, String(spell.id)).not.toMatch(/Consulte a fonte/);
    }
    const customAboveCantrip = xanatharSpells.filter((spell) => spell.level > 0 && spell.higherLevels.kind === "custom").map((spell) => String(spell.id)).sort();
    expect(customAboveCantrip).toEqual([...CUSTOM_SCALING_GAP].sort());
    expect(byId("magia-aurora").higherLevels).toEqual({ kind: "none" });
    expect(byId("magia-faca-de-gelo").higherLevels).toEqual({ kind: "extra-damage-dice-per-slot-level", diceIncrease: { quantity: 1, faces: 6 }, perSlotLevels: 1 });
    expect(byId("magia-esfera-caustica").higherLevels).toEqual({ kind: "extra-damage-dice-per-slot-level", diceIncrease: { quantity: 2, faces: 4 }, perSlotLevels: 1 });
    expect(byId("magia-espirito-curativo").higherLevels).toEqual({ kind: "extra-healing-dice-per-slot-level", diceIncrease: { quantity: 1, faces: 6 } });
    expect(byId("magia-danca-macabra").higherLevels).toEqual({ kind: "extra-targets-per-slot-level", targetsPerLevel: 2 });
    expect(byId("magia-causar-medo").higherLevels).toEqual({ kind: "extra-targets-per-slot-level", targetsPerLevel: 1 });
    expect(byId("magia-picada-congelante").higherLevels).toMatchObject({ kind: "custom", description: expect.stringContaining("nos níveis de personagem 5, 11 e 17") });
  });

  it("corrige custos materiais em peças de cobre (1 po = 100 pc; 1 pp = 10 pc) e consumo", () => {
    expect(byId("magia-aurora").components.material).toMatchObject({ costCp: 10000, consumed: false });
    expect(byId("magia-cerimonia").components.material).toMatchObject({ costCp: 2500, consumed: true });
    expect(byId("magia-chamado-infernal").components.material).toMatchObject({ costCp: 99900, consumed: false });
    expect(byId("magia-ataque-do-vento-de-aco").components.material).toMatchObject({ costCp: 10, consumed: false });
    expect(byId("magia-criar-homunculo").components.material).toMatchObject({ costCp: 100000, consumed: true });
    expect(byId("magia-fortaleza-poderosa").components.material).toMatchObject({ costCp: 50000, consumed: true });
    expect(byId("magia-invulnerabilidade").components.material).toMatchObject({ costCp: 50000, consumed: true });
    expect(byId("magia-gaiola-da-alma").components.material).toMatchObject({ costCp: 10000, consumed: false });
    expect(byId("magia-sombra-de-transtorno").components.material).toMatchObject({ costCp: 15000, consumed: false });
    expect(byId("magia-templo-dos-deuses").components.material).toMatchObject({ costCp: 500, consumed: false });
    for (const id of ["magia-bosque-de-druida", "magia-laco"]) expect(byId(id).components.material?.consumed, id).toBe(true);
    // Custo só existe quando a fonte publica valor; consumo só quando a fonte diz que a magia consome.
    const withCost = xanatharSpells.filter((spell) => spell.components.material?.costCp !== undefined).map((spell) => String(spell.id)).sort();
    expect(withCost).toEqual([
      "magia-ataque-do-vento-de-aco", "magia-aurora", "magia-cerimonia", "magia-chamado-infernal", "magia-criar-homunculo", "magia-fortaleza-poderosa",
      "magia-gaiola-da-alma", "magia-invulnerabilidade", "magia-sombra-de-transtorno", "magia-templo-dos-deuses",
    ]);
  });

  it("registra gatilhos reais de reação e durações especiais com quantidade", () => {
    expect(byId("magia-absorver-elementos").castingTime).toMatchObject({ kind: "reaction", reactionTrigger: expect.stringContaining("dano de ácido, frio, fogo, elétrico ou trovejante") });
    expect(byId("magia-gaiola-da-alma").castingTime).toMatchObject({ kind: "reaction", reactionTrigger: expect.stringContaining("humanoide") });
    for (const id of ["magia-controlar-chamas", "magia-moldar-agua", "magia-moldar-terra"]) {
      expect(byId(id).duration, id).toMatchObject({ kind: "special", amount: 1, unit: "hour" });
    }
    expect(byId("magia-soneca").duration.endTriggers).toEqual([{ kind: "damage-taken" }]);
    for (const spell of xanatharSpells) {
      if (spell.castingTime.kind === "reaction") expect(spell.castingTime.reactionTrigger, String(spell.id)).not.toMatch(/consulte/i);
    }
  });

  it("tipa teste de resistência, área, ataque e dano das magias representativas", () => {
    expect(byId("magia-picada-congelante")).toMatchObject({ level: 0, savingThrow: { ability: "con", successOutcome: "no-effect" }, attackType: "none" });
    expect(XANATHAR_SPELL_DAMAGE_PARTS.get("magia-picada-congelante")).toEqual([{ expression: { quantity: 1, faces: 6 }, damageType: "cold" }]);
    expect(byId("magia-selvageria-primitiva")).toMatchObject({ attackType: "melee-spell" });
    expect(XANATHAR_SPELL_DAMAGE_PARTS.get("magia-selvageria-primitiva")?.[0]).toMatchObject({ expression: { quantity: 1, faces: 10 }, damageType: "acid" });
    expect(byId("magia-esfera-caustica")).toMatchObject({ area: { shape: "sphere", dimensionsCm: [600] }, savingThrow: { ability: "dex", successOutcome: "half-damage" } });
    expect(XANATHAR_SPELL_DAMAGE_PARTS.get("magia-esfera-caustica")?.map((part) => `${part.expression.quantity}d${part.expression.faces}`)).toEqual(["10d4", "5d4"]);
    expect(byId("magia-erupcao-de-terra")).toMatchObject({ area: { shape: "cube", dimensionsCm: [600] }, savingThrow: { ability: "dex", successOutcome: "half-damage" } });
    expect(byId("magia-manto-de-gelo")).toMatchObject({ area: { shape: "cone", dimensionsCm: [450] }, savingThrow: { ability: "con", successOutcome: "partial-effect" } });
    expect(byId("magia-ataque-do-vento-de-aco")).toMatchObject({ attackType: "melee-spell" });
    expect(XANATHAR_SPELL_DAMAGE_PARTS.get("magia-ataque-do-vento-de-aco")?.[0]).toMatchObject({ expression: { quantity: 6, faces: 10 }, damageType: "force" });
    expect(byId("magia-golpe-trovejante")).toMatchObject({ area: { shape: "sphere", dimensionsCm: [150], originPolicy: "caster" }, targetType: { type: "self" } });
    expect(byId("magia-aurora")).toMatchObject({ area: { shape: "cylinder", dimensionsCm: [900, 1200] }, concentration: true });
  });

  it("mantém as parcelas de dano tipadas e válidas, vinculadas a magias com dano publicado", () => {
    expect(XANATHAR_SPELL_DAMAGE_PARTS.size).toBe(57);
    for (const [id, parts] of XANATHAR_SPELL_DAMAGE_PARTS) {
      expect(XANATHAR_SPELL_SPECS[id], id).toBeDefined();
      expect(parts.length, id).toBeGreaterThan(0);
      for (const part of parts) {
        expect(part.expression.quantity, id).toBeGreaterThan(0);
        expect(DICE_FACES.includes(part.expression.faces), id).toBe(true);
      }
    }
  });

  it("publica tags de busca coerentes e é consultável pelo catálogo principal", () => {
    expect(byId("magia-picada-congelante").tags).toEqual(expect.arrayContaining(["xanathar", "cantrip", "damage", "save"]));
    expect(byId("magia-aurora").tags).toEqual(expect.arrayContaining(["concentration"]));
    expect(byId("magia-cerimonia").tags).toEqual(expect.arrayContaining(["ritual"]));
    expect(findSpell("magia-aurora")?.name).toBe("Aurora");
    expect(findSpell("magia-picada-congelante")?.tags).toEqual(expect.arrayContaining(["druid-cantrip", "warlock-cantrip"]));
  });
});
