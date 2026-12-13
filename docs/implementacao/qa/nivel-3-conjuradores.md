# Auditoria documental — conjuradores até o nível 3

**Escopo:** Bardo, Bruxo, Clérigo, Druida, Feiticeiro, Mago e Artífice; Livro
do Jogador e `docs/fontes/complementos-2026-11/03-tasha.txt`; classes,
subclasses e opções de classe disponíveis até o nível 3. Auditoria estática,
sem alteração de produto e sem execução de testes/build.

## Resultado

O conflito mais direto é a oferta de truques do Tomo sem a dádiva correspondente. As seis classes do Livro têm progressão publicada. A ausência de Artífice e das opções adicionais destes conjuradores impede cobertura integral de Tasha. Essa ampliação é opcional e separada dos problemas de fichas atuais.

## Cobertura nominal cruzada

| Classe | PHB (até 3) | Tasha (até 3) | Evidência no código | Situação |
|---|---|---|---|---|
| **Bardo** | Classe 1–3; Colégio do Conhecimento e Colégio da Bravura (subclasse no 3º). LdJ pp. 51–55 (PDF 50–54). | Magias adicionais (1º), Inspiração Mágica (2º); Colégio da Criação e Colégio da Eloquência (3º). Tasha pp. 26–29. | `src/data/classes/classes.ts:199-202`; `src/data/subclasses/subclasses.ts:30-31`. | PHB nominal; Tasha ausente. |
| **Bruxo** | Classe 1–3; A Arquifada, O Corruptor e O Grande Antigo (subclasses no 1º). LdJ pp. 56–62 (PDF 55–61). | Magias adicionais (1º), Pacto do Talismã (3º), invocações **Mente Mística**, **Implemento do Mestre da Corrente** (Pacto da Corrente) e **Repreensão do Talismã** (Pacto do Talismã); O Insondável e O Gênio (1º). Tasha pp. 30–35. | `src/data/classes/classes.ts:203`; `src/data/subclasses/subclasses.ts:32-34`. | PHB nominal; Tasha ausente. |
| **Clérigo** | Classe 1–3; Conhecimento, Vida, Luz, Natureza, Tempestade, Enganação e Guerra (domínio no 1º). LdJ pp. 63–70 (PDF 62–69). | Magias adicionais (1º), Explorar o Poder Divino (2º); Ordem, Paz e Crepúsculo (1º). Tasha pp. 36–40. | `src/data/classes/classes.ts:204`; `src/data/subclasses/subclasses.ts:35-41`. | PHB nominal; Tasha ausente. |
| **Druida** | Classe 1–3; Círculo da Terra e Círculo da Lua (2º). LdJ pp. 71–76 (PDF 70–75). | Magias adicionais (1º), Companheiro Animal (2º); Círculo dos Esporos, das Estrelas e do Fogo Selvagem (2º). Tasha pp. 41–45. | `src/data/classes/classes.ts:205`; `src/data/subclasses/subclasses.ts:42-43`. | PHB nominal; Tasha ausente; Forma Selvagem tem pendência própria. |
| **Feiticeiro** | Classe 1–3; Linhagem Dracônica e Magia Selvagem (1º). LdJ pp. 77–82 (PDF 76–81). | Magias adicionais (1º), novas opções de Metamagia (3º); Mente Aberrante e Alma Cronometrada (1º). Tasha pp. 46–50 (índice p. 46). | `src/data/classes/classes.ts:206`; `src/data/subclasses/subclasses.ts:44-45`. | PHB nominal; Tasha ausente. |
| **Mago** | Classe 1–3; oito escolas: Abjuração, Conjuração, Adivinhação, Encantamento, Evocação, Ilusão, Necromancia e Transmutação (2º). LdJ pp. 94–101 (PDF 93–100). | Magias adicionais (1º), Formulação de Truques (3º); Lâmina Cantante e Ordem dos Escribas (2º). Tasha pp. 68–71 (índice p. 68). | `src/data/classes/classes.ts:209`; `src/data/subclasses/subclasses.ts:52-59`. | PHB nominal; Tasha ausente. |
| **Artífice** | Não consta no Livro do Jogador fornecido. | Classe completa (conjuração, infusões e progressão) e especializações Alquimista, Armeiro, Atirador e Ferreiro de Batalha (3º). Tasha pp. 8–22. | Não há `artificer` em `src/data/classes/classes.ts` nem especializações em `src/data/subclasses/subclasses.ts`; busca no grafo `RPG` não encontrou classe/símbolo. | Ausente; bloqueador independente. |

