import { asEntityId, asRulesetId } from "@domain/contracts/ids";
import { asCentimeters, type SourceRef } from "@domain/contracts/primitives";
import type { SpellDefinition } from "@domain/contracts/definitions/spell";

/**
 * Magias do Tasha (Descrições de Magia, pp. 105–106 e 115–116 do PDF local) que a lista "Magias Adicionais de Mago" (p. 68)
 * cita e o catálogo do Livro do Jogador não tem, restritas ao que o Mago alcança até o nível 3 (truques e círculos 1–2).
 *
 * Publicação assistida: catálogo, círculo, escola, componentes, alcance, duração e alvo ficam estruturados; dano, salvaguarda e
 * efeitos especiais NÃO são automatizados (listas `damage`/`savingThrow` ausentes de propósito). O resumo é redação própria,
 * só para decisão do mestre; o texto integral fica no livro. `classes` é só "wizard": as magias vivem no pack opt-in e só
 * entram no catálogo composto quando o Tasha de Mago está ligado.
 */
const sourceId = asRulesetId("tasha-cauldron-of-everything");
const source = (page: number, section: string): SourceRef => ({
  sourceId, chapter: "Descrições de Magia", printedPage: page, pdfPage: page, section,
});
const wizard = [asEntityId("wizard")] as const;
const instant = { kind: "instantaneous" as const, endTriggers: [] };
const scaling = (description: string) => ({ kind: "custom" as const, description });

type SpellInput = Pick<SpellDefinition, "level" | "school" | "components" | "range" | "duration" | "concentration" | "targetType" | "higherLevels"> & {
  readonly id: string;
  readonly name: string;
  readonly page: number;
  readonly summary: string;
  readonly castingTime?: SpellDefinition["castingTime"];
  readonly area?: SpellDefinition["area"];
};

const spell = ({ id, name, page, summary, castingTime = { kind: "action" }, area, ...rest }: SpellInput): SpellDefinition => ({
  id: asEntityId(id), name, tags: ["tasha", "wizard-additional-spell", ...(rest.level === 0 ? ["cantrip"] : [])],
  sourceRefs: [source(page, name)], castingTime, ritual: false, classes: wizard, ...(area ? { area } : {}),
  attackType: "none", damage: [], healing: [], effects: [{ kind: "narrative", description: summary }],
  automationStatus: "assisted", pendingDecisionIds: [], ...rest,
});

const cantripScaling = scaling("Truque: o dano da magia cresce nos níveis de personagem 5, 11 e 17, como indicado no livro.");

