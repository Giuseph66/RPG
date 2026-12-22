import { describe, expect, it } from "vitest";
import { asEntityId } from "@domain/contracts/ids";
import type { FeatureDefinition } from "@domain/contracts/definitions/feature";
import { loadPhbPtBrLocal2017 } from "@data/rulepacks/phb-ptbr-local-2017";
import { EXTRACTED_PHB_SPELLS } from "@data/spells/spells-book-catalog";
import { resources as classResources } from "./features";
import { xanatharFeatures, xanatharResources, xanatharSubclasses } from "./xanathar";
import { xanatharExtraResourceSpecs, xanatharFeatureSpecs } from "./xanathar-subclass-specs";

const FALLBACK_MARKER = "consulte a seção";
const featureOf = (subclassId: string, name: string): FeatureDefinition => {
  const feature = xanatharFeatures.find((entry) => entry.name === name && entry.tags.includes(subclassKey(subclassId)));
  if (!feature) throw new Error(`Característica não encontrada: ${subclassId}:${name}`);
  return feature;
};
// A tag guarda o id da extração; o id público (inglês) vem do prefixo do id da característica.
const subclassKey = (subclassId: string) => xanatharSubclasses.find((entry) => entry.id === subclassId)?.tags[2] ?? subclassId;
const narrative = (feature: FeatureDefinition) => feature.effects.find((effect) => effect.kind === "narrative");
const spellId = (name: string) => EXTRACTED_PHB_SPELLS.find((spell) => spell.name === name)?.id;
const allResourceIds = new Set([...classResources, ...xanatharResources].map((resource) => String(resource.id)));

describe("Subclasses do Guia de Xanathar — características", () => {
  it("cobre as 162 características com ids únicos e uma especificação por chave", () => {
    expect(xanatharFeatures).toHaveLength(162);
    expect(new Set(xanatharFeatures.map((feature) => feature.id)).size).toBe(162);
    expect(Object.keys(xanatharFeatureSpecs)).toHaveLength(162);
    const keys = new Set(xanatharSubclasses.flatMap((subclass) => xanatharFeatures
      .filter((feature) => feature.id.startsWith(`${subclass.id}.xanathar.`))
      .map((feature) => `${subclass.id}:${feature.name}`)));
    for (const key of keys) expect(xanatharFeatureSpecs[key], key).toBeDefined();
  });

  it("nenhuma característica usa o texto genérico de fallback e todas têm descrição própria", () => {
    for (const feature of xanatharFeatures) {
      const text = narrative(feature);
      expect(text?.kind === "narrative" ? text.description : "", feature.id).not.toContain(FALLBACK_MARKER);
      expect(text?.kind === "narrative" ? text.description.length : 0, feature.id).toBeGreaterThan(40);
      expect(feature.automationStatus).toBe("assisted");
    }
  });

  it("nomes repetidos entre subclasses recebem textos diferentes", () => {
    const byName = new Map<string, FeatureDefinition[]>();
    for (const feature of xanatharFeatures) byName.set(feature.name, [...(byName.get(feature.name) ?? []), feature]);
    const repeated = [...byName.values()].filter((group) => group.length > 1);
    expect(repeated.length).toBeGreaterThanOrEqual(6);
    for (const group of repeated) {
      const texts = group.map((feature) => JSON.stringify(narrative(feature)));
      expect(new Set(texts).size, group[0]?.name).toBe(group.length);
    }
  });

  it("ativações deixam de ser todas passivas e respeitam a regra", () => {
    const passive = xanatharFeatures.filter((feature) => feature.activation.kind === "passive").length;
    expect(passive).toBeLessThan(xanatharFeatures.length - 40);
    expect(featureOf("circle-of-dreams", "Bálsamo da corte de verão").activation).toEqual({ kind: "bonus-action" });
    expect(featureOf("circle-of-dreams", "Caminhos ocultos").activation).toEqual({ kind: "bonus-action" });
    expect(featureOf("circle-of-the-shepherd", "Espírito totêmico").activation).toEqual({ kind: "bonus-action" });
    expect(featureOf("gloom-stalker", "Evasiva sombria").activation.kind).toBe("reaction");
    expect(featureOf("horizon-walker", "Defesa espectral").activation.kind).toBe("reaction");
    expect(featureOf("horizon-walker", "Detectar portais").activation).toEqual({ kind: "action" });
    expect(featureOf("monster-slayer", "Nêmeses do conjurador").activation.kind).toBe("reaction");
    expect(featureOf("monster-slayer", "Contra-ataque do exterminador").activation.kind).toBe("reaction");
    expect(featureOf("way-of-the-sun-soul", "Explosão calcinante").activation).toEqual({ kind: "action" });
    expect(featureOf("way-of-the-sun-soul", "Escudo solar").activation.kind).toBe("reaction");
    expect(featureOf("way-of-the-kensei", "Aguçar a lâmina").activation).toEqual({ kind: "bonus-action" });
    expect(featureOf("grave-domain", "Sentinela na porta da morte").activation.kind).toBe("reaction");
  });

  it("textos de druida, patrulheiro e monge seguem a fonte (correções do texto antigo)", () => {
    const text = (subclassId: string, name: string) => {
      const entry = narrative(featureOf(subclassId, name));
      return entry?.kind === "narrative" ? entry.description : "";
    };
    expect(text("gloom-stalker", "Magia do perseguidor obscuro")).toContain("similaridade");
    expect(text("gloom-stalker", "Magia do perseguidor obscuro")).not.toContain("despistar");
    expect(text("horizon-walker", "Magia do andarilho do horizonte")).toContain("velocidade");
    expect(text("horizon-walker", "Detectar portais")).toContain("1,5 km");
    expect(text("gloom-stalker", "Evasiva sombria")).toContain("antes de conhecer o resultado");
    expect(text("monster-slayer", "Contra-ataque do exterminador")).toContain("automaticamente");
    expect(text("circle-of-dreams", "Caminhos ocultos")).toContain("toque");
    expect(text("circle-of-the-shepherd", "Espírito totêmico")).toContain("Urso");
    expect(text("circle-of-the-shepherd", "Espírito totêmico")).toContain("nível de druida");
    expect(text("way-of-the-sun-soul", "Escudo solar")).toContain("5 + modificador de Sabedoria");
  });
});

