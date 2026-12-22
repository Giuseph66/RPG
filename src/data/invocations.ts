import { asEntityId, asRulesetId } from "@domain/contracts/ids";
import type { Prerequisite, SourceRef } from "@domain/contracts/primitives";
import type { FeatureActivation, FeatureDefinition, FeatureEffectDescriptor } from "@domain/contracts/definitions/feature";
import type { ResourceDefinition } from "@domain/contracts/definitions/resource";
import { ref } from "@data/classes/common";

const sourceId = asRulesetId("xanathar-guide-to-everything");
const source = (page: number, pdfPage: number, name: string): SourceRef => ({ sourceId, chapter: "Capítulo 2 — Bruxo", printedPage: page, pdfPage, section: name });

export interface InvocationDefinition { readonly id: ReturnType<typeof asEntityId>; readonly name: string; readonly prerequisite?: string; readonly sourceRefs: readonly SourceRef[]; readonly tags: readonly string[]; readonly automationStatus: "assisted"; }

/** Catálogo de invocações; o texto de regra permanece na fonte citada, requisitos ficam pesquisáveis. */
export const xanatharInvocations: readonly InvocationDefinition[] = [
  {
    id: asEntityId("invocacao-aperto-de-hadar"), name: "Aperto de Hadar",
    prerequisite: "truque rajada mística",
    sourceRefs: [source(20, 19, "Aperto de Hadar")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-arma-de-pacto-aprimorada"), name: "Arma de pacto aprimorada",
    prerequisite: "característica Pacto da Lâmina",
    sourceRefs: [source(20, 19, "Arma de pacto aprimorada")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-aspecto-da-lua"), name: "Aspecto da Lua",
    prerequisite: "característica Pacto do Tomo",
    sourceRefs: [source(20, 19, "Aspecto da Lua")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-dadiva-das-profundezas"), name: "Dádiva das profundezas",
    prerequisite: "5° nível",
    sourceRefs: [source(20, 19, "Dádiva das profundezas")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-destruicao-mistica"), name: "Destruição mística",
    prerequisite: "5° nível, característica Pacto da Lâmina",
    sourceRefs: [source(21, 20, "Destruição mística")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-fuga-do-escapista"), name: "Fuga do escapista",
    prerequisite: "7º nível",
    sourceRefs: [source(21, 20, "Fuga do escapista")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-lanca-da-letargia"), name: "Lança da letargia",
    prerequisite: "truque rajada mística",
    sourceRefs: [source(21, 20, "Lança da letargia")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-maldicao-enlouquecedora"), name: "Maldição enlouquecedora",
    prerequisite: "5° nível, magia bruxaria ou uma característica de bruxo que amaldiçoe",
    sourceRefs: [source(21, 20, "Maldição enlouquecedora")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-maldicao-incansavel"), name: "Maldição incansável",
    prerequisite: "7° nível, magia bruxaria ou uma característica de bruxo que amaldiçoe",
    sourceRefs: [source(21, 20, "Maldição incansável")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-manto-de-moscas"), name: "Manto de moscas",
    prerequisite: "5° nível",
    sourceRefs: [source(21, 20, "Manto de moscas")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-olhar-fantasmagorico"), name: "Olhar fantasmagórico",
    prerequisite: "7º nível",
    sourceRefs: [source(21, 20, "Olhar fantasmagórico")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-presente-dos-sempre-vivos"), name: "Presente dos sempre vivos",
    prerequisite: "característica Pacto das Correntes",
    sourceRefs: [source(21, 20, "Presente dos sempre vivos")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-sudario-das-sombras"), name: "Sudário das sombras",
    prerequisite: "15° nível",
    sourceRefs: [source(21, 20, "Sudário das sombras")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
  {
    id: asEntityId("invocacao-tumulo-de-levisto"), name: "Túmulo de Levisto",
    prerequisite: "5º nível",
    sourceRefs: [source(21, 20, "Túmulo de Levisto")], tags: ["xanathar", "warlock-invocation"], automationStatus: "assisted",
  },
];
export const XANATHAR_INVOCATION_IDS: readonly string[] = xanatharInvocations.map((entry) => String(entry.id));

const invocationSummaries: Readonly<Record<string, string>> = {
  "invocacao-aperto-de-hadar": "Uma vez por turno, ao atingir uma criatura com Rajada Mística, move-a 3 m em linha reta na sua direção.",
  "invocacao-arma-de-pacto-aprimorada": "A arma do Pacto da Lâmina serve de foco de magia, ganha +1 em ataque e dano (exceto se já for mágica com bônus) e pode ser arco curto, arco longo, besta leve ou besta pesada.",
  "invocacao-aspecto-da-lua": "Dispensa sono e permite completar descanso longo com atividades leves e vigília.",
  "invocacao-dadiva-das-profundezas": "Concede respiração aquática, natação e Respirar na Água uma vez por descanso longo.",
  "invocacao-destruicao-mistica": "Uma vez por turno, ao atingir com a arma de pacto, gasta um espaço de magia de bruxo: 1d8 de dano de energia extra, mais 1d8 por nível do espaço, e pode derrubar o alvo se for Enorme ou menor.",
  "invocacao-fuga-do-escapista": "Permite conjurar Movimentação Livre em si uma vez por descanso longo.",
  "invocacao-lanca-da-letargia": "Uma vez por turno, ao atingir uma criatura com Rajada Mística, reduz seu deslocamento em 3 m até o fim do seu próximo turno.",
  "invocacao-maldicao-enlouquecedora": "Ação bônus: dano psíquico igual ao mod. de Carisma (mín. 1) ao alvo amaldiçoado e a criaturas à escolha a até 1,5 m dele; exige ver o alvo a até 9 m. Alvo amaldiçoado por Bruxaria ou característica de bruxo.",
  "invocacao-maldicao-incansavel": "Ação bônus: teleporta-se até 9 m para um espaço desocupado visível a até 1,5 m do alvo amaldiçoado; exige ver o alvo.",
  "invocacao-manto-de-moscas": "Ação bônus: aura de 1,5 m. Vantagem em Carisma (Intimidação), desvantagem nos demais testes de Carisma; quem começa o turno na aura sofre dano de veneno igual ao mod. de Carisma (mín. 0). Uma vez por descanso curto ou longo.",
  "invocacao-olhar-fantasmagorico": "Ação: vê através de objetos sólidos a até 9 m (visão no escuro nesse alcance) por 1 minuto, exigindo concentração. Uma vez por descanso curto ou longo.",
  "invocacao-presente-dos-sempre-vivos": "Ao recuperar PV com o familiar a até 30 m, todos os dados de cura contam como valor máximo.",
  "invocacao-sudario-das-sombras": "Permite conjurar Invisibilidade à vontade.",
  "invocacao-tumulo-de-levisto": "Reação ao receber dano: 10 PV temporários por nível de bruxo, absorvidos antes do dano. Depois fica vulnerável a fogo, com deslocamento 0 e incapacitado até o gelo derreter (fim do próximo turno). Uma vez por descanso curto ou longo.",
};

/**
 * Requisito de maldição (Maldição enlouquecedora/incansável): magia Bruxaria OU característica que amaldiçoe.
 * A fonte cita Maldição da Lâmina Maldita (Hexblade, 1º traço de nível 1 na ordem da fonte) e o Sinal de Mau
 * Agouro (invocação do Livro do Jogador); as três alternativas são verificáveis, sem texto livre.
 */
const cursePrerequisite = (): Prerequisite => ({
  kind: "any-of",
  options: [
    { kind: "knows-spell", spellRef: ref("bruxaria") },
    { kind: "has-feature", featureRef: ref("the-hexblade.xanathar.feature-level-1-2") },
    { kind: "has-feature", featureRef: ref("invocation.sign-of-ill-omen") },
  ],
});
const CURSE_INVOCATION_IDS: ReadonlySet<string> = new Set(["invocacao-maldicao-enlouquecedora", "invocacao-maldicao-incansavel"]);

const ACTIVATIONS: Readonly<Record<string, FeatureActivation>> = {
  "invocacao-maldicao-enlouquecedora": { kind: "bonus-action" },
  "invocacao-maldicao-incansavel": { kind: "bonus-action" },
  "invocacao-manto-de-moscas": { kind: "bonus-action" },
  "invocacao-olhar-fantasmagorico": { kind: "action" },
  "invocacao-tumulo-de-levisto": { kind: "reaction", trigger: "Ao receber dano" },
};

/** Usos limitados por descanso; a magia concedida (quando houver) consome o mesmo recurso. */
const invocationResource = (invocationId: string, name: string, recovery: ResourceDefinition["recoveryTriggers"]): ResourceDefinition => {
  const sourceRef = { sourceId, chapter: "Capítulo 2 — Bruxo", printedPage: 20, pdfPage: 19, section: name };
  return {
    id: asEntityId(`${invocationId}.use`), name, tags: ["xanathar", "class-resource", "invocation"], sourceRefs: [sourceRef], ownerRef: ref("warlock"), unit: "uses",
    capacityRule: { kind: "fixed", amount: 1 }, spendRules: [{ kind: "per-use", amount: 1 }], recoveryTriggers: recovery, recoveryAmountRule: { kind: "full" },
  };
};
const LONG_REST: ResourceDefinition["recoveryTriggers"] = [{ kind: "long-rest" }];
const SHORT_OR_LONG_REST: ResourceDefinition["recoveryTriggers"] = [{ kind: "short-rest" }, { kind: "long-rest" }];
const RESOURCE_BY_INVOCATION: Readonly<Record<string, ResourceDefinition>> = {
  "invocacao-dadiva-das-profundezas": invocationResource("invocacao-dadiva-das-profundezas", "Respirar na Água (Dádiva das profundezas)", LONG_REST),
  "invocacao-fuga-do-escapista": invocationResource("invocacao-fuga-do-escapista", "Movimentação Livre (Fuga do escapista)", LONG_REST),
  "invocacao-manto-de-moscas": invocationResource("invocacao-manto-de-moscas", "Manto de moscas", SHORT_OR_LONG_REST),
  "invocacao-olhar-fantasmagorico": invocationResource("invocacao-olhar-fantasmagorico", "Olhar fantasmagórico", SHORT_OR_LONG_REST),
  "invocacao-tumulo-de-levisto": invocationResource("invocacao-tumulo-de-levisto", "Túmulo de Levisto", SHORT_OR_LONG_REST),
};
export const xanatharInvocationResources: readonly ResourceDefinition[] = Object.values(RESOURCE_BY_INVOCATION);

/** Magias concedidas pela invocação, conjuradas com Carisma sem gastar espaço de magia. `resource` ausente = à vontade. */
const SPELL_GRANTS: Readonly<Record<string, string>> = {
  "invocacao-dadiva-das-profundezas": "respirar-na-agua",
  "invocacao-fuga-do-escapista": "movimentacao-livre",
  "invocacao-sudario-das-sombras": "invisibilidade",
};
const SPELLS_WITH_RESOURCE: ReadonlySet<string> = new Set(["invocacao-dadiva-das-profundezas", "invocacao-fuga-do-escapista"]);

export const xanatharInvocationFeatures: readonly FeatureDefinition[] = xanatharInvocations.map((invocation) => {
  const key = String(invocation.id);
  const resource = RESOURCE_BY_INVOCATION[key];
  const spell = SPELL_GRANTS[key];
  const spellHasResource = SPELLS_WITH_RESOURCE.has(key);
  const effects: FeatureEffectDescriptor[] = [
    { kind: "narrative", description: invocationSummaries[key] },
    ...(key === "invocacao-dadiva-das-profundezas" ? [{ kind: "modifier" as const, modifier: { id: `${key}.swim`, sourceRef: invocation.sourceRefs[0], target: { kind: "speed-copy" as const, speedKind: "swim" as const, from: "walk" as const }, operator: "annotate" as const, value: { kind: "flag" as const }, predicate: { kind: "always" as const } } }] : []),
    ...(resource ? [{ kind: "grants-resource" as const, resourceRef: ref(String(resource.id)) }] : []),
    ...(spell ? [{ kind: "grants-spell" as const, spellRef: ref(spell), alwaysPrepared: true, ...(spellHasResource && resource ? { resourceRef: ref(String(resource.id)) } : {}) }] : []),
  ];
  return {
    id: invocation.id,
    name: invocation.name,
    tags: ["xanathar", "invocation", "evolution-option"],
    sourceRefs: invocation.sourceRefs,
    activation: ACTIVATIONS[key] ?? { kind: "passive" },
    // Requisitos de nível, pacto e truque vêm estruturados de `xanatharInvocationOptions` (ver classes/features.ts); aqui só o que eles não cobrem.
    eligibility: CURSE_INVOCATION_IDS.has(key) ? [cursePrerequisite()] : [],
    effects,
    resourceCosts: resource && !spellHasResource ? [{ resourceRef: ref(String(resource.id)), amount: 1 }] : [],
    choices: [],
    ...(spell ? { spellcastingSource: { ability: "cha" as const } } : {}),
    automationStatus: "assisted" as const,
    pendingDecisionIds: [],
  };
});

const invocationOptionPrerequisites: Readonly<Record<string, { classLevel?: number; pact?: "chain" | "blade" | "tome"; cantrip?: string }>> = {
  "invocacao-aperto-de-hadar": { cantrip: "rajada-mistica" },
  "invocacao-arma-de-pacto-aprimorada": { pact: "blade" },
  "invocacao-aspecto-da-lua": { pact: "tome" },
  "invocacao-dadiva-das-profundezas": { classLevel: 5 },
  "invocacao-destruicao-mistica": { classLevel: 5, pact: "blade" },
  "invocacao-fuga-do-escapista": { classLevel: 7 },
  "invocacao-lanca-da-letargia": { cantrip: "rajada-mistica" },
  "invocacao-maldicao-enlouquecedora": { classLevel: 5 },
  "invocacao-maldicao-incansavel": { classLevel: 7 },
  "invocacao-manto-de-moscas": { classLevel: 5 },
  "invocacao-olhar-fantasmagorico": { classLevel: 7 },
  "invocacao-presente-dos-sempre-vivos": { pact: "chain" },
  "invocacao-sudario-das-sombras": { classLevel: 15 },
  "invocacao-tumulo-de-levisto": { classLevel: 5 },
};

export const xanatharInvocationOptions = xanatharInvocations.map((invocation) => ({
  id: String(invocation.id).replace(/^invocacao-/, ""),
  name: invocation.name,
  prerequisites: invocationOptionPrerequisites[String(invocation.id)],
}));
