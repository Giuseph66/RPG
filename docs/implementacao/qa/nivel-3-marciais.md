# Auditoria QA — marciais até o nível 3

Data: 2026-12-13  
Escopo: Bárbaro, Guerreiro, Ladino, Monge, Paladino e Patrulheiro; Livro do
Jogador, Caldeirão de Todas as Coisas de Tasha e Apêndice A do Manual dos
Monstros. A leitura estrutural do código começou pelo Codebase Memory; depois
foram conferidos os arquivos locais. Nenhum teste, lint, build ou smoke foi
executado.

## Cobertura nominal conferida

`src/data/classes/classes.ts:197-213` declara as seis classes, nível de
subclasse 3 e a progressão base. `src/data/subclasses/subclasses.ts:13-69`
declara as subclasses do Livro do Jogador. As tabelas de `docs/criacao` estão
alinhadas nominalmente com o Livro
(`docs/criacao/personagem/classes/*/progressao.md`):

| Classe | Níveis 1–3 no Livro | Subclasses base publicadas |
|---|---|---|
| Bárbaro (LdJ pp. 46–50; PDF 45–49) | Fúria/Defesa sem Armadura; Ataque Descuidado/Sentido de Perigo; Caminho Primitivo | Caminho do Furioso; Caminho do Guerreiro Totêmico |
| Guerreiro (pp. 83–88; PDF 82–87) | Estilo de Luta/Retomar o Fôlego; Surto de Ação; Arquétipo Marcial | Campeão; Mestre de Batalha; Cavaleiro Místico |
| Ladino (pp. 89–93; PDF 88–92) | Especialização/Ataque Furtivo/Gíria de Ladrão; Ação Ardilosa; Arquétipo | Ladrão; Assassino; Trapaceiro Arcano |
| Monge (pp. 102–107; PDF 101–106) | Defesa sem Armadura/Artes Marciais; Chi/Movimento sem Armadura; Tradição/Defletir Projéteis | Mão Aberta; Sombra; Quatro Elementos |
| Paladino (pp. 108–114; PDF 107–113) | Sentido Divino/Cura pelas Mãos; Estilo/Conjuração/Destruição Divina; Saúde Divina/Juramento | Devoção; Anciões; Vingança |
| Patrulheiro (pp. 115–121; PDF 114–120) | Inimigo Favorito/Explorador Natural; Estilo/Conjuração; Conclave/Consciência Primitiva | Besta; Caçador; Rastreador Subterrâneo |

As tabelas do Livro corroboram os marcos, por exemplo Bárbaro em
`docs/Livro do Jogador.txt:3969-4002,4206-4238`, Ladino em
`10148-10160`, Paladino em `13256-13277` e Patrulheiro em
`13881-13902,14179-14246,14296-14331`.

## Complementos Tasha até o nível 3

| Classe | Opções nominais da fonte | Estado no código |
|---|---|---|
| Bárbaro | Conhecimento Primitivo (3º); Trilhas da Besta e da Magia Selvagem (3º), Tasha pp. 23–25 (`03-tasha.txt:1141-1177,1257-1264`) | Ausentes; `classes.ts` mantém somente as duas subclasses do LdJ. |
| Guerreiro | Estilos Luta às Cegas, Interceptador, Técnica Superior, Ataque Desarmado e Arremesso de Armas (1º), manobras adicionais para quem tem acesso; Guerreiro Psiônico e Cavaleiro Rúnico (3º), Tasha pp. 56–60 (`03-tasha.txt:3056-3087,3093-3101,3114-3121,3157-3168,3210-3238`) | Ausentes. `FIGHTING_STYLES_BY_CLASS` em `src/data/evolution/options.ts:196-200` contém apenas os seis estilos base. |
| Ladino | Mira Firme (3º); Fantasma e Alma Laminada (3º), Tasha pp. 64–67 (`03-tasha.txt:3457-3482,3502-3526,3549-3568,3621-3625`) | Ausentes. |
| Monge | Arma Dedicada (2º) e Ataque com Ki (3º); Misericórdia e Forma Astral (3º), Tasha pp. 72–75 (`03-tasha.txt:3844-3873,3850-3855,3880-3896,3941-3967`) | Ausentes. |
| Paladino | Magias Adicionais; estilos Guerreiro Abençoado, Luta às Cegas e Interceptador (2º); Explorar o Poder Divino (3º); Juramentos da Glória e da Vigilância (3º), Tasha pp. 76–79 (`03-tasha.txt:4034-4089,4101-4107,4187-4214`) | Ausentes. |
| Patrulheiro/Guardião | Hábil e Inimigo Eleito (1º), magias/estilos/foco (2º), Consciência Primordial e Companheiro Primitivo (3º); Andarilho Feérico e Portador do Enxame (3º), Tasha pp. 51–56 (`03-tasha.txt:2718-2779,2811-2815,2822-2897,2985-2995`) | Publicados no pack opt-in `src/data/classes/tasha-ranger.ts:105-220`; cobertura nominal presente. O OCR correspondente é `03-tasha-ocr.txt` (162 páginas), conforme `manifest.json:391-395`. |

## Conflitos concretos e correções exigidas

### C1 — Conferência de escolhas e recursos no 3

`src/data/classes/features.ts:26–65` usa efeitos narrativos em várias características. Há mecanismos separados para recursos (`classes.ts:103–120`), escolhas (`src/data/evolution/choices.ts:51–102`) e magias. Conferir os resultados abaixo na ficha antes de classificar um efeito assistido como ausente. O mínimo zero dos seletores deixa escolhas incompletas. Ver também [conflitos de magia e progressão](nivel-3.md).

