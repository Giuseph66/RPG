import { asEntityId, asRulesetId, type DefinitionRef } from "@domain/contracts/ids";
import type { ChoiceDefinition, SourceRef } from "@domain/contracts/primitives";
import type { SubclassDefinition } from "@domain/contracts/definitions/class";
import type { FeatureDefinition } from "@domain/contracts/definitions/feature";
import type { OptionalClassOption, OptionalRuleContentPack } from "@domain/contracts/definitions/rulepack";
import type { ResourceDefinition } from "@domain/contracts/definitions/resource";
import { PHB_PTBR_LOCAL_2017_ID } from "@data/rulepacks/manifest";
import { TASHA_WIZARD_PUBLISHED_SPELLS, TASHA_WIZARD_PUBLISHED_SPELL_IDS } from "./tasha-wizard-spells";

/**
 * Opções de Mago do Tasha (pp. 68–71), até o 3º nível de personagem.
 *
 * Escopo: demonstrar benefícios e escolhas na ficha, não automatizar combate. Efeitos situacionais
 * (Canção da Lâmina ativa, troca de tipo de dano do livro, mente espectral) ficam como texto de consulta;
 * só vira modificador o que vale sempre (proficiência em Atuação). Características de 6º nível ou mais
 * (Ataque Extra, Manifestar Mente, Mestre Escriba, Canção da Defesa/Vitória, Um com a Palavra) ficam fora desta entrega.
 */
const sourceId = asRulesetId("tasha-cauldron-of-everything");
const ptbr = PHB_PTBR_LOCAL_2017_ID;
const source = (page: number, section: string): SourceRef => ({
  sourceId, chapter: "Capítulo 1 — Opções de Personagens", printedPage: page, pdfPage: page, section,
});
const ref = (value: string): DefinitionRef => ({ rulesetId: ptbr, entityId: asEntityId(value) });
const minWizard = (level: number) => [{ kind: "min-class-level" as const, classRef: ref("wizard"), level }];

export const TASHA_WIZARD_OPTIONAL_PACK_ID = "tasha-wizard-options";
export const TASHA_BLADESINGING_SUBCLASS_ID = "bladesinging";
export const TASHA_SCRIBES_SUBCLASS_ID = "order-of-scribes";

/** Magias da lista "Magias Adicionais de Mago" (p. 68) que já existem no catálogo do Livro do Jogador, com a escola impressa no Tasha. */
export const TASHA_ADDITIONAL_WIZARD_SPELLS = [
  { id: "aprimorar-habilidade", tashaName: "Aprimorar Atributo", level: 2, school: "transmutation", ritual: false },
  { id: "augurio", tashaName: "Augúrio", level: 2, school: "divination", ritual: true },
  { id: "falar-com-os-mortos", tashaName: "Falar com Mortos", level: 3, school: "necromancy", ritual: false },
  // O Tasha imprime "Presságio (adivinhação, ritual)" no 4º círculo; no catálogo local ela é "Adivinhação".
  { id: "adivinhacao", tashaName: "Presságio", level: 4, school: "divination", ritual: true },
] as const;
export const TASHA_ADDITIONAL_WIZARD_SPELL_IDS = TASHA_ADDITIONAL_WIZARD_SPELLS.map((spell) => spell.id);
/**
 * Magias do Tasha publicadas pelo próprio pack (`pack.spells`, ver tasha-wizard-spells.ts), alcançáveis até Mago 3 (truques e círculos 1–2).
 * Não estão em EXTRACTED_PHB_SPELLS: quem monta listas deve ler `pack.spells` e exigir o pack ligado (as definições já trazem classes: ["wizard"]).
 */
export { TASHA_WIZARD_PUBLISHED_SPELL_IDS };
/** Allowlist completa da lista "Magias Adicionais de Mago" que o pack disponibiliza hoje (catálogo base + publicadas aqui). */
export const TASHA_WIZARD_ALL_AVAILABLE_SPELL_IDS: readonly string[] = [...TASHA_ADDITIONAL_WIZARD_SPELL_IDS, ...TASHA_WIZARD_PUBLISHED_SPELL_IDS];

