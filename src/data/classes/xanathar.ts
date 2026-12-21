import { asEntityId, asRulesetId, type DefinitionRef } from "@domain/contracts/ids";
import type { FeatureDefinition, FeatureEffectDescriptor } from "@domain/contracts/definitions/feature";
import type { SubclassDefinition } from "@domain/contracts/definitions/class";
import type { ResourceDefinition } from "@domain/contracts/definitions/resource";
import type { ChoiceDefinition } from "@domain/contracts/primitives";
import { PHB_PTBR_LOCAL_2017_ID } from "@data/rulepacks/manifest";
import { EXTRACTED_PHB_SPELLS } from "@data/spells/spells-book-catalog";
import sourceSubclasses from "../../../docs/xanathar/subclasses.json";
import { xanatharExtraResourceSpecs, xanatharFeatureSpecs } from "./xanathar-subclass-specs";

const sourceId = asRulesetId("xanathar-guide-to-everything");
const rulesetId = PHB_PTBR_LOCAL_2017_ID;
const ref = (id: string): DefinitionRef => ({ rulesetId, entityId: asEntityId(id) });
const spellKey = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
const spellIdsByName = new Map(EXTRACTED_PHB_SPELLS.map((spell) => [spellKey(spell.name), spell.id]));
const spellRef = (name: string): DefinitionRef => {
  const id = spellIdsByName.get(spellKey(name));
  if (!id) throw new Error(`Magia do Livro do Jogador não encontrada: ${name}`);
  return ref(id);
};
const src = (page: number, pdfPage: number, section: string) => ({
  sourceId, chapter: "Capítulo 1 — Opções de Personagens", printedPage: page, pdfPage, section,
});

// IDs em inglês são as chaves públicas estáveis do catálogo; os IDs da extração continuam em tags/source.
const subclassIds: Readonly<Record<string, string>> = {
  "subclasse-barbaro-caminho-do-guardiao-ancestral": "ancestral-guardian",
  "subclasse-barbaro-caminho-do-arauto-da-tempestade": "storm-herald",
  "subclasse-barbaro-caminho-do-fanatico": "zealot",
  "subclasse-bardo-colegio-do-glamour": "college-of-glamour",
  "subclasse-bardo-colegio-das-espadas": "college-of-swords",
  "subclasse-bardo-colegio-dos-sussurros": "college-of-whispers",
  "subclasse-bruxo-celestial": "the-celestial",
  "subclasse-bruxo-lamina-maldita": "the-hexblade",
  "subclasse-clerigo-dominio-da-forja": "forge-domain",
  "subclasse-clerigo-dominio-da-sepultura": "grave-domain",
  "subclasse-druida-circulo-dos-sonhos": "circle-of-dreams",
  "subclasse-druida-circulo-do-pastor": "circle-of-the-shepherd",
  "subclasse-feiticeiro-alma-favorecida": "divine-soul",
  "subclasse-feiticeiro-adepto-das-sombras": "shadow-magic",
  "subclasse-feiticeiro-feiticeiro-da-tempestade": "storm-sorcery",
  "subclasse-guerreiro-arqueiro-arcano": "arcane-archer",
  "subclasse-guerreiro-cavaleiro": "cavalier",
  "subclasse-guerreiro-samurai": "samurai",
  "subclasse-ladino-inquiridor": "inquisitive",
  "subclasse-ladino-mentor": "mastermind",
  "subclasse-ladino-batedor": "scout",
  "subclasse-ladino-espadachim": "swashbuckler",
  "subclasse-mago-mago-de-guerra": "war-magic",
  "subclasse-monge-estilo-do-mestre-bebado": "way-of-the-drunken-master",
  "subclasse-monge-estilo-do-kensei": "way-of-the-kensei",
  "subclasse-monge-estilo-da-alma-solar": "way-of-the-sun-soul",
  "subclasse-paladino-juramento-da-conquista": "oath-of-conquest",
  "subclasse-paladino-juramento-da-redencao": "oath-of-redemption",
  "subclasse-patrulheiro-perseguidor-obscuro": "gloom-stalker",
  "subclasse-patrulheiro-andarilho-do-horizonte": "horizon-walker",
  "subclasse-patrulheiro-exterminador-de-monstros": "monster-slayer",
};
const classIds: Readonly<Record<string, string>> = {
  Bárbaro: "barbarian", Bardo: "bard", Bruxo: "warlock", Clérigo: "cleric", Druida: "druid",
  Feiticeiro: "sorcerer", Guerreiro: "fighter", Ladino: "rogue", Mago: "wizard", Monge: "monk",
  Paladino: "paladin", Patrulheiro: "ranger",
};

