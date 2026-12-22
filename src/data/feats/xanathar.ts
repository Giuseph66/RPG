import { asEntityId, asRulesetId } from "@domain/contracts/ids";
import { ref } from "@data/classes/common";
import type { FeatDefinition } from "@domain/contracts/definitions/feat";
import type { Ability, ChoiceDefinition, DamageType, RuleModifier, SourceRef } from "@domain/contracts/primitives";

const sourceId = asRulesetId("xanathar-guide-to-everything");
const source = (page: number, pdfPage: number, name: string): SourceRef => ({ sourceId, chapter: "Capítulo 4 — Personalização", printedPage: page, pdfPage, section: name });
const racePrereq = (ids: readonly string[], allowSmall = false) => ({ kind: "race-or-subrace" as const, ids: ids.map(asEntityId), ...(allowSmall ? { allowSmall: true as const } : {}) });
const note = (id: string, sourceRef: SourceRef, description: string): RuleModifier => ({ id, sourceRef, target: { kind: "custom", description }, operator: "annotate", value: { kind: "flag" }, predicate: { kind: "always" } });

const fixedModifier = (id: string, sourceRef: SourceRef, target: RuleModifier["target"], operator: RuleModifier["operator"], value: RuleModifier["value"]): RuleModifier => ({ id, sourceRef, target, operator, value, predicate: { kind: "always" } });
const abilityPlusOne = (featId: string, ability: Ability, sourceRef: SourceRef): RuleModifier => fixedModifier(`${featId}.ability-score`, sourceRef, { kind: "ability-score", ability }, "add", { kind: "number", amount: 1 });
const resistance = (featId: string, damageType: DamageType, sourceRef: SourceRef): RuleModifier => fixedModifier(`${featId}.resistance.${damageType}`, sourceRef, { kind: "damage-roll" }, "grant-resistance", { kind: "damage-type", damageType });
const featChoice = (id: string, kind: ChoiceDefinition["kind"], optionSet: ChoiceDefinition["optionSet"], sourceRef: SourceRef): ChoiceDefinition => ({ id, kind, count: { min: 1, max: 1 }, optionSet, prerequisites: [], unique: true, sourceRefs: [sourceRef] });