/**
 * Magias da mesma lista que NÃO existem no catálogo base. As marcadas com `publishedId` já são publicadas por este pack
 * (tasha-wizard-spells.ts); as demais (círculo 3+) seguem pendentes. Mantém as entradas para a contagem total da lista impressa.
 * `inRangerPack` marca as duas que o pack de Guardião já define (ids próprios); repeti-las aqui causaria "ID duplicado" ao ligar os dois packs.
 */
export const TASHA_ADDITIONAL_WIZARD_SPELLS_ABSENT = [
  { level: 0, name: "Chicote Elétrico", school: "evocation", publishedId: "chicote-eletrico" },
  { level: 0, name: "Farpa Mental", school: "enchantment", publishedId: "farpa-mental" },
  { level: 0, name: "Lâmina da Chama Esverdeada", school: "evocation", publishedId: "lamina-da-chama-esverdeada" },
  { level: 0, name: "Lâmina Estrondosa", school: "evocation", publishedId: "lamina-estrondosa" },
  { level: 0, name: "Rompante de Espadas", school: "conjuration", publishedId: "rompante-de-espadas" },
  { level: 1, name: "Beberagem Cáustica de Tasha", school: "evocation", publishedId: "beberagem-caustica-de-tasha" },
  { level: 2, name: "Chicote Mental de Tasha", school: "enchantment", publishedId: "chicote-mental-de-tasha" },
  { level: 3, name: "Fortaleza Intelectual", school: "abjuration" },
  { level: 3, name: "Invocar Fada", school: "conjuration", inRangerPack: "invocar-feerico" },
  { level: 3, name: "Invocar Morto-Vivo", school: "necromancy" },
  { level: 3, name: "Invocar Prole Sombria", school: "conjuration" },
  { level: 3, name: "Mortalha Espiritual", school: "necromancy" },
  { level: 4, name: "Invocar Aberração", school: "conjuration" },
  { level: 4, name: "Invocar Construto", school: "conjuration" },
  { level: 4, name: "Invocar Elemental", school: "conjuration", inRangerPack: "invocar-elemental" },
  { level: 6, name: "Disfarce Sobrenatural de Tasha", school: "transmutation" },
  { level: 6, name: "Invocar Corruptor", school: "conjuration" },
  { level: 7, name: "Sonho do Véu Azul", school: "conjuration" },
  { level: 9, name: "Lâmina do Desastre", school: "conjuration" },
] as const satisfies readonly { readonly level: number; readonly name: string; readonly school: string; readonly inRangerPack?: string; readonly publishedId?: string }[];

/** Armas de uma mão corpo a corpo (simples ou marciais, sem pesada/duas mãos/especial). Adaga e bordão já são do Mago. */
export const TASHA_BLADESINGING_WEAPON_IDS = [
  "sickle", "spear", "mace", "handaxe", "light-hammer", "club", "javelin",
  "scimitar", "whip", "shortsword", "longsword", "morningstar", "battleaxe", "flail", "warhammer", "war-pick", "rapier", "trident",
] as const;

const feature = (
  id: string,
  name: string,
  page: number,
  section: string,
  description: string,
  tag: string,
  activation: FeatureDefinition["activation"] = { kind: "passive" },
  extraEffects: FeatureDefinition["effects"] = [],
  eligibility: FeatureDefinition["eligibility"] = [],
  choices: readonly ChoiceDefinition[] = [],
): FeatureDefinition => {
  const effects: FeatureDefinition["effects"] = [...extraEffects, { kind: "narrative", description }];
  return {
    id: asEntityId(id), name, tags: ["tasha", "wizard-option", tag], sourceRefs: [source(page, section)], activation,
    eligibility, effects,
    resourceCosts: effects.flatMap((effect) => effect.kind === "grants-resource" ? [{ resourceRef: effect.resourceRef, amount: 1 }] : []),
    choices, automationStatus: "assisted", pendingDecisionIds: [],
  };
};

