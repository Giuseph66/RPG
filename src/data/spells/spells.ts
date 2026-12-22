import { type SpellDefinition } from "@domain/contracts/definitions/spell";
import { asCentimeters, asCopperPieces } from "@domain/contracts/primitives";
import { isEntityId, type EntityId } from "@domain/contracts/ids";
import { RULESET_ID, spellId, spellSource } from "./common";
import { EXTRACTED_PHB_SPELLS, type ExtractedBookSpell } from "./spells-book-catalog";
import { xanatharSpells } from "./xanathar";

const classes = (...ids: string[]): readonly EntityId[] => ids.map(spellId);
const instant = { kind: "instantaneous" as const, endTriggers: [] as const };

const schoolByPtBr: Readonly<Record<string, SpellDefinition["school"]>> = {
  abjuração: "abjuration", conjuração: "conjuration", adivinhação: "divination", encantamento: "enchantment",
  evocação: "evocation", ilusão: "illusion", necromancia: "necromancy", transmutação: "transmutation",
};

function extractedCastingTime(value: ExtractedBookSpell["castingTime"]): SpellDefinition["castingTime"] {
  if (value.includes("ação bônus")) return { kind: "bonus-action" };
  if (value.includes("reação")) return { kind: "reaction" };
  if (value.includes("minuto")) return { kind: "minutes", amount: Number(value.match(/^\d+/)?.[0] ?? 1), unit: "minute" };
  if (value.includes("hora")) return { kind: "hours", amount: 1, unit: "hour" };
  return { kind: "action" };
}

function extractedComponents(value: ExtractedBookSpell["components"]): SpellDefinition["components"] {
  const verbal = /\bV\b/.test(value);
  const somatic = /\bS\b/.test(value);
  return value.includes("M") ? { verbal, somatic, material: { descriptionSummary: value, consumed: /consumid/i.test(value) } } : { verbal, somatic };
}

/** Publicação de opções do catálogo textual sem promover prosa a efeito automatizado. */
function assistedFromBook(entry: ExtractedBookSpell): SpellDefinition {
  return {
    id: spellId(entry.id), name: entry.name, tags: ["book-catalog", ...(entry.level === 0 ? ["cantrip"] : [])],
    sourceRefs: [spellSource(entry.source.printedPage, entry.source.pdfPage, entry.name)], level: entry.level,
    school: schoolByPtBr[entry.schoolPtBr] ?? "transmutation", castingTime: extractedCastingTime(entry.castingTime), range: { kind: "special" },
    components: extractedComponents(entry.components), duration: { kind: "special", endTriggers: [{ kind: "table-decision", description: "Duração publicada no catálogo textual; modelagem estruturada pendente." }] },
    concentration: entry.duration.includes("Concentração"), ritual: entry.ritual, classes: entry.classes.map((classId) => spellId(classId)),
    targetType: {
      type: "mixed",
      restrictions: ["Alvo e efeito aguardam modelagem estruturada; a entrada permanece bloqueada."],
      visibilityRequired: false,
      ...(entry.id === "druidismo" ? { manualResolution: true as const } : {}),
    },
    attackType: "none", damage: [], healing: [], higherLevels: entry.higherLevels ? { kind: "custom", description: entry.higherLevels } : { kind: "none" },
    effects: [], automationStatus: "blocked", pendingDecisionIds: ["PEND-SPELL-STRUCTURE"],
  };
}


/**
 * Conteúdo estruturado coberto por esta entrega. A prosa integral do PDF não é embutida;
 * cada entrada contém apenas os metadados necessários ao compêndio e ao Rules Engine.
 */
