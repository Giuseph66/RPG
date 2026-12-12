import type { CreatureAction, CreatureStatBlock, CreatureTrait } from "@domain/creatures";
import { asCentimeters, type Centimeters } from "@domain/contracts/primitives";

/**
 * Tradução local (sem serviço externo) das fichas importadas, que vêm em inglês. Cobre o que é padronizado:
 * alinhamento, sentidos, idiomas, condições, medidas, nomes comuns, linhas de ataque e características repetidas.
 * Uma frase só é traduzida quando casa por inteiro; o resto fica no original, nunca pela metade.
 * Nada é gravado: a ficha original não muda.
 */

const ALIGNMENT_WORDS: Readonly<Record<string, string>> = {
  "lawful good": "leal e bom", "neutral good": "neutro e bom", "chaotic good": "caótico e bom",
  "lawful neutral": "leal e neutro", neutral: "neutro", "true neutral": "neutro", "chaotic neutral": "caótico e neutro",
  "lawful evil": "leal e mau", "neutral evil": "neutro e mau", "chaotic evil": "caótico e mau",
  unaligned: "imparcial", "any alignment": "qualquer alinhamento", "any evil alignment": "qualquer alinhamento mau",
  "any good alignment": "qualquer alinhamento bom", "any chaotic alignment": "qualquer alinhamento caótico",
  "any lawful alignment": "qualquer alinhamento leal", "any non-good alignment": "qualquer alinhamento não bom",
  "any non-lawful alignment": "qualquer alinhamento não leal",
};
const ALIGNMENT_LETTERS: Readonly<Record<string, string>> = {
  "L G": "leal e bom", "N G": "neutro e bom", "C G": "caótico e bom", "L N": "leal e neutro", N: "neutro", "C N": "caótico e neutro",
  "L E": "leal e mau", "N E": "neutro e mau", "C E": "caótico e mau", U: "imparcial", A: "qualquer alinhamento",
  L: "leal", C: "caótico", G: "bom", E: "mau",
};

