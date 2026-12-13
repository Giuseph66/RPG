# QA documental — raças, origens e talentos até o nível 3

Estado: auditoria estática, sem alteração de produto, testes ou build. Escopo: Livro do Jogador fornecido, `03-tasha*.txt`, `04-fada.txt`, documentação de criação e catálogo TypeScript atual.

## Cobertura nominal

- Livro do Jogador: 9 raças (`dwarf`, `elf`, `halfling`, `human`, `dragonborn`, `gnome`, `half-elf`, `half-orc`, `tiefling`) e 9 sub-raças (`hill-dwarf`, `mountain-dwarf`, `high-elf`, `wood-elf`, `dark-elf`, `lightfoot`, `stout`, `forest-gnome`, `rock-gnome`), em `src/data/races/races.ts:97-125`. A documentação confirma as páginas impressas 17–43 em `docs/criacao/personagem/racas/README.md`.
- Variante humana (`variant-human`) existe somente como pack opcional em `src/data/rulepacks/optional-supplements.ts:7-13`; a fonte é LdJ p.31/PDF p.30.
- Antecedentes: 13 (`acolyte`, `guild-artisan`, `entertainer`, `charlatan`, `criminal`, `hermit`, `outlander`, `folk-hero`, `sailor`, `noble`, `urchin`, `sage`, `soldier`) e 5 variantes nomeadas (`guild-merchant`, `gladiator`, `spy`, `pirate`, `knight`), em `src/data/backgrounds/backgrounds.ts:45-58`; fonte LdJ pp.129–143, inventariada em `docs/criacao/personagem/antecedentes/README.md`.
- Talentos PHB: 42, em `src/data/feats/feats.ts:36-47`, fonte LdJ pp.167–172 e inventário em `docs/criacao/personagem/talentos/catalogo.md`.
- Fada está presente como pack opcional (`src/data/races/fairy.ts:73-105`) e a fonte local descreve tipo feérico, tamanho Pequeno, 9 m, Magia das Fadas desde níveis 1/3/5 e Voo condicionado a armadura média/pesada (`docs/fontes/complementos-2026-11/04-fada.txt:31-54`, impresso p.14 no catálogo).
- Tasha: a regra de Customização da Origem (pp.6–8, inclusive linhagem customizada) e os 15 talentos novos das pp.79–83 não aparecem no catálogo/pack atual. O pack opcional atual contém apenas Fada, opções de Guardião e Humano variante (`src/data/rulepacks/optional-supplements.ts:3-13`).

## Achados e critérios de aceite

R3-02 trata dos desbloqueios do 3. R3-01 e R3-03 a R3-06 são lacunas ou riscos herdados da criação nos caminhos indicados. R3-07 é ampliação opcional. Efeitos assistidos podem ter resolução manual fora do cálculo derivado.

### R3-01 — Proficiências raciais não chegam ao cálculo derivado

**Evidência:** `collectRules` processa aumentos/traços da raça e sub-raça (`src/domain/rules/core/modifiers.ts:292-337`), mas só adiciona `classDefinition.initialProficiencies`/multiclasse a `proficiencyRefs` (`:347-362`). Esse vetor é a entrada de equipamento/armadura em `src/domain/rules/derived/derive-character.ts:653-660`. As proficiências fixas da raça são usadas apenas no resumo de criação (`src/domain/character/creation/summary.ts:138-147`).

**Impacto:** machados/martelos do anão (LdJ p.20), Percepção do elfo (p.23), Intimidação do meio-orc (p.41) e proficiências equivalentes não são efetivas no motor, embora apareçam na prévia. O mesmo vale para armaduras do anão da montanha e ferramentas do gnomo das rochas: estão como anotações `customTraitModifier` (`src/data/races/races.ts:117,124`).

**Correção/aceite:** coletar proficiências fixas e escolhidas de raça/sub-raça como refs tipadas antes de derivar ataques/equipamento, com origem preservada. Aceitar: anão usa arma racial sem falso não-proficiente; elfo tem Percepção proficiente; meio-orc tem Intimidação; montanha usa armadura leve/média; gnomo rochoso usa ferramentas de funileiro.

### R3-02 — Uso racial de drow e tiefling precisa de controle próprio