const raw =sourceSubclasses as readonly {
  id: string; nome: string; classe: string; nivel_escolha: number;
  fonte: { paginas_livro: number[]; paginas_pdf: number[] };
  caracteristicas: readonly { nivel: number; nome: string; fonte: { paginas_livro: number[]; paginas_pdf: number[] } }[];
}[];

const featureId = (subclassId: string, level: number, index: number) => `${subclassId}.xanathar.feature-level-${level}-${index + 1}`;
const choices: Readonly<Record<string, readonly ChoiceDefinition[]>> = {
  "way-of-the-kensei": [{ id: "xanathar.kensei-weapons", kind: "other", count: { min: 2, max: 2 }, optionSet: { kind: "selector", selector: { kind: "any-entity-of-type", entityType: "equipment" } }, prerequisites: [], unique: true, sourceRefs: [src(51, 50, "Caminho do Kensei")] }],
};

const subclassSpellNames: Readonly<Record<string, readonly (readonly [number, readonly string[]])[]>> = {
  "the-celestial": [[1, ["Curar Ferimentos", "Raio Guiador"]], [3, ["Esfera Flamejante", "Restauração Menor"]], [5, ["Luz do Dia", "Revivificar"]], [7, ["Guardião da Fé", "Muralha de Fogo"]], [9, ["Coluna de Chamas", "Restauração Maior"]]],
  "the-hexblade": [[1, ["Escudo Arcano", "Destruição Colérica"]], [3, ["Nublar", "Marca da Punição"]], [5, ["Piscar", "Arma Elemental"]], [7, ["Assassino Fantasmagórico", "Destruição Estonteante"]], [9, ["Destruição Banidora", "Cone de Frio"]]],
  "forge-domain": [[1, ["Identificação", "Destruição Lancinante"]], [3, ["Esquentar Metal", "Arma Mágica"]], [5, ["Arma Elemental", "Proteção contra Energia"]], [7, ["Fabricar", "Muralha de Fogo"]], [9, ["Animar Objetos", "Criação"]]],
  "grave-domain": [[1, ["Perdição", "Vitalidade Falsa"]], [3, ["Repouso Tranquilo", "Raio do Enfraquecimento"]], [5, ["Revivificar", "Toque Vampírico"]], [7, ["Malogro", "Proteção contra a Morte"]], [9, ["Cúpula Antivida", "Reviver os Mortos"]]],
  "oath-of-conquest": [[3, ["Armadura de Agathys", "Comando"]], [5, ["Imobilizar Pessoa", "Arma Espiritual"]], [9, ["Rogar Maldição", "Medo"]], [13, ["Dominar Besta", "Pele de Pedra"]], [17, ["Névoa Mortal", "Dominar Pessoa"]]],
  "oath-of-redemption": [[3, ["Santuário", "Sono"]], [5, ["Acalmar Emoções", "Imobilizar Pessoa"]], [9, ["Contramágica", "Padrão Hipnótico"]], [13, ["Esfera Resiliente de Otiluke", "Pele de Pedra"]], [17, ["Imobilizar Monstro", "Muralha de Energia"]]],
  "gloom-stalker": [[3, ["Disfarçar-se"]], [5, ["Truque de Corda"]], [9, ["Medo"]], [13, ["Invisibilidade Maior"]], [17, ["Similaridade"]]],
  "horizon-walker": [[3, ["Proteção contra o Bem e Mal"]], [5, ["Passo Nebuloso"]], [9, ["Velocidade"]], [13, ["Banimento"]], [17, ["Círculo de Teletransporte"]]],
  "monster-slayer": [[3, ["Proteção contra o Bem e Mal"]], [5, ["Zona da Verdade"]], [9, ["Círculo Mágico"]], [13, ["Banimento"]], [17, ["Imobilizar Monstro"]]],
};

