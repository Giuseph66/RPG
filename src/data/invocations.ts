import { asEntityId, asRulesetId } from "@domain/contracts/ids";
import type { SourceRef } from "@domain/contracts/primitives";
import type { FeatureDefinition } from "@domain/contracts/definitions/feature";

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
  "invocacao-aperto-de-hadar": "Ao acertar com Rajada Mística, puxa o alvo em linha reta uma vez por turno.",
  "invocacao-arma-de-pacto-aprimorada": "Melhora arma de pacto, permite usá-la como foco e inclui opções de armas à distância.",
  "invocacao-aspecto-da-lua": "Dispensa sono e permite completar descanso longo com atividades leves e vigília.",
  "invocacao-dadiva-das-profundezas": "Concede respiração aquática, natação e Respirar na Água uma vez por descanso longo.",
  "invocacao-destruicao-mistica": "Ao acertar com arma de pacto, gasta espaço para dano de energia extra e pode derrubar alvo menor.",
  "invocacao-fuga-do-escapista": "Permite conjurar Movimentação Livre em si uma vez por descanso longo.",
  "invocacao-lanca-da-letargia": "Ao acertar com Rajada Mística, reduz deslocamento do alvo por um turno.",
  "invocacao-maldicao-enlouquecedora": "Ação bônus causa dano psíquico ao alvo amaldiçoado e a criaturas escolhidas próximas.",
  "invocacao-maldicao-incansavel": "Ação bônus teleporta o bruxo para perto do alvo amaldiçoado.",
  "invocacao-manto-de-moscas": "Aura de moscas concede vantagem em Intimidação, penaliza outros testes de Carisma e fere criaturas próximas.",
  "invocacao-olhar-fantasmagorico": "Permite ver através de objetos sólidos por um minuto, com uso por descanso curto ou longo.",
  "invocacao-presente-dos-sempre-vivos": "Com familiar próximo, cura recebida pelo bruxo usa o valor máximo dos dados.",
  "invocacao-sudario-das-sombras": "Permite conjurar Invisibilidade à vontade.",
  "invocacao-tumulo-de-levisto": "Reação ao dano concede PV temporários, mas imobiliza e deixa vulnerável a fogo até o gelo derreter.",
};

export const xanatharInvocationFeatures: readonly FeatureDefinition[] = xanatharInvocations.map((invocation) => {
  const sourceRef = invocation.sourceRefs[0];
  return {
    id: invocation.id,
    name: invocation.name,
    tags: ["xanathar", "invocation", "evolution-option"],
    sourceRefs: invocation.sourceRefs,
    activation: { kind: "passive" },
    eligibility: invocation.prerequisite ? [{ kind: "custom", description: invocation.prerequisite, sourceRef }] : [],
    effects: [{ kind: "narrative", description: invocationSummaries[String(invocation.id)] }],
    resourceCosts: [],
    choices: [],
    automationStatus: "assisted",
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