As páginas do PHB acima também estão refletidas nos adaptadores de magia em
`docs/criacao/magia/classes/*.md`. O índice de Tasha fixa as páginas de início
e os limites pela seção seguinte: Artífice pp. 8–22, Bardo pp. 26–29, Bruxo
pp. 30–35, Clérigo pp. 36–40, Druida pp. 41–45, Feiticeiro pp. 46–50 e Mago
pp. 68–71. A extração confirma as aberturas em `03-tasha.txt:315`, `1333`,
`1563`, `1847`, `2143`, `2453` e `3661`, respectivamente.

## Nível 3 real: slots, escolhas e concessões

Para uma classe única, o código converge para estes valores em nível 3:

| Classe | Slots | Truques | Magias conhecidas / grimório / preparadas | Fonte de código |
|---|---|---:|---|---|
| Bardo | 4×1º, 2×2º | 2 | 6 conhecidas | `src/domain/character/evolution/spell-tables.ts:41,53,79` |
| Bruxo | 2×2º (Pacto) | 2 | 4 conhecidas; 2 invocações | `spell-tables.ts:42,54,62,81`; `classes.ts:131-137` |
| Clérigo | 4×1º, 2×2º | 3 | preparadas = mod. de Sabedoria + 3 (mín. 1) | `spell-tables.ts:44,82,123` |
| Druida | 4×1º, 2×2º | 2 | preparadas = mod. de Sabedoria + 3 (mín. 1) | `spell-tables.ts:45,83,123` |
| Feiticeiro | 4×1º, 2×2º | 4 | 4 conhecidas; 3 pontos de feitiçaria | `spell-tables.ts:43,55,80`; `classes.ts:109-112` |
| Mago | 4×1º, 2×2º | 3 | grimório 10 sem cópias extras; preparadas = mod. de Inteligência + 3 (mín. 1) | `spell-tables.ts:46,84,116,123` |
| Artífice | Tasha: 3×1º | 2 | lista preparada por mod. de INT + metade do nível (arred. para baixo); 4 infusões conhecidas, 2 itens infundidos | Tasha p. 8, tabela p. 8; ausência de perfil em `spell-tables.ts:78-87` e `classes.ts:197-215` |

O perfil de Bruxo tem corretamente slots separados de Pacto e os níveis 1–3
da tabela são 1×1º, 2×1º, 2×2º (`spell-tables.ts:26-33`); a tabela duplicada
em `classes.ts:131-137` produz o mesmo resultado. `syncSlots` preserva o
gasto e associa todos os pools ao caster (`spell-state.ts:368-399`), mas não
resolve a ausência do Artífice.

### Pacto do Tomo e magias automáticas

- **Pacto do Tomo é oferecido corretamente** sem filtro de patrono em
  `src/data/evolution/options.ts:79-84`, e a escolha única de Dádiva do Pacto
  é gerada no 3º nível em `src/data/evolution/choices.ts:68-70`.
