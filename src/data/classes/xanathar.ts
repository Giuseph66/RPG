import { asEntityId, asRulesetId, type DefinitionRef } from "@domain/contracts/ids";
import type { FeatureDefinition } from "@domain/contracts/definitions/feature";
import type { SubclassDefinition } from "@domain/contracts/definitions/class";
import type { ResourceDefinition } from "@domain/contracts/definitions/resource";
import type { ChoiceDefinition } from "@domain/contracts/primitives";
import { PHB_PTBR_LOCAL_2017_ID } from "@data/rulepacks/manifest";
import { EXTRACTED_PHB_SPELLS } from "@data/spells/spells-book-catalog";
import sourceSubclasses from "../../../docs/xanathar/subclasses.json";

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

const descriptions: Readonly<Record<string, string>> = {
  "Bálsamo da corte de verão": "Pool de d6 igual ao nível de druida. Ação bônus: gaste até metade do nível em dados para curar uma criatura visível a 36 m; ela recebe PV temporários por dado. Recupera no descanso longo.",
  "Lareira de sombra e luar": "Ao iniciar descanso curto ou longo, cria esfera invisível de 9 m de raio; cobertura total a bloqueia. Dentro, aliados ganham +5 em Furtividade e Percepção; a luz não atravessa. Duração e demais detalhes assistidos pelo texto da fonte.",
  "Caminhos ocultos": "Ação bônus: teleporte até 18 m para espaço desocupado visível ou teleporte uma criatura voluntária visível até 9 m. Usos iguais ao modificador de Sabedoria (mínimo 1), recuperados em descanso longo.",
  "Caminhante dos sonhos": "Após descanso curto, conjure uma vez sonho, vidência ou círculo de teleporte sem espaço/material; círculo retorna ao último local de descanso longo neste plano. Recarrega em descanso longo.",
  "Voz da natureza": "Aprende Silvestre e pode falar com feras; interpretação e alcance seguem a regra da fonte.",
  "Espírito totêmico": "Ação bônus: invoque aura espiritual de 9 m num ponto visível a 18 m; escolha urso, falcão ou unicórnio. Move-se com ação bônus; benefícios aliados variam pelo totem. Duração/concentração assistidas.",
  "Invocador poderoso": "Feras e feéricos invocados/criados por suas magias recebem +2 PV por dado de vida e ataques contam como mágicos.",
  "Espírito guardião": "Quando uma fera ou feérico termina o turno na aura do espírito totêmico, recupera PV iguais a metade do nível de druida.",
  "Chamado de fidelidade": "Quando chega a 0 PV ou fica incapacitado contra sua vontade, conjura imediatamente conjurar animais como magia de 9º círculo: quatro feras à escolha de ND 2 ou menor surgem a até 6 m. Sem comando, protegem e atacam inimigos. Dura 1 hora, sem concentração; uma vez por descanso longo.",
  "Magia do perseguidor obscuro": "Magias de conclave sempre conhecidas: disfarçar-se (3º), truque de corda (5º), medo (9º), invisibilidade maior (13º), despistar (17º). Não contam no limite de magias conhecidas.",
  "Emboscador terrível": "No primeiro turno de cada combate: deslocamento +3 m e um ataque adicional com +1d8 de dano se acertar. Também recebe bônus de iniciativa pela Sabedoria e fica mais ameaçador na primeira rodada.",
  "Visão umbral": "Visão no escuro 18 m (ou +9 m se já a tiver); invisível a criaturas que dependem de visão no escuro para enxergar você na escuridão.",
  "Mente de ferro": "Ganha proficiência em testes de resistência de Sabedoria; pode escolher Carisma ou Inteligência se já for proficiente em Sabedoria.",
  "Agitação perseguidora": "Uma vez por turno, ao errar ataque de arma, pode fazer outro ataque de arma como parte da mesma ação.",
  "Evasiva sombria": "Quando uma criatura faz ataque contra você e não tem vantagem, reação pode impor desvantagem; se errar, você pode mover-se até metade do deslocamento sem provocar ataques de oportunidade.",
  "Magia do andarilho do horizonte": "Magias de conclave sempre conhecidas: proteção contra o bem e mal (3º), passo nebuloso (5º), aceleração (9º), banimento (13º), círculo de teleporte (17º). Não contam no limite de magias conhecidas.",
  "Detectar portais": "Ação: detecta distância/direção do portal planar mais próximo a até 300 m; usos iguais à Sabedoria (mínimo 1), recuperados em descanso longo.",
  "Guerreiro planar": "Ação bônus: escolhe criatura visível a até 9 m. Na próxima vez que acertá-la com ataque de arma neste turno, todo o dano desse ataque vira força e recebe +1d8 força (2d8 no nível 11).",
  "Passo etéreo": "Ação bônus para conjurar passo etéreo sem espaço de magia; recupera após descanso curto ou longo.",
  "Ataque distante": "Ao realizar ação Atacar, pode teleportar-se até 3 m antes de cada ataque; se acertar duas criaturas diferentes, um terceiro ataque contra uma terceira criatura fica disponível.",
  "Defesa espectral": "Reação ao sofrer dano: resistência a todo o dano desse ataque até o fim do turno; usos por descanso longo conforme nível de patrulheiro.",
  "Magia do exterminador de monstros": "Magias de conclave sempre conhecidas: proteção contra o bem e mal (3º), zona da verdade (5º), círculo mágico (9º), banimento (13º), imobilizar monstro (17º). Não contam no limite de magias conhecidas.",
  "Sentido do caçador": "Ação para descobrir imunidades, resistências e vulnerabilidades de uma criatura visível a até 18 m; usos por descanso longo conforme Sabedoria.",
  "Exterminador de presas": "Ação bônus: escolhe criatura visível a até 18 m. Até terminar descanso curto ou longo, a primeira vez em cada turno que a acerta com ataque de arma causa +1d6 da arma. Termina se marcar outra criatura; sem concentração.",
  "Defesa supernatural": "Adiciona 1d6 a testes de resistência impostos pela presa marcada e a testes de habilidade para escapar dela.",
  "Nêmeses do conjurador": "Reação ao ver criatura a até 18 m conjurando magia ou teleportando: teste de Sabedoria contra sua CD de magia; falha desperdiça magia/teleporte. Recupera após descanso curto ou longo.",
  "Contra-ataque do exterminador": "Quando a presa marcada força você a fazer teste de resistência, reação para fazer um ataque de arma contra ela imediatamente após o teste e antes de aplicar seus efeitos.",
  "Técnica bêbada": "Ao usar Rajada de Golpes, ganha os benefícios de Desengajar e +3 m de deslocamento até o fim do turno.",
  "Balanço bêbado": "Levanta-se de caído gastando apenas 1,5 m. Reação e 1 ponto de ki redirecionam contra outra criatura à sua escolha a até 1,5 m um ataque corpo a corpo que errou você.",
  "Sorte do bêbado": "Quando tem desvantagem em teste de habilidade, ataque ou resistência, gasta 2 pontos de ki para cancelar a desvantagem.",
  "Frenesi do bêbado": "Ao usar Rajada de Golpes, pode fazer até três ataques adicionais (cinco no total), desde que cada ataque da rajada atinja uma criatura diferente no turno.",
  "Caminho do Kensei": "Escolha uma arma corpo a corpo e uma à distância como armas Kensei; armas simples/marciais sem pesada ou especial. Recebe proficiência. Se atacar desarmado na ação Atacar segurando Kensei corpo a corpo, +2 CA até seu próximo turno. A escolha de armas é assistida.",
  "Uno com a lâmina": "Armas Kensei contam como mágicas; ao acertar com uma, pode gastar 1 ki uma vez por turno para dano adicional igual ao dado de Artes Marciais.",
  "Aguçar a lâmina": "Ação bônus: gasta até 3 ki para dar bônus equivalente em ataque e dano a arma Kensei tocada por 1 minuto.",
  "Precisão infalível": "Uma vez por turno, quando erra ataque com arma de monge, pode realizar outro ataque.",
  "Raio solar radiante": "Ataque à distância de magia (DES) a 9 m, dano radiante igual ao dado de Artes Marciais; substitui ataque desarmado/arma de monge.",
  "Golpe do arco abrasador": "Após ação Atacar, gaste 2 ki para conjurar mãos flamejantes como ação bônus; ki adicional aumenta círculo, limitado a metade do nível de monge.",
  "Explosão calcinante": "Ação: cria orbe e explode em esfera de 8 m a até 45 m; CON evita 2d6 radiante. Até 3 ki extras aumentam dano em 2d6 cada.",
  "Escudo solar": "Aura luminosa e defesa contra criaturas que se aproximam; resposta radiante ao ser atingido, conforme os valores assistidos da fonte.",
  "Iluminação curativa": "Tem pool de d6 igual ao nível de bruxo. Ação bônus: gasta dados até metade do nível de bruxo para curar criatura visível a até 18 m em total rolado. Recupera todos no descanso longo.",
  "Maldição da lâmina maldita": "Ação bônus marca criatura visível a até 9 m por 1 minuto: bônus de proficiência no dano contra ela, crítico em 19–20 e cura PV ao morrer. Usos iguais ao bônus de proficiência por descanso curto ou longo.",
  "Sentinela na porta da morte": "Reação quando criatura visível a até 9 m acerta ataque contra você ou aliado: transforma o acerto em erro. Usos iguais ao modificador de Sabedoria (mínimo 1), descanso longo.",
  "Espírito do Falcão": "Reação quando criatura faz ataque contra alvo na aura do espírito totêmico: concede vantagem no ataque. Você e aliados na aura também têm vantagem em Percepção.",
  "Espírito do Unicórnio": "Ao usar espaço de magia para curar, você e aliados à sua escolha na aura recuperam PV iguais ao nível da magia; além disso, criaturas que usam a aura para curar recebem vantagem em testes para detectar criaturas nela.",
};