/** `undefined` quando o dado da fonte está corrompido ou ausente. */
export function localizeAlignment(value: string | undefined): string | undefined {
  const text = value?.trim();
  if (!text || /\[object|^none$/i.test(text)) return undefined;
  return ALIGNMENT_WORDS[text.toLowerCase()] ?? ALIGNMENT_LETTERS[text] ?? text;
}

/** O livro usa 1,5 m para cada 5 pés; o importador converteu 30,48 cm por pé. */
function bookCm(cm: Centimeters): Centimeters {
  // O importador arredonda (10 pés = 305 cm): tolera 1 cm. Valores que já seguem o livro (150, 300) não casam.
  const fives = Math.round(Number(cm) / 152.4);
  return Math.abs(Number(cm) - fives * 152.4) <= 1 ? asCentimeters(fives * 150) : cm;
}
function bookMeters(feet: string): string {
  return (Number(feet) * 0.3).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

/** Como o livro escreve depois de "de dano". */
const DAMAGE: Readonly<Record<string, string>> = {
  acid: "ácido", bludgeoning: "de concussão", cold: "de frio", fire: "de fogo", force: "de energia", lightning: "elétrico", necrotic: "necrótico",
  piercing: "perfurante", poison: "de veneno", psychic: "psíquico", radiant: "radiante", slashing: "cortante", thunder: "trovejante",
};
const CONDITIONS: Readonly<Record<string, string>> = {
  blinded: "cego", charmed: "enfeitiçado", deafened: "surdo", exhaustion: "exaustão", exhausted: "exaustão", frightened: "amedrontado",
  grappled: "agarrado", incapacitated: "incapacitado", invisible: "invisível", paralyzed: "paralisado", paralysed: "paralisado",
  petrified: "petrificado", poisoned: "envenenado", prone: "caído", restrained: "impedido", stunned: "atordoado", unconscious: "inconsciente",
};
const SIZES: Readonly<Record<string, string>> = { tiny: "Miúdo", small: "Pequeno", medium: "Médio", large: "Grande", huge: "Enorme", gargantuan: "Imenso" };
const ABILITY: Readonly<Record<string, string>> = { strength: "Força", dexterity: "Destreza", constitution: "Constituição", intelligence: "Inteligência", wisdom: "Sabedoria", charisma: "Carisma" };
const SENSES: Readonly<Record<string, string>> = { darkvision: "visão no escuro", blindsight: "percepção às cegas", truesight: "visão verdadeira", tremorsense: "sentido sísmico" };
const LANGUAGES: Readonly<Record<string, string>> = {
  common: "Comum", draconic: "Dracônico", abyssal: "Abissal", sylvan: "Silvestre", infernal: "Infernal", giant: "Gigante", elvish: "Élfico",
  undercommon: "Subcomum", "deep speech": "Dialeto Subterrâneo", celestial: "Celestial", goblin: "Goblin", dwarvish: "Anão",
  primordial: "Primordial", aquan: "Aquan", terran: "Terran", ignan: "Ignan", auran: "Auran", orc: "Orc", druidic: "Druídico",
  gnomish: "Gnômico", halfling: "Halfling", all: "todos",
};
const LANGUAGE_PHRASES: Readonly<Record<string, string>> = {
  "any one language (usually common)": "um idioma qualquer (geralmente Comum)", "any two languages": "dois idiomas quaisquer",
  "any one language": "um idioma qualquer", "any four languages": "quatro idiomas quaisquer",
  "understands the languages of its creator but can't speak": "compreende os idiomas do criador, mas não fala",
  "the languages it knew in life": "os idiomas que conhecia em vida", "understands common but can't speak": "compreende Comum, mas não fala",
  "common plus one other language": "Comum e mais um idioma", "-": "–",
};

function localizeLanguage(value: string): string {
  const key = value.trim().toLowerCase();
  const phrase = LANGUAGE_PHRASES[key] ?? LANGUAGES[key];
  if (phrase) return phrase;
  const telepathy = /^telepathy (\d+) ft\.?$/.exec(key);
  if (telepathy) return `telepatia ${bookMeters(telepathy[1]!)} m`;
  const understands = /^understands (.+?) but (?:can't|cannot) speak(?: (?:it|them))?$/i.exec(value.trim());
  if (understands) return `compreende ${understands[1]!.split(/,\s*|\s+and\s+/).map(localizeLanguage).join(" e ")}, mas não fala`;
  return value;
}

const NAMES: Readonly<Record<string, string>> = {
  multiattack: "Ataques Múltiplos", bite: "Mordida", claw: "Garra", claws: "Garras", slam: "Pancada", tail: "Cauda", "tail attack": "Ataque com a Cauda",
  dagger: "Adaga", shortsword: "Espada Curta", longsword: "Espada Longa", greatsword: "Espada Grande", scimitar: "Cimitarra", rapier: "Rapieira",
  longbow: "Arco Longo", shortbow: "Arco Curto", "heavy crossbow": "Besta Pesada", "light crossbow": "Besta Leve", "hand crossbow": "Besta de Mão",
  spear: "Lança", javelin: "Azagaia", greataxe: "Machado Grande", battleaxe: "Machado de Batalha", handaxe: "Machadinha", mace: "Maça",
  warhammer: "Martelo de Guerra", maul: "Malho", club: "Porrete", greatclub: "Clava Grande", quarterstaff: "Bordão", sling: "Funda", whip: "Chicote",
  rock: "Rocha", rend: "Dilacerar", gore: "Chifrada", beak: "Bico", tentacle: "Tentáculo", tentacles: "Tentáculos", pseudopod: "Pseudópode",
  hooves: "Cascos", horns: "Chifres", talons: "Garras", sting: "Ferrão", stinger: "Ferrão", fist: "Punho", "unarmed strike": "Ataque Desarmado",
  constrict: "Constrição", swallow: "Engolir", "frightful presence": "Presença Aterradora", spellcasting: "Conjuração", "innate spellcasting": "Conjuração Inata",
  "magic resistance": "Resistência à Magia", "magic weapons": "Armas Mágicas", amphibious: "Anfíbio", "spider climb": "Escalada Aracnídea",
  "sunlight sensitivity": "Sensibilidade à Luz Solar", "pack tactics": "Táticas de Matilha", "keen smell": "Faro Aguçado", "keen hearing": "Audição Aguçada",
  "keen sight": "Visão Aguçada", "keen hearing and smell": "Audição e Faro Aguçados", "keen sight and smell": "Visão e Faro Aguçados",
  "false appearance": "Aparência Falsa", "legendary resistance": "Resistência Lendária", "hold breath": "Prender a Respiração", regeneration: "Regeneração",
  "undead fortitude": "Fortitude de Morto-Vivo", "siege monster": "Monstro de Cerco", "incorporeal movement": "Movimento Incorpóreo", amorphous: "Amorfo",
  flyby: "Sobrevoo", "standing leap": "Salto Parado", "devil's sight": "Visão do Diabo", "immutable form": "Forma Imutável", shapechanger: "Metamorfo",
  "change shape": "Mudar de Forma", "shape-shift": "Mudar de Forma", "nimble escape": "Fuga Ágil", "cunning action": "Ação Astuta", parry: "Aparar",
  "uncanny dodge": "Esquiva Sobrenatural", aggressive: "Agressivo", charge: "Investida", teleport: "Teleporte", leap: "Salto", evasion: "Evasão",
  invisibility: "Invisibilidade", "fey ancestry": "Ancestralidade Feérica", swarm: "Enxame", "water breathing": "Respirar na Água",
  "fire breath": "Sopro de Fogo", "cold breath": "Sopro Gélido", "acid breath": "Sopro Ácido", "lightning breath": "Sopro Elétrico", "poison breath": "Sopro Venenoso",
  "breath weapons": "Armas de Sopro", "multiattack (vampire form only)": "Ataques Múltiplos (forma de vampiro)",
};
const USES: readonly (readonly [RegExp, string])[] = [
  [/\((\d+)\/Day\)/gi, "($1/dia)"], [/\((\d+)\/day each\)/gi, "($1/dia cada)"], [/\(Recharge (\d)\s*[–-]\s*(\d)\)/gi, "(Recarga $1–$2)"],
  [/\(Recharge (\d)\)/gi, "(Recarga $1)"], [/\{@recharge (\d)\}/gi, "(Recarga $1–6)"], [/\{@recharge\}/gi, "(Recarga 6)"],
  [/\(Recharges after a Short or Long Rest\)/gi, "(recarrega após um descanso curto ou longo)"], [/\((\d+)\/Turn\)/gi, "($1/turno)"],
];
function localizeName(value: string): string {
  const match = /^(.*?)(\s*[({].*[)}])?$/.exec(value.trim());
  const base = match?.[1] ?? value;
  let suffix = match?.[2] ?? "";
  for (const [pattern, replacement] of USES) suffix = suffix.replace(pattern, replacement);
  return `${NAMES[base.toLowerCase()] ?? base}${suffix}`;
}

/** "(escape DC 13)", "(escape 13)", "DC 15" e condições no padrão do livro. */
const conditionWord = (value: string) => CONDITIONS[value.toLowerCase()] ?? value.toLowerCase();

function damagePart(text: string): string | undefined {
  const match = /^(\d+)(?: \(([^)]+)\))? (\w+) damage$/i.exec(text.trim());
  const type = match && DAMAGE[match[3]!.toLowerCase()];
  return match && type ? `${match[1]}${match[2] ? ` (${match[2]})` : ""} de dano ${type}` : undefined;
}

/** "8 (1d8 + 4) piercing damage plus 3 (1d6) poison damage", com versátil opcional. */
function damageExpression(text: string): string | undefined {
  const versatile = /^(.+? damage), or (\d+ \([^)]+\) \w+ damage) (?:if used|when used) with two hands(?: to make a melee attack)?((?:,? plus .+)?)$/i.exec(text);
  if (versatile) {
    const one = damageExpression(versatile[1]!), two = damageExpression(versatile[2]! + (versatile[3] ?? "").replace(/^,/, ""));
    return one && two ? `${one}, ou ${two} se usada com as duas mãos` : undefined;
  }
  const parts = text.split(/,? plus /i).map(damagePart);
  return parts.every(Boolean) ? parts.join(" mais ") : undefined;
}

const TARGETS: Readonly<Record<string, string>> = { "one target": "um alvo", "one creature": "uma criatura", "one object": "um objeto" };

/** Cláusulas que costumam vir depois do dano, na mesma frase. */
function hitClause(text: string): string | undefined {
  let match = /^and the target has the (\w+) condition(?: \(escape DC (\d+)\))?$/i.exec(text);
  if (match) return `e o alvo fica ${conditionWord(match[1]!)}${match[2] ? ` (CD ${match[2]} para escapar)` : ""}`;
  match = /^and the target is (\w+) \(escape (?:DC )?(\d+)\)$/i.exec(text);
  if (match) return `e o alvo fica ${conditionWord(match[1]!)} (CD ${match[2]} para escapar)`;
  match = /^and (?:if the target is a creature, )?(?:the target|it) must succeed on an? (?:DC )?(\d+) (\w+) saving throw or be knocked prone$/i.exec(text);
  if (match && ABILITY[match[2]!.toLowerCase()]) return `e o alvo deve passar num teste de resistência de ${ABILITY[match[2]!.toLowerCase()]} CD ${match[1]} ou cair`;
  return undefined;
}

const KIND: Readonly<Record<string, string>> = {
  mw: "Ataque Corpo-a-Corpo com Arma", rw: "Ataque à Distância com Arma", ms: "Ataque Corpo-a-Corpo com Magia", rs: "Ataque à Distância com Magia",
  "mw,rw": "Ataque Corpo-a-Corpo ou à Distância com Arma", "ms,rs": "Ataque Corpo-a-Corpo ou à Distância com Magia",
  "melee weapon attack": "Ataque Corpo-a-Corpo com Arma", "ranged weapon attack": "Ataque à Distância com Arma",
  "melee spell attack": "Ataque Corpo-a-Corpo com Magia", "ranged spell attack": "Ataque à Distância com Magia",
  "melee or ranged weapon attack": "Ataque Corpo-a-Corpo ou à Distância com Arma", "melee or ranged spell attack": "Ataque Corpo-a-Corpo ou à Distância com Magia",
  "melee attack roll": "Ataque Corpo-a-Corpo", "ranged attack roll": "Ataque à Distância", "melee or ranged attack roll": "Ataque Corpo-a-Corpo ou à Distância",
};

function reachAndRange(text: string): string | undefined {
  const parts = text.split(/ or /i).map((part) => {
    let match = /^reach (\d+) ft\.?$/i.exec(part);
    if (match) return `alcance ${bookMeters(match[1]!)} m`;
    match = /^range (\d+)(?:\/(\d+))? ft\.?$/i.exec(part);
    return match ? `distância ${bookMeters(match[1]!)}${match[2] ? `/${bookMeters(match[2])}` : ""} m` : undefined;
  });
  return parts.every(Boolean) ? parts.join(" ou ") : undefined;
}

/** Linha de ataque nos três formatos da fonte: 2014, 2024 e a marcação `mw 5 to hit` que sobrou do importador. */
function attackSentences(text: string): string | undefined {
  const header = /^(?:([A-Za-z ]+? (?:Attack|Attack Roll)): ?\+?(-?\d+)(?: to hit)?|((?:mw|rw|ms|rs)(?:,(?:mw|rw|ms|rs))?) \+?(-?\d+) to hit), ((?:reach|range) \d+(?:\/\d+)? ft\.?(?: or range \d+(?:\/\d+)? ft\.?)?)(?:, (one target|one creature|one object))?\.?(?=\s|$)\s*(?:Hit: )?/i.exec(text);
  if (!header) return undefined;
  const kind = KIND[(header[1] ?? header[3] ?? "").toLowerCase()];
  const reach = reachAndRange(header[5]!);
  if (!kind || !reach) return undefined;
  const bonus = Number(header[2] ?? header[4]);
  const rest = text.slice(header[0].length);
  const sentences = rest.match(/[^.]*(?:\bft\.[^.]*)*\.(?=\s|$)|[^.]+$/g) ?? [];
  const [first = "", ...others] = sentences.map((sentence) => sentence.trim());
  const hit = /^(\d+(?: \([^)]+\))? \w+ damage(?:(?:,? plus \d+(?: \([^)]+\))? \w+ damage)|(?:, or \d+ \([^)]+\) \w+ damage (?:if|when) used with two hands(?: to make a melee attack)?))*)(?:,? (and .+?))?\.?$/i.exec(first);
  const damage = hit ? damageExpression(hit[1]!) : undefined;
  const clause = hit?.[2] ? hitClause(hit[2]) : undefined;
  const hitText = damage && (!hit?.[2] || clause) ? `${damage}${clause ? `, ${clause}` : ""}.` : first;
  // O que vem depois do acerto fala do alvo, não da criatura: os modelos de frase mudariam o sentido.
  const tail = others;
  return [`${kind}: ${bonus >= 0 ? "+" : ""}${bonus} para atingir, ${reach}${header[6] ? `, ${TARGETS[header[6].toLowerCase()]}` : ""}.`, hitText ? `Acerto: ${hitText}` : "", ...tail].filter(Boolean).join(" ");
}

