import { type FeatureDefinition } from "@domain/contracts/definitions/feature";
import { type ResourceDefinition } from "@domain/contracts/definitions/resource";
import { asEntityId } from "@domain/contracts/ids";
import { ref, source } from "./common";
import { classes } from "./classes";
import { CLASS_FEATURE_NAMES, SUBCLASS_FEATURE_NAMES } from "./feature-names";
import { OPTION_GROUPS, optionFeatureId } from "@data/evolution/options";
import { SUBCLASS_FEATURE_CHOICES } from "@data/evolution/choices";
import { type Prerequisite } from "@domain/contracts/primitives";
import { xanatharFeatures, xanatharResources } from "@data/classes/xanathar";
import { xanatharInvocationFeatures, xanatharInvocationResources } from "@data/invocations";

const classFeatureNames = classes.flatMap((entry) => entry.progression.flatMap((level) => level.featureRefs.map((item) => item.entityId)));
const subclassIds = classes.flatMap((entry) => entry.subclassIds);
const subclassFeatureNames = subclassIds.flatMap((subclassId) => Array.from({ length: 20 }, (_, index) => `${subclassId}-feature-level-${index + 1}`));
const featureIds = [...new Set([...classFeatureNames, ...subclassFeatureNames])];
export const FEATURE_PENDING_DECISIONS: Readonly<Record<string, readonly string[]>> = {
  "wizard.signature-spells": ["PEND-005"],
  "druid.wild-shape": ["PEND-008"],
  "warlock.eldritch-invocations": ["PEND-006"],
  "school-of-transmutation-feature-level-6": ["PEND-017"],
};

/**
 * Índice estrutural das características. A fonte fornece regras detalhadas em documentos
 * próprios; o catálogo mantém referências estáveis para a progressão sem duplicar prosa.
 * Efeitos que exigem contexto de mesa permanecem assistidos no Rules Engine.
 */