export const spells: readonly SpellDefinition[] = [
  {
    id: spellId("cure-wounds"), name: "Curar Ferimentos", tags: ["healing"],
    sourceRefs: [spellSource(236, 235, "Curar Ferimentos")], level: 1, school: "evocation",
    castingTime: { kind: "action" }, range: { kind: "touch" },
    components: { verbal: true, somatic: true }, duration: instant, concentration: false, ritual: false,
    classes: classes("bard", "cleric", "druid", "paladin", "ranger"),
    targetType: { type: "creature", count: 1, restrictions: ["não afeta mortos-vivos ou constructos"], visibilityRequired: false },
    attackType: "none", damage: [],
    // A habilidade vem da fonte de conjuração (bard=CAR, cleric/druid=SAB), não da magia.
    healing: [{ expression: { quantity: 1, faces: 8 }, bonusPerCastingSourceAbility: true }],
    higherLevels: { kind: "extra-healing-dice-per-slot-level", diceIncrease: { quantity: 1, faces: 8 } },
    effects: [], automationStatus: "automated", pendingDecisionIds: [],
  },
  {
    id: spellId("fireball"), name: "Bola de Fogo", tags: ["damage", "area"],
    sourceRefs: [spellSource(223, 222, "Bola de Fogo")], level: 3, school: "evocation",
    castingTime: { kind: "action" }, range: { kind: "distance", distanceCm: asCentimeters(4500), origin: "point-chosen-in-range" },
    components: { verbal: true, somatic: true, material: { descriptionSummary: "uma pequena bola de guano de morcego e enxofre", consumed: false } },
    duration: instant, concentration: false, ritual: false, classes: classes("sorcerer", "wizard"),
    targetType: { type: "point", restrictions: [], visibilityRequired: false },
    area: { shape: "sphere", dimensionsCm: [asCentimeters(600)], originPolicy: "point-in-range" },
    savingThrow: { ability: "dex", successOutcome: "half-damage" }, attackType: "none",
    damage: [{ expression: { quantity: 8, faces: 6 }, damageType: "fire", target: "all-in-area" }], healing: [],
    higherLevels: { kind: "extra-damage-dice-per-slot-level", diceIncrease: { quantity: 1, faces: 6 }, perSlotLevels: 1 },
    effects: [], automationStatus: "assisted", pendingDecisionIds: [],
  },
  {
    id: spellId("detect-magic"), name: "Detectar Magia", tags: ["divination", "ritual", "concentration"],
    sourceRefs: [spellSource(239, 238, "Detectar Magia")], level: 1, school: "divination",
    castingTime: { kind: "action" }, range: { kind: "self" }, components: { verbal: true, somatic: true },
    duration: { kind: "minutes", amount: 10, unit: "minute", endTriggers: [] }, concentration: true, ritual: true,
    classes: classes("bard", "cleric", "druid", "paladin", "ranger", "sorcerer", "wizard"),
    targetType: { type: "self", restrictions: [], visibilityRequired: false }, attackType: "none", damage: [], healing: [],
    higherLevels: { kind: "none" },
    effects: [{ kind: "narrative", description: "Detecta presença de magia e permite examinar a aura de uma criatura ou objeto visível." }],
    automationStatus: "assisted", pendingDecisionIds: [],
  },
  {
    id: spellId("fire-bolt"), name: "Raio de Fogo", tags: ["cantrip", "damage", "attack"],
    sourceRefs: [spellSource(274, 273, "Raio de Fogo")], level: 0, school: "evocation",
    castingTime: { kind: "action" }, range: { kind: "distance", distanceCm: asCentimeters(3600), origin: "caster" },
    components: { verbal: true, somatic: true }, duration: instant, concentration: false, ritual: false,
    classes: classes("sorcerer", "wizard"),
    targetType: { type: "mixed", count: 1, restrictions: ["criatura ou objeto"], visibilityRequired: false },
    attackType: "ranged-spell", damage: [{ expression: { quantity: 1, faces: 10 }, damageType: "fire" }], healing: [],
    higherLevels: { kind: "custom", description: "Dano aumenta para 2d10, 3d10 e 4d10 nos níveis de personagem 5, 11 e 17." },
    effects: [{ kind: "narrative", description: "Objeto inflamável que não esteja sendo vestido ou carregado pode incendiar." }],
    automationStatus: "assisted", pendingDecisionIds: [],
  },
  {
    id: spellId("healing-word"), name: "Palavra Curativa", tags: ["healing", "bonus-action"],
    sourceRefs: [spellSource(266, 265, "Palavra Curativa")], level: 1, school: "evocation",
    castingTime: { kind: "bonus-action" }, range: { kind: "distance", distanceCm: asCentimeters(1800), origin: "caster" },
    components: { verbal: true, somatic: false }, duration: instant, concentration: false, ritual: false,
    classes: classes("bard", "cleric", "druid"),
    targetType: { type: "creature", count: 1, restrictions: ["criatura visível; não afeta mortos-vivos ou constructos"], visibilityRequired: true },
    // A habilidade vem da fonte de conjuração (bard=CAR, cleric/druid=SAB), não da magia.
    attackType: "none", damage: [], healing: [{ expression: { quantity: 1, faces: 4 }, bonusPerCastingSourceAbility: true }],
    higherLevels: { kind: "extra-healing-dice-per-slot-level", diceIncrease: { quantity: 1, faces: 4 } },
    effects: [], automationStatus: "automated", pendingDecisionIds: [],
  },
  {
    id: spellId("revivify"), name: "Revivificar", tags: ["healing", "consumed-component"],
    sourceRefs: [spellSource(279, 278, "Revivificar")], level: 3, school: "necromancy",
    castingTime: { kind: "action" }, range: { kind: "touch" },
    components: { verbal: true, somatic: true, material: { descriptionSummary: "um diamante no valor de pelo menos 300 po", costCp: asCopperPieces(30000), consumed: true } },
    duration: instant, concentration: false, ritual: false, classes: classes("cleric", "paladin"),
    targetType: { type: "creature", count: 1, restrictions: ["criatura morta há no máximo 1 minuto"], visibilityRequired: false },
    attackType: "none", damage: [], healing: [], higherLevels: { kind: "none" },
    effects: [{ kind: "narrative", description: "Retorna a criatura à vida com 1 ponto de vida; não restaura partes perdidas nem reverte velhice." }],
    automationStatus: "assisted", pendingDecisionIds: [],
  },
] as const;