const NUMBERS: Readonly<Record<string, string>> = { one: "um", two: "dois", three: "três", four: "quatro", five: "cinco", six: "seis" };
const attackName = (name: string) => localizeName(name.replace(/\b\w/g, (letter) => letter.toUpperCase()));

/** "O sujeito" em inglês vira "a criatura": evita errar gênero e nomes próprios. */
const SUBJECT = "(?:The |An? )?[\\p{L}\\p{N}' -]+?";
type Template = readonly [RegExp, (match: RegExpExecArray) => string | undefined];
const template = (source: string, build: Template[1]): Template => [new RegExp(`^${source}\\.?$`, "iu"), build];

const TEMPLATES: readonly Template[] = [
  template(`${SUBJECT} can breathe (?:both )?air and water`, () => "A criatura respira ar e água."),
  template(`${SUBJECT} can breathe (?:only )?underwater`, () => "A criatura só respira debaixo d'água."),
  template(`${SUBJECT} can hold its breath for (\\d+) (minute|hour)s?`, (m) => `A criatura pode prender a respiração por ${m[1]} ${m[2]!.toLowerCase() === "hour" ? "hora(s)" : "minuto(s)"}.`),
  template(`${SUBJECT} has advantage on saving throws against spells and other magical effects`, () => "A criatura tem vantagem em testes de resistência contra magias e outros efeitos mágicos."),
  template(`${SUBJECT}(?:'s)? weapon attacks are magical`, () => "Os ataques com arma da criatura são mágicos."),
  template(`${SUBJECT} can climb difficult surfaces, including upside down on ceilings, without needing to make an ability check`, () => "A criatura escala superfícies difíceis, inclusive de cabeça para baixo em tetos, sem precisar fazer teste de atributo."),
  template(`While in sunlight, ${SUBJECT} has disadvantage on attack rolls, as well as on (?:Wisdom \\(Perception\\)|Perception) checks that rely on sight`, () => "Sob a luz do sol, a criatura tem desvantagem em jogadas de ataque e em testes de Sabedoria (Percepção) que dependam da visão."),
  template(`${SUBJECT} has advantage on an attack roll against a creature if at least one of (?:the [\\p{L} '-]+?'s|its|their|his|her) allies is within 5 feet of the creature and the ally (?:isn't|does not have the) incapacitated(?: condition)?`, () => "A criatura tem vantagem numa jogada de ataque se pelo menos um aliado dela estiver a 1,5 m do alvo e não estiver incapacitado."),
  template(`${SUBJECT} has advantage on (?:Wisdom \\(Perception\\)|Perception) checks that rely on (smell|hearing|sight|hearing or smell|sight or smell)`, (m) => `A criatura tem vantagem em testes de Sabedoria (Percepção) que dependam ${({ smell: "do olfato", hearing: "da audição", sight: "da visão", "hearing or smell": "da audição ou do olfato", "sight or smell": "da visão ou do olfato" } as Record<string, string>)[m[1]!.toLowerCase()]}.`),
  template(`While ${SUBJECT} remains motionless(?: and isn't flying)?, it is indistinguishable from (.+)`, () => undefined),
  template(`If ${SUBJECT} fails a saving throw, (?:it|he|she|they) can choose to succeed instead`, () => "Se falhar num teste de resistência, a criatura pode escolher passar."),
  template(`${SUBJECT} deals double damage to objects and structures`, () => "A criatura causa o dobro de dano a objetos e estruturas."),
  template(`${SUBJECT} can't shape-shift`, () => "A criatura não pode mudar de forma."),
  template(`${SUBJECT} is immune to any (?:spell or )?effect that would alter its form`, () => "A criatura é imune a qualquer efeito que alteraria sua forma."),
  template(`${SUBJECT} can move through other creatures and objects as if they were difficult terrain`, () => "A criatura atravessa outras criaturas e objetos como se fossem terreno difícil."),
  template(`(?:It|${SUBJECT}) takes (\\d+) \\(([^)]+)\\) force damage if it ends its turn inside an object`, (m) => `Sofre ${m[1]} (${m[2]}) de dano de força se terminar o turno dentro de um objeto.`),
  template(`${SUBJECT} doesn't provoke (?:an )?opportunity attacks? when it flies out of an enemy's reach`, () => "A criatura não provoca ataques de oportunidade ao voar para fora do alcance de um inimigo."),
  template(`Magical darkness doesn't impede ${SUBJECT}(?:'s)? darkvision`, () => "A escuridão mágica não atrapalha a visão no escuro da criatura."),
  template(`${SUBJECT} regains (\\d+) hit points at the start of (?:each of )?its turns? if it has at least 1 hit points?`, (m) => `A criatura recupera ${m[1]} pontos de vida no início de cada turno, se tiver pelo menos 1 ponto de vida.`),
  template(`${SUBJECT} makes (one|two|three|four|five|six) attacks`, (m) => `A criatura faz ${NUMBERS[m[1]!.toLowerCase()]} ataques.`),
  template(`${SUBJECT} makes (one|two|three|four|five|six) ([\\p{L} ]+?) attacks?`, (m) => `A criatura faz ${NUMBERS[m[1]!.toLowerCase()]} ${m[1]!.toLowerCase() === "one" ? "ataque" : "ataques"} de ${attackName(m[2]!)}.`),
  template(`${SUBJECT} makes (?:two|three|four|five) attacks: (one|two|three) with its (\\w+) and (one|two|three) with its (\\w+)`, (m) => `A criatura faz ataques: ${NUMBERS[m[1]!.toLowerCase()]} de ${attackName(m[2]!)} e ${NUMBERS[m[3]!.toLowerCase()]} de ${attackName(m[4]!)}.`),
];

