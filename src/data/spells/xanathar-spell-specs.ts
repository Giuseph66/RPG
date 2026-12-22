import { asCentimeters, asCopperPieces, type DamageType, type DiceFormula } from "@domain/contracts/primitives";
import type {
  CastingTime, SpellArea, SpellAttackType, SpellComponents, SpellDamagePart, SpellDuration, SpellHigherLevelsRule,
  SpellRange, SpellSavingThrow, SpellTargeting, SpellTargetType,
} from "@domain/contracts/definitions/spell";

/**
 * Revisão semântica das 95 magias do Guia de Xanathar (docs/xanathar/magias.json).
 *
 * Decisão de execução: o motor (`castSpell`) só aplica dano/cura/condições à própria ficha e a UI só
 * seleciona a ficha atual como alvo. Por isso todas as entradas seguem o caminho "resolvido na mesa"
 * (`supportsTableResolution`): `manualResolution`, `damage`/`healing` vazios e efeitos narrativos.
 * Os dados mecânicos (dano tipado, teste de resistência, área, ataque, escalonamento) ficam tipados nos
 * campos que o portão ignora e as parcelas de dano em `mech`, para promoção futura a `damage` quando o
 * domínio suportar alvos externos. Descrições do livro não são transcritas; `effect` é paráfrase.
 */
export interface XanatharSpellSpec {
  readonly time?: CastingTime;
  readonly range: SpellRange;
  readonly comp: SpellComponents;
  readonly dur: SpellDuration;
  readonly target: SpellTargeting;
  readonly area?: SpellArea;
  readonly save?: SpellSavingThrow;
  readonly attack?: SpellAttackType;
  readonly higher: SpellHigherLevelsRule;
  readonly effect: string;
  readonly tags?: readonly string[];
  /** Parcelas de dano tipadas, ainda não promovidas a `SpellDefinition.damage`. */
  readonly mech?: readonly SpellDamagePart[];
}

const m = (meters: number) => asCentimeters(Math.round(meters * 100));
const dice = (value: string): DiceFormula => {
  const [quantity, faces] = value.split("d").map(Number);
  return { quantity: quantity!, faces: faces! as DiceFormula["faces"] };
};

const T = {
  bonus: { kind: "bonus-action" } as CastingTime,
  reaction: (reactionTrigger: string): CastingTime => ({ kind: "reaction", reactionTrigger }),
  minutes: (amount: number): CastingTime => ({ kind: "minutes", amount, unit: "minute" }),
  hours: (amount: number): CastingTime => ({ kind: "hours", amount, unit: "hour" }),
};

const R = {
  self: { kind: "self", origin: "caster" } as SpellRange,
  touch: { kind: "touch" } as SpellRange,
  special: { kind: "special" } as SpellRange,
  at: (meters: number): SpellRange => ({ kind: "distance", distanceCm: m(meters), origin: "caster" }),
  point: (meters: number): SpellRange => ({ kind: "distance", distanceCm: m(meters), origin: "point-chosen-in-range" }),
};

const CONC = [{ kind: "concentration-ends" }] as const;
const D = {
  inst: { kind: "instantaneous", endTriggers: [] } as SpellDuration,
  round: (whose: "caster" | "target" | "any"): SpellDuration => ({ kind: "rounds", amount: 1, unit: "round", endTriggers: [{ kind: "start-of-turn", whose }] }),
  min: (amount: number, concentration = false): SpellDuration => ({ kind: "minutes", amount, unit: "minute", endTriggers: concentration ? CONC : [] }),
  hour: (amount: number, concentration = false): SpellDuration => ({ kind: "hours", amount, unit: "hour", endTriggers: concentration ? CONC : [] }),
  /** Efeitos de truques "Especial": instantâneos ou com até 1 hora, a critério do efeito escolhido. */
  special: { kind: "special", amount: 1, unit: "hour", endTriggers: [{ kind: "table-decision", description: "Cada efeito dura instantaneamente ou por até 1 hora, conforme a opção escolhida." }] } as SpellDuration,
};

const C = (verbal: boolean, somatic: boolean, material?: { readonly text: string; readonly cp?: number; readonly consumed?: boolean }): SpellComponents => ({
  verbal, somatic,
  ...(material ? { material: { descriptionSummary: material.text, ...(material.cp !== undefined ? { costCp: asCopperPieces(material.cp) } : {}), consumed: material.consumed === true } } : {}),
});
/** 1 po = 100 pc; 1 pp (prata) = 10 pc. */
const gp = (value: number) => value * 100;

const tgt = (type: SpellTargetType, restrictions: readonly string[], options: { readonly count?: number; readonly visible?: boolean } = {}): SpellTargeting => ({
  type, ...(options.count !== undefined ? { count: options.count } : {}), restrictions, visibilityRequired: options.visible === true, manualResolution: true,
});

const A = {
  sphere: (radius: number, originPolicy: "caster" | "point-in-range" = "point-in-range"): SpellArea => ({ shape: "sphere", dimensionsCm: [m(radius)], originPolicy }),
  cube: (side: number, originPolicy: "caster" | "point-in-range" = "point-in-range"): SpellArea => ({ shape: "cube", dimensionsCm: [m(side)], originPolicy }),
  cone: (length: number): SpellArea => ({ shape: "cone", dimensionsCm: [m(length)], originPolicy: "caster" }),
  line: (length: number, width: number, originPolicy: "caster" | "point-in-range" = "point-in-range"): SpellArea => ({ shape: "line", dimensionsCm: [m(length), m(width)], originPolicy }),
  cylinder: (radius: number, height: number): SpellArea => ({ shape: "cylinder", dimensionsCm: [m(radius), m(height)], originPolicy: "point-in-range" }),
};

const S = (ability: SpellSavingThrow["ability"], successOutcome: SpellSavingThrow["successOutcome"], repeatTiming?: SpellSavingThrow["repeatTiming"]): SpellSavingThrow => ({
  ability, successOutcome, ...(repeatTiming ? { repeatTiming } : {}),
});

const H = {
  none: { kind: "none" } as SpellHigherLevelsRule,
  damage: (value: string): SpellHigherLevelsRule => ({ kind: "extra-damage-dice-per-slot-level", diceIncrease: dice(value), perSlotLevels: 1 }),
  heal: (value: string): SpellHigherLevelsRule => ({ kind: "extra-healing-dice-per-slot-level", diceIncrease: dice(value) }),
  targets: (targetsPerLevel: number): SpellHigherLevelsRule => ({ kind: "extra-targets-per-slot-level", targetsPerLevel }),
  /** Escalonamento que o contrato não expressa; `validateScaling` ainda rejeita conjuração em espaço superior. */
  custom: (description: string): SpellHigherLevelsRule => ({ kind: "custom", description }),
  /** Truques: dano cresce com o nível de personagem (5º, 11º, 17º). */
  cantrip: (description: string): SpellHigherLevelsRule => ({ kind: "custom", description }),
};

const dm = (
  value: string,
  damageType: DamageType,
  options: { readonly when?: string; readonly timing?: SpellDamagePart["timing"]; readonly target?: SpellDamagePart["target"] } = {},
): SpellDamagePart => ({
  expression: dice(value), damageType,
  ...(options.when ? { condition: options.when } : {}),
  ...(options.timing ? { timing: options.timing } : {}),
  ...(options.target ? { target: options.target } : {}),
});

const ELEMENTAL = "tipo escolhido entre ácido, frio, fogo, elétrico ou trovejante";
const CANTRIP_D6 = "O dano sobe para 2d6, 3d6 e 4d6 nos níveis de personagem 5, 11 e 17.";