export const xanatharFeatures: readonly FeatureDefinition[] = raw.flatMap((entry) => {
  const subclassId = subclassIds[entry.id];
  const classId = classIds[entry.classe];
  return entry.caracteristicas.map((feature, index) => {
    const featureSource = src(feature.fonte.paginas_livro[0], feature.fonte.paginas_pdf[0], feature.nome);
    // Chave por subclasse: nomes como "Canalizar divindade" e "Magias de juramento" se repetem entre subclasses.
    const spec = xanatharFeatureSpecs[`${subclassId}:${feature.nome}`];
    const choice = feature.nome === "Caminho do Kensei" ? choices[subclassId] ?? [] : [];
    const resourceId = spec?.resource;
    const effects: FeatureEffectDescriptor[] = [
      ...(resourceId ? [{ kind: "grants-resource" as const, resourceRef: ref(resourceId) }] : []),
      ...(spec?.initiativeAbility ? [{ kind: "initiative-bonus" as const, modifierAbility: spec.initiativeAbility }] : []),
      ...(spec?.modifiers ?? []).map((modifier): FeatureEffectDescriptor => ({
        kind: "modifier", modifier: { ...modifier, sourceRef: featureSource, predicate: modifier.predicate ?? { kind: "always" } },
      })),
      ...(spec?.spells ?? []).map((grant): FeatureEffectDescriptor => ({
        kind: "grants-spell", spellRef: spellRef(grant.name), alwaysPrepared: grant.alwaysPrepared,
        ...(grant.resource ? { resourceRef: ref(grant.resource) } : {}),
        ...(grant.ignoreMaterialComponents ? { ignoreMaterialComponents: true as const } : {}),
        ...(grant.concentrationAlternativeMinutes ? { concentrationAlternativeMinutes: grant.concentrationAlternativeMinutes } : {}),
      })),
      ...choice.map((selection): FeatureEffectDescriptor => ({ kind: "grants-choice", choice: selection })),
      { kind: "narrative", description: spec?.text ?? `Característica de ${entry.nome}: consulte a seção “${feature.nome}” nas páginas indicadas. Efeito mantido como assistido, sem automação não sustentada pela fonte.` },
    ];
    return {
      id: asEntityId(featureId(subclassId, feature.nivel, index)), name: feature.nome,
      tags: ["xanathar", "subclass-feature", entry.id], sourceRefs: [featureSource],
      activation: spec?.activation ?? { kind: "passive" }, eligibility: [{ kind: "min-class-level", classRef: ref(classId), level: feature.nivel }],
      effects,
      resourceCosts: [
        ...(resourceId ? [{ resourceRef: ref(resourceId), amount: 1 }] : []),
        ...(spec?.spends ? [{ resourceRef: ref(spec.spends.resource), amount: spec.spends.amount }] : []),
      ],
      choices: [...choice],
      ...(spec?.casting ? { spellcastingSource: { ability: spec.casting.ability, ...(spec.casting.classId ? { spellListClassId: asEntityId(spec.casting.classId) } : {}), ...(spec.casting.usesSpellSlots ? { usesSpellSlots: true as const } : {}) } } : {}),
      automationStatus: "assisted", pendingDecisionIds: [],
    } satisfies FeatureDefinition;
  });
});