function localizeSentence(sentence: string): string | undefined {
  for (const [pattern, build] of TEMPLATES) {
    const match = pattern.exec(sentence.trim());
    if (match) return build(match);
  }
  return undefined;
}

export function localizeText(text: string): string {
  const attack = attackSentences(text);
  if (attack) return attack;
  const whole = localizeSentence(text);
  if (whole) return whole;
  // Tudo ou nada: num texto longo, uma frase solta costuma falar de outro sujeito (o alvo), e traduzi-la
  // com o modelo da criatura mudaria o sentido.
  const sentences = text.match(/[^.]*(?:\bft\.[^.]*)*\.(?=\s|$)|[^.]+$/g);
  if (!sentences || sentences.length < 2) return text;
  const translated = sentences.map((sentence) => localizeSentence(sentence.trim()));
  return translated.every(Boolean) ? translated.join(" ") : text;
}

const localizeTrait = <T extends CreatureTrait>(item: T): T => ({ ...item, name: localizeName(item.name), description: localizeText(item.description) });
function localizeAction(item: CreatureAction): CreatureAction {
  return {
    ...localizeTrait(item),
    ...(item.reachCm === undefined ? {} : { reachCm: bookCm(item.reachCm) }),
    ...(item.rangeCm === undefined ? {} : { rangeCm: bookCm(item.rangeCm) }),
  };
}

