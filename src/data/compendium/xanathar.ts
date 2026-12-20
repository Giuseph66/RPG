import { asRulesetId } from "@domain/contracts/ids";
import { PHB_PTBR_LOCAL_2017_MANIFEST } from "@data/rulepacks/manifest";
import type { CompendiumCatalogItem, StaticCompendiumCategory } from "@application/compendium/types";

const RULESET = { id: PHB_PTBR_LOCAL_2017_MANIFEST.id, version: PHB_PTBR_LOCAL_2017_MANIFEST.version } as const;
const SOURCE_ID = asRulesetId("xanathar-guide-to-everything");
const REVIEW_TAGS = ["xanathar", "revisao-assistida"] as const;

type Section = readonly [id: string, name: string, summary: string, printed: number, lastPrinted: number, group: string];

function entry([id, name, summary, printed, lastPrinted, group]: Section): CompendiumCatalogItem {
  const sourceRefs = [printed, ...(lastPrinted === printed ? [] : [lastPrinted])].map((page, index) => ({
    sourceId: SOURCE_ID,
    chapter: "Capítulo 2 — Ferramentas do Mestre",
    printedPage: page,
    pdfPage: page - 1,
    ...(index === 0 ? { section: name } : {}),
  }));
  const definition = {
    kind: "book-rule" as const,
    id,
    name,
    tags: [...REVIEW_TAGS, "ferramentas-do-mestre", group],
    sourceRefs,
    sourceHeading: name,
    text: summary,
  };
  return { kind: "static", category: "dm-tools" as StaticCompendiumCategory, ruleset: RULESET, summary, definition };
}

/** Compact, source-linked index for the DM chapter; OCR text remains in docs/xanathar for review. */
export const XANATHAR_COMPENDIUM_ITEMS: readonly CompendiumCatalogItem[] = ([
  ["xan-simultaneous-effects", "Efeitos simultâneos", "Quando vários efeitos ocorrem ao mesmo tempo, quem controla a criatura afetada escolhe a ordem de resolução.", 77, 77, "rules"],
  ["xan-falling", "Queda", "Regras opcionais expandem a queda: taxa por turno em grandes alturas e redução de dano para criaturas voadoras, conforme a situação.", 77, 77, "rules"],
  ["xan-sleep", "Dormindo", "Regras complementares cobrem despertar, percepção durante o sono, armadura e privação de descanso.", 77, 78, "rules"],
  ["xan-adamantine-weapons", "Armas de adamante", "O capítulo descreve efeitos de armas e munições de adamante contra objetos, além de custo adicional.", 78, 78, "rules"],
  ["xan-knots", "Amarrando nós", "Regra opcional usa o resultado de um teste de Inteligência (Prestidigitação) como CD para escapar ou desatar.", 78, 78, "rules"],
  ["xan-sleep-deprivation", "Prosseguindo sem descanso longo", "Regra opcional associa períodos sem descanso longo a testes de Constituição e exaustão.", 78, 78, "rules"],
  ["xan-tools-and-skills", "Ferramentas e perícias", "Orientação para combinar proficiência em ferramentas e perícias, com exemplos de usos e benefícios adicionais decididos pelo Mestre.", 78, 85, "tools"],
  ["xan-encounter-building", "Construção de encontros", "Referência para escolher e ajustar encontros por dificuldade, composição do grupo e nível; inclui orientações de ritmo e cenário.", 88, 92, "encounters"],
  ["xan-random-encounters", "Encontros aleatórios", "Tabelas de encontros por ambiente e faixa de nível. Os resultados podem ser criaturas, sinais, achados ou situações; personalize antes de usar.", 92, 112, "encounters"],
  ["xan-simple-traps", "Armadilhas simples", "Referência de projeto e resolução para armadilhas simples, incluindo elementos, detecção, efeito e formas de desarmar ou evitar.", 113, 118, "traps"],
  ["xan-complex-traps", "Armadilhas complexas", "Armadilhas complexas usam vários elementos e rodadas de iniciativa; consulte a fonte para sequência, ameaças e resolução.", 118, 123, "traps"],
  ["xan-magic-item-distribution", "Distribuição de itens mágicos", "Tabelas orientam a distribuição de tesouros e itens mágicos por raridade e nível de jogo.", 135, 136, "magic-items"],
  ["xan-adversary", "Adversário", "Referência para desenvolver e conduzir um rival que se opõe aos personagens ao longo da campanha.", 123, 125, "downtime"],
  ["xan-downtime-overview", "Atividades de tempo de inatividade", "Visão geral de resolução, dias de trabalho, custos e complicações entre aventuras.", 125, 126, "downtime"],
  ["xan-buying-magic-items", "Compra de itens mágicos", "Atividade de downtime para procurar e negociar itens mágicos, com custos e complicações definidos pela fonte.", 126, 127, "downtime"],
  ["xan-carousing", "Festejando", "Atividade de downtime com custo e resultados sociais; a fonte apresenta tabelas de consequências e complicações.", 127, 128, "downtime"],
  ["xan-crafting-items", "Criando um item", "Atividade de criação de itens com requisitos de tempo, custo e materiais descritos no capítulo.", 128, 130, "downtime"],
  ["xan-crime", "Crime", "Atividade de downtime para planejar e executar crimes, com resultados e complicações.", 130, 131, "downtime"],
  ["xan-gambling", "Jogos de azar", "Atividade de downtime com apostas, resolução e complicações.", 131, 132, "downtime"],
  ["xan-pit-fighting", "Arena de combate", "Atividade de downtime que resolve participação em lutas e suas consequências.", 131, 131, "downtime"],
  ["xan-relaxation", "Relaxando", "Atividade de downtime para aliviar exaustão e condições, conforme as regras da fonte.", 131, 131, "downtime"],
  ["xan-religious-service", "Serviço religioso", "Atividade de downtime de serviço religioso com possíveis benefícios e complicações.", 131, 132, "downtime"],
  ["xan-research", "Pesquisa", "Atividade de downtime para buscar informação, com custo, teste e complicações.", 132, 133, "downtime"],
  ["xan-spell-scroll", "Escrevendo um pergaminho mágico", "Atividade para escrever um pergaminho mágico, com condições e custos indicados pela fonte.", 133, 133, "downtime"],
  ["xan-selling-magic-items", "Venda de itens mágicos", "Atividade de downtime para encontrar comprador e negociar um item mágico.", 133, 134, "downtime"],
  ["xan-training", "Treinamento", "Atividade de downtime para adquirir treinamento, com duração e custo especificados pela fonte.", 134, 134, "downtime"],
  ["xan-work", "Trabalho", "Atividade de downtime para ganhar dinheiro trabalhando, com resolução e complicações.", 134, 134, "downtime"],
  ["xan-name-tables", "Tabelas de nomes", "55 tabelas de nomes associadas a culturas e povos. Cada tabela usa d100; os registros importados aguardam revisão de OCR e duas faixas estão ausentes no conjunto de origem.", 175, 192, "names"],
  ["xan-shared-campaigns", "Campanhas compartilhadas", "Orientação para organizar campanhas episódicas com vários Mestres, incluindo conduta, personagens, recompensas e duração.", 172, 174, "campaigns"],
] as const).map(entry);