const raw = sourceSubclasses as readonly {
  id: string; nome: string; classe: string; nivel_escolha: number;
  fonte: { paginas_livro: number[]; paginas_pdf: number[] };
  caracteristicas: readonly { nivel: number; nome: string; fonte: { paginas_livro: number[]; paginas_pdf: number[] } }[];
}[];

const featureId = (subclassId: string, level: number, index: number) => `${subclassId}.xanathar.feature-level-${level}-${index + 1}`;
const choices: Readonly<Record<string, readonly ChoiceDefinition[]>> = {
  "way-of-the-kensei": [{ id: "xanathar.kensei-weapons", kind: "other", count: { min: 2, max: 2 }, optionSet: { kind: "selector", selector: { kind: "any-entity-of-type", entityType: "equipment" } }, prerequisites: [], unique: true, sourceRefs: [src(51, 50, "Caminho do Kensei")] }],
  "the-celestial": [{ id: "xanathar.celestial-cantrips", kind: "cantrip", count: { min: 2, max: 2 }, optionSet: { kind: "selector", selector: { kind: "any-entity-of-type", entityType: "spell", filterTag: "cantrip" } }, prerequisites: [], unique: true, sourceRefs: [src(17, 16, "Truques Adicionais")] }],
};

const subclassSpellNames: Readonly<Record<string, readonly (readonly [number, readonly string[]])[]>> = {
  "the-celestial": [[1, ["Curar Ferimentos", "Raio Guiador"]], [3, ["Esfera Flamejante", "Restauração Menor"]], [5, ["Luz do Dia", "Revivificar"]], [7, ["Guardião da Fé", "Muralha de Fogo"]], [9, ["Coluna de Chamas", "Restauração Maior"]]],
  "the-hexblade": [[1, ["Escudo Arcano", "Destruição Colérica"]], [3, ["Nublar", "Destruição Lancinante"]], [5, ["Piscar", "Arma Elemental"]], [7, ["Assassino Fantasmagórico", "Destruição Estonteante"]], [9, ["Destruição Banidora", "Cone de Frio"]]],
  "forge-domain": [[1, ["Identificação", "Destruição Trovejante"]], [3, ["Esquentar Metal", "Arma Mágica"]], [5, ["Arma Elemental", "Proteção contra Energia"]], [7, ["Fabricar", "Muralha de Fogo"]], [9, ["Animar Objetos", "Criação"]]],
  "grave-domain": [[1, ["Perdição", "Vitalidade Falsa"]], [3, ["Repouso Tranquilo", "Raio do Enfraquecimento"]], [5, ["Revivificar", "Toque Vampírico"]], [7, ["Praga", "Proteção contra a Morte"]], [9, ["Cúpula Antivida", "Ressurreição"]]],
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
    const choice = feature.nome === "Caminho do Kensei" || feature.nome === "Truques adicionais" ? choices[subclassId] ?? [] : [];
    const resourceId = ({
      "Bálsamo da corte de verão": "circle-of-dreams.balm-dice",
      "Iluminação curativa": "the-celestial.healing-light-dice",
      "Maldição da lâmina maldita": "the-hexblade.curse-use",
      "Sentinela na porta da morte": "grave-domain.sentinel-use",
      "Detectar portais": "horizon-walker.detect-portals-use",
      "Passo Etéreo": "horizon-walker.ethereal-step-use",
      "Sentido do caçador": "monster-slayer.hunters-sense-use",
    } as const)[feature.nome as "Bálsamo da corte de verão"];
    const resourceEffect = resourceId ? [{ kind: "grants-resource" as const, resourceRef: ref(resourceId) }] : [];
    return {
      id: asEntityId(featureId(subclassId, feature.nivel, index)), name: feature.nome,
      tags: ["xanathar", "subclass-feature", entry.id], sourceRefs: [featureSource],
      activation: { kind: "passive" }, eligibility: [{ kind: "min-class-level", classRef: ref(classId), level: feature.nivel }],
      effects: [
        ...resourceEffect,
        ...(choice.length ? choice.map((selection) => ({ kind: "grants-choice" as const, choice: selection })) : []),
        { kind: "narrative", description: descriptions[feature.nome] ?? `Característica de ${entry.nome}: consulte a seção “${feature.nome}” nas páginas indicadas. Efeito mantido como assistido, sem automação não sustentada pela fonte.` },
      ],
      resourceCosts: resourceId ? [{ resourceRef: ref(resourceId), amount: 1 }] : [], choices: [...choice], automationStatus: "assisted", pendingDecisionIds: [],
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
  resource("the-celestial.healing-light-dice", "Dados de Iluminação Curativa", "warlock", "dice", Array.from({ length: 20 }, (_, i) => i + 1), 17),
  resourceByCapacity("the-hexblade.curse-use", "Maldição da Lâmina Maldita", "warlock", "uses", { kind: "fixed", amount: 1 }, 19, [{ kind: "short-rest" }, { kind: "long-rest" }]),
  resourceByCapacity("grave-domain.sentinel-use", "Sentinela na Porta da Morte", "cleric", "uses", { kind: "ability-modifier", ability: "wis", minimum: 1 }, 24),
  resourceByCapacity("horizon-walker.detect-portals-use", "Detectar Portais", "ranger", "uses", { kind: "fixed", amount: 1 }, 59, [{ kind: "short-rest" }, { kind: "long-rest" }]),
  resourceByCapacity("horizon-walker.ethereal-step-use", "Passo Etéreo", "ranger", "uses", { kind: "fixed", amount: 1 }, 59, [{ kind: "short-rest" }, { kind: "long-rest" }]),
  resourceByCapacity("monster-slayer.hunters-sense-use", "Sentido do Caçador", "ranger", "uses", { kind: "ability-modifier", ability: "wis", minimum: 1 }, 60),
];