O desbloqueio existe. Em `src/domain/character/evolution/`, `racial-spells.ts:15–18` define as magias e `spell-state.ts:130–147,465–466` usa nível total para concedê-las. Também cobre Ilusão Menor do gnomo da floresta e o truque escolhido pelo alto elfo.

**Lacuna na sincronização** — a fonte básica guarda magias conhecidas, sem registrar ali uso gratuito por descanso longo ou círculo especial. Conferir drow com Fogo das Fadas e tiefling com Repreensão Infernal **de 2º círculo**, ambos com CAR, inclusive em classe sem espaços (LdJ TXT 2191–2197 e 3682–3689). Garantir um uso racial, sem consumir espaço de classe, impedir repetição até descanso longo e não liberar Escuridão antes do 5. Não inferir falha da interface apenas a partir da sincronização.

**Fada** — `src/data/races/fairy.ts:20–46` e `spell-state.ts:159–199,350–358` seguem caminho próprio. Sem conflito direto identificado. No 3 total, manter Arte Druídica e INT/SAB/CAR escolhida, conceder Fogo das Fadas uma vez por descanso longo e permitir usos adicionais com espaços adequados. Aumentar/Reduzir só no 5. Preservar voo igual ao deslocamento a pé, suspenso com armadura média ou pesada. Conferir Fada Portadora do Enxame com Fogo das Fadas de duas origens, mantendo atributo e gasto de cada uma.

### R3-03 — Ancestralidade dracônica é escolha sem efeito

**Evidência:** há dez itens em `DRAGONBORN_ANCESTRIES` e uma escolha seletora (`src/data/races/races.ts:60-80`), mas os IDs `dragonborn.ancestry.*` não são definições de raça no catálogo. `validateChoice` não valida `any-entity-of-type/race` nem `filterTag` (`src/domain/character/creation/validate.ts:23-74`), e `collectRules` não lê a escolha para gerar resistência, área ou dano. A própria raça só mantém descrição/anotação (`src/data/races/races.ts:102`).

**Impacto:** qualquer ref local pode passar como escolha e nenhuma das dez ancestralidades produz resistência ou Arma de Sopro (LdJ p.34). A interação até nível 3 (CD 8 + CON + PB, 2d6, um uso por descanso curto/longo) é somente texto.

**Correção/aceite:** publicar ancestralidades como opções tipadas ou resolver a seleção em um efeito racial executável. Aceitar cada uma das dez opções com dano/defesa/forma corretos, CD no nível 3, metade em sucesso e bloqueio do segundo uso até descanso.

### R3-04 — Traços contextuais/ativos são descartados pelo Rules Engine

**Evidência:** após coletar modificadores, o motor ignora todo alvo `custom` (`src/domain/rules/core/modifiers.ts:435-450`). É exatamente o alvo produzido por `contextualAdvantageModifier`, `contextualResistanceModifier` e `customTraitModifier` (`src/data/races/common.ts:59-86`).

**Impacto:** não há efeito derivado para Resiliência Anã/Robusta, Ancestral Feérico, Bravura, Esperteza Gnômica, Conhecimento de Pedras, Sensibilidade à Luz Solar, Sortudo/Agilidade Halfling, Resistência Implacável/Ataques Selvagens do meio-orc ou Arma de Sopro. Ações como Lucky e Relentless Endurance também não possuem recurso/ação executável; a lista nominal de traits não equivale a cobertura mecânica.

**Correção/aceite:** substituir anotações por operadores/predicados executáveis ou por resoluções explícitas de ação/contexto, sem aplicar vantagem fora da condição da fonte. Aceitar casos documentados nas fichas de raça: veneno, medo, magia, crítico, queda a 0 PV, luz solar e rerrolagem de 1 natural.

### R3-05 — Variante de antecedente é perdida na confirmação

**Evidência:** o draft recebe `backgroundVariantId` em `src/domain/character/creation/creation.ts:60-64` e o valida (`src/domain/character/creation/validate.ts:147-150`), porém `materializeCharacter` persiste somente `backgroundRef` (`src/domain/character/creation/materialize.ts:88-97`). O contrato de personagem não guarda a variante; `collectRules` também só lê o antecedente base (`src/domain/rules/core/modifiers.ts:339-345`).