const classAndSubclassFeatures: readonly FeatureDefinition[] = featureIds.map((featureId) => {
  const [ownerId] = featureId.split(".");
  const subclassOwner = classes.find((entry) => entry.subclassIds.some((subclassId) => featureId.startsWith(`${subclassId}-feature-level-`)));
  const owner = classes.find((entry) => entry.id === ownerId) ?? subclassOwner;
  const ownerClass = owner ?? classes[0];
  const src = source(ownerClass.id === "barbarian" ? 46 : ownerClass.id === "bard" ? 51 : ownerClass.id === "warlock" ? 56 : ownerClass.id === "cleric" ? 63 : ownerClass.id === "druid" ? 71 : ownerClass.id === "sorcerer" ? 77 : ownerClass.id === "fighter" ? 83 : ownerClass.id === "rogue" ? 89 : ownerClass.id === "wizard" ? 94 : ownerClass.id === "monk" ? 102 : ownerClass.id === "paladin" ? 108 : 115, ownerClass.id === "barbarian" ? 45 : ownerClass.id === "bard" ? 50 : ownerClass.id === "warlock" ? 55 : ownerClass.id === "cleric" ? 62 : ownerClass.id === "druid" ? 70 : ownerClass.id === "sorcerer" ? 76 : ownerClass.id === "fighter" ? 82 : ownerClass.id === "rogue" ? 88 : ownerClass.id === "wizard" ? 93 : ownerClass.id === "monk" ? 101 : ownerClass.id === "paladin" ? 107 : 114, "Características e recursos");
  return {
    id: asEntityId(featureId),
    name: CLASS_FEATURE_NAMES[featureId] ?? SUBCLASS_FEATURE_NAMES[featureId] ?? featureId,
    tags: ["player-handbook", "class-feature"],
    sourceRefs: [src],
    activation: { kind: "passive" },
    eligibility: [],
    effects: featureId === "paladin.divine-sense"
      ? [{ kind: "modifier", modifier: { id: "paladin.divine-sense.extra-use", sourceRef: src, target: { kind: "resource-capacity", resourceRef: ref("paladin.divine-sense") }, operator: "add", value: { kind: "number", amount: 1 }, predicate: { kind: "always" } } }]
      // LdJ p. 47 (Bárbaro: 10 + DES + CON, escudo permitido) e p. 103 (Monge: 10 + DES + SAB, sem armadura nem escudo).
      : featureId === "barbarian.unarmored-defense"
      ? [{ kind: "unarmored-defense", abilities: ["con"], allowsShield: true }]
      : featureId === "monk.unarmored-defense"
      ? [{ kind: "unarmored-defense", abilities: ["wis"], allowsShield: false }]
      // LdJ p. 103: Movimento sem Armadura, +3 m no 2º nível sem armadura nem escudo.
      // O bônus cresce com o nível de Monge: 4,5 m no 6º, 6 m no 10º, 7,5 m no 14º e 9 m no 18º.
      // LdJ p. 103: Artes Marciais, dado d4 nos níveis 1–4. TODO nível 5+: d6 (5º), d8 (11º), d10 (17º).
      : featureId === "monk.martial-arts"
      ? [{ kind: "martial-arts", die: { quantity: 1, faces: 4 }, extraMonkWeaponIds: ["shortsword"] }]
      : featureId === "monk.unarmored-movement"
      ? ([[2, 300], [6, 150], [10, 150], [14, 150], [18, 150]] as const).map(([level, amount]) => ({ kind: "modifier" as const, modifier: { id: level === 2 ? "monk.unarmored-movement.walk" : `monk.unarmored-movement.walk.level-${level}`, sourceRef: src, target: { kind: "speed" as const, speedKind: "walk" as const }, operator: "add" as const, value: { kind: "number" as const, amount }, predicate: { kind: "while-not-wearing-armor-categories" as const, armorCategories: ["light", "medium", "heavy", "shield"] as const, ...(level > 2 ? { minClassLevel: { classRef: ref("monk"), level } } : {}) } } }))
      : featureId === "way-of-the-open-hand-feature-level-3"
      ? [{ kind: "narrative", description: "Rajada de Golpes: cada golpe desarmado da Rajada pode impor uma escolha assistida: derrubar o alvo, empurrá-lo até 4,5 m ou impedir reações até o fim do próximo turno." }]
      : featureId === "way-of-shadow-feature-level-3"
      ? [
        { kind: "grants-spell", spellRef: ref("ilusao-menor"), alwaysPrepared: false },
        { kind: "narrative", description: "Recebe Ilusão Menor se ainda não a conhecer. Artes Sombrias concedem Escuridão, Visão no Escuro, Passar sem Deixar Rastros e Silêncio; escolha a magia a cada uso, pagando 2 Chi." },
      ]
      : featureId === "way-of-the-four-elements-feature-level-3"
      ? [{ kind: "narrative", description: "Recebe Sintonia Elemental sem gastar a escolha de disciplina; escolha uma disciplina elegível adicional para a tradição." }]
      // LdJ p. 79: Resiliência Dracônica — +1 PV por nível de feiticeiro e CA 13 + DES sem armadura.
      : featureId === "draconic-bloodline-feature-level-1"
      ? [
        { kind: "unarmored-defense", abilities: [], allowsShield: true, base: 13 },
        { kind: "modifier", modifier: { id: "draconic-bloodline.resilience.hp", sourceRef: src, target: { kind: "hit-points-per-level", classRef: ref("sorcerer") }, operator: "add", value: { kind: "number", amount: 1 }, predicate: { kind: "always" } } },
      ]
      : [{ kind: "narrative", description: "Regra detalhada na documentação da classe e resolvida conforme contexto." }],
    resourceCosts: [],
    choices: SUBCLASS_FEATURE_CHOICES[featureId] ?? [],
    // Artes Sombrias concede Ilusão Menor como fonte própria de magia. O descritor
    // é necessário para que a derivação reconheça a origem criada pela evolução.
    ...(featureId === "way-of-shadow-feature-level-3" || featureId === "way-of-the-four-elements-feature-level-3"
      ? { spellcastingSource: { ability: "wis" as const } }
      : {}),
    automationStatus: FEATURE_PENDING_DECISIONS[featureId]?.length ? "blocked" : "assisted",
    pendingDecisionIds: FEATURE_PENDING_DECISIONS[featureId] ?? [],
  };
});

function optionEligibility(groupOwner: string, prerequisites: (typeof OPTION_GROUPS)[number]["options"][number]["prerequisites"]): readonly Prerequisite[] {
  if (!prerequisites) return [];
  const result: Prerequisite[] = [];
  if (prerequisites.classLevel) result.push({ kind: "min-class-level", classRef: ref(groupOwner), level: prerequisites.classLevel });
  if (prerequisites.pact) result.push({ kind: "has-feature", featureRef: ref(optionFeatureId("pact-boon", prerequisites.pact)) });
  if (prerequisites.cantrip) result.push({ kind: "knows-spell", spellRef: ref(prerequisites.cantrip) });
  return result;
}