/** Alcance, duração e alvo conferidos no capítulo 11. Efeitos sobre o cenário
 * ou outras criaturas são resolvidos na mesa, sem alterar os PV do conjurador. */
const disciplineSpells: Readonly<Record<string, readonly [
  range: number | "self" | "touch", minutes: number, target: "self" | "point" | "creature", effect: string,
]>> = {
  "ilusao-menor": [900, 1, "point", "Crie um som ou a imagem de um objeto de até 1,5 m de lado. Interação física revela a imagem."],
  escuridao: [1800, 10, "point", "Escuridão mágica em uma esfera de 4,5 m de raio, inclusive contra visão no escuro."],
  "visao-no-escuro": ["touch", 480, "creature", "A criatura tocada ganha visão no escuro com alcance de 18 m."],
  "passos-sem-pegadas": ["self", 60, "self", "Criaturas escolhidas a até 9 m recebem +10 em Furtividade e não deixam rastros comuns."],
  silencio: [3600, 10, "point", "Uma esfera de 6 m de raio impede sons e componentes verbais. Criaturas inteiramente dentro ficam surdas e imunes a dano trovejante."],
  "maos-flamejantes": ["self", 0, "self", "Cone de 4,5 m. Destreza reduz 3d6 de fogo à metade."],
  "onda-trovejante": ["self", 0, "self", "Cubo de 4,5 m. Constituição reduz 2d8 trovejante à metade e evita o empurrão de 3 m."],
  "lufada-de-vento": ["self", 1, "self", "Linha de 18 m por 3 m. Força evita o empurrão de 4,5 m no início do turno."],
  despedacar: [1800, 0, "point", "Esfera de 3 m de raio. Constituição reduz 3d8 trovejante à metade."],
  "imobilizar-pessoa": [1800, 1, "creature", "Humanoide visível faz resistência de Sabedoria contra paralisia e repete ao final de cada turno."],
  "forma-gasosa": ["touch", 60, "creature", "A criatura voluntária vira névoa, voa 3 m e pode atravessar frestas."],
  voo: ["touch", 10, "creature", "Uma criatura voluntária ganha deslocamento de voo de 18 m."],
  "pele-de-pedra": ["touch", 60, "creature", "Resistência a dano contundente, cortante e perfurante de ataques não mágicos."],
  "muralha-de-fogo": [3600, 1, "point", "Escolha a face quente da muralha. Ao surgir, Destreza reduz 5d8 de fogo à metade."],
  "muralha-de-pedra": [3600, 10, "point", "Modele dez painéis de pedra. A muralha se torna permanente ao completar a concentração."],
  "cone-de-frio": ["self", 0, "self", "Cone de 18 m. Constituição reduz 8d8 de frio à metade."],
};