**Impacto:** Mercador, Gladiador, Espião, Pirata e Cavaleiro aparecem na criação, mas a ficha materializada volta à característica/equipamento do antecedente pai. Escolhas de ferramentas/idiomas do antecedente são validadas (`validate.ts:152-165`), mas não entram no conjunto de proficiências derivado.

**Correção/aceite:** persistir `variantRef`/ID e resolver substituições de proficiência, equipamento e característica antes de derivar. Aceitar que cada uma das cinco variantes sobreviva a confirmar/importar e altere somente o que a fonte substitui; escolhas de ferramenta/idioma chegam à ficha e ao motor.

### R3-06 — Catálogo de 42 talentos é majoritariamente nominal e tem seletores incorretos

**Evidência:** `src/data/feats/feats.ts:23-33` só publica modificador fixo para Alerta (+5 iniciativa); os demais benefícios são texto ausente do contrato/`grants`. `collectRules` aplica apenas `feat.grants` (`src/domain/rules/core/modifiers.ts:373-384`). Além disso, `spell-list` aceita qualquer magia, `skill-or-tool` aceita somente `any-tool-proficiency` e `element` procura uma entidade `condition` (`feats.ts:32`), divergindo das escolhas do PHB.

**Impacto:** até nível 3, Humano variante com Lucky, Tough, War Caster, Magic Initiate etc. não recebe seus efeitos; Weapon Master/Skilled não podem selecionar a combinação correta; Adepto Elemental não restringe tipos de dano nem aplica ignorar resistência/tratar 1 como 2. Pré-requisitos existem, mas aquisição/efeito/limite de atributo e suspensão ainda não formam cobertura integral (LdJ pp.167–172; regra geral pp.163–164).

**Correção/aceite:** modelar efeitos/recursos/reações por talento, listas e atributos de conjuração, repetição e pré-requisitos; não conceder ASI e talento juntos. Aceitar o conjunto de exemplos de `docs/criacao/personagem/talentos/README.md`, incluindo repetição permitida de Lucky, rejeição do segundo Resiliente, cálculo de Robusto pelo nível total e seleção do Humano variante.

### R3-07 — Tasha não está integrado ao escopo de origem/talentos

**Evidência:** Tasha permite redistribuir aumentos raciais sem repetir atributo, substituir idiomas/proficiências e usar Linhagem Customizada com tamanho, 9 m, +2 livre e talento desde o 1º nível (`docs/fontes/complementos-2026-11/03-tasha.txt:186-244,247-274`, pp.6–8). Não existe pack/choice correspondente; o único `variant-human` atual é a variante do PHB (`src/data/rulepacks/optional-supplements.ts:7-13`). Os 15 talentos Tasha — Adepto Metamágico, Adepto Místico, Chef, Envenenador, Esmagador, Especializado em Perícia, Iniciado Artífice, Iniciado em Combate, Lacerador, Perfurador, Pistoleiro, Telecinético, Telepático, Tocado pelas Fadas e Tocado pelas Sombras — estão nas pp.79–83 (`03-tasha.txt:4247-4404`) e não nos 42 IDs de `src/data/feats/feats.ts:36-47`.

**Correção/aceite:** criar pack opcional explicitamente versionado para Customização da Origem/Linhagem e catálogo de 15 talentos, com fontes e seletores. Aceitar personagem de nível 1–3 usando a regra sem alterar a raça base, com troca válida de idioma/proficiência/atributo, talento elegível desde o nível 1 e recursos de descanso dos talentos.

## Riscos e fora do escopo

- Risco alto: a prévia de criação pode parecer correta enquanto `deriveCharacter`/equipamento não aplica concessões raciais, sub-raciais ou de antecedente.
- Risco alto: traits `custom` dependem de implementação posterior; não devem ser tratados como cobertura mecânica só por terem `sourceRefs`.
- A Fada foi auditada como pack opcional e tem estrutura de fonte de conjuração/voo mais completa; ainda precisa dos aceites de integração acima para garantir paridade com as demais raças.
- Duergar, svirfneblin e draconianos permanecem fora do catálogo jogável por falta de bloco mecânico na fonte usada (`src/data/races/races.ts:131-139` e `docs/criacao/personagem/racas/README.md`).
- Não auditei subclasses/classe, itens, monstros, narrativa de características sociais nem conteúdo Tasha fora de origem/talentos; não executei testes, lint, build ou comandos de servidor.