export function localizeCreature(creature: CreatureStatBlock): CreatureStatBlock {
  const { alignment, speeds, ...rest } = creature;
  const translatedAlignment = localizeAlignment(alignment);
  return {
    ...rest,
    ...(translatedAlignment ? { alignment: translatedAlignment } : {}),
    speeds: {
      ...speeds,
      ...(speeds.walkCm === undefined ? {} : { walkCm: bookCm(speeds.walkCm) }),
      ...(speeds.climbCm === undefined ? {} : { climbCm: bookCm(speeds.climbCm) }),
      ...(speeds.swimCm === undefined ? {} : { swimCm: bookCm(speeds.swimCm) }),
      ...(speeds.flyCm === undefined ? {} : { flyCm: bookCm(speeds.flyCm) }),
      ...(speeds.burrowCm === undefined ? {} : { burrowCm: bookCm(speeds.burrowCm) }),
    },
    ...(creature.senses ? { senses: creature.senses.map((sense) => ({ ...sense, kind: SENSES[sense.kind.toLowerCase()] ?? sense.kind, ...(sense.rangeCm === undefined ? {} : { rangeCm: bookCm(sense.rangeCm) }),
      ...(sense.description === undefined ? {} : { description: /blind beyond/i.test(sense.description) ? "cego além desse raio" : /^[\s.]*(?:none)?$/i.test(sense.description) ? undefined : sense.description }) })) } : {}),
    // Algumas fontes juntam vários idiomas num texto só ("Deep Speech, telepathy 120 ft.").
    ...(creature.languages ? { languages: creature.languages.flatMap((language) => (LANGUAGE_PHRASES[language.trim().toLowerCase()] || /understands/i.test(language) ? [language] : language.split(/\s*[,;]\s*/))).map(localizeLanguage) } : {}),
    ...(creature.conditionImmunities ? { conditionImmunities: creature.conditionImmunities.map(conditionWord) } : {}),
    ...(creature.tags ? { tags: creature.tags.map((tag) => SIZES[tag.toLowerCase()] ?? tag) } : {}),
    ...(creature.traits ? { traits: creature.traits.map(localizeTrait) } : {}),
    ...(creature.actions ? { actions: creature.actions.map(localizeAction) } : {}),
    ...(creature.bonusActions ? { bonusActions: creature.bonusActions.map(localizeAction) } : {}),
    ...(creature.reactions ? { reactions: creature.reactions.map(localizeAction) } : {}),
    ...(creature.legendaryActions ? { legendaryActions: { ...creature.legendaryActions, actions: creature.legendaryActions.actions.map(localizeTrait) } } : {}),
  };
}