/** Páginas do Livro do Jogador por dono do grupo de opções.
 *
 * Opções são entidades próprias, então não podem herdar a referência genérica
 * do Bárbaro usada no primeiro catálogo.  Manter a matriz aqui evita que uma
 * escolha de Guerreiro, Monge ou Patrulheiro seja apresentada como p. 46.
 */
const OPTION_SOURCE_PAGES: Readonly<Record<string, readonly [number, number]>> = {
  barbarian: [46, 45], bard: [51, 50], warlock: [56, 55], cleric: [63, 62], druid: [71, 70],
  sorcerer: [77, 76], fighter: [83, 82], rogue: [89, 88], wizard: [94, 93], monk: [102, 101],
  paladin: [108, 107], ranger: [115, 114],
  "path-of-the-totem-warrior": [49, 48], "battle-master": [85, 84],
  "way-of-the-four-elements": [104, 103], "way-of-shadow": [104, 103], "beast-conclave": [118, 117], "hunter-conclave": [118, 117],
  "elemental-discipline": [104, 103],
  "draconic-bloodline": [79, 78],
};

function optionSource(group: (typeof OPTION_GROUPS)[number]): ReturnType<typeof source> {
  const [printedPage, pdfPage] = OPTION_SOURCE_PAGES[group.id] ?? OPTION_SOURCE_PAGES[group.ownerId] ?? OPTION_SOURCE_PAGES.fighter;
  return source(printedPage, pdfPage, group.label);
}

/**
 * Efeito mecânico das opções que o motor já calcula. As demais ficam só no texto (narrativas) e são resolvidas na mesa.
 * Arquearia: +2 nas jogadas de ataque com armas à distância (Livro do Jogador, Estilo de Luta).
 */
function optionModifiers(featureId: string, sourceRef: ReturnType<typeof source>): FeatureDefinition["effects"] {
  if (featureId === "fighting-style.archery") return [{ kind: "modifier", modifier: {
    id: "fighting-style.archery.attack", sourceRef, target: { kind: "attack-roll", weapon: "ranged" },
    operator: "add", value: { kind: "number", amount: 2 }, predicate: { kind: "always" },
  } }];
  return [];
}

/** Opções que o jogador escolhe ao evoluir (estilos de luta, metamagia, invocações…) viram características do pack. */
const optionFeatures: readonly FeatureDefinition[] = OPTION_GROUPS.flatMap((group) => group.options.filter((option) =>
  !xanatharInvocationFeatures.some((feature) => feature.id === optionFeatureId(group.id, option.id)),
).map((option) => ({
  id: asEntityId(optionFeatureId(group.id, option.id)),
  name: option.name,
  tags: ["player-handbook", "evolution-option", group.id],
  sourceRefs: [optionSource(group)],
  activation: { kind: "passive" as const },
  eligibility: optionEligibility(group.ownerId, option.prerequisites),
  effects: [...optionModifiers(optionFeatureId(group.id, option.id), optionSource(group)), { kind: "narrative" as const, description: option.summary ?? "Regra detalhada no texto da característica." }],
  resourceCosts: [],
  choices: [],
  automationStatus: "assisted" as const,
  pendingDecisionIds: [],
})));

export const features: readonly FeatureDefinition[] = [...classAndSubclassFeatures, ...optionFeatures, ...xanatharFeatures, ...xanatharInvocationFeatures.map((feature) => {
  const option = OPTION_GROUPS.find((group) => group.id === "invocation")?.options.find((item) => optionFeatureId("invocation", item.id) === feature.id);
  return { ...feature, eligibility: [...optionEligibility("warlock", option?.prerequisites), ...feature.eligibility] };
})];
export const classFeatures = features;