/** Ids publicados, na ordem do círculo e do nome; usados por quem filtra a lista de magias do Mago (pack ligado). */
export const TASHA_WIZARD_PUBLISHED_SPELLS: readonly SpellDefinition[] = [
  spell({
    id: "chicote-eletrico", name: "Chicote Elétrico", page: 105, level: 0, school: "evocation",
    range: { kind: "self", origin: "caster" }, components: { verbal: true, somatic: false }, duration: instant, concentration: false,
    targetType: { type: "creature", count: 1, restrictions: ["criatura visível a até 4,5 m"], visibilityRequired: true }, higherLevels: cantripScaling,
    summary: "Truque de energia elétrica contra uma criatura visível próxima. Se ela falhar na salvaguarda de Força, é puxada em sua direção e pode sofrer dano elétrico. O mestre resolve a salvaguarda, o puxão e o dano.",
  }),
  spell({
    id: "farpa-mental", name: "Farpa Mental", page: 106, level: 0, school: "enchantment",
    range: { kind: "distance", distanceCm: asCentimeters(1800), origin: "caster" }, components: { verbal: true, somatic: false },
    duration: { kind: "rounds", amount: 1, unit: "round", endTriggers: [{ kind: "end-of-turn", whose: "caster" }] }, concentration: false,
    targetType: { type: "creature", count: 1, restrictions: ["criatura visível no alcance"], visibilityRequired: true }, higherLevels: cantripScaling,
    summary: "Truque psíquico que desorienta uma criatura visível. Se ela falhar na salvaguarda de Inteligência, sofre dano psíquico e fica com uma penalidade em uma salvaguarda logo depois. O mestre resolve a salvaguarda, o dano e a penalidade.",
  }),
  spell({
    id: "lamina-da-chama-esverdeada", name: "Lâmina da Chama Esverdeada", page: 115, level: 0, school: "evocation",
    range: { kind: "self", origin: "caster" },
    components: { verbal: false, somatic: true, material: { descriptionSummary: "uma arma corpo a corpo com valor mínimo de 1 pp", consumed: false } },
    duration: instant, concentration: false,
    targetType: { type: "creature", count: 2, restrictions: ["alvo do ataque corpo a corpo a até 1,5 m e, se houver, outra criatura visível a até 1,5 m dele"], visibilityRequired: true }, higherLevels: cantripScaling,
    summary: "Truque de combate corpo a corpo: um ataque com a arma usada na conjuração. Se acertar, a chama pode saltar para outra criatura próxima do alvo. O mestre resolve o ataque, o dano extra e a chama secundária.",
  }),
  spell({
    id: "lamina-estrondosa", name: "Lâmina Estrondosa", page: 116, level: 0, school: "evocation",
    range: { kind: "self", origin: "caster" },
    components: { verbal: false, somatic: true, material: { descriptionSummary: "uma arma corpo a corpo com valor mínimo de 1 pp", consumed: false } },
    duration: { kind: "rounds", amount: 1, unit: "round", endTriggers: [{ kind: "start-of-turn", whose: "caster" }] }, concentration: false,
    targetType: { type: "creature", count: 1, restrictions: ["alvo do ataque corpo a corpo a até 1,5 m"], visibilityRequired: false }, higherLevels: cantripScaling,
    summary: "Truque de combate corpo a corpo: um ataque com a arma usada na conjuração. Se acertar, o alvo é cercado por energia trovejante e sofre dano se se mover voluntariamente antes do seu próximo turno. O mestre resolve ataque, dano e movimento do alvo.",
  }),
  spell({
    id: "rompante-de-espadas", name: "Rompante de Espadas", page: 116, level: 0, school: "conjuration",
    range: { kind: "self", origin: "caster" }, components: { verbal: true, somatic: false }, duration: instant, concentration: false,
    targetType: { type: "creature", restrictions: ["todas as outras criaturas a até 1,5 m"], visibilityRequired: false },
    area: { shape: "sphere", dimensionsCm: [asCentimeters(150)], originPolicy: "caster" }, higherLevels: cantripScaling,
    summary: "Truque que gira lâminas espectrais ao redor de você. Criaturas próximas que falharem na salvaguarda de Destreza sofrem dano de energia. O mestre decide quem está no raio e resolve salvaguardas e dano.",
  }),
  spell({
    id: "beberagem-caustica-de-tasha", name: "Beberagem Cáustica de Tasha", page: 105, level: 1, school: "evocation",
    range: { kind: "self", origin: "caster" },
    components: { verbal: true, somatic: true, material: { descriptionSummary: "um pedaço de comida apodrecida", consumed: false } },
    duration: { kind: "minutes", amount: 1, unit: "minute", endTriggers: [{ kind: "concentration-ends" }] }, concentration: true,
    targetType: { type: "creature", restrictions: ["criaturas dentro de uma linha de 9 m por 1,5 m"], visibilityRequired: false },
    area: { shape: "line", dimensionsCm: [asCentimeters(900), asCentimeters(150)], originPolicy: "caster" },
    higherLevels: scaling("Em espaço de 2º círculo ou superior, o dano aumenta conforme o círculo acima do 1º, como indicado no livro."),
    summary: "Jato de ácido em linha a partir de você. Quem falhar na salvaguarda de Destreza fica coberto de ácido e sofre dano ácido no início de cada turno, até gastar uma ação para se limpar ou a magia acabar. O mestre resolve salvaguardas e o dano contínuo.",
  }),
  spell({
    id: "chicote-mental-de-tasha", name: "Chicote Mental de Tasha", page: 105, level: 2, school: "enchantment",
    range: { kind: "distance", distanceCm: asCentimeters(2700), origin: "caster" }, components: { verbal: true, somatic: false },
    duration: { kind: "rounds", amount: 1, unit: "round", endTriggers: [{ kind: "end-of-turn", whose: "target" }] }, concentration: false,
    targetType: { type: "creature", count: 1, restrictions: ["criatura visível no alcance"], visibilityRequired: true },
    higherLevels: scaling("Em espaço de 3º círculo ou superior, pode atingir uma criatura adicional por círculo acima do 2º, todas a até 9 m umas das outras."),
    summary: "Laço psíquico em uma criatura visível. Se falhar na salvaguarda de Inteligência, sofre dano psíquico e, no turno seguinte, perde as reações e só consegue mover-se, agir ou usar ação bônus; no sucesso, sofre metade do dano e nenhum outro efeito. O mestre resolve a salvaguarda e as restrições.",
  }),
];

export const TASHA_WIZARD_PUBLISHED_SPELL_IDS: readonly string[] = TASHA_WIZARD_PUBLISHED_SPELLS.map((entry) => String(entry.id));