- **Conflito real:** a fonte do PHB dá três truques de qualquer lista somente
  ao Pacto do Tomo, mas `generatedChoices` cria
  `warlock.tome-cantrips.3` para todo Bruxo de 3º nível, sem verificar se a
  Dádiva escolhida é Tomo (`src/domain/character/evolution/choices.ts:45-50`).
  O parser e a restrição aceitam qualquer truque em
  `src/domain/character/evolution/spell-rules.ts:7,82-84`, e a validação não
  exige a dádiva. O aceite deve manter a escolha disponível apenas após Tomo,
  exigir três truques e não consumir os dois truques normais de Bruxo.
- Pacto da Corrente concede `convocar-familiar` automaticamente quando a
  dádiva está registrada (`spell-state.ts:115-126`); esse caminho não deve ser
  confundido com a futura opção de Tasha Pacto do Talismã.
- As concessões automáticas atualmente cobertas são `maos-magicas` do
  Trapaceiro Arcano, `luz` do Domínio da Luz e `ilusao-menor` da Escola de
  Ilusão (`spell-state.ts:115-126`). O Domínio da Natureza e o Círculo da
  Terra usam escolhas explícitas de truque em `spell-rules.ts:23-51`; os
  domínios/círculos Tasha ainda não têm qualquer desses caminhos.

### Concessões de magia do PHB que o nível 3 deve refletir

| Origem | Concessão até nível 3 | Implementação observada |
|---|---|---|
| Domínios do Clérigo (LdJ pp. 63–70) | Os sete domínios têm duas magias sempre preparadas no 1º e outras duas no 3º; não contam no limite. | `src/data/subclasses/granted-spells.ts:6-13` + `spell-state.ts:421-444` aplicam `alwaysPrepared`. |
| Círculo da Terra (LdJ p. 73) | Com o terreno escolhido, concede duas magias do terreno no 3º, sempre preparadas. | `src/domain/character/evolution/terrain-spells.ts:5-14` + `spell-state.ts:401-419`. |
| Patronos do Bruxo (LdJ pp. 58–60) | As listas expandidas do patrono entram na lista de Bruxo; não são conhecidas automaticamente. | `src/data/subclasses/subclasses.ts:9-24` e `spell-rules.ts:73-76` preservam a escolha posterior. |
| Luz / Escola de Ilusão (LdJ pp. 67 e 97) | `luz` e `ilusao-menor` são truques concedidos sem consumir a escolha normal. | `spell-state.ts:115-126`; o Domínio da Natureza e a Terra usam escolhas próprias. |

Esse quadro separa concessão automática de magia conhecida/preparada. As
opções de Tasha permanecem **não contratadas** no estado atual: não se deve
inferir que qualquer uma dessas concessões PHB habilite automaticamente
Magias Adicionais, novos domínios/círculos/origens ou a nova opção de Pacto.

## Conflitos concretos e correção requerida

1. **Tasha não está integrado para os conjuradores (alto).**
   `src/data/rulepacks/optional-supplements.ts:3-15` registra apenas packs de
   fada, Guardião/Patrulheiro de Tasha e humano variante. Não há pack para
   qualquer classe desta auditoria. Criar packs opcionais separados (não
   ativação automática) com as magias adicionais, opções de classe e subclasses
   listadas na matriz; cada grant deve manter `sourceRefs` para as páginas de
   Tasha e nível de elegibilidade.

2. **Artífice ausente (crítico).** `classes.ts:197-213` enumera as classes
   PHB e termina em Patrulheiro; `classes.ts:215` expõe somente esse catálogo.
   A ausência impede criação, progressão, conjuração, infusões e escolha de
   especialização. Adicionar a classe e suas quatro especializações de 3º
   nível, com contratos de dados compatíveis com `ClassDefinition`/
   `SubclassDefinition`, antes de declarar cobertura.

3. **Efeitos assistidos a conferir.**
   `src/data/classes/features.ts:22-25,27-65` informa que o catálogo mantém
   referências e que a regra detalhada fica em documentação; salvo exceções
   pontuais, cada característica recebe apenas `narrative` genérico e status
   `assisted`. Portanto os documentos de classe descrevem regras mais
   completas que o Rules Engine efetivamente modela. A correção deve ligar
   cada característica até o nível 3 a efeitos/decisões verificáveis ou
   declarar explicitamente o estado assistido/bloqueado por característica.