describe("Subclasses do Guia de Xanathar — recursos, mecânicas e concessões", () => {
  it("todo recurso referenciado por característica existe e os ids de recurso são únicos", () => {
    const ids = xanatharResources.map((resource) => String(resource.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(xanatharExtraResourceSpecs.length).toBeGreaterThan(25);
    for (const feature of xanatharFeatures) {
      for (const cost of feature.resourceCosts) expect(allResourceIds.has(String(cost.resourceRef.entityId)), `${feature.id}: ${String(cost.resourceRef.entityId)}`).toBe(true);
      for (const effect of feature.effects) {
        if (effect.kind === "grants-resource") expect(allResourceIds.has(String(effect.resourceRef.entityId)), feature.id).toBe(true);
        if (effect.kind === "grants-spell" && effect.resourceRef) expect(allResourceIds.has(String(effect.resourceRef.entityId)), feature.id).toBe(true);
      }
    }
  });

  it("concede e custeia os recursos corretos (Passo Etéreo agora vinculado)", () => {
    const grants = (feature: FeatureDefinition) => feature.effects.flatMap((effect) => effect.kind === "grants-resource" ? [String(effect.resourceRef.entityId)] : []);
    expect(grants(featureOf("horizon-walker", "Passo etéreo"))).toEqual(["horizon-walker.ethereal-step-use"]);
    expect(grants(featureOf("circle-of-dreams", "Caminhos ocultos"))).toEqual(["circle-of-dreams.hidden-paths-use"]);
    expect(grants(featureOf("circle-of-dreams", "Caminhante dos sonhos"))).toEqual(["circle-of-dreams.dreamwalker-use"]);
    expect(grants(featureOf("circle-of-the-shepherd", "Espírito totêmico"))).toEqual(["circle-of-the-shepherd.spirit-totem-use"]);
    expect(grants(featureOf("circle-of-the-shepherd", "Chamado de fidelidade"))).toEqual(["circle-of-the-shepherd.faithful-summons-use"]);
    expect(grants(featureOf("monster-slayer", "Nêmeses do conjurador"))).toEqual(["monster-slayer.magic-users-nemesis-use"]);
    expect(featureOf("way-of-the-drunken-master", "Sorte do bêbado").resourceCosts).toEqual([
      { resourceRef: expect.objectContaining({ entityId: "monk.ki" }), amount: 2 },
    ]);
    expect(featureOf("way-of-the-sun-soul", "Golpe do arco abrasador").resourceCosts[0]?.amount).toBe(2);
    expect(featureOf("college-of-glamour", "Manto da inspiração").resourceCosts[0]?.resourceRef.entityId).toBe("bard.bardic-inspiration");
    expect(featureOf("shadow-magic", "Forma umbral").resourceCosts[0]?.amount).toBe(6);
  });

  it("capacidades seguem a regra: Iluminação Curativa = 1 + nível e usos por Sabedoria", () => {
    const healing = xanatharResources.find((resource) => resource.id === "the-celestial.healing-light-dice");
    expect(healing?.capacityRule).toMatchObject({ kind: "by-class-level" });
    if (healing?.capacityRule.kind === "by-class-level") {
      expect(healing.capacityRule.amountsByLevel[0]).toEqual({ level: 1, count: 2 });
      expect(healing.capacityRule.amountsByLevel[19]).toEqual({ level: 20, count: 21 });
    }
    const hidden = xanatharResources.find((resource) => resource.id === "circle-of-dreams.hidden-paths-use");
    expect(hidden?.capacityRule).toEqual({ kind: "ability-modifier", ability: "wis", minimum: 1 });
    expect(hidden?.recoveryTriggers).toEqual([{ kind: "long-rest" }]);
    const totem = xanatharResources.find((resource) => resource.id === "circle-of-the-shepherd.spirit-totem-use");
    expect(totem?.recoveryTriggers).toEqual([{ kind: "short-rest" }, { kind: "long-rest" }]);
  });

  it("modificadores de regra: salvaguarda de Sabedoria, Atuação, deslocamento e resistências", () => {
    const modifiers = (feature: FeatureDefinition) => feature.effects.flatMap((effect) => effect.kind === "modifier" ? [effect.modifier] : []);
    expect(modifiers(featureOf("gloom-stalker", "Mente de ferro"))).toEqual([
      expect.objectContaining({ target: { kind: "saving-throw", ability: "wis" }, operator: "grant-proficiency", predicate: { kind: "always" } }),
    ]);
    expect(modifiers(featureOf("way-of-the-drunken-master", "Proficiências bônus"))[0]).toMatchObject({ target: { kind: "skill", skill: "performance" }, operator: "grant-proficiency" });
    expect(modifiers(featureOf("scout", "Mobilidade superior"))[0]).toMatchObject({ target: { kind: "speed", speedKind: "walk" }, operator: "add", value: { kind: "number", amount: 300 } });
    expect(modifiers(featureOf("scout", "Sobrevivente")).map((modifier) => modifier.operator).sort()).toEqual(["grant-expertise", "grant-expertise", "grant-proficiency", "grant-proficiency"]);
    expect(modifiers(featureOf("forge-domain", "Alma da forja"))).toHaveLength(2);
    expect(modifiers(featureOf("storm-sorcery", "Alma do vento")).every((modifier) => modifier.operator === "grant-immunity")).toBe(true);
    for (const feature of xanatharFeatures) for (const modifier of modifiers(feature)) expect(modifier.sourceRef.sourceId).toBe("xanathar-guide-to-everything");
  });

  it("concessões de magia: truques fixos do Celestial, círculos do druida e Passo Etéreo", () => {
    const grants = (feature: FeatureDefinition) => feature.effects.flatMap((effect) => effect.kind === "grants-spell" ? [effect] : []);
    const celestial = grants(featureOf("the-celestial", "Truques adicionais"));
    expect(celestial.map((grant) => grant.spellRef.entityId).sort()).toEqual([spellId("Chama Sagrada"), spellId("Luz")].sort());
    expect(featureOf("the-celestial", "Truques adicionais").choices).toEqual([]);
    expect(xanatharSubclasses.find((subclass) => subclass.id === "the-celestial")?.choices).toEqual([]);
    const dreamwalker = featureOf("circle-of-dreams", "Caminhante dos sonhos");
    expect(grants(dreamwalker)).toHaveLength(3);
    expect(grants(dreamwalker).every((grant) => grant.ignoreMaterialComponents === true && grant.resourceRef?.entityId === "circle-of-dreams.dreamwalker-use")).toBe(true);
    expect(dreamwalker.spellcastingSource).toMatchObject({ ability: "wis" });
    const etherealStep = featureOf("horizon-walker", "Passo etéreo");
    expect(grants(etherealStep)[0]?.spellRef.entityId).toBe(spellId("Forma Etérea"));
    expect(etherealStep.spellcastingSource).toMatchObject({ ability: "wis", spellListClassId: "ranger" });
    expect(grants(featureOf("circle-of-the-shepherd", "Chamado de fidelidade"))[0]?.spellRef.entityId).toBe(spellId("Conjurar Animais"));
  });

  it("listas de magias de domínio, juramento e conclave batem com a fonte", () => {
    const grantsOf = (subclassId: string) => xanatharSubclasses.find((subclass) => subclass.id === subclassId)?.spellGrants ?? [];
    const names = (subclassId: string) => grantsOf(subclassId).map((grant) => EXTRACTED_PHB_SPELLS.find((spell) => spell.id === grant.spellRef.entityId)?.name);
    expect(names("forge-domain")).toContain("Destruição Lancinante");
    expect(names("forge-domain")).not.toContain("Destruição Trovejante");
    expect(names("the-hexblade")).toContain("Marca da Punição");
    expect(names("grave-domain")).toEqual(expect.arrayContaining(["Malogro", "Reviver os Mortos"]));
    expect(names("grave-domain")).not.toContain("Praga");
    expect(names("gloom-stalker")).toEqual(["Disfarçar-se", "Truque de Corda", "Medo", "Invisibilidade Maior", "Similaridade"]);
    expect(names("horizon-walker")).toEqual(["Proteção contra o Bem e Mal", "Passo Nebuloso", "Velocidade", "Banimento", "Círculo de Teletransporte"]);
    expect(grantsOf("monster-slayer").every((grant) => grant.knownWithoutCount === true)).toBe(true);
    expect(grantsOf("oath-of-conquest").every((grant) => grant.alwaysPrepared)).toBe(true);
  });

  it("subclasses concedem exatamente as características do índice, nos níveis certos", () => {
    expect(xanatharSubclasses).toHaveLength(31);
    const total = xanatharSubclasses.reduce((sum, subclass) => sum + subclass.featureGrants.length, 0);
    expect(total).toBe(162);
    const gloom = xanatharSubclasses.find((subclass) => subclass.id === "gloom-stalker");
    expect(gloom?.featureGrants.map((grant) => grant.level)).toEqual([3, 3, 3, 7, 11, 15]);
  });

  it("o pacote de regras carrega sem referências quebradas com o conteúdo de Xanathar", () => {
    const loaded = loadPhbPtBrLocal2017();
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const pack = loaded.value;
    expect(pack.features.get(asEntityId("horizon-walker.xanathar.feature-level-7-4"))?.name).toBe("Passo etéreo");
    expect(pack.resources.has(asEntityId("horizon-walker.ethereal-step-use"))).toBe(true);
    expect(pack.resources.has(asEntityId("circle-of-dreams.dreamwalker-use"))).toBe(true);
  });
});