function structureDisciplineSpell(spell: SpellDefinition): SpellDefinition {
  const rule = disciplineSpells[spell.id];
  if (!rule) return spell;
  const [range, minutes, type, description] = rule;
  const endTriggers = spell.concentration ? [{ kind: "concentration-ends" as const }] : [];
  return {
    ...spell,
    range: typeof range === "number" ? { kind: "distance", distanceCm: asCentimeters(range), origin: "point-chosen-in-range" } : { kind: range },
    duration: minutes === 0 ? instant : minutes >= 60
      ? { kind: "hours", amount: minutes / 60, unit: "hour", endTriggers }
      : { kind: "minutes", amount: minutes, unit: "minute", endTriggers },
    components: spell.id === "pele-de-pedra" && spell.components.material
      ? { ...spell.components, material: { ...spell.components.material, costCp: asCopperPieces(10000) } }
      : spell.components,
    targetType: { type, ...(type === "point" ? {} : { count: 1 }), restrictions: [description], visibilityRequired: spell.id === "imobilizar-pessoa" },
    effects: [{ kind: "narrative", description }],
    automationStatus: "assisted",
    pendingDecisionIds: [],
  };
}

/** Magias do livro básico concedidas pelas novas características e invocações.
 * A mesa escolhe os alvos externos. Componentes e concentração continuam validados. */
const grantedSpellRules: Readonly<Record<string, readonly [number | "self" | "touch" | "special", number, string, number?]>> = {
  "respirar-na-agua": [900, 1440, "Até dez criaturas voluntárias passam a respirar também debaixo d’água."],
  "movimentacao-livre": ["touch", 60, "A criatura voluntária ignora terreno difícil e restrições mágicas ao movimento."],
  invisibilidade: ["touch", 60, "A criatura tocada e seu equipamento ficam invisíveis até atacar ou conjurar uma magia."],
  luz: ["touch", 60, "Um objeto emite luz plena a 6 m e penumbra nos 6 m seguintes."],
  "chama-sagrada": [1800, 0, "Destreza evita dano radiante de 1d8, com mais 1d8 nos níveis 5, 11 e 17."],
  estabilizar: ["touch", 0, "Estabilize uma criatura viva a 0 PV, exceto constructos e mortos-vivos."],
  augurio: ["self", 0, "O mestre revela um presságio sobre uma ação planejada para os próximos 30 minutos.", 2500],
  clarividencia: [150000, 10, "Crie um sensor invisível para ouvir ou ver em local conhecido ou evidente.", 10000],
  comando: [1800, -1, "Uma palavra comanda o próximo turno do alvo se ele falhar na resistência de Sabedoria."],
  "conjurar-animais": [1800, 60, "Espíritos feéricos tomam formas de bestas em espaços livres visíveis."],
  "forma-eterea": ["self", 480, "Entre na fronteira do Plano Etéreo até encerrar a magia."],
  sonho: ["special", 480, "Um mensageiro se comunica com uma criatura adormecida no mesmo plano."],
  videncia: ["self", 10, "Observe e escute um local ou criatura no mesmo plano conforme as regras de vidência.", 100000],
};