export const XANATHAR_SPELL_SPECS: Readonly<Record<string, XanatharSpellSpec>> = {
  "magia-abraco-terrestre-de-maximilian": {
    range: R.at(90), comp: C(true, true, { text: "uma mão em miniatura esculpida em barro" }), dur: D.min(1, true),
    target: tgt("creature", ["criatura visível a até 1,5 m do espaço de solo escolhido"], { count: 1, visible: true }),
    save: S("str", "partial-effect"), attack: "none", higher: H.none, tags: ["damage", "control", "save"],
    effect: "Uma mão Média de terra surge em espaço de 1,5 m no solo. Resistência de Força: falha causa 2d6 contundente e deixa a criatura impedida. Com ação, a mão esmaga o alvo (nova resistência de Força, 2d6, metade em sucesso); com ação bônus, muda de alvo ou de lugar. O alvo impedido pode tentar se soltar com teste de Força contra a CD.",
    mech: [dm("2d6", "bludgeoning", { when: "falha na resistência inicial" }), dm("2d6", "bludgeoning", { when: "esmagar com ação; metade em sucesso" })],
  },
  "magia-absorver-elementos": {
    time: T.reaction("quando você sofre dano de ácido, frio, fogo, elétrico ou trovejante"),
    range: R.self, comp: C(false, true), dur: D.round("caster"), target: tgt("self", ["reação ao dano elemental sofrido"]), attack: "none",
    higher: H.damage("1d6"), tags: ["buff", "damage"],
    effect: "Resistência ao tipo de dano que acionou a magia, inclusive contra o ataque gatilho, até o início do seu próximo turno. No primeiro ataque corpo a corpo que acertar nesse turno, o alvo sofre dano extra 1d6 desse mesmo tipo e a magia termina.",
    mech: [dm("1d6", "fire", { when: "tipo igual ao absorvido (ácido, frio, fogo, elétrico ou trovejante); primeiro ataque corpo a corpo do próximo turno" })],
  },
  "magia-agarrao-da-terra": {
    range: R.at(90), comp: C(true, false), dur: D.min(1, true), target: tgt("creature", ["criatura visível"], { count: 1, visible: true }),
    save: S("str", "no-effect"), attack: "none", higher: H.none, tags: ["control", "save"],
    effect: "Laços de energia amarela envolvem a criatura. Se falhar na resistência de Força, o deslocamento de voo cai a 0 m pela duração; uma criatura voadora afetada desce 18 m por turno até pousar ou a magia acabar.",
  },
  "magia-arma-sagrada": {
    time: T.bonus, range: R.touch, comp: C(true, true), dur: D.hour(1, true),
    target: tgt("object", ["uma arma tocada"], { count: 1 }), area: A.sphere(9, "caster"), save: S("con", "partial-effect"), attack: "none", higher: H.none,
    tags: ["buff", "damage", "area", "save"],
    effect: "A arma brilha (luz plena 9 m, penumbra +9 m), torna-se mágica se não for e causa 2d8 radiante extra por acerto. Com ação bônus, você encerra a magia: cada criatura escolhida a até 9 m faz resistência de Constituição; falha sofre 4d8 radiante e fica cega por 1 minuto, sucesso sofre metade e não cega. Cegos repetem o teste ao fim dos turnos.",
    mech: [dm("2d8", "radiant", { when: "extra em cada ataque com a arma que acerta" }), dm("4d8", "radiant", { when: "clarão ao encerrar a magia; metade em sucesso", target: "all-in-area" })],
  },
  "magia-ataque-do-vento-de-aco": {
    range: R.at(9), comp: C(false, true, { text: "uma arma de combate corpo-a-corpo valendo, no mínimo, 1 pp", cp: 10 }), dur: D.inst,
    target: tgt("mixed", ["até cinco criaturas visíveis"], { visible: true }), attack: "melee-spell", higher: H.none, tags: ["damage", "attack", "teleport"],
    effect: "Faça um ataque mágico corpo a corpo contra cada alvo (até cinco). Cada acerto causa 6d10 de dano de energia. Depois você se teleporta para espaço desocupado visível a até 1,5 m de um dos alvos, atingido ou não.",
    mech: [dm("6d10", "force", { when: "por ataque que acerta" })],
  },
  "magia-aurora": {
    range: R.point(18), comp: C(true, true, { text: "um pingente de raio solar valendo, no mínimo, 100 po", cp: gp(100) }), dur: D.min(1, true),
    target: tgt("point", ["local especificado no alcance"]), area: A.cylinder(9, 12), save: S("con", "half-damage"), attack: "none", higher: H.none, tags: ["damage", "area", "save"],
    effect: "Cilindro de luz solar (raio 9 m, altura 12 m). Ao surgir, e sempre que uma criatura terminar o turno nele, resistência de Constituição: 4d10 radiante em falha, metade em sucesso. Se estiver a até 18 m do cilindro, você o move até 18 m com ação bônus.",
    mech: [dm("4d10", "radiant", { when: "ao surgir e ao fim do turno de criatura no cilindro", target: "all-in-area" })],
  },
  "magia-bafo-de-dragao": {
    time: T.bonus, range: R.touch, comp: C(true, true, { text: "uma pimenta ardida" }), dur: D.min(1, true),
    target: tgt("creature", ["criatura disposta tocada"], { count: 1 }), area: A.cone(4.5), save: S("dex", "half-damage"), attack: "none", higher: H.damage("1d6"),
    tags: ["buff", "damage", "area", "save"],
    effect: "A criatura tocada pode, com uma ação, exalar energia em cone de 4,5 m do tipo escolhido na conjuração (ácido, frio, fogo, elétrico ou veneno). Resistência de Destreza: 3d6 em falha, metade em sucesso.",
    mech: [dm("3d6", "fire", { when: "tipo escolhido: ácido, frio, fogo, elétrico ou veneno; ação do alvo", target: "all-in-area" })],
  },
  "magia-bosque-de-druida": {
    time: T.minutes(10), range: R.touch,
    comp: C(true, true, { text: "visco colhido com uma foice dourada sob a luz de uma lua cheia, consumido pela magia", consumed: true }), dur: D.hour(24),
    target: tgt("mixed", ["área ao ar livre ou subterrânea, de cubo de 9 m até cubo de 27 m; estruturas excluídas"]), attack: "none", higher: H.none, tags: ["area", "control", "summon"],
    effect: "Protege uma área com espíritos da natureza; aliados e quem disser a senha são imunes. Efeitos: névoa sólida, matagal esmagador, até quatro guardiões do bosque (árvores despertas) e um efeito mágico extra (vento, espinhos ou muralha de vento). Dissipar magia remove um efeito por vez; conjurar no mesmo lugar por um ano a torna permanente.",
  },
  "magia-catapulta": {
    range: R.at(45), comp: C(false, true), dur: D.inst, target: tgt("object", ["objeto de 0,5 a 2,5 kg não vestido nem carregado"], { count: 1 }),
    save: S("dex", "partial-effect"), attack: "none",
    higher: H.custom("Em espaço de 2º nível ou superior, o peso máximo do objeto sobe 2,5 kg e o dano sobe 1d8 por nível acima do 1º."), tags: ["damage", "save"],
    effect: "O objeto voa até 18 m em linha reta, parando ao bater em superfície sólida. Uma criatura no caminho faz resistência de Destreza; se falhar, o objeto a atinge e para. Em qualquer caso, objeto e criatura ou superfície atingida sofrem 3d8 contundente.",
    mech: [dm("3d8", "bludgeoning", { when: "objeto e alvo atingido" })],
  },
  "magia-causar-medo": {
    range: R.at(18), comp: C(true, false), dur: D.min(1, true), target: tgt("creature", ["criatura visível"], { count: 1, visible: true }),
    save: S("wis", "no-effect", "end-of-turn"), attack: "none", higher: H.targets(1), tags: ["debuff", "save"],
    effect: "Se falhar na resistência de Sabedoria, o alvo fica amedrontado de você até a magia terminar, repetindo o teste ao fim de cada turno. Com espaço superior, +1 alvo por nível acima do 1º, todos a até 9 m uns dos outros.",
  },
  "magia-cerimonia": {
    time: T.hours(1), range: R.touch, comp: C(true, true, { text: "pó de prata valendo, no mínimo, 25 po, consumido pela magia", cp: gp(25), consumed: true }), dur: D.inst,
    target: tgt("creature", ["alvo a até 3 m de você durante toda a conjuração"]), attack: "none", higher: H.none, tags: ["utility", "ritual"],
    effect: "Rito religioso à escolha: expiação (Sabedoria/Intuição CD 20 para restaurar alinhamento), abençoar água, rito de passagem (+1d4 em testes de habilidade por 24 h), dedicação (+1d4 em resistências por 24 h) ou casamento (+2 na CA por 7 dias a até 9 m do parceiro).",
  },
  "magia-chamado-infernal": {
    time: T.minutes(1), range: R.point(27), comp: C(true, true, { text: "um rubi valendo, no mínimo, 999 po", cp: gp(999) }), dur: D.hour(1, true),
    target: tgt("point", ["espaço desocupado visível para o demônio, de ND 6 ou inferior"]), attack: "none",
    higher: H.custom("Em espaço de 6º nível ou superior, o ND máximo sobe 1 por nível acima do 5º (o texto OCR cita 'acima do 2º', inconsistente com a magia de 5º nível)."),
    tags: ["summon"],
    effect: "Convoca um demônio dos Nove Infernos (ND 6 ou menor) que é hostil e age sob o mestre, com iniciativa própria. Você pode ordenar, mas a obediência exige teste de Carisma contra a Sabedoria (Intuição) dele; se a concentração acabar antes do fim, o demônio imune às suas ordens age livremente por 3d6 minutos e some.",
  },
  "magia-chuva-de-bolas-de-neve-de-snilloc": {
    range: R.point(27), comp: C(true, true, { text: "um pedaço de gelo ou uma pequena lasca de pedra branca" }), dur: D.inst,
    target: tgt("point", ["ponto escolhido no alcance"]), area: A.sphere(1.5), save: S("dex", "half-damage"), attack: "none", higher: H.damage("1d6"), tags: ["damage", "area", "save"],
    effect: "Rajada de bolas de neve numa esfera de 1,5 m de raio. Resistência de Destreza: 3d6 de frio em falha, metade em sucesso.",
    mech: [dm("3d6", "cold", { target: "all-in-area" })],
  },
  "magia-controlar-chamas": {
    range: R.at(18), comp: C(false, true), dur: D.special, target: tgt("object", ["chama não mágica visível que ocupe até um cubo de 1,5 m"], { count: 1, visible: true }), attack: "none", higher: H.none,
    tags: ["cantrip", "utility"],
    effect: "Escolha um efeito: expandir a chama em 1,5 m, extingui-la, alterar luz ou cor (1 hora) ou criar formas simples animadas nas chamas (1 hora). Até três efeitos não instantâneos ao mesmo tempo; dissipar um exige uma ação.",
  },
  "magia-controlar-os-ventos": {
    range: R.point(90), comp: C(true, true), dur: D.hour(1, true), target: tgt("point", ["cubo de ar de 30 m visível"]), area: A.cube(30),
    save: S("str", "no-effect"), attack: "none", higher: H.none, tags: ["control", "area"],
    effect: "Controla o ar num cubo de 30 m. Escolha lufadas (vento calmo, moderado ou forte), ventos ascendentes (queda reduzida a metade, saltos maiores) ou ventos descendentes (desvantagem em ataques à distância; criatura que voe ali faz resistência de Força ou cai). Trocar o efeito usa sua ação.",
  },
  "magia-coroa-de-estrelas": {
    range: R.self, comp: C(true, true), dur: { kind: "hours", amount: 1, unit: "hour", endTriggers: [{ kind: "table-decision", description: "A magia termina cedo quando a última partícula for gasta." }] },
    target: tgt("self", ["sete partículas orbitam sua cabeça"]), attack: "ranged-spell",
    higher: H.custom("Em espaço de 8º nível ou superior, +2 partículas por nível acima do 7º (o texto OCR cita 'acima do 4º', inconsistente com a magia de 7º nível)."), tags: ["damage", "attack"],
    effect: "Sete partículas estelares. Com ação bônus, dispare uma contra criatura ou objeto a até 36 m: ataque à distância com magia, 4d12 radiante em acerto; a partícula é gasta de qualquer forma. Com 4 ou mais partículas emite luz plena 9 m e penumbra +9 m; com 1 a 3, penumbra 9 m.",
    mech: [dm("4d12", "radiant", { when: "por partícula que acerta; ação bônus; alcance 36 m" })],
  },
  "magia-criar-fogueira": {
    range: R.point(18), comp: C(true, true), dur: D.min(1, true), target: tgt("point", ["ponto no solo visível"]), area: A.cube(1.5), save: S("dex", "no-effect"), attack: "none",
    higher: H.cantrip("O dano sobe para 2d8, 3d8 e 4d8 nos níveis de personagem 5, 11 e 17."), tags: ["cantrip", "damage", "area", "save"],
    effect: "Fogueira em um cubo de 1,5 m. Criatura no espaço ao conjurar, ao entrar pela primeira vez no turno ou ao terminar o turno nele faz resistência de Destreza ou sofre 1d8 de fogo.",
    mech: [dm("1d8", "fire", { target: "all-in-area" })],
  },
  "magia-criar-homunculo": {
    time: T.hours(1), range: R.touch,
    comp: C(true, true, { text: "argila, cinzas, raiz de mandrágora e uma adaga incrustada de joias valendo, no mínimo, 1.000 po, consumida pela magia", cp: gp(1000), consumed: true }), dur: D.inst,
    target: tgt("mixed", ["componentes materiais tocados"]), attack: "none", higher: H.none, tags: ["summon", "damage"],
    effect: "Você se corta com a adaga e sofre 2d4 perfurante que nada reduz; o sangue transforma os componentes em um homúnculo, companheiro que morre se você morrer. Após descanso longo, pode gastar até metade dos dados de vida para elevar os PV máximos do homúnculo. Só um homúnculo por vez; nova conjuração enquanto vive falha.",
    mech: [dm("2d4", "piercing", { when: "sofrido pelo conjurador; não pode ser reduzido" })],
  },
  "magia-danca-macabra": {
    range: R.at(18), comp: C(true, true), dur: D.hour(1, true), target: tgt("mixed", ["até cinco cadáveres Pequenos ou Médios visíveis"], { visible: true }), attack: "none",
    higher: H.targets(2), tags: ["summon"],
    effect: "Anima até cinco cadáveres como zumbis ou esqueletos, com bônus de ataque e dano igual ao seu modificador de conjuração. Com ação bônus, comanda todos a até 18 m. Ao fim da magia voltam a ser inanimados. Espaço superior: +2 cadáveres por nível acima do 5º.",
  },
  "magia-destruicao-elemental": {
    range: R.at(27), comp: C(true, true), dur: D.min(1, true), target: tgt("creature", ["criatura visível"], { count: 1, visible: true }),
    save: S("con", "no-effect"), attack: "none", higher: H.targets(1), tags: ["debuff", "damage", "save"],
    effect: "Escolha ácido, frio, fogo, elétrico ou trovejante. Se falhar na resistência de Constituição, na primeira vez por turno que o alvo sofrer esse tipo de dano leva 2d6 extras do mesmo tipo e perde resistência a ele. Espaço superior: +1 criatura por nível acima do 4º, a até 9 m uma da outra.",
    mech: [dm("2d6", "fire", { when: `${ELEMENTAL}; primeira vez por turno em que o alvo sofre esse tipo` })],
  },
  "magia-diabo-da-poeira": {
    range: R.point(18), comp: C(true, true, { text: "um punhado de pó" }), dur: D.min(1, true), target: tgt("point", ["cubo de ar de 1,5 m desocupado e visível"]),
    area: A.sphere(1.5), save: S("str", "partial-effect"), attack: "none", higher: H.damage("1d8"), tags: ["damage", "control", "save"],
    effect: "Força elemental com forma de diabo da poeira. Criatura que terminar o turno a até 1,5 m faz resistência de Força: 1d8 contundente e empurrão de 3 m em falha; metade e sem empurrão em sucesso. Com ação, você o move até 9 m; sobre terra solta ele forma nuvem de 3 m de raio com escuridão densa até seu próximo turno.",
    mech: [dm("1d8", "bludgeoning", { when: "criatura termina o turno a até 1,5 m; metade em sucesso", target: "all-in-area" })],
  },
  "magia-dispersao": {
    range: R.at(9), comp: C(true, false), dur: D.inst, target: tgt("creature", ["até cinco criaturas visíveis"], { visible: true }), save: S("wis", "no-effect"), attack: "none", higher: H.none,
    tags: ["teleport", "save"],
    effect: "Teleporta cada alvo para espaço desocupado e visível no chão a até 36 m de você. Criatura relutante faz resistência de Sabedoria para resistir.",
  },
  "magia-dragao-ilusorio": {
    range: R.point(36), comp: C(false, true), dur: D.min(1, true), target: tgt("point", ["espaço desocupado visível para o dragão sombrio"]), area: A.cone(18),
    save: S("int", "half-damage"), attack: "none", higher: H.none, tags: ["summon", "damage", "area", "save"],
    effect: "Dragão sombrio ilusório e tangível. Ao surgir, inimigos que o vejam fazem resistência de Sabedoria ou ficam amedrontados por 1 minuto. Com ação bônus você o move até 18 m e ele exala cone de 18 m do tipo escolhido (ácido, frio, fogo, elétrico, necrótico ou veneno): resistência de Inteligência, 7d6, metade em sucesso. Ele é imune a dano e condições; examiná-lo e passar em Investigação revela a ilusão.",
    mech: [dm("7d6", "fire", { when: "tipo escolhido: ácido, frio, fogo, elétrico, necrótico ou veneno; sopro em cone", target: "all-in-area" })],
  },
  "magia-encontrar-montaria-maior": {
    time: T.minutes(10), range: R.at(9), comp: C(true, true), dur: D.inst, target: tgt("point", ["espaço desocupado no alcance"]), attack: "none", higher: H.none, tags: ["summon"],
    effect: "Convoca espírito leal em forma de grifo, pégaso, peryton, lobo horrível, rinoceronte ou tigre-dente-de-sabre (celestial, fada ou ínfero à sua escolha), com Inteligência mínima 6. Você o controla em combate e se comunica por telepatia a até 1,6 km. Cai a 0 PV ou é dispensado e desaparece; reconjurar restaura PV e condições. Só uma montaria vinculada por vez.",
  },
  "magia-enervacao": {
    range: R.at(18), comp: C(true, true), dur: D.min(1, true), target: tgt("creature", ["criatura visível"], { count: 1, visible: true }),
    save: S("dex", "partial-effect"), attack: "none", higher: H.damage("1d8"), tags: ["damage", "save", "healing"],
    effect: "Gavinha de escuridão drena a vida. Resistência de Destreza: em sucesso, 2d8 necrótico e a magia termina; em falha, 4d8 necrótico e, nos turnos seguintes, você causa 4d8 automaticamente usando sua ação. Termina se você agir de outra forma, o alvo sair do alcance ou ganhar cobertura total. Você recupera metade do dano causado em PV.",
    mech: [dm("2d8", "necrotic", { when: "sucesso na resistência; a magia termina" }), dm("4d8", "necrotic", { when: "falha na resistência" }), dm("4d8", "necrotic", { when: "cada turno seguinte, com sua ação", timing: "start-of-turn" })],
  },
  "magia-enfeiticar-monstro": {
    range: R.at(9), comp: C(true, true), dur: D.hour(1), target: tgt("creature", ["criatura visível"], { count: 1, visible: true }), save: S("wis", "no-effect"), attack: "none", higher: H.targets(1),
    tags: ["debuff", "save"],
    effect: "O alvo faz resistência de Sabedoria, com vantagem se você ou aliados lutam contra ele. Em falha, fica enfeitiçado e amigável até o fim da magia ou até você ou aliados o ferirem; ao terminar, ele sabe que foi enfeitiçado. Espaço superior: +1 criatura por nível acima do 4º, a até 9 m uma da outra.",
  },
  "magia-erupcao-de-terra": {
    range: R.point(36), comp: C(true, true, { text: "um pedaço de obsidiana" }), dur: D.inst, target: tgt("point", ["ponto no solo visível"]), area: A.cube(6),
    save: S("dex", "half-damage"), attack: "none", higher: H.damage("1d12"), tags: ["damage", "area", "save"],
    effect: "Terra e pedras brotam num cubo de 6 m. Resistência de Destreza: 3d12 contundente em falha, metade em sucesso. A área vira terreno difícil até ser limpa (1 minuto por 1,5 m quadrado).",
    mech: [dm("3d12", "bludgeoning", { target: "all-in-area" })],
  },
  "magia-escrita-celeste": {
    range: R.special, comp: C(true, true), dur: D.hour(1, true), target: tgt("point", ["parte do céu visível"]), attack: "none", higher: H.none, tags: ["utility", "ritual"],
    effect: "Forma até dez palavras de nuvens numa parte visível do céu, que permanecem pela duração. Vento forte pode dispersá-las e encerrar a magia. O alcance é a linha de visão.",
  },
  "magia-escuridao-enlouquecedora": {
    range: R.point(45), comp: C(true, false, { text: "uma gota de piche misturada com uma gota de mercúrio" }), dur: D.min(10, true), target: tgt("point", ["ponto escolhido no alcance"]),
    area: A.sphere(18), save: S("wis", "half-damage"), attack: "none", higher: H.none, tags: ["damage", "area", "save", "control"],
    effect: "Escuridão mágica numa esfera de 18 m que visão no escuro não atravessa; luz não mágica e magias de 8º nível ou menos não a iluminam. Sempre que uma criatura começa o turno na esfera, resistência de Sabedoria: 8d8 psíquico em falha, metade em sucesso.",
    mech: [dm("8d8", "psychic", { when: "criatura começa o turno na esfera", timing: "start-of-turn", target: "all-in-area" })],
  },
  "magia-esfera-aquosa": {
    range: R.point(27), comp: C(true, true, { text: "uma gotícula de água" }), dur: D.min(1, true), target: tgt("point", ["ponto visível; esfera a até 3 m do chão"]), area: A.sphere(3),
    save: S("str", "no-effect", "end-of-turn"), attack: "none", higher: H.none, tags: ["control", "save"],
    effect: "Esfera de água de 3 m de raio. Quem está no espaço faz resistência de Força: em sucesso é ejetado (criatura Enorme ou maior passa automaticamente); em falha fica impedida, repetindo o teste ao fim de cada turno. Prende até quatro criaturas Médias ou menores ou uma Grande. Com ação, você move a esfera até 9 m; ao acabar ela cai e apaga chamas comuns a até 9 m.",
  },
  "magia-esfera-caustica": {
    range: R.point(45), comp: C(true, true, { text: "uma gota de bile de lesma gigante" }), dur: D.inst, target: tgt("point", ["ponto escolhido no alcance"]), area: A.sphere(6),
    save: S("dex", "half-damage"), attack: "none",
    higher: H.damage("2d4"), tags: ["damage", "area", "save"],
    effect: "Esfera de ácido explode num raio de 6 m. Resistência de Destreza: em falha, 10d4 de ácido agora e 5d4 ao fim do próximo turno da criatura; em sucesso, metade do dano inicial e nenhum dano posterior. Escalonamento: +2d4 no dano inicial por nível acima do 4º (o OCR corta o dado em '2d'; assumido d4).",
    mech: [dm("10d4", "acid", { target: "all-in-area" }), dm("5d4", "acid", { when: "falha na resistência; ao fim do próximo turno da criatura", timing: "end-of-turn", target: "all-in-area" })],
  },
  "magia-esfera-tempestuosa": {
    range: R.point(45), comp: C(true, true), dur: D.min(1, true), target: tgt("point", ["ponto escolhido no alcance"]), area: A.sphere(6),
    save: S("str", "no-effect"), attack: "ranged-spell", higher: H.damage("1d6"), tags: ["damage", "area", "attack", "save", "control"],
    effect: "Esfera de ar rodopiante de 6 m, terreno difícil. Criatura na esfera ao surgir ou ao terminar o turno nela faz resistência de Força ou sofre 2d6 contundente. Com ação bônus, relâmpago do centro contra criatura a até 18 m: ataque à distância com magia (vantagem se o alvo está na esfera), 4d6 elétrico. Escalonamento: +1d6 nos danos por nível acima do 4º.",
    mech: [dm("2d6", "bludgeoning", { when: "entra ou termina o turno na esfera; falha na resistência", target: "all-in-area" }), dm("4d6", "lightning", { when: "relâmpago com ação bônus; ataque que acerta" })],
  },
  "magia-espinho-mental": {
    range: R.at(18), comp: C(false, true), dur: D.hour(1, true), target: tgt("creature", ["criatura visível"], { count: 1, visible: true }),
    save: S("wis", "half-damage"), attack: "none", higher: H.damage("1d6"), tags: ["damage", "save", "divination"],
    effect: "Resistência de Sabedoria: 3d8 psíquico em falha, metade em sucesso. Em falha, você sabe a localização do alvo no mesmo plano até a magia acabar, e ele não se esconde de você nem se beneficia de invisibilidade contra você. Escalonamento conforme o texto-fonte (+1d6 por nível acima do 2º; verificar contra errata, pois a versão oficial usa 1d8).",
    mech: [dm("3d8", "psychic", { when: "falha na resistência; metade em sucesso" })],
  },
  "magia-espirito-curativo": {
    time: T.bonus, range: R.at(18), comp: C(true, true), dur: D.min(1, true), target: tgt("point", ["cubo de 1,5 m visível"]), attack: "none", higher: H.heal("1d6"), tags: ["healing", "summon"],
    effect: "Espírito intangível (besta ou fada) ocupa um cubo de 1,5 m. Sempre que você ou criatura visível entra nesse espaço pela primeira vez no turno ou começa o turno nele, o espírito pode curar 1d6 PV (sem ação; não cura constructos ou mortos-vivos). Com ação bônus você o move até 9 m. Espaço superior: +1d6 por nível acima do 2º.",
  },
  "magia-estatica-sinaptica": {
    range: R.point(36), comp: C(true, true), dur: D.inst, target: tgt("point", ["ponto escolhido no alcance; Inteligência 2 ou menos não é afetada"]), area: A.sphere(6),
    save: S("int", "half-damage", "end-of-turn"), attack: "none", higher: H.none, tags: ["damage", "area", "save", "debuff"],
    effect: "Explosão psíquica numa esfera de 6 m. Resistência de Inteligência: 8d6 psíquico em falha, metade em sucesso. Em falha, por 1 minuto o alvo subtrai 1d6 de ataques, testes de habilidade e resistências de Constituição para concentração, repetindo a resistência ao fim de cada turno.",
    mech: [dm("8d6", "psychic", { target: "all-in-area" })],
  },
  "magia-evaporacao-de-abi-dalzim": {
    range: R.point(45), comp: C(true, true, { text: "um pedaço de esponja" }), dur: D.inst, target: tgt("point", ["ponto escolhido no alcance; constructos e mortos-vivos não são afetados"]), area: A.cube(9),
    save: S("con", "half-damage"), attack: "none", higher: H.none, tags: ["damage", "area", "save"],
    effect: "Suga a umidade de criaturas num cubo de 9 m. Resistência de Constituição (desvantagem para plantas e elementais da água): 12d8 necrótico em falha, metade em sucesso. Plantas não mágicas na área morrem.",
    mech: [dm("12d8", "necrotic", { target: "all-in-area" })],
  },
  "magia-faca-de-gelo": {
    range: R.at(18), comp: C(false, true, { text: "uma gota de água ou pedaço de gelo" }), dur: D.inst, target: tgt("creature", ["criatura visível"], { count: 1 }),
    area: A.sphere(1.5), save: S("dex", "no-effect"), attack: "ranged-spell", higher: H.damage("1d6"), tags: ["damage", "attack", "area", "save"],
    effect: "Ataque à distância com magia: 1d10 perfurante em acerto. Acertando ou não, o fragmento explode: o alvo e criaturas a até 1,5 m fazem resistência de Destreza ou sofrem 2d6 de frio. Escalonamento: +1d6 de frio por nível acima do 1º.",
    mech: [dm("1d10", "piercing", { when: "ataque que acerta" }), dm("2d6", "cold", { when: "explosão; falha na resistência", target: "all-in-area" })],
  },
  "magia-flechas-flamejantes": {
    range: R.touch, comp: C(true, true), dur: D.hour(1, true), target: tgt("object", ["aljava com flechas ou virotes"], { count: 1 }), attack: "none",
    higher: H.custom("Em espaço de 4º nível ou superior, +2 munições afetadas por nível acima do 3º."), tags: ["buff", "damage"],
    effect: "Munição sacada da aljava causa 1d6 de fogo extra ao atingir com ataque à distância; o efeito acaba na munição ao atingir ou errar. A magia termina quando doze munições forem sacadas.",
    mech: [dm("1d6", "fire", { when: "extra por munição que atinge" })],
  },
  "magia-fortalecimento-de-pericia": {
    range: R.touch, comp: C(true, true), dur: D.hour(1, true), target: tgt("creature", ["criatura disposta tocada"], { count: 1 }), attack: "none", higher: H.none, tags: ["buff"],
    effect: "O alvo dobra o bônus de proficiência em verificações de uma perícia escolhida em que seja proficiente e que ainda não receba efeito de dobro (como Especialização).",
  },
  "magia-fortaleza-poderosa": {
    time: T.minutes(1), range: { kind: "distance", distanceCm: m(1500), origin: "point-chosen-in-range" },
    comp: C(true, true, { text: "um diamante valendo, no mínimo, 500 po, consumido pela magia", cp: gp(500), consumed: true }), dur: D.inst,
    target: tgt("point", ["área quadrada de 36 m de lado, sem estruturas, visível no alcance"]), attack: "none", higher: H.none, tags: ["summon", "utility"],
    effect: "Ergue uma fortaleza de pedra (quatro torres, muralhas e forte de três pisos, com servos invisíveis e banquete diário). Cada seção de pedra de 3 m por 3 m tem CA 15 e 30 PV por 1,5 cm de espessura; é imune a veneno e psíquico. Dura 7 dias ou até nova conjuração; conjurar no mesmo local a cada 7 dias por um ano a torna permanente.",
  },
  "magia-gaiola-da-alma": {
    time: T.reaction("quando um humanoide que você pode ver a até 18 m de você morre"),
    range: R.at(18), comp: C(true, true, { text: "uma pequena jaula de prata valendo, no mínimo, 100 po", cp: gp(100) }), dur: D.hour(8),
    target: tgt("creature", ["humanoide visível que acabou de morrer"], { count: 1, visible: true }), attack: "none", higher: H.none, tags: ["utility", "healing"],
    effect: "Aprisiona a alma do humanoide na gaiola (ele não pode ser revivido). A alma pode ser explorada até seis vezes: roubar a vida (ação bônus, recupera 2d8 PV), consultar alma, emprestar perícia (ação bônus, bônus na próxima jogada) ou olhos dos mortos (sensor invisível, concentração até 10 min). Destruir a gaiola encerra a magia.",
  },
  "magia-golpe-de-zephyr": {
    time: T.bonus, range: R.self, comp: C(true, false), dur: D.min(1, true), target: tgt("self", ["conjurador"]), attack: "none", higher: H.none, tags: ["buff", "damage"],
    effect: "Seu movimento não provoca ataques de oportunidade. Uma vez, no seu turno, você ganha vantagem em um ataque com arma, que causa 1d8 de energia extra se acertar; acertando ou não, seu deslocamento sobe 9 m até o fim do turno.",
    mech: [dm("1d8", "force", { when: "extra no ataque com arma com vantagem; uma vez" })],
  },
  "magia-golpe-trovejante": {
    range: R.self, comp: C(false, true), dur: D.inst, target: tgt("self", ["criaturas diferentes de você a até 1,5 m"]), area: A.sphere(1.5, "caster"), save: S("con", "no-effect"), attack: "none",
    higher: H.cantrip(CANTRIP_D6), tags: ["cantrip", "damage", "area", "save"],
    effect: "Explosão sonora audível a até 30 m. Cada criatura a até 1,5 m, exceto você, faz resistência de Constituição ou sofre 1d6 trovejante.",
    mech: [dm("1d6", "thunder", { target: "all-in-area" })],
  },
  "magia-grito-psiquico": {
    range: R.at(27), comp: C(false, true), dur: D.inst, target: tgt("creature", ["até dez criaturas visíveis; Inteligência 2 ou menos não é afetada"], { visible: true }),
    save: S("int", "partial-effect", "end-of-turn"), attack: "none", higher: H.none, tags: ["damage", "save", "debuff"],
    effect: "Resistência de Inteligência: em falha, 14d6 psíquico e atordoamento; em sucesso, metade e sem atordoar. Alvo atordoado repete o teste ao fim de cada turno. Se o dano matar, a cabeça do alvo explode.",
    mech: [dm("14d6", "psychic", { when: "falha na resistência; metade em sucesso" })],
  },
  "magia-guardiao-da-natureza": {
    time: T.bonus, range: R.self, comp: C(true, false), dur: D.min(1, true), target: tgt("self", ["conjurador"]), attack: "none", higher: H.none, tags: ["buff", "damage"],
    effect: "Escolha uma forma. Fera Primitiva: +3 m de deslocamento, visão no escuro 36 m, vantagem em ataques de Força e 1d6 de energia extra em ataques corpo a corpo com arma. Grande Árvore: 10 PV temporários, vantagem em Constituição e em ataques de Destreza e Sabedoria, terreno difícil a até 4,5 m para inimigos.",
    mech: [dm("1d6", "force", { when: "Fera Primitiva; ataque corpo a corpo com arma que acerta" })],
  },
  "magia-imolacao": {
    range: R.at(27), comp: C(true, false), dur: D.min(1, true), target: tgt("creature", ["criatura visível"], { count: 1, visible: true }),
    save: S("dex", "partial-effect", "end-of-turn"), attack: "none", higher: H.none, tags: ["damage", "save"],
    effect: "Resistência de Destreza: 7d6 de fogo em falha, metade em sucesso. Em falha, o alvo se incendeia (luz plena 9 m, penumbra +9 m), repetindo a resistência ao fim de cada turno: falha sofre 3d6 de fogo, sucesso encerra a magia. Chamas não se apagam por meios não mágicos; reduzir o alvo a 0 PV o transforma em cinzas.",
    mech: [dm("7d6", "fire", { when: "falha na resistência; metade em sucesso" }), dm("3d6", "fire", { when: "alvo em chamas falha na resistência repetida", timing: "end-of-turn" })],
  },
  "magia-infestacao": {
    range: R.at(9), comp: C(true, true, { text: "uma pulga viva" }), dur: D.inst, target: tgt("creature", ["criatura visível"], { count: 1, visible: true }), save: S("con", "no-effect"), attack: "none",
    higher: H.cantrip(CANTRIP_D6), tags: ["cantrip", "damage", "save"],
    effect: "Se falhar na resistência de Constituição, o alvo sofre 1d6 de veneno e se move 1,5 m em direção aleatória (d4: norte, sul, leste, oeste), sem provocar ataques de oportunidade; direção bloqueada, não se move.",
    mech: [dm("1d6", "poison")],
  },
  "magia-infestar-de-inimigos": {
    range: R.at(36), comp: C(true, true), dur: D.min(1, true), target: tgt("creature", ["criatura visível"], { count: 1, visible: true }),
    save: S("int", "no-effect"), attack: "none", higher: H.none, tags: ["debuff", "save"],
    effect: "Em falha na resistência de Inteligência (sucesso automático se imune a amedrontado), o alvo não distingue amigos de inimigos: escolhe alvos aleatoriamente entre os que vê no alcance e faz ataques de oportunidade que puder. Cada vez que sofre dano, repete a resistência.",
  },
  "magia-inundacao-de-energia-negativa": {
    range: R.at(18), comp: C(true, false, { text: "um osso quebrado e um quadrado de seda negra" }), dur: D.inst, target: tgt("creature", ["criatura visível"], { count: 1, visible: true }),
    save: S("con", "half-damage"), attack: "none", higher: H.none, tags: ["damage", "save", "summon"],
    effect: "Alvos que não sejam mortos-vivos fazem resistência de Constituição: 5d12 necrótico em falha, metade em sucesso; alvo morto se levanta como zumbi no início do seu próximo turno. Contra morto-vivo não há resistência: role 5d12 e ele recebe metade do total como PV temporários.",
    mech: [dm("5d12", "necrotic", { when: "alvo não morto-vivo; metade em sucesso" })],
  },
  "magia-invocar-demonio-maior": {
    range: R.point(18), comp: C(true, true, { text: "um frasco de sangue de um humanoide morto nas últimas 24 horas; consumido apenas se usado para formar o círculo de proteção" }), dur: D.hour(1, true),
    target: tgt("point", ["espaço desocupado visível para o demônio, de ND 5 ou inferior"]), attack: "none",
    higher: H.custom("Em espaço de 5º nível ou superior, o ND máximo sobe 1 por nível acima do 4º."), tags: ["summon"],
    effect: "Convoca demônio de ND 5 ou menor, com iniciativa própria; você dá comandos verbais. Ao fim de cada turno dele, resistência de Carisma (desvantagem se você disser seu verdadeiro nome): em sucesso ele fica livre, persegue não demônios e, se você perder a concentração, permanece por 1d6 rodadas. Um círculo de sangue o impede de atravessar ou ferir quem está dentro.",
  },
  "magia-invocar-demonios-menores": {
    range: R.point(18), comp: C(true, true, { text: "um frasco de sangue de um humanoide morto nas últimas 24 horas; consumido apenas se usado para formar o círculo de proteção" }), dur: D.hour(1, true),
    target: tgt("point", ["espaços desocupados visíveis para os demônios"]), attack: "none",
    higher: H.custom("Em espaço de 6º ou 7º nível convoca o dobro de demônios; em 8º ou 9º, o triplo."), tags: ["summon"],
    effect: "Role d6: 1-2 dois demônios ND 1; 3-4 quatro demônios ND 1/2; 5-6 oito demônios ND 1/4 (escolha do mestre). Eles são hostis a todos, inclusive você, e agem em grupo atacando os não demônios mais próximos. Um círculo de sangue os impede de atravessar ou ferir quem está dentro.",
  },
  "magia-invulnerabilidade": {
    range: R.self, comp: C(true, true, { text: "um pequeno pedaço de adamantina valendo, no mínimo, 500 po, consumido pela magia", cp: gp(500), consumed: true }), dur: D.min(10, true),
    target: tgt("self", ["conjurador"]), attack: "none", higher: H.none, tags: ["buff"],
    effect: "Você é imune a todo tipo de dano até a magia terminar.",
  },
  "magia-ira-da-natureza": {
    range: R.point(36), comp: C(true, true), dur: D.min(1, true), target: tgt("point", ["ponto visível no alcance"]), area: A.cube(18), save: S("dex", "no-effect"), attack: "ranged-spell",
    higher: H.none, tags: ["damage", "area", "control", "save", "attack"],
    effect: "Vegetação em cubo de 18 m: grama e raízes são terreno difícil para inimigos; no início do seu turno inimigos a até 3 m de uma árvore fazem resistência de Destreza ou sofrem 4d6 cortante; ao fim do seu turno uma criatura escolhida faz resistência de Força ou fica impedida; com ação bônus, uma rocha ataca (ataque à distância com magia, 3d8 contundente não mágico e resistência de Força ou cai).",
    mech: [dm("4d6", "slashing", { when: "início do seu turno; inimigo a até 3 m de árvore", timing: "start-of-turn", target: "all-in-area" }), dm("3d8", "bludgeoning", { when: "rocha com ação bônus; ataque que acerta" })],
  },
  "magia-laco": {
    time: T.minutes(1), range: R.touch, comp: C(false, true, { text: "7,5 metros de corda, consumida pela magia", consumed: true }), dur: D.hour(8),
    target: tgt("point", ["círculo de 1,5 m de raio no chão"]), save: S("dex", "no-effect", "end-of-turn"), attack: "none", higher: H.none, tags: ["control", "save"],
    effect: "Cria armadilha mágica quase invisível (Investigação contra sua CD). Criatura Pequena a Grande que pise nela faz resistência de Destreza ou fica suspensa de cabeça para baixo a 90 cm do chão, repetindo o teste ao fim dos turnos; Arcanismo contra sua CD também a liberta. A magia termina quando nenhuma criatura está retida.",
  },
  "magia-lamina-sombria": {
    time: T.bonus, range: R.self, comp: C(true, true), dur: D.min(1, true), target: tgt("self", ["conjurador"]), attack: "none",
    higher: H.custom("Dano 3d8 em espaço de 3º ou 4º nível, 4d8 em 5º ou 6º, 5d8 em 7º ou superior."), tags: ["buff", "damage"],
    effect: "Espada de trevas na mão: arma simples corpo a corpo com a qual você é proficiente, 2d8 psíquico, sutil, leve e arremessável (6/18 m), com vantagem contra alvos em luz fraca ou escuridão. Largada ou arremessada, dissipa-se no fim do turno; com ação bônus ela reaparece na mão.",
    mech: [dm("2d8", "psychic", { when: "golpe com a espada" })],
  },
  "magia-lufada": {
    range: R.at(90), comp: C(true, true), dur: D.inst, target: tgt("mixed", ["criatura Média ou menor ou objeto solto de até 2,5 kg"], { count: 1 }), save: S("str", "no-effect"), attack: "none",
    higher: H.none, tags: ["cantrip", "control", "save"],
    effect: "Escolha: empurrar 1,5 m uma criatura Média ou menor (resistência de Força), afastar 3 m um objeto solto de até 2,5 kg sem causar dano, ou criar efeito sensorial inofensivo (folhas, persianas, roupas).",
  },
  "magia-manto-de-chamas": {
    range: R.self, comp: C(true, true), dur: D.min(1, true), target: tgt("self", ["conjurador"]), area: A.line(4.5, 1.5, "caster"), save: S("dex", "half-damage"), attack: "none", higher: H.none,
    tags: ["buff", "damage", "area", "save"],
    effect: "Luz plena 9 m e penumbra +9 m. Você é imune a fogo e resistente a frio. Criatura que se mova a até 1,5 m de você pela primeira vez no turno ou termine o turno ali sofre 1d10 de fogo. Com ação, linha de fogo de 4,5 m por 1,5 m: resistência de Destreza, 4d8 de fogo em falha, metade em sucesso.",
    mech: [dm("1d10", "fire", { when: "criatura a até 1,5 m (primeira vez no turno ou fim do turno)", target: "all-in-area" }), dm("4d8", "fire", { when: "linha de fogo com ação; metade em sucesso", target: "all-in-area" })],
  },
  "magia-manto-de-gelo": {
    range: R.self, comp: C(true, true), dur: D.min(1, true), target: tgt("self", ["conjurador"]), area: A.cone(4.5), save: S("con", "partial-effect"), attack: "none", higher: H.none,
    tags: ["buff", "damage", "area", "save"],
    effect: "Você é imune a frio e resistente a fogo, ignora terreno difícil de gelo e neve, e o solo a 3 m de você é gelo (terreno difícil para os outros). Com ação, cone de 4,5 m: resistência de Constituição, 4d6 de frio em falha (e deslocamento pela metade até seu próximo turno), metade em sucesso.",
    mech: [dm("4d6", "cold", { when: "cone com ação; metade em sucesso", target: "all-in-area" })],
  },
  "magia-manto-de-pedra": {
    range: R.self, comp: C(true, true), dur: D.min(1, true), target: tgt("self", ["conjurador"]), area: A.sphere(4.5, "caster"), save: S("dex", "no-effect"), attack: "none", higher: H.none,
    tags: ["buff", "area", "save"],
    effect: "Resistência a dano contundente, cortante e perfurante de armas não mágicas. Com ação, tremor num raio de 4,5 m: criaturas no solo fazem resistência de Destreza ou caem. Você atravessa terra e rocha como se fosse ar, mas se terminar o movimento dentro delas é ejetado, a magia acaba e você fica atordoado até o fim do próximo turno.",
  },
  "magia-manto-de-vento": {
    range: R.self, comp: C(true, true), dur: D.min(1, true), target: tgt("self", ["conjurador"]), area: A.cube(4.5), save: S("str", "half-damage"), attack: "none", higher: H.none,
    tags: ["buff", "damage", "area", "save"],
    effect: "Ataques à distância com arma contra você têm desvantagem e você voa a 18 m (cai se a magia acabar no ar). Com ação, cubo de ventos de 4,5 m centrado em ponto visível a até 18 m: resistência de Força, 2d10 contundente em falha (criatura Grande ou menor também é empurrada 3 m), metade em sucesso.",
    mech: [dm("2d10", "bludgeoning", { when: "cubo de vento com ação; metade em sucesso", target: "all-in-area" })],
  },
  "magia-maremoto": {
    range: R.point(36), comp: C(true, true, { text: "uma gota de água" }), dur: D.inst, target: tgt("point", ["área de até 9 m de comprimento, 3 m de largura e 3 m de altura"]), area: A.line(9, 3),
    save: S("dex", "half-damage"), attack: "none", higher: H.none, tags: ["damage", "area", "save"],
    effect: "Onda de água: resistência de Destreza, 4d8 contundente e queda em falha, metade e sem queda em sucesso. A água se espalha e apaga chamas desprotegidas na área e a até 9 m dela.",
    mech: [dm("4d8", "bludgeoning", { target: "all-in-area" })],
  },
  "magia-metamorfose-em-massa": {
    range: R.at(36), comp: C(true, true, { text: "um casulo de lagarta" }), dur: D.hour(1, true), target: tgt("creature", ["até dez criaturas visíveis"], { visible: true }),
    save: S("wis", "no-effect"), attack: "none", higher: H.none, tags: ["control", "save"],
    effect: "Transforma até dez criaturas em bestas à sua escolha (ND igual ou menor que o do alvo, ou metade do nível). Alvo involuntário faz resistência de Sabedoria. O alvo ganha PV temporários iguais aos da nova forma e volta ao normal quando eles acabam; mantém PV, alinhamento e personalidade, mas não fala, conjura nem usa equipamento.",
  },
  "magia-meteoros-momentaneos-de-melf": {
    range: R.self, comp: C(true, true, { text: "salitre, enxofre e alcatrão de pinheiro formando um cordão" }), dur: D.min(10, true), target: tgt("self", ["seis meteoros orbitam você"]),
    area: A.sphere(1.5), save: S("dex", "half-damage"), attack: "none",
    higher: H.custom("Em espaço de 4º nível ou superior, +2 meteoros por nível acima do 3º."), tags: ["damage", "area", "save"],
    effect: "Seis meteoros. Ao conjurar, e com ação bônus nos turnos seguintes, gaste um ou dois e envie-os a pontos a até 36 m. Cada explosão atinge criaturas a até 1,5 m do ponto: resistência de Destreza, 2d6 de fogo em falha, metade em sucesso.",
    mech: [dm("2d6", "fire", { when: "por meteoro; metade em sucesso", target: "all-in-area" })],
  },
  "magia-moldar-agua": {
    range: R.at(9), comp: C(false, true), dur: D.special, target: tgt("object", ["água visível que caiba em cubo de 1,5 m"], { count: 1 }), attack: "none", higher: H.none, tags: ["cantrip", "utility"],
    effect: "Escolha: mover a água até 1,5 m sem causar dano, dar-lhe formas animadas (1 hora), mudar cor ou opacidade (1 hora) ou congelá-la sem criaturas dentro (1 hora). Até dois efeitos não instantâneos ao mesmo tempo.",
  },
  "magia-moldar-terra": {
    range: R.at(9), comp: C(false, true), dur: D.special, target: tgt("object", ["terra ou pedra visível que caiba em cubo de 1,5 m"], { count: 1 }), attack: "none", higher: H.none, tags: ["cantrip", "utility"],
    effect: "Escolha: escavar terra solta e depositá-la a 1,5 m, criar formas ou cores na terra ou pedra (1 hora) ou alternar o solo entre terreno difícil e normal (1 hora). Até dois efeitos não instantâneos ao mesmo tempo.",
  },
  "magia-muralha-de-agua": {
    range: R.point(18), comp: C(true, true, { text: "uma gota de água" }), dur: D.min(10, true), target: tgt("point", ["ponto no solo visível"]), area: A.line(9, 0.3), attack: "none", higher: H.none, tags: ["wall", "control"],
    effect: "Muralha de até 9 m por 3 m por 30 cm, ou anel de 6 m de diâmetro e 6 m de altura. Terreno difícil; ataques à distância com arma têm desvantagem; dano de fogo que a atravesse cai pela metade; dano de frio que a atravesse congela a seção (CA 5, 15 PV por 1,5 m).",
  },
  "magia-muralha-de-areia": {
    range: R.point(27), comp: C(true, true, { text: "um punhado de areia" }), dur: D.min(10, true), target: tgt("point", ["ponto no solo visível"]), area: A.line(9, 3), attack: "none", higher: H.none, tags: ["wall", "control"],
    effect: "Muralha de areia de até 9 m por 3 m por 3 m. Bloqueia a linha de visão, mas não o movimento. Criatura no espaço da muralha fica cega e gasta 4,5 m de movimento para cada 1,5 m percorrido.",
  },
  "magia-ossos-da-terra": {
    range: R.point(36), comp: C(true, true), dur: D.inst, target: tgt("point", ["até seis locais no solo visíveis"]), save: S("dex", "no-effect"), attack: "none",
    higher: H.custom("Em espaço de 7º nível ou superior, +2 pilares por nível acima do 6º."), tags: ["damage", "control", "save"],
    effect: "Até seis pilares de pedra (1,5 m de diâmetro, até 9 m de altura, CA 5, 30 PV). Criatura Média ou menor sobre o local faz resistência de Destreza ou é erguida (pode escolher falhar). Se o pilar bate no teto, a criatura sofre 6d6 contundente e fica impedida, podendo se soltar com teste de Força ou Destreza contra a CD. Pilares destruídos viram terreno difícil de 3 m de raio.",
    mech: [dm("6d6", "bludgeoning", { when: "pilar bloqueado por teto ou obstáculo, criatura erguida" })],
  },
  "magia-palavra-de-poder-dor": {
    range: R.at(18), comp: C(true, false), dur: D.inst, target: tgt("creature", ["criatura visível com 100 PV ou menos; imune a enfeitiçado não é afetada"], { count: 1, visible: true }),
    save: S("con", "no-effect", "end-of-turn"), attack: "none", higher: H.none, tags: ["debuff"],
    effect: "Sem teste inicial: o alvo com 100 PV ou menos sofre dor incapacitante: deslocamento máximo 3 m, desvantagem em ataques, verificações e resistências (exceto Constituição), e precisa passar em Constituição para conjurar. Repete a resistência de Constituição ao fim de cada turno para encerrar a dor.",
  },
  "magia-palavra-do-esplendor": {
    range: R.at(1.5), comp: C(true, false, { text: "um símbolo sagrado" }), dur: D.inst, target: tgt("creature", ["criaturas escolhidas e visíveis no alcance"], { visible: true }),
    area: A.sphere(1.5, "caster"), save: S("con", "no-effect"), attack: "none", higher: H.cantrip(CANTRIP_D6), tags: ["cantrip", "damage", "area", "save"],
    effect: "Brilho radiante: cada criatura escolhida e visível no alcance faz resistência de Constituição ou sofre 1d6 radiante.",
    mech: [dm("1d6", "radiant", { target: "all-in-area" })],
  },
  "magia-parede-de-luz": {
    range: R.point(36), comp: C(true, true, { text: "um espelho de mão" }), dur: D.min(10), target: tgt("point", ["ponto visível no alcance"]), area: A.line(18, 1.5),
    save: S("con", "partial-effect", "end-of-turn"), attack: "ranged-spell", higher: H.damage("1d8"), tags: ["damage", "area", "attack", "wall", "save"],
    effect: "Parede de luz de até 18 m por 3 m por 1,5 m (luz plena 36 m, penumbra +36 m) que bloqueia a visão. Ao surgir, resistência de Constituição: 4d8 radiante e cegueira por 1 minuto em falha, metade em sucesso; quem termina o turno nela sofre 4d8. Com ação, um raio contra criatura a até 18 m (ataque à distância com magia, 4d8 radiante) e a parede encurta 3 m; chega a 0 m e a magia termina.",
    mech: [dm("4d8", "radiant", { when: "ao surgir; metade em sucesso", target: "all-in-area" }), dm("4d8", "radiant", { when: "criatura termina o turno na parede", timing: "end-of-turn", target: "all-in-area" }), dm("4d8", "radiant", { when: "raio com ação; ataque que acerta" })],
  },
  "magia-passo-distante": {
    time: T.bonus, range: R.self, comp: C(true, false), dur: D.min(1, true), target: tgt("self", ["conjurador"]), attack: "none", higher: H.none, tags: ["teleport"],
    effect: "Teleporta-se até 18 m para espaço desocupado visível. Em cada turno seguinte, antes de a magia acabar, pode repetir com ação bônus.",
  },
  "magia-passo-trovejante": {
    range: R.point(27), comp: C(true, false), dur: D.inst, target: tgt("point", ["espaço desocupado visível no alcance"]), area: A.sphere(3, "caster"), save: S("con", "half-damage"), attack: "none",
    higher: H.damage("1d10"), tags: ["teleport", "damage", "area", "save"],
    effect: "Você se teleporta e leva objetos e uma criatura disposta a até 1,5 m de você. Ao desaparecer, criaturas a até 3 m do espaço deixado fazem resistência de Constituição: 3d10 trovejante em falha, metade em sucesso. O trovão é ouvido a até 90 m.",
    mech: [dm("3d10", "thunder", { target: "all-in-area" })],
  },
  "magia-pedra-encantada": {
    time: T.bonus, range: R.touch, comp: C(true, true), dur: D.min(1), target: tgt("object", ["de uma a três pedrinhas tocadas"], { count: 3 }), attack: "ranged-spell",
    higher: H.none, tags: ["cantrip", "attack", "damage"],
    effect: "Cada pedrinha pode ser arremessada (18 m) ou disparada por funda: ataque à distância com magia usando seu modificador de conjuração (mesmo que outra criatura ataque), 1d6 + modificador de conjuração de dano contundente. Acertando ou errando, a magia termina na pedra.",
    mech: [dm("1d6", "bludgeoning", { when: "soma o modificador de habilidade de conjuração; ataque que acerta" })],
  },
  "magia-pequeno-servo": {
    time: T.minutes(1), range: R.touch, comp: C(true, true), dur: D.hour(8), target: tgt("object", ["objeto minúsculo não mágico, solto e sem dono"], { count: 1 }), attack: "none",
    higher: H.targets(2), tags: ["summon"],
    effect: "Anima um objeto minúsculo como pequeno servo (CA 15, 10 PV, bloco de estatísticas na página 169), controlado por comando mental com ação bônus a até 36 m. Ao cair a 0 PV volta a ser objeto. Espaço superior: +2 objetos por nível acima do 3º.",
  },
  "magia-picada-congelante": {
    range: R.at(18), comp: C(true, true), dur: D.inst, target: tgt("creature", ["criatura visível"], { count: 1, visible: true }), save: S("con", "no-effect"), attack: "none",
    higher: H.cantrip(CANTRIP_D6), tags: ["cantrip", "damage", "save"],
    effect: "Se falhar na resistência de Constituição, o alvo sofre 1d6 de frio e tem desvantagem no próximo ataque com arma antes do fim do seu próximo turno.",
    mech: [dm("1d6", "cold")],
  },
  "magia-pirotecnia": {
    range: R.point(18), comp: C(true, true), dur: D.inst, target: tgt("point", ["chamas visíveis em cubo de 1,5 m"]), area: A.sphere(3), save: S("con", "no-effect"), attack: "none",
    higher: H.none, tags: ["area", "save", "utility"],
    effect: "Extingue as chamas e cria fogos de artifício (criaturas a até 3 m passam em Constituição ou ficam cegas até o fim do próximo turno) ou fumaça negra num raio de 6 m (escuridão densa por 1 minuto ou até vento forte).",
  },
  "magia-prisao-mental": {
    range: R.at(18), comp: C(false, true), dur: D.min(1, true), target: tgt("creature", ["criatura visível"], { count: 1, visible: true }),
    save: S("int", "partial-effect"), attack: "none", higher: H.none, tags: ["damage", "control", "save"],
    effect: "Resistência de Inteligência (sucesso automático se imune a enfeitiçado): sucesso, 5d10 psíquico e a magia termina; falha, 5d10 psíquico e o alvo fica impedido numa célula ilusória que só ele percebe. Se sair dela, atacar através dela ou estender o corpo, sofre 10d10 psíquico e a magia termina.",
    mech: [dm("5d10", "psychic", { when: "falha ou sucesso na resistência" }), dm("10d10", "psychic", { when: "alvo preso sai da ilusão ou a atravessa; a magia termina" })],
  },
  "magia-protecao-primordial": {
    range: R.self, comp: C(true, true), dur: D.min(1, true), target: tgt("self", ["conjurador"]), attack: "none", higher: H.none, tags: ["buff"],
    effect: "Resistência a dano de ácido, frio, fogo, elétrico e trovejante. Ao sofrer um desses tipos, pode usar a reação para ficar imune a ele, inclusive contra o ataque que o causou; a resistência termina e a imunidade dura até o fim do seu próximo turno, quando a magia acaba.",
  },
  "magia-queimadura-de-aganazzar": {
    range: R.self, comp: C(true, true, { text: "uma escama de dragão vermelho" }), dur: D.inst, target: tgt("self", ["linha a partir de você"]), area: A.line(9, 1.5, "caster"),
    save: S("dex", "half-damage"), attack: "none", higher: H.damage("1d8"), tags: ["damage", "area", "save"],
    effect: "Linha de chamas de 9 m por 1,5 m. Resistência de Destreza: 3d8 de fogo em falha, metade em sucesso.",
    mech: [dm("3d8", "fire", { target: "all-in-area" })],
  },
  "magia-raio-de-caos": {
    range: R.at(36), comp: C(true, true), dur: D.inst, target: tgt("creature", ["criatura no alcance"], { count: 1 }), attack: "ranged-spell", higher: H.damage("1d6"), tags: ["damage", "attack"],
    effect: "Ataque à distância com magia: 2d8 + 1d6 de dano. O tipo vem do número de um dos d8 escolhido (1 ácido, 2 frio, 3 fogo, 4 energia, 5 elétrico, 6 veneno, 7 psíquico, 8 trovejante). Se os dois d8 tiverem o mesmo número, a energia salta para outra criatura a até 9 m, com novo ataque e nova rolagem. Escalonamento: +1d6 por nível acima do 1º.",
    mech: [dm("2d8", "force", { when: "tipo definido por um d8 (1 ácido, 2 frio, 3 fogo, 4 energia, 5 elétrico, 6 veneno, 7 psíquico, 8 trovejante)" }), dm("1d6", "force", { when: "mesmo tipo dos 2d8" })],
  },
  "magia-redemoinho": {
    range: R.point(36), comp: C(true, true, { text: "papel ou folhas no formato de um funil" }), dur: D.hour(1, true), target: tgt("point", ["ponto no solo ou em corpo de água"]), area: A.cylinder(9, 1.5),
    save: S("str", "no-effect"), attack: "none", higher: H.none, tags: ["damage", "area", "control", "save"],
    effect: "Massa de água de 1,5 m de profundidade num raio de 9 m, terreno difícil. Criatura que começa o turno nela faz resistência de Força ou sofre 6d6 contundente e é puxada 3 m para o centro.",
    mech: [dm("6d6", "bludgeoning", { when: "começa o turno na área", timing: "start-of-turn", target: "all-in-area" })],
  },
  "magia-resplendor-enjoativo": {
    range: R.point(36), comp: C(true, true), dur: D.min(10, true), target: tgt("point", ["ponto escolhido no alcance"]), area: A.sphere(9), save: S("con", "no-effect"), attack: "none", higher: H.none,
    tags: ["damage", "area", "debuff", "save"],
    effect: "Luz verde fraca numa esfera de 9 m que contorna cantos. Criatura que entra pela primeira vez no turno ou começa o turno nela faz resistência de Constituição ou sofre 4d10 radiante, um nível de exaustão e emite luz fraca em raio de 1,5 m, sem benefício de invisibilidade. Luz e exaustão somem quando a magia termina.",
    mech: [dm("4d10", "radiant", { when: "entra ou começa o turno na área; falha na resistência", target: "all-in-area" })],
  },
  "magia-selvageria-primitiva": {
    range: R.self, comp: C(false, true), dur: D.inst, target: tgt("creature", ["criatura a até 1,5 m de você"], { count: 1 }), attack: "melee-spell",
    higher: H.cantrip("O dano sobe para 2d10, 3d10 e 4d10 nos níveis de personagem 5, 11 e 17."), tags: ["cantrip", "damage", "attack"],
    effect: "Dentes ou unhas se afiam: ataque corpo a corpo com magia contra criatura a até 1,5 m. Em acerto, 1d10 de ácido; depois do ataque tudo volta ao normal.",
    mech: [dm("1d10", "acid")],
  },
  "magia-soar-os-mortos": {
    range: R.at(18), comp: C(true, true), dur: D.inst, target: tgt("creature", ["criatura visível"], { count: 1, visible: true }), save: S("wis", "no-effect"), attack: "none",
    higher: H.cantrip("O dano sobe para 2d8 (ou 2d12), 3d8 (3d12) e 4d8 (4d12) nos níveis de personagem 5, 11 e 17."), tags: ["cantrip", "damage", "save"],
    effect: "Se falhar na resistência de Sabedoria, o alvo sofre 1d8 necrótico; se já perdeu qualquer PV, sofre 1d12 necrótico em vez disso.",
    mech: [dm("1d8", "necrotic", { when: "alvo com todos os PV" }), dm("1d12", "necrotic", { when: "alvo que já perdeu PV" })],
  },
  "magia-sombra-de-transtorno": {
    range: R.self, comp: C(true, true, { text: "um globo ocular de morto-vivo encoberto por uma gema valendo, no mínimo, 150 po", cp: gp(150) }), dur: D.min(1, true), target: tgt("self", ["conjurador"]),
    attack: "none", higher: H.none, tags: ["buff", "damage"],
    effect: "Sombras o envolvem: você fica fortemente obscurecido, luz fraca a 3 m vira escuridão e luz plena vira luz fraca. Resistência a dano radiante. Quando uma criatura a até 3 m acerta você com um ataque, as sombras a atacam e causam 2d8 necrótico.",
    mech: [dm("2d8", "necrotic", { when: "criatura a até 3 m acerta você com um ataque" })],
  },
  "magia-soneca": {
    range: R.at(9), comp: C(false, true, { text: "uma pitada de areia" }), dur: { kind: "minutes", amount: 10, unit: "minute", endTriggers: [{ kind: "damage-taken" }] },
    target: tgt("creature", ["até três criaturas dispostas e visíveis"], { visible: true }), attack: "none", higher: H.targets(1), tags: ["control"],
    effect: "Até três criaturas dispostas caem inconscientes. Termina no alvo se ele sofrer dano ou alguém o acordar com uma ação. Quem dormir a duração toda ganha os benefícios de um descanso curto e não pode ser afetado de novo até um descanso longo. Espaço superior: +1 criatura por nível acima do 3º.",
  },
  "magia-templo-dos-deuses": {
    time: T.hours(1), range: R.point(36), comp: C(true, true, { text: "um símbolo sagrado valendo, no mínimo, 5 po", cp: gp(5) }), dur: D.hour(24),
    target: tgt("point", ["cubo de espaço desocupado de até 36 m de lado em solo visível"]), area: A.cube(36), save: S("cha", "no-effect"), attack: "none", higher: H.none, tags: ["summon", "utility", "area"],
    effect: "Cria um templo fechado de força mágica opaca, dedicado ao deus do símbolo usado. Tipos de criatura escolhidos (celestiais, elementais, fadas, demônios, mortos-vivos) falham em Carisma e não entram por 24 h; mesmo que entrem, subtraem 1d4 de d20s. Bloqueia sensores de adivinhação e viagem etérea; cura de magias de 1º nível ou superior soma o modificador de Sabedoria. Não pode ser dissipado; conjurar no mesmo local por um ano o torna permanente.",
  },
  "magia-transferencia-de-vida": {
    range: R.at(9), comp: C(true, true), dur: D.inst, target: tgt("creature", ["criatura visível que recebe a cura"], { count: 1, visible: true }), attack: "none",
    higher: H.damage("1d8"), tags: ["healing", "damage"],
    effect: "Você sofre 4d8 de dano necrótico e a criatura escolhida recupera o dobro desse dano em PV. Escalonamento: +1d8 de dano por nível acima do 3º (o texto-fonte OCR cita 'acima do 2º', inconsistente com a magia de 3º nível).",
    mech: [dm("4d8", "necrotic", { when: "sofrido pelo conjurador; o alvo recupera o dobro em PV" })],
  },
  "magia-transformacao-de-tenser": {
    range: R.self, comp: C(true, true, { text: "alguns pelos de um touro" }), dur: D.min(10, true), target: tgt("self", ["conjurador"]), attack: "none", higher: H.none, tags: ["buff", "damage"],
    effect: "Você não pode conjurar magias. Ganha 50 PV temporários, vantagem em ataques com armas simples e marciais, 2d12 de energia extra por acerto com arma, proficiência com todas as armaduras, escudos e armas, proficiência em resistências de Força e Constituição, e dois ataques com a ação de Atacar (se não tiver Ataque Extra). Ao terminar, resistência de Constituição CD 15 ou um nível de exaustão.",
    mech: [dm("2d12", "force", { when: "extra por acerto com ataque de arma" })],
  },
  "magia-transmutar-pedra": {
    range: R.point(36), comp: C(true, true, { text: "barro e água" }), dur: D.inst, target: tgt("point", ["área de pedra ou lama visível que caiba num cubo de 12 m"]), area: A.cube(12),
    save: S("dex", "half-damage"), attack: "none", higher: H.none, tags: ["damage", "area", "control", "save"],
    effect: "Pedra em lama (resistência de Força para não afundar impedido; lama no teto cai e causa 4d8 contundente, resistência de Destreza, metade em sucesso) ou lama em pedra (resistência de Destreza ou fica impedido; escapa com Força CD 20 ou causando 25 de dano à pedra).",
    mech: [dm("4d8", "bludgeoning", { when: "lama lançada do teto; metade em sucesso", target: "all-in-area" })],
  },
  "magia-tremor-de-terra": {
    range: R.self, comp: C(true, true), dur: D.inst, target: tgt("self", ["criaturas diferentes de você a até 3 m"]), area: A.sphere(3, "caster"), save: S("dex", "no-effect"), attack: "none",
    higher: H.damage("1d6"), tags: ["damage", "area", "save"],
    effect: "Tremor num raio de 3 m. Cada criatura, exceto você, faz resistência de Destreza ou sofre 1d6 contundente e cai. Terra ou pedra solta vira terreno difícil até ser limpa.",
    mech: [dm("1d6", "bludgeoning", { target: "all-in-area" })],
  },
  "magia-vendaval": {
    range: R.point(90), comp: C(true, false, { text: "um chumaço de palha" }), dur: D.min(1, true), target: tgt("point", ["ponto no solo especificado"]), area: A.cylinder(3, 9),
    save: S("dex", "half-damage"), attack: "none", higher: H.none, tags: ["damage", "area", "control", "save"],
    effect: "Cilindro de vento de 3 m de raio e 9 m de altura que você move até 9 m com ação. Criatura que entra nele (ou o vendaval a alcança) faz resistência de Destreza: 10d6 contundente em falha, metade em sucesso; Grande ou menor que falha também faz resistência de Força ou fica impedida e é puxada para o alto.",
    mech: [dm("10d6", "bludgeoning", { when: "primeira vez no turno em que entra no vendaval; metade em sucesso", target: "all-in-area" })],
  },
  "magia-vento-protetor": {
    range: R.self, comp: C(true, false), dur: D.min(10, true), target: tgt("self", ["conjurador"]), area: A.sphere(3, "caster"), attack: "none", higher: H.none, tags: ["buff", "control"],
    effect: "Vento forte num raio de 3 m que acompanha você: ensurdece, apaga chamas desprotegidas do tamanho de tochas ou menores, cria terreno difícil para os outros, impõe desvantagem a ataques à distância com arma que entrem ou saiam e dispersa vapor, gás e névoa.",
  },
  "magia-vinculo-com-a-besta": {
    range: R.touch, comp: C(true, true, { text: "um tufo de pelos envolto em um pano" }), dur: D.min(10, true), target: tgt("creature", ["besta amigável ou enfeitiçada por você, com Inteligência 3 ou menos"], { count: 1 }),
    attack: "none", higher: H.none, tags: ["utility", "buff"],
    effect: "Elo telepático com a besta enquanto houver linha de visão entre vocês: ela entende suas mensagens e comunica emoções e conceitos simples. Ela ganha vantagem em ataques contra criaturas visíveis a até 1,5 m de você.",
  },
};

/** Parcelas de dano ainda não promovidas a `SpellDefinition.damage` (motor sem alvos externos). */
export const XANATHAR_SPELL_DAMAGE_PARTS: ReadonlyMap<string, readonly SpellDamagePart[]> = new Map(
  Object.entries(XANATHAR_SPELL_SPECS).flatMap(([id, spec]) => spec.mech ? [[id, spec.mech] as const] : []),
);