4. **Nomes/grants de subclasse (risco de apresentação).**
   `subclasses.ts:30-45` cria grants por convenção, mas
   `feature-names.ts:121-191` não nomeia todos os marcos de 3º nível (por
   exemplo, `college-of-lore-feature-level-3`); nesses casos a UI pode exibir
   o ID técnico. Completar nomes, escolhas e efeitos dos marcos PHB até o 3º
   nível e validar que `selectionLevel` não concede subclasse antes do nível
   correto.

5. **Pacto do Tomo oferece seus três truques sem pré-requisito (alto).** O
   grupo PHB oferece Tomo a todos os Bruxos (`src/data/evolution/options.ts:79-84`)
   e a dádiva é escolhida no 3º nível (`src/data/evolution/choices.ts:68-70`),
   mas `warlock.tome-cantrips.3` é gerado para qualquer Bruxo, não só para quem
   escolheu Tomo (`src/domain/character/evolution/choices.ts:45-50`). A
   correção é condicionar a seleção de **três** truques ao Tomo, sem reduzir os
   dois truques normais de Bruxo, com validação de duplicatas e fonte PHB p. 60.

6. **Quantidades de Artífice não têm representação (crítico).** A tabela de
   Tasha (p. 8) exige no 3º nível 2 truques, 3 espaços de 1º, quatro infusões
   conhecidas, dois itens infundidos, Especialização e A Ferramenta Certa para
   o Trabalho. Nada disso pode ser produzido pelo perfil atual. As infusões
   elegíveis até o 3º são Afiador Mental, Arma Aprimorada, Arma Bumerangue,
   Armadura da Força Mágica, Defesa Aprimorada, Disparo Recorrente, Foco
   Arcano Aprimorado, Servo Homúnculo e Replicar Item Mágico (Tasha, seção Infusões, inclusive TXT 1090–1096); o aceite deve
   preservar pré-requisitos de nível das demais.

## Critérios de aceite

- A matriz de sete classes e todas as subclasses nominais acima aparece no
  catálogo, com IDs estáveis, `classId`, `selectionLevel`, grants até nível 3 e
  referências de fonte/página.
- A seleção opcional de Tasha permite ativar/desativar, sem substituir
  silenciosamente o PHB, e cobre cada opção de classe de nível 1–3 listada.
- Artífice pode ser criado e evoluído até 3; no nível 3 oferece exatamente
  Alquimista, Armeiro, Atirador e Ferreiro de Batalha, com 2 truques, 3
  espaços de 1º, 4 infusões conhecidas e 2 itens infundidos, conforme a fonte.
- Bruxo de 3º nível oferece Pacto da Corrente, Lâmina e Tomo; Tomo exige três
  truques de qualquer lista e Corrente concede `convocar-familiar` uma única
  vez, sem contar nos truques conhecidos.
- Bardo, Bruxo, Clérigo, Druida, Feiticeiro e Mago têm seus marcos de nível
  1–3 resolvidos por regras/decisões registradas, sem depender de texto
  narrativo genérico para efeitos mecânicos.
- Cada risco/pendência que permanecer assistido ou bloqueado está identificado
  por feature e não é apresentado como implementação completa.

## Riscos e fora do escopo

**Riscos:** listas de magias adicionais de Tasha podem depender de fontes
complementares não carregadas; algumas características (Forma Selvagem,
invocações e efeitos narrativos) já possuem pendências em
`docs/criacao/decisoes/PENDENCIAS.md`; traduções e IDs precisam permanecer
independentes.

**Fora do escopo:** níveis acima de 3, subclasses de outras fontes, alteração
de código de produto, execução de testes/lint/build e validação de UI em
runtime.