/** Talentos raciais Xanathar; seleção disponível no catálogo e efeitos mantidos assistidos até revisão OCR. */
export const xanatharFeats: readonly FeatDefinition[] = [
  {
    id: asEntityId("talento-agachamento-agil"), name: "Agachamento ágil", tags: ["xanathar", "racial-feat"], sourceRefs: [source(73, 72, "Agachamento ágil")],
    prerequisites: [racePrereq(["dwarf"], true)],
    grants: [
      fixedModifier("talento-agachamento-agil.speed", source(73, 72, "Agachamento ágil"), { kind: "speed", speedKind: "walk" }, "add", { kind: "number", amount: 150 }),
      note("talento-agachamento-agil.summary", source(73, 72, "Agachamento ágil"), "+1,5 m de deslocamento de caminhada, proficiência em Acrobacia ou Atletismo e vantagem em Atletismo/Acrobacia para escapar de agarrões (vantagem assistida)."),
    ],
    choices: [
      { id: "talento-agachamento-agil.ability", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [ref("str"), ref("dex")] }, prerequisites: [], unique: true, sourceRefs: [source(73, 72, "Agachamento ágil")] },
      featChoice("talento-agachamento-agil.skill", "skill-proficiency", { kind: "explicit", options: [ref("acrobatics"), ref("athletics")] }, source(73, 72, "Agachamento ágil")),
    ], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-alta-magia-drow"), name: "Alta magia drow", tags: ["xanathar", "racial-feat"], sourceRefs: [source(74, 73, "Alta magia drow")],
    prerequisites: [racePrereq(["dark-elf"], false)],
    grants: [note("talento-alta-magia-drow.summary", source(74, 73, "Alta magia drow"), "Concede Detectar Magia à vontade e Levitação e Dissipar Magia uma vez cada por descanso longo; usa Carisma. As magias ficam assistidas.")],
    choices: [], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-boa-sorte"), name: "Boa sorte", tags: ["xanathar", "racial-feat"], sourceRefs: [source(74, 73, "Boa sorte")],
    prerequisites: [racePrereq(["halfling"], false)],
    grants: [note("talento-boa-sorte.summary", source(74, 73, "Boa sorte"), "Permite usar reação para ajudar aliado próximo a repetir um 1 natural em ataque, teste de habilidade ou resistência; interage com Sorte halfling.")],
    choices: [], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-chamas-de-phlegethos"), name: "Chamas de Phlegethos", tags: ["xanathar", "racial-feat"], sourceRefs: [source(74, 73, "Chamas de Phlegethos")],
    prerequisites: [racePrereq(["tiefling"], false)],
    grants: [note("talento-chamas-de-phlegethos.summary", source(74, 73, "Chamas de Phlegethos"), "Permite repetir resultados 1 em dano de fogo mágico e invocar chamas defensivas breves que iluminam e ferem atacantes adjacentes.")],
    choices: [{ id: "talento-chamas-de-phlegethos.ability", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [ref("int"), ref("cha")] }, prerequisites: [], unique: true, sourceRefs: [source(74, 73, "Chamas de Phlegethos")] }], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-constituicao-infernal"), name: "Constituição infernal", tags: ["xanathar", "racial-feat"], sourceRefs: [source(74, 73, "Constituição infernal")],
    prerequisites: [racePrereq(["tiefling"], false)],
    grants: [
      abilityPlusOne("talento-constituicao-infernal", "con", source(74, 73, "Constituição infernal")),
      resistance("talento-constituicao-infernal", "cold", source(74, 73, "Constituição infernal")),
      resistance("talento-constituicao-infernal", "poison", source(74, 73, "Constituição infernal")),
      note("talento-constituicao-infernal.summary", source(74, 73, "Constituição infernal"), "Constituição +1 (máx. 20), resistência a frio e veneno e vantagem em testes de resistência contra envenenamento (vantagem assistida)."),
    ],
    choices: [], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-couro-de-dragao"), name: "Couro de dragão", tags: ["xanathar", "racial-feat"], sourceRefs: [source(74, 73, "Couro de dragão")],
    prerequisites: [racePrereq(["dragonborn"], false)],
    grants: [note("talento-couro-de-dragao.summary", source(74, 73, "Couro de dragão"), "Concede CA natural 13 + Destreza sem armadura e garras retráteis para ataques desarmados cortantes.")],
    choices: [{ id: "talento-couro-de-dragao.ability", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [ref("str"), ref("con"), ref("cha")] }, prerequisites: [], unique: true, sourceRefs: [source(74, 73, "Couro de dragão")] }], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-desvanecer"), name: "Desvanecer", tags: ["xanathar", "racial-feat"], sourceRefs: [source(74, 73, "Desvanecer")],
    prerequisites: [racePrereq(["gnome"], false)],
    grants: [note("talento-desvanecer.summary", source(74, 73, "Desvanecer"), "Após sofrer dano, permite ficar invisível por reação até o próximo turno ou até quebrar a invisibilidade; recupera em descanso curto ou longo.")],
    choices: [{ id: "talento-desvanecer.ability", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [ref("dex"), ref("int")] }, prerequisites: [], unique: true, sourceRefs: [source(74, 73, "Desvanecer")] }], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-fortitude-ana"), name: "Fortitude anã", tags: ["xanathar", "racial-feat"], sourceRefs: [source(74, 73, "Fortitude anã")],
    prerequisites: [racePrereq(["dwarf"], false)],
    grants: [note("talento-fortitude-ana.summary", source(74, 73, "Fortitude anã"), "Constituição +1 (máx. 20, via escolha única). Ao usar Esquivar em combate, gasta um Dado de Vida: rola, soma o modificador de Constituição e recupera esse total em PV (mínimo 1).")],
    choices: [{ id: "talento-fortitude-ana.ability", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [ref("con")] }, prerequisites: [], unique: true, sourceRefs: [source(74, 73, "Fortitude anã")] }], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-furia-orc"), name: "Fúria orc", tags: ["xanathar", "racial-feat"], sourceRefs: [source(74, 73, "Fúria orc")],
    prerequisites: [racePrereq(["half-orc"], false)],
    grants: [note("talento-furia-orc.summary", source(74, 73, "Fúria orc"), "Uma vez por descanso curto ou longo, amplia dano de arma; após Resistência Implacável, permite um ataque de arma como reação.")],
    choices: [{ id: "talento-furia-orc.ability", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [ref("str"), ref("con")] }, prerequisites: [], unique: true, sourceRefs: [source(74, 73, "Fúria orc")] }], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-magia-do-elfo-da-floresta"), name: "Magia do elfo da floresta", tags: ["xanathar", "racial-feat"], sourceRefs: [source(75, 74, "Magia do elfo da floresta")],
    prerequisites: [racePrereq(["wood-elf"], false)],
    grants: [note("talento-magia-do-elfo-da-floresta.summary", source(75, 74, "Magia do elfo da floresta"), "Concede um truque de druida, Passos Longos e Passos sem Pegadas; as duas magias podem ser usadas uma vez por descanso longo com Sabedoria.")],
    choices: [featChoice("talento-magia-do-elfo-da-floresta.cantrip", "cantrip", { kind: "selector", selector: { kind: "any-entity-of-type", entityType: "spell", filterTag: "druid-cantrip" } }, source(75, 74, "Magia do elfo da floresta"))], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-precisao-elfica"), name: "Precisão élfica", tags: ["xanathar", "racial-feat"], sourceRefs: [source(75, 74, "Precisão élfica")],
    prerequisites: [racePrereq(["elf", "half-elf"], false)],
    grants: [note("talento-precisao-elfica.summary", source(75, 74, "Precisão élfica"), "Com vantagem em ataque que use Destreza, Inteligência, Sabedoria ou Carisma, permite repetir um dos dados do ataque.")],
    choices: [{ id: "talento-precisao-elfica.ability", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [ref("dex"), ref("int"), ref("wis"), ref("cha")] }, prerequisites: [], unique: true, sourceRefs: [source(75, 74, "Precisão élfica")] }], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-prodigio"), name: "Prodígio", tags: ["xanathar", "racial-feat"], sourceRefs: [source(75, 74, "Prodígio")],
    prerequisites: [racePrereq(["half-elf", "half-orc", "human"], false)],
    grants: [note("talento-prodigio.summary", source(75, 74, "Prodígio"), "Concede uma perícia, uma ferramenta e um idioma; também dobra proficiência em uma perícia elegível já proficiente.")],
    choices: [
      featChoice("talento-prodigio.skill", "skill-proficiency", { kind: "selector", selector: { kind: "any-skill" } }, source(75, 74, "Prodígio")),
      featChoice("talento-prodigio.tool", "tool-proficiency", { kind: "selector", selector: { kind: "any-tool-proficiency" } }, source(75, 74, "Prodígio")),
      featChoice("talento-prodigio.language", "language", { kind: "selector", selector: { kind: "any-language" } }, source(75, 74, "Prodígio")),
      featChoice("talento-prodigio.expertise", "expertise", { kind: "selector", selector: { kind: "any-skill" } }, source(75, 74, "Prodígio")),
    ], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-segunda-chance"), name: "Segunda chance", tags: ["xanathar", "racial-feat"], sourceRefs: [source(75, 74, "Segunda chance")],
    prerequisites: [racePrereq(["halfling"], false)],
    grants: [note("talento-segunda-chance.summary", source(75, 74, "Segunda chance"), "Quando uma criatura visível acerta o personagem, permite usar reação para forçar nova rolagem; recupera em descanso ou início de combate.")],
    choices: [{ id: "talento-segunda-chance.ability", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [ref("con"), ref("cha")] }, prerequisites: [], unique: true, sourceRefs: [source(75, 74, "Segunda chance")] }], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-teleporte-das-fadas"), name: "Teleporte das fadas", tags: ["xanathar", "racial-feat"], sourceRefs: [source(75, 74, "Teleporte das fadas")],
    prerequisites: [racePrereq(["high-elf"], false)],
    grants: [note("talento-teleporte-das-fadas.summary", source(75, 74, "Teleporte das fadas"), "Concede Sylvan e Passo Nebuloso uma vez por descanso curto ou longo, usando Inteligência.")],
    choices: [{ id: "talento-teleporte-das-fadas.ability", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [ref("int"), ref("cha")] }, prerequisites: [], unique: true, sourceRefs: [source(75, 74, "Teleporte das fadas")] }], repeatable: false, optionalRule: true,
  },
  {
    id: asEntityId("talento-temor-draconico"), name: "Temor dracônico", tags: ["xanathar", "racial-feat"], sourceRefs: [source(75, 74, "Temor dracônico")],
    prerequisites: [racePrereq(["dragonborn"], false)],
    grants: [note("talento-temor-draconico.summary", source(75, 74, "Temor dracônico"), "Permite gastar uso de Arma de Sopro para amedrontar criaturas próximas; dano recebido permite nova resistência para encerrar o efeito.")],
    choices: [{ id: "talento-temor-draconico.ability", kind: "ability-score-increase", count: { min: 1, max: 1 }, optionSet: { kind: "explicit", options: [ref("str"), ref("con"), ref("cha")] }, prerequisites: [], unique: true, sourceRefs: [source(75, 74, "Temor dracônico")] }], repeatable: false, optionalRule: true,
  },
];
export const XANATHAR_FEAT_IDS: readonly string[] = xanatharFeats.map((feat) => String(feat.id));