| Classe | Resultado esperado ao concluir o nível 3 |
|---|---|
| Bárbaro | 3 Fúrias, dano adicional +2. Furioso recebe Frenesi. Guerreiro Totêmico escolhe um espírito e recebe os rituais. |
| Guerreiro | Campeão amplia crítico para 19–20. Mestre de Batalha escolhe três manobras e uma ferramenta de artesão, recebe 4d8 de superioridade. Cavaleiro Arcano recebe vínculo, dois truques, três magias e dois espaços de 1º. |
| Ladino | Ataque Furtivo 2d6. Conferir Mãos Rápidas e escalada do Ladrão, kits e Assassinar do Assassino ou Mãos Mágicas e mais dois truques, três magias e dois espaços do Trapaceiro. |
| Monge | 3 pontos de Chi e Defletir Projéteis. Conferir opções de Mão Aberta, Artes Sombrias e Ilusão Menor na Sombra ou Sintonia Elemental e outra disciplina elegível nos Quatro Elementos. |
| Paladino | Cura pelas Mãos 15, imunidade a doenças, duas magias de juramento sempre preparadas fora do limite e duas opções de Canalizar Divindade compartilhando um uso. |
| Patrulheiro | Três magias conhecidas e três espaços de 1º, além de concessões extras. Besta escolhe companheiro, Caçador escolhe uma Presa do Caçador, Rastreador recebe os benefícios de emboscada e Disfarçar-se. Conferir substituições de Tasha sem duplicação. |

### C2 — Tasha está incompleto para cinco das seis classes (expansão opcional)

`src/data/rulepacks/optional-supplements.ts:4-14` publica somente
`TASHA_RANGER_OPTIONAL_PACK`. Não existe pack de Bárbaro, Guerreiro, Ladino,
Monge ou Paladino, apesar das opções nominais listadas acima. A fonte declara
que características são opcionais e não automáticas
(`03-tasha.txt:1148-1156`, `2719-2737`, `3061-3074`, `3461-3473`,
`4038-4047`).

Correção: criar conteúdo opt-in separado por suplemento/classe (sem mutar o
pack base), com replacements, subclasses, escolhas, recursos e referências.
Aceite: cada nome até nível 3 da tabela Tasha é selecionável no nível correto;
desligar o suplemento restaura exatamente o Livro do Jogador.

### C3 — Referências de opções podem apontar para a página errada (médio)

`src/data/classes/features.ts:78-85` dá a toda opção de `OPTION_GROUPS` a
fonte fixa `source(46, 45, group.label)`, inclusive estilos de Guerreiro,
manobras, escolhas de Monge e escolhas do Patrulheiro. Isso contradiz as
referências por classe em `src/data/evolution/choices.ts:5-29` e as páginas do
Livro (por exemplo Guerreiro p. 83, Monge p. 102, Patrulheiro p. 115).

Correção: derivar a referência do dono/grupo e validar printed/PDF page em uma
matriz de fontes. Aceite: nenhuma opção exibe p. 46/45 quando sua fonte é outra;
as referências Tasha usam as páginas 51–56 correspondentes.

### C4 — Companheiro da Besta não demonstra vínculo com o Apêndice A (médio)

`src/data/evolution/options.ts:181-186` oferece nomes soltos
(`giant-weasel`, `boar`, etc.), enquanto o catálogo do Apêndice publica IDs
`appendix-a-*` em `src/data/creatures/catalog.ts:7991-8010`. A fonte do
Apêndice diz que contém blocos de animais e permite representar um animal por
outro similar (`05-manual-dos-monstros-apendice-a.txt:1-5,87-99`). Não há,
nos arquivos auditados, um `creatureRef`/instância que ligue a escolha ao
bloco e ao estado do companheiro.

Correção: mapear cada opção para `appendix-a-*` e materializar um
`CompanionState` separado (ou marcar indisponível), preservando PB, perícias,
PV, iniciativa e morte/ressurreição conforme a regra do Conclave. Aceite: a
escolha abre o bloco correto, mantém origem/página e não concede criatura sem
aprovação/estado explícito.

### C5 — Patrulheiro de Tasha (conferência assistida)

`src/data/classes/tasha-ranger.ts:130-164` publica Andarilho Feérico e
Portador do Enxame, e `:173-190` publica substituições/estilos. Porém vários
efeitos são narrativos; isso não basta para Golpes Aterrorizantes, Enxame
Reunido, Hábil ou Inimigo Eleito em uma ficha jogável. O Companheiro Primitivo usa os blocos próprios de Terra, Mar ou Céu de Tasha. Não exigir bloco do Apêndice A para essa substituição.

Correção: aplicar C1/C4 ao pack opt-in e manter a semântica de substituição de
Tasha (não conceder simultaneamente a característica substituída). Aceite:
Patrulheiro base, Tasha escolhido e Tasha não escolhido produzem estados
distintos e rastreáveis.

## Riscos e limites

- O teste estrutural existente prova IDs e contagens, não fidelidade mecânica:
  `src/data/classes/content.test.ts:58-77` aceita características genéricas.
- `docs/criacao/personagem/classes/*/subclasses.md` contém especificações
  detalhadas e critérios de aceite, mas não substitui a publicação no pack.
- A auditoria cobre até o nível 3; progressões posteriores, multiclasse e
  escalas completas ficam fora desta rodada, exceto quando necessárias para
  identificar a origem de um placeholder.
- Não foram executados testes, lint, typecheck, build ou validação de UI; os
  achados são documentais/estruturais.

## Fora do escopo

Implementar produto, alterar `src/**`, corrigir regras, executar comandos de
validação, revisar classes não marciais, editar o Livro/Tasha/Apêndice ou
resolver decisões do Mestre. A correção deve ser atribuída aos owners de dados
e regras; este arquivo é o handoff QA.