export const xanatharSubclasses: readonly SubclassDefinition[] = raw.map((entry) => {
  const id = subclassIds[entry.id];
  return {
    id: asEntityId(id), name: entry.nome, tags: ["xanathar", "subclass", entry.id],
    sourceRefs: [src(entry.fonte.paginas_livro[0], entry.fonte.paginas_pdf[0], entry.nome)],
    classId: asEntityId(classIds[entry.classe]), selectionLevel: entry.nivel_escolha,
    featureGrants: entry.caracteristicas.map((feature, index) => ({ level: feature.nivel, featureRef: ref(featureId(id, feature.nivel, index)) })),
    spellGrants: (subclassSpellNames[id] ?? []).flatMap(([level, names]) => names.map((name) => ({
      level, spellRef: spellRef(name), alwaysPrepared: ["forge-domain", "grave-domain", "oath-of-conquest", "oath-of-redemption"].includes(id),
      ...(["gloom-stalker", "horizon-walker", "monster-slayer"].includes(id) ? { knownWithoutCount: true as const } : {}),
    }))),
    resourceChanges: id === "circle-of-dreams" ? [{ resourceRef: ref("circle-of-dreams.balm-dice"), capacityRule: { kind: "by-class-level", classRef: ref("druid"), amountsByLevel: [{ level: 2, count: 2 }, ...Array.from({ length: 18 }, (_, i) => ({ level: i + 3, count: i + 3 }))] } }] : [],
    choices: [...(choices[id] ?? [])],
  };
});

const resource = (id: string, name: string, classId: string, unit: ResourceDefinition["unit"], counts: readonly number[], page: number): ResourceDefinition => ({
  id: asEntityId(id), name, tags: ["xanathar", "class-resource"], sourceRefs: [src(page, page - 1, name)],
  ownerRef: ref(classId), unit,
  capacityRule: { kind: "by-class-level", classRef: ref(classId), amountsByLevel: counts.map((count, i) => ({ level: i + 1, count })) },
  spendRules: [{ kind: "variable", description: "Quantidade e gatilho definidos pela característica; confirme o gasto na mesa." }],
  recoveryTriggers: [{ kind: "long-rest" }], recoveryAmountRule: { kind: "full" },
});

const resourceByCapacity = (id: string, name: string, classId: string, unit: ResourceDefinition["unit"], capacityRule: ResourceDefinition["capacityRule"], page: number, recoveryTriggers: ResourceDefinition["recoveryTriggers"] = [{ kind: "long-rest" }]): ResourceDefinition => ({
  id: asEntityId(id), name, tags: ["xanathar", "class-resource"], sourceRefs: [src(page, page - 1, name)], ownerRef: ref(classId), unit,
  capacityRule, spendRules: [{ kind: "per-use", amount: 1 }], recoveryTriggers, recoveryAmountRule: { kind: "full" },
});

export const xanatharResources: readonly ResourceDefinition[] = [
  resource("circle-of-dreams.balm-dice", "Dados de Bálsamo da Corte de Verão", "druid", "dice", [0, ...Array.from({ length: 19 }, (_, i) => i + 2)], 27),
  resource("the-celestial.healing-light-dice", "Dados de Iluminação Curativa", "warlock", "dice", Array.from({ length: 20 }, (_, i) => i + 2), 18),
  resourceByCapacity("the-hexblade.curse-use", "Maldição da Lâmina Maldita", "warlock", "uses", { kind: "fixed", amount: 1 }, 19, [{ kind: "short-rest" }, { kind: "long-rest" }]),
  resourceByCapacity("grave-domain.sentinel-use", "Sentinela na Porta da Morte", "cleric", "uses", { kind: "ability-modifier", ability: "wis", minimum: 1 }, 24),
  resourceByCapacity("horizon-walker.detect-portals-use", "Detectar Portais", "ranger", "uses", { kind: "fixed", amount: 1 }, 59, [{ kind: "short-rest" }, { kind: "long-rest" }]),
  resourceByCapacity("horizon-walker.ethereal-step-use", "Passo Etéreo", "ranger", "uses", { kind: "fixed", amount: 1 }, 59, [{ kind: "short-rest" }, { kind: "long-rest" }]),
  resourceByCapacity("monster-slayer.hunters-sense-use", "Sentido do Caçador", "ranger", "uses", { kind: "ability-modifier", ability: "wis", minimum: 1 }, 60),
  ...xanatharExtraResourceSpecs.map((spec) => resourceByCapacity(spec.id, spec.name, spec.classId, spec.unit, spec.capacity, spec.page, [...spec.recovery])),
];