const RESOURCE_SPECS: readonly [string, string, "charges" | "uses" | "points" | "dice", ResourceDefinition["capacityRule"], ResourceDefinition["recoveryTriggers"], number, number][] = [
  ["barbarian.rage", "Fúria", "uses", { kind: "by-class-level", classRef: ref("barbarian"), amountsByLevel: [{ level: 1, count: 2 }, { level: 3, count: 3 }, { level: 6, count: 4 }, { level: 12, count: 5 }, { level: 17, count: 6 }, { level: 20, count: 999 }] }, [{ kind: "long-rest" }], 46, 45],
  ["bard.bardic-inspiration", "Inspiração de Bardo", "uses", { kind: "ability-modifier", ability: "cha", minimum: 1 }, [{ kind: "short-rest" }, { kind: "long-rest" }], 51, 50],
  ["cleric.channel-divinity", "Canalizar Divindade", "uses", { kind: "by-class-level", classRef: ref("cleric"), amountsByLevel: [{ level: 2, count: 1 }, { level: 6, count: 2 }, { level: 18, count: 3 }] }, [{ kind: "short-rest" }, { kind: "long-rest" }], 63, 62],
  ["monk.ki", "Chi", "points", { kind: "by-class-level", classRef: ref("monk"), amountsByLevel: Array.from({ length: 19 }, (_, index) => ({ level: index + 2, count: index + 2 })) }, [{ kind: "short-rest" }, { kind: "long-rest" }], 102, 101],
  ["sorcerer.sorcery-points", "Pontos de Feitiçaria", "points", { kind: "by-class-level", classRef: ref("sorcerer"), amountsByLevel: Array.from({ length: 19 }, (_, index) => ({ level: index + 2, count: index + 2 })) }, [{ kind: "long-rest" }], 77, 76],
  ["paladin.lay-on-hands", "Cura pelas Mãos", "points", { kind: "by-class-level", classRef: ref("paladin"), amountsByLevel: Array.from({ length: 20 }, (_, index) => ({ level: index + 1, count: (index + 1) * 5 })) }, [{ kind: "long-rest" }], 108, 107],
  ["wizard.arcane-recovery", "Recuperação Arcana", "uses", { kind: "fixed", amount: 1 }, [{ kind: "long-rest" }], 94, 93],
  ["fighter.second-wind", "Segundo Fôlego", "uses", { kind: "fixed", amount: 1 }, [{ kind: "short-rest" }, { kind: "long-rest" }], 83, 82],
  ["fighter.action-surge", "Surto de Ação", "uses", { kind: "by-class-level", classRef: ref("fighter"), amountsByLevel: [{ level: 2, count: 1 }, { level: 17, count: 2 }] }, [{ kind: "short-rest" }, { kind: "long-rest" }], 83, 82],
  ["battle-master.superiority-dice", "Dados de Superioridade", "dice", { kind: "by-class-level", classRef: ref("fighter"), amountsByLevel: [{ level: 3, count: 4 }, { level: 7, count: 5 }, { level: 15, count: 6 }] }, [{ kind: "short-rest" }, { kind: "long-rest" }], 85, 84],
  ["fighter.indomitable", "Indomável", "uses", { kind: "by-class-level", classRef: ref("fighter"), amountsByLevel: [{ level: 9, count: 1 }, { level: 13, count: 2 }, { level: 17, count: 3 }] }, [{ kind: "long-rest" }], 83, 82],
  ["druid.wild-shape", "Forma Selvagem", "uses", { kind: "fixed", amount: 2 }, [{ kind: "short-rest" }, { kind: "long-rest" }], 71, 70],
  ["paladin.divine-sense", "Sentido Divino", "uses", { kind: "ability-modifier", ability: "cha", minimum: 0 }, [{ kind: "long-rest" }], 108, 107],
  ["paladin.channel-divinity", "Canalizar Divindade (Juramento)", "uses", { kind: "fixed", amount: 1 }, [{ kind: "short-rest" }, { kind: "long-rest" }], 111, 110],
  ["rogue.stroke-of-luck", "Golpe de Sorte", "uses", { kind: "fixed", amount: 1 }, [{ kind: "short-rest" }, { kind: "long-rest" }], 89, 88],
];

export const resources: readonly ResourceDefinition[] = [...RESOURCE_SPECS.map(([resourceId, name, unit, capacityRule, recoveryTriggers, printedPage, pdfPage]): ResourceDefinition => ({
  id: asEntityId(resourceId),
  name,
  tags: ["player-handbook", "class-resource"],
  sourceRefs: [source(printedPage, pdfPage, "Características e recursos")],
  ownerRef: ref(resourceId.split(".")[0]),
  unit,
  capacityRule,
  spendRules: [{ kind: "per-use", amount: 1 }],
  recoveryTriggers,
  recoveryAmountRule: { kind: "full" },
})), ...xanatharResources, ...xanatharInvocationResources];

export const classResources = resources;