const weaponChoice: ChoiceDefinition = {
  id: "bladesinging.training.weapon", kind: "other", count: { min: 1, max: 1 },
  optionSet: { kind: "explicit", options: TASHA_BLADESINGING_WEAPON_IDS.map(ref) },
  prerequisites: minWizard(2), unique: true, sourceRefs: [source(68, "Treinamento na Guerra e na Música")],
};

const wizardFeatures: readonly FeatureDefinition[] = [
  feature(
    "wizard.cantrip-formulas", "Formulação de Truques", 68, "Formulação de Truques",
    "Sempre que terminar um descanso longo e consultar as fórmulas do seu grimório, pode substituir um truque que conhece por outro truque da lista de magias de mago. A troca é decisão sua após o descanso: a ficha mostra a característica, mas a mudança de truque é registrada à mão no grimório.",
    "wizard-option", { kind: "passive" }, [], minWizard(3),
  ),
];

const subclassFeatures: readonly FeatureDefinition[] = [
  // Lâmina Cantante (pp. 68–69)
  feature(
    "bladesinging.training", "Treinamento na Guerra e na Música", 68, "Lâmina Cantante",
    "Proficiência com armaduras leves e com um tipo de arma de ataque corpo a corpo de uma mão à sua escolha (lista abaixo). Também recebe proficiência em Atuação, caso ainda não a tenha.",
    "bladesinging", { kind: "passive" }, [
      { kind: "modifier", modifier: { id: "bladesinging.training.performance", sourceRef: source(68, "Treinamento na Guerra e na Música"), target: { kind: "skill", skill: "performance" }, operator: "grant-proficiency", value: { kind: "flag" }, predicate: { kind: "always" } } },
    ], minWizard(2), [weaponChoice],
  ),
  feature(
    "bladesinging.bladesong", "Canção da Lâmina", 68, "Lâmina Cantante",
    "Ação bônus: inicia a Canção da Lâmina por 1 minuto, desde que não vista armadura média ou pesada nem use escudo. Termina antes se ficar incapacitado, vestir armadura média/pesada, usar escudo ou atacar com uma arma usando as duas mãos; pode ser dissipada sem ação. Enquanto ativa: bônus na CA igual ao modificador de Inteligência (mínimo +1); deslocamento +3 m; vantagem em Destreza (Acrobacia); bônus igual ao modificador de Inteligência (mínimo +1) em salvaguardas de Constituição para manter concentração. Usos iguais ao bônus de proficiência; recupera todos em descanso curto ou longo. Os benefícios só valem enquanto a Canção estiver ativa e por isso não alteram a CA nem o deslocamento da ficha: aplique-os à mão durante o uso.",
    "bladesinging", { kind: "bonus-action" }, [{ kind: "grants-resource", resourceRef: ref("bladesinging.bladesong-use") }], minWizard(2),
  ),
  // Ordem dos Escribas (p. 70)
  feature(
    "order-of-scribes.wizardly-quill", "Pena Mágica", 70, "Ordem dos Escribas",
    "Ação bônus: cria uma pena Minúscula na mão livre. A pena não precisa de tinta (escreve na cor que escolher). Copiar uma magia para o grimório com ela leva 2 minutos por círculo da magia. Ação bônus: apaga o que escreveu com a pena balançando-a sobre o texto a até 1,5 m de você. A pena desaparece se você criar outra ou morrer.",
    "order-of-scribes", { kind: "bonus-action" }, [], minWizard(2),
  ),
  feature(
    "order-of-scribes.awakened-spellbook", "Livro de Magia Desperto", 70, "Ordem dos Escribas",
    "Enquanto segura o livro: (1) ele serve de foco de conjuração para suas magias de mago; (2) ao conjurar uma magia de mago com espaço, pode trocar temporariamente o tipo de dano dela pelo de outra magia do grimório de mesmo círculo que o espaço usado; (3) ao conjurar uma magia de mago como ritual, pode usar o tempo de conjuração normal em vez de somar 10 minutos (uma vez, até terminar um descanso longo). Se necessário, durante um descanso curto pode passar a consciência do livro a outro livro em branco ou grimório mágico sintonizado usando a Pena Mágica; o livro antigo perde todas as magias. A troca de dano e a escolha do círculo são decisões da mesa: registre à mão.",
    "order-of-scribes", { kind: "passive" }, [{ kind: "grants-resource", resourceRef: ref("order-of-scribes.awakened-spellbook-ritual-use") }], minWizard(2),
  ),
];