function structureGrantedSpell(spell: SpellDefinition): SpellDefinition {
  const rule = grantedSpellRules[spell.id];
  if (!rule) return spell;
  const [range, minutes, description, cost] = rule;
  const endTriggers = spell.concentration ? [{ kind: "concentration-ends" as const }] : [];
  return {
    ...spell,
    range: typeof range === "number" ? { kind: "distance", distanceCm: asCentimeters(range), origin: "caster" } : { kind: range },
    duration: minutes === -1 ? { kind: "rounds", amount: 1, unit: "round", endTriggers }
      : minutes === 0 ? instant : minutes >= 60
      ? { kind: "hours", amount: minutes / 60, unit: "hour", endTriggers }
      : { kind: "minutes", amount: minutes, unit: "minute", endTriggers },
    components: cost && spell.components.material
      ? { ...spell.components, material: { ...spell.components.material, costCp: asCopperPieces(cost) } } : spell.components,
    targetType: { type: "mixed", restrictions: [], visibilityRequired: false, manualResolution: true },
    effects: [{ kind: "narrative", description }],
    automationStatus: "assisted", pendingDecisionIds: [],
  };
}

const structuredNames = new Set(spells.map((spell) => spell.name.toLocaleLowerCase("pt-BR")));

/** Catálogo do livro completa as listas de classe; registros estruturados têm precedência pelo nome. */
const assistedBookSpells = EXTRACTED_PHB_SPELLS
  .filter((entry) => !structuredNames.has(entry.name.toLocaleLowerCase("pt-BR")))
  .map(assistedFromBook)
  .map(structureDisciplineSpell)
  .map(structureGrantedSpell);

/** Truques ganham `<classe>-cantrip` para escolhas fora da classe, ex.: truque de mago do Alto Elfo. */
function withClassCantripTags(spell: SpellDefinition): SpellDefinition {
  if (spell.level !== 0) return spell;
  return { ...spell, tags: [...new Set([...spell.tags, ...spell.classes.map((classId) => `${String(classId)}-cantrip`)])] };
}

export const SPELL_DEFINITIONS: readonly SpellDefinition[] = [...spells, ...assistedBookSpells, ...xanatharSpells].map(withClassCantripTags);
export const spellsById: ReadonlyMap<EntityId, SpellDefinition> = new Map(SPELL_DEFINITIONS.map((spell) => [spell.id, spell]));

export function findSpell(spellIdValue: string): SpellDefinition | undefined {
  return isEntityId(spellIdValue) ? spellsById.get(spellIdValue) : undefined;
}

/**
 * Catálogo de V1 ainda não é a transcrição estrutural integral das 300+ descrições do PDF.
 * A lacuna é pública para impedir que consumidores tratem ausência como “sem acesso”.
 */
export const SPELL_CATALOG_COVERAGE = {
  status: "partial" as const,
  sourceId: RULESET_ID,
  includedIds: SPELL_DEFINITIONS.map((spell) => spell.id),
  unresolved: "Descrições e efeitos de Xanathar aguardam revisão semântica; metadados e listas de classe estão disponíveis no catálogo privado.",
  supplementalSourceIds: ["xanathar-guide-to-everything"],
} as const;

/** Atributos da fonte de classe; origem racial/característica é resolvida por SPELL-002. */
export const SPELLCASTING_ABILITIES_BY_CLASS = {
  bard: "cha", cleric: "wis", druid: "wis", sorcerer: "cha", wizard: "int", paladin: "cha",
} as const;