const subclass = (id: string, name: string, page: number, grants: readonly [number, string][]): SubclassDefinition => ({
  id: asEntityId(id), name, tags: ["tasha", "wizard-subclass"], sourceRefs: [source(page, name)], classId: asEntityId("wizard"), selectionLevel: 2,
  featureGrants: grants.map(([level, featureId]) => ({ level, featureRef: ref(featureId) })), spellGrants: [], resourceChanges: [], choices: [],
});
const subclasses: readonly SubclassDefinition[] = [
  subclass(TASHA_BLADESINGING_SUBCLASS_ID, "Lâmina Cantante", 68, [[2, "bladesinging.training"], [2, "bladesinging.bladesong"]]),
  subclass(TASHA_SCRIBES_SUBCLASS_ID, "Ordem dos Escribas", 70, [[2, "order-of-scribes.wizardly-quill"], [2, "order-of-scribes.awakened-spellbook"]]),
];

const option = (id: string, features: readonly string[], level: number, page: number, section: string, spells: readonly string[] = []): OptionalClassOption => ({
  id: asEntityId(id), classId: asEntityId("wizard"), kind: "extend", choiceLevel: level, featureRefs: features.map(asEntityId),
  ...(spells.length ? { spellRefs: spells.map(asEntityId) } : {}), sourceRefs: [source(page, section)],
});
const classOptions: readonly OptionalClassOption[] = [
  // A lista só amplia as magias disponíveis ao Mago: vale sempre com o pack ligado, sem caixa.
  { ...option("wizard.optional-additional-spells", [], 1, 68, "Magias Adicionais de Mago", TASHA_ADDITIONAL_WIZARD_SPELL_IDS), automatic: true },
  // Troca de truque após descanso longo: opcional, uma opção por vez (Tasha p. 68), sem caixa automática.
  option("wizard.optional-cantrip-formulas", ["wizard.cantrip-formulas"], 3, 68, "Formulação de Truques"),
];

const resource = (id: string, name: string, owner: string, page: number, section: string, capacity: ResourceDefinition["capacityRule"], recovery: ResourceDefinition["recoveryTriggers"]): ResourceDefinition => ({
  id: asEntityId(id), name, tags: ["tasha", "wizard-resource"], sourceRefs: [source(page, section)], ownerRef: ref(owner), unit: "uses",
  capacityRule: capacity, spendRules: [{ kind: "per-use", amount: 1 }], recoveryTriggers: recovery, recoveryAmountRule: { kind: "full" },
});
const resources: readonly ResourceDefinition[] = [
  resource("bladesinging.bladesong-use", "Canção da Lâmina", "bladesinging.bladesong", 68, "Lâmina Cantante", { kind: "proficiency-bonus" }, [{ kind: "short-rest" }, { kind: "long-rest" }]),
  resource("order-of-scribes.awakened-spellbook-ritual-use", "Livro Desperto: ritual sem 10 minutos", "order-of-scribes.awakened-spellbook", 70, "Ordem dos Escribas", { kind: "fixed", amount: 1 }, [{ kind: "long-rest" }]),
];

/** Conteúdo opcional de Mago em Tasha; nunca substitui o PHB sem escolha explícita. Nenhuma característica base é removida. */
export const TASHA_WIZARD_OPTIONAL_PACK: OptionalRuleContentPack = {
  id: asEntityId(TASHA_WIZARD_OPTIONAL_PACK_ID), name: "Opções de Mago (Tasha)",
  sourceRefs: [source(68, "Opções de classe de Mago"), source(69, "Lâmina Cantante"), source(70, "Ordem dos Escribas")],
  features: [...wizardFeatures, ...subclassFeatures], subclasses, classOptions, resources, spells: TASHA_WIZARD_PUBLISHED_SPELLS,
};

export const TASHA_WIZARD_SOURCE_REFS = TASHA_WIZARD_OPTIONAL_PACK.sourceRefs;
