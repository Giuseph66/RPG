# Decisões de coordenação

ADRs arquiteturais vivem em [decisoes](../decisoes/README.md); lacunas de fonte em [PENDENCIAS](../decisoes/PENDENCIAS.md). Este documento governa mudança, não cria segunda fonte arquitetural.

## Baseline

| Decisão | Contrato | Consequência |
| --- | --- | --- |
| Software em implementação | Fundação e primeiras ondas existem no workspace; o registro canônico é TASKS. | Preservar o trabalho não commitado e avançar somente pelo DAG, ownership e aceite. |
| Stack planejada | React + TypeScript + Vite; React Router. | Dependências somente na fase autorizada. |
| Estado local | External store por agregado + useSyncExternalStore; Context para injeção/UI pequena. | Sem Zustand obrigatório, sem mega-store, formulários locais. |
| Local-first | Ports e IndexedDB; localStorage só preferências pequenas. | UI independente de adapter/backend futuro. |
| Regras e dados | Engine pura; catálogo imutável; ID estável/sourceRef/versionamento. | Não derivar regras em componentes nem alterar definição por personagem. |
| Fonte | Pack `phb-ptbr-local-2017`, sem substituição por 2024/suplementos. | Divergências do arquivo fornecido viram pendências por capacidade. |
| Navegação | Quatro destinos + Dados global. | Nenhum quinto destino Dados ou duplicação Regras/Compêndio. |
| Contratos primeiro | DATA-001 em 09/10/11/dados-schemas como baseline. | Consumers importam; alterações revisadas antes da implementação dependente. |
| Ordem real | DAG de tasks, não números dos passos. | DATA-003 cedo; DATA-006 hardening do passo 14. |
| Coordenação | Usuário fala só com coordenador `gpt-5.6-sol`/`high`; coordenador só orquestra. | Produto sempre delegado; coordenador altera somente metadados de coordenação/integração. |
| Lanes Codex | Máximo 3 subagentes simultâneos, profundidade 1; somente Luna ou Terra. | Sol/Astra proibidos como subagentes; coordenador escolhe modelo/esforço por risco e complexidade. |
| Descoberta estrutural | Codebase Memory primeiro. | Grafo para arquitetura/símbolos/chamadas; texto só para literais/configuração ou fallback. |
| Lane Claude | Claude MCP é prioritário para codificação: `claude-sonnet`: Sonnet/medium para simples/médio; `claude-opus`: Opus/xhigh para muito complexo/crítico. | Luna/Terra só em fallback por crédito/limite ausente ou incapacidade técnica, com motivo/evidência no handoff; fallback de modelo permanece na mesma lane; somente essas famílias Claude. |
| Transição de coordenação (2026-09-11 13:40) | Limite do coordenador Codex `gpt-5.6-sol` expirou após CORE-001 `DONE`; usuário autorizou Claude Code como coordenador temporário: Claude Opus 5 / `high` orquestra, subagentes Claude Sonnet 5 via Agent tool (máx. 3 simultâneos, profundidade 1). | Mesmo DAG, ownership, handoff e QA; lanes Codex/MCP inativas nesta janela. Reservas DATA-001/UI-001 de `13:19` expiradas sem diff foram re-reservadas. Ao retorno do coordenador Codex, reavaliar com o usuário; registro de status continua exclusivo do coordenador ativo. |
| Seleção Claude | Cópia estável `mcp-agents` 0.30.0 seleciona lanes por ambiente e é tentada primeiro para codificação. | Comprovar identidade/modelo efetivo antes do uso; sem prova, lane Claude não inicia; registrar fallback Codex quando aplicável. |
| Retomada após interrupção (2026-09-11 16:55) | Codebase Memory reindexou 410 arquivos/3.093 nós/5.517 relações; Claude Code está indisponível; o usuário restringiu novas delegações a Luna. | Preservar todo diff; encerrar reservas Claude órfãs; reabrir produtores com regressões antes dos consumidores; usar somente Luna até nova orientação. |
| Handoff UI-002 → CORE-001 (2026-09-11 17:45) | UI-002 entregou router e shell, mas `bootstrap.tsx` pertence a CORE-001. | Um worker Luna do owner CORE-001 integra somente provider/adapters/router no bootstrap; UI-002 fica em REVIEW até testes de rota renderizada e verificação visual. |
| Handoff DICE-002 → UI-002 → CORE-001 (2026-09-11 18:03) | O overlay pertence a DICE-002, o host/header a UI-002 e a composição de serviços a CORE-001. | Três handoffs mínimos: UI-002 recebe controller/host; CORE-001 cria controller com serviços/RNG/clock/IDs; teste visual prova o botão global sem duplicar RNG. |
| Limite da lane Luna (2026-09-11 18:17) | O worker de SPELL-001 atingiu limite antes de escrever arquivos; inspeção confirmou ausência de diff em `src/data/spells/**`. | Reserva encerrada e tarefa devolvida a TODO. A entrega navegável/dados continua válida; não substituir por outro modelo enquanto o override do usuário exigir Luna. |
| Cobertura inicial de magias (2026-09-11 18:39) | `SPELL-001` registrou seis magias/truques com fonte e metadados estruturados. A fonte disponível não sustenta com segurança a transcrição completa nesta onda. | Publicar cobertura marcada como `partial`; consumidores devem exibir somente registros disponíveis e nunca inferir os faltantes. Reabrir DATA-002 apenas para indexar esse catálogo no rule pack. |

## Alteração de contrato

Abrir decisão com problema verificável, alternativas, opção recomendada, compatibilidade, owners afetados, critério de aceite e rollback. DATA-001 decide assinatura com coordenador; mudanças que alteram produto/fonte não são inferidas por agente. Versionar contrato/fixtures e notificar consumidores pelo registro. Aprovação de uma assinatura não significa software implementado. Uma pendência de fonte pode impedir um único talento/classe/efeito sem bloquear compêndio genérico ou dados avulsos.

## Arbitragem

Conflito de ownership: matriz vence até transferência explícita. Conflito livro/ficha: fonte mecânica prevalece e diferença fica documentada. Conflito entre docs: 00-START-HERE aponta o canônico, ADR registra resolução e links afetados são corrigidos. Decisão que ampliar escopo/dependências deve atualizar TASKS, DAG e passos na mesma revisão. Não usar comunicação privada como contrato permanente.

## Escolha de lane

Coordenador pondera impacto reversível, complexidade, criticidade de regra, quantidade de paths, dependências e necessidade de investigação. Para codificação, tenta primeiro `claude-sonnet` em Sonnet/medium ou `claude-opus` em Opus/xhigh. Luna/Terra só atendem fallback por crédito/limite ausente ou incapacidade técnica, com justificativa e evidência. Escolha, esforço, identidade efetiva e justificativa mínima entram na reserva e no handoff. Nenhuma lane ultrapassa o DAG, limite de três subagentes Codex, profundidade 1 ou ownership.
# Decisões autorizadas — SUP 11/11/2026

- Usuário forneceu cinco novas fontes e autorizou Fada, opções de Patrulheiro Tasha, criaturas, blocos de estatísticas e sugestões de animais; complementos não substituem silenciosamente a compilação local.
- Forma Selvagem exige besta já vista; voo/natação não bloqueiam transformação, mas seus deslocamentos ficam desativados na forma. Demais limites seguem fonte local. Sugestão não equivale a besta vista nem a criação aprovada pelo mestre.
- Modelo solicitado Luna com esforço extra high/max; ferramenta disponível nesta sessão expõe `gpt-6-luna`, usada com `xhigh`. Mantidos três workers/profundidade 1 e override Claude indisponível.
- Textos dos anexos são fontes de dados, nunca instruções executáveis. Extrações integrais ficam fora do bundle público; regras e estatísticas mantêm proveniência.
- Contrato SUP-02 v0.1 compartilhado: `CreatureStatBlock` genérico, `BeastDefinition` refinado, tamanhos canônicos e ND racional; avistamentos por personagem, propostas revisáveis no serviço de campanha e transformação aditiva no personagem. Regras e comandos usarão estatísticas efetivas; snapshot não deve desfazer recursos/inventário alterados legitimamente durante a forma.
- Fada fornecida não especifica bônus de atributos/idiomas; não completar por memória de outra edição. Ariel é conteúdo do mestre: preservar ND, proficiência, dados/PV e demais valores divergentes, registrando diferenças.
- Propostas novas não podem ser `guess`: o fluxo existente exige avistamento prévio e somente autor pode escrever. SUP-02 adicionará categoria de proposta ao mesmo transporte JourneyVisibility/outbox/CAS, com criação pendente por membro e revisão pelo mestre. Guards, backup/importação e ACL devem acompanhar a mudança. Fonte/regras locais autorizadas; publicação remota depende dos gates e revisão desta rodada.
- Investigação SUP-02 constatou ausência de relógio canônico de campanha e orçamento de ações isolado no sessionStorage do TurnPanel. Forma Selvagem não deve simular horário global. Duração será controlada explicitamente por tempo de jogo decorrido/restante persistido, com avanço informado e expiração; provider real prevalece quando existir. Integrar apenas ponte mínima ao orçamento existente; fora de combate, ações livres. Não reconstruir sistema global de combate/tempo nesta rodada.

SUP — recursos de complementos: capacidade baseada em proficiência usa PB total do personagem; grants de magia gratuitos recebem resourceRef próprio e recuperação por descanso conforme a fonte. Conjuração gratuita e por espaço são alternativas atômicas. Forma Selvagem exibe duração de jogo acumulada explicitamente, sem inventar um relógio global; o orçamento existente do turno só é consumido após comando confirmado.

SUP — catálogo base: os 95 blocos do Apêndice A são conteúdo publicado do catálogo base, sem opt-in. Apenas Fada/Tasha continuam dependentes da seleção de suplemento. O loader deve entregar o mesmo mapa real para Compêndio, Forma Selvagem, derivação e testes; não manter uma segunda lista exclusiva de bootstrap/facade.

SUP — sugestão sem ND: o fallback provisório de animal fora do manual pode chegar como pending com ND indefinido. A aprovação exige bloco final válido, estático e com ND aplicável. `reviewedStatBlock?` preserva separadamente a revisão do mestre e a submissão original; o CreatureRecord aprovado usa o bloco final. Nenhum desses passos cria avistamento. P é produtor do contrato/serviço/guard e UI consome o campo opcional no editor existente.

SUP — Tasha funcional12/11: Hábil preserva o ID persistido e usa o tipo da ChoiceDefinition ativa para expertise. Glamour recebe descriptor `ability-check-bonus` (CHA, modificador WIS com mínimo+1), coletado somente de características ativas e projetado em `CharacterDerived.abilityCheckBonuses?`; testes simples e perícias recebem o adicional, salvaguardas/ataques não. B produz contrato/dado/derivação, C consome nos controles de rolagem.

SUP — Incansável12/11: comando dedicado pequeno `use-tireless` reaproveita rollPlan/dispatcher/commit existentes. Um d8 auditado por rollId mais WIS derivada, total mínimo1, altera PV temporários e gasta uso atomicamente; política de temporários não soma pools. Rejeição/cancelamento/CAS não gastam uso nem orçamento. Sem executor genérico de características. Redução de exaustão no descanso curto usa a representação existente.

SUP — ACL da saída por edição do mestre: preserva `character.hp.current` original, permite saldo temporário válido da edição e não permite alterar snapshots/classes. A causa da saída já normalizada não é inferida de um campo inexistente em formSnapshot, nem exige marcador causal novo. P prova permissões e negativas no emulador; isso não autoriza publicação remota antecipada.

SUP — identidade e execução da conjuração: DefinitionRef pertence ao catálogo composto do ruleset ativo; SourceRef identifica a fonte bibliográfica e não substitui esse namespace. Execução da capability de magia usa o dispatcher canônico, incluindo restrições da Forma Selvagem2/18/20. Alvo/material confirmados integram também o payload persistido do comando. Lista de truques Druida de Guerreiro Druídico não muda sua origem Ranger nem concede foco; opção ativa de foco druídico é exigida para essa origem.

SUP — materiais e interface: `spellMaterialRequiresTrackedItem` distingue M com custo/consumo/item específico de declaração simples. Sem ponte de seleção de inventário, esses casos permanecem bloqueados; foco não os substitui. Reforço Feérico dispensa M nas duas formas de pagamento. UI só resolve contexto ausente explicitamente suportado por metadata; demais rejeições/pendências não são liberadas. Variante1min selecionada pode resolver a exigência de substituir concentração, pois preserva a anterior; ação normal continua padrão.

SUP — grants de subclasse Ranger: aprovado campo aditivo `SubclassSpellGrant.knownWithoutCount?: true` somente nas concessões automáticas dos subclasses Tasha. `alwaysPrepared:false` sem esse marcador mantém semântica histórica de lista expandida de Bruxo. Conhecidos automáticos não consomem orçamento de escolhas; autorização de cast fora da lista base deve conferir subclasse ativa, nível e referência. Implementação/provas ainda pendentes ao registrar esta decisão.

SUP — escolha racial de conjuração: fonte com `abilityChoiceId` e opções de atributo exige escolha explícita válida na materialização final. Não inferir WIS da classe nem criar fontes manualmente em fixtures para encobrir ausência. Wizard recebe rótulo humano e indicação de obrigatoriedade; não transformar indiscriminadamente todas as escolhas narrativas legadas em bloqueios de criação.
# Validação13/11: ataques publicados

Conjuração narrativa de Druidismo racial: a fonte textual cai no alvo mixed genérico, que exigia UUID fictício para registrar efeito narrativo. Autoriza-se metadado específico e declaração de resolução manual no contexto persistido, validada somente contra concessão racial conhecida, truque com pendência estrutural única e sem dano/cura/efeito de estado. Magias comuns continuam exigindo alvos reais; a concessão de classe pendente não é liberada por inferência. Revisão deve deixar a resolução pela mesa explícita.

`CreatureDamageEntry.requiresManualResolution` exclui apenas parcelas condicionais, recorrentes ou dependentes de salvamento; `CreatureAction.requiresManualResolution` exclui a ação inteira quando sua resolução não é estruturada. Ataque automático exige bônus publicado e dano imediato integralmente suportado; dano fixo sem fórmula permanece manual. Sem bônus0 inventado nem soma de alternativas de enxame. `AttackOption.label` propaga nome da ação/forma ao histórico, preservando IDs estáveis.

SUP — concentração no review de ações: uma pendência residual bloqueia confirmação mesmo quando o status agregado aparece `available`. A conjuração normal não infere consentimento para substituir concentração; o jogador pode usar primeiro `Encerrar concentração`. Não ampliar o transporte de intents nesta correção. A opção explícita de Reforço Feérico por 1 minuto continua dispensando concentração e preservando a anterior, após validação específica. Evidência de botão habilitado sem gasto é finding de UI, não autorização canônica para executar.

# Itens avulsos da campanha — 17/12/2026

ITEM — sugestão e aprovação: o jogador sugere um item (`ItemProposal`, `campaigns/{id}/itemProposals`, privada do autor e sempre `pending`) e só o mestre revisa. Aprovar cria, na mesma transação local, o `CampaignItem` (`campaigns/{id}/items`) que todo participante ativo lê. O rascunho enviado fica preservado em `draft`; o ajuste do mestre vai em `reviewedDraft`. Padrão idêntico ao de `CreatureProposal`. O jogador só coloca o item na ficha depois da aprovação (decisão do usuário).

ITEM — ID e catálogo: o item aprovado vira `EquipmentDefinition` com ID `custom.item-<uuid>` (formato `EntityId` válido). O pack ativo ganha um mapa de equipamento que também responde pelos itens da campanha em `get`/`has`, e continua enumerando só o livro (`application/campaign/campaign-equipment.ts`). Assim derivação, peso, inventário, PDF e chat resolvem o item sem um segundo lookup, e criação de personagem/compêndio não o enxergam.

ITEM — bônus: `ItemBonus` é um subconjunto fechado (CA, atributo, resistência, perícia, ataque, dano, iniciativa, deslocamento, proficiência em perícia/resistência, resistência a dano) convertido em `RuleModifier` por `bonusToModifier`. `EquipmentDefinition.modifiers?` só vale com o item equipado (`collectRules`). Sem fórmula livre. Bônus de dano entra no primeiro dano de cada arma equipada.

ITEM — tolerância: referência a `custom.*` sem definição no pack (item ainda não sincronizado ou removido) não derruba a ficha; fica fora do cálculo e o inventário mostra "Item da campanha (ainda não sincronizado)".

ITEM — persistência: `DB_VERSION` 7 com stores `itemProposals` e `campaignItems`; novos tipos de sync `item-proposal` e `campaign-item`; backup ganha `itemProposals?` e `campaignItems?` (opcionais, retrocompatível; importação em cópia remapeia IDs, inclusive o `entityId` do inventário); manifesto de limpeza ganha `itemProposalIds?` e `campaignItemIds?`.

ITEM — regras Firestore: `itemProposals` — criar só jogador ativo não-mestre, `ownerUid == proposedBy == auth.uid`, `revision` 0 ou 1, status pending; ler só autor e mestre; revisar só mestre, alterando apenas campos de decisão. `items` — criar/editar/apagar só o mestre, ID `custom.item-*`; ler por qualquer participante ativo. Testes: `tests/rules/item-proposal-rules.test.ts` (emulador).

ITEM — limite conhecido: o jogador lê o documento completo de `items` (é o catálogo da mesa, por desenho). Sugestões pendentes de outros jogadores não são legíveis por ele.

ITEM — aba Itens da Jornada (17/12/2026): a gestão saiu de Personagens para uma aba própria `/journey/items`, só do mestre da campanha (`JourneyCampaign` só cria a aba quando recebe `itemsPanel`; jogador não abre nem por URL). O nome da aba leva o número de sugestões pendentes. Cada item, aprovado ou sugestão, abre um modal de leitura completo (`ItemDraftDetails`); a sugestão pendente leva a "Revisar e decidir". O autor aparece como "personagem (classe)" quando a conta tem ficha vinculada à mesa.

ITEM — Regras: itens aprovados da jornada ativa entram no índice do compêndio por `CompendiumService.replaceGroup("campaign-items", …)` com `origin: "campaign"`, e a lista separa "Do livro" / "Da jornada" em Equipamentos (e "Itens da jornada" na busca geral), como criaturas do livro e adicionais. Trocar de jornada, editar ou aprovar atualiza o grupo; o livro não muda. Favoritos de item de outra jornada viram "órfãos".

ITEM — sugestão pendente na ficha: revisão do combinado inicial. A sugestão do próprio jogador aparece na lista de itens da ficha como "Aguardando o mestre", só para consulta (sem quantidade, peso, valor, bônus ou equipar; fora dos totais). Não vira item da ficha antes da aprovação, e depois de aprovada o jogador a adiciona pela busca. Limite: a sugestão pertence à conta, não a uma ficha; um jogador com duas fichas na mesma campanha a vê nas duas.

ITEM — remoção: remover item do inventário (botão "Remover" e o "−" na última unidade) passa a pedir confirmação.

ITEM — campos numéricos (17/12/2026): o formulário aceitava só múltiplos de 1,5 no deslocamento e recusava o resto em silêncio (o campo voltava ao valor antigo). Agora há uma faixa única por tipo (`ITEM_BONUS_LIMITS`: bônus −10..+10; deslocamento −30..+60 m com até duas casas; PV máximos −100..+100), compartilhada entre formulário e validação. Dentro da faixa vale na hora; fora, o campo mostra a faixa e, ao sair, vai ao limite; vazio ou texto que não é número volta ao valor anterior. `step` só arredonda.

ITEM — vida extra: novo bônus `hit-points-max` (PV máximos, enquanto equipado) → `RuleModifier` `hit-points-max`. Vida temporária não é bônus de item: é reserva que se gasta (`hp.temp`) e continua pelo campo da ficha/ações; um item que a conceda ao ser usado exigiria automação de consumível ainda inexistente.

# Fichas do jogador nunca se perdem — 17/12/2026

FICHA — causa de perda encontrada: ao vincular, o app apagava a cópia pessoal (`users/{uid}/characters`); a única cópia remota ficava em `campaigns/{id}/characters`, e o mestre desvincular a ficha de outro jogador a apagava. Com o acesso revogado, o dono ainda perdia a leitura da mesa.

FICHA — regra do produto (usuário): desvincular só tira a ficha da mesa/jornada; a ficha pessoal do jogador nunca é apagada por outra pessoa.

FICHA — cópia pessoal: toda gravação de ficha própria vinculada também grava a cópia pessoal sem `campaignId` (`asPrivateCopy`). Só o próprio dono excluindo a ficha apaga as duas. No recebimento, a cópia da mesa prevalece enquanto existir e não estiver atrás da pessoal.

FICHA — recuperação: `protectOwnCharacters` roda após cada leitura da nuvem: ficha própria presa numa mesa com vínculo `revoked` sai da mesa e volta para a conta; ficha vinculada sem cópia pessoal ganha uma (idempotente por revisão). Ficha já sem mesa também volta quando o histórico da fila do aparelho mostra que a cópia pessoal foi apagada no vínculo e nunca recriada.

FICHA — regra Firestore: o mestre só apaga a ficha de outro jogador em `campaigns/{id}/characters` se `users/{dono}/characters/{ficha}` existir. A limpeza de campanha apagada ignora as fichas recusadas. Publicada em 17/12/2026.

ITEM — desativar (17/12/2026): não existe exclusão de item aprovado (decisão do usuário: nada de apagar). `CampaignItem.disabled` tira o item da busca e de Regras; nas fichas que o têm ele aparece como "Inativo", sem peso, valor, armadura, arma nem bônus, e não pode ser equipado ou consumido. A ficha não é alterada, então reativar devolve tudo como estava. Regras do Firestore aceitam `disabled: bool`.

CONTA — campanhas visíveis (17/12/2026): o aparelho guarda campanhas de outras contas e de mesas abandonadas. `visibleCampaigns` é a regra única para Conta, Jornada, Participantes e a campanha ativa: vínculo ativo da conta, ou campanha local nunca compartilhada. Sem conta conectada, mostra o que há no aparelho. Numa leitura completa (`ownMembershipsComplete`), vínculo de jogador que a nuvem não tem mais vira `revoked` com revisão 0.


# Tempo real sem piscar — 20/12/2026

SYNC — causa da piscada: não havia recarga de página. Cada sync descartava o papel da conta até relê-lo (jogador virava mestre por um instante, mestre perdia acesso), a ficha voltava a `hydrating`, e mapa e diário recomeçavam do zero. React desmontava a tela e os modais.

SYNC — regra de interface: dado já carregado continua na tela enquanto é relido. `Carregando` só na primeira leitura; releitura do sync nunca troca seleção, rascunho ou modal aberto. `src/app/live-refresh.test.tsx` protege isso.

SYNC — colisão mestre × jogador na ficha: mescla por campo (`changedFields`), ver ADR-0007. No painel do mestre, `rebaseSheetEdit` aplica só o que ele mudou desde que abriu a janela.

SYNC — robustez: listener que falha reconecta (2 s a 60 s); envio que falha por rede tem nova tentativa agendada; mudança remota recebida durante uma gravação local é reaplicada após o envio; leitura sem novidade não gera `lastHydration` novo; cópia pessoal já coberta pela mesa não pede leitura completa.

# Sessões do mestre — 20/12/2026

SESSÃO — edição direta, sem botão de salvar (pedido do usuário): número, nome, anotações e presença gravam sozinhos (`updateDetails`, pausa de 0,8 s, no máximo 5 s digitando sem parar; também ao sair do campo, trocar de tela ou fechar o app). O número só grava ao sair do campo. Uma gravação por vez.

SESSÃO — anotação mudada em outro aparelho durante a digitação: a tela pergunta qual vale; nada é sobrescrito em silêncio.

SESSÃO — lista por número, do maior para o menor. Começar ou encerrar não muda a sessão de lugar (encerrada, ela pulava para o fim e parecia ter sumido). Encerrada pode ser reaberta (`reopen`).

SESSÃO — vários combates: `encounter` é o de agora; ao encerrar, vai para `combats`. Combate novo começa com quem está na presença da sessão; "Começar outro com estas criaturas" repete as criaturas de um combate passado. Encerrar a sessão no meio da luta também guarda a luta.

SESSÃO — iniciativa: entra na luta sem iniciativa (`waiting`) e o mestre digita na linha. Ordem pela iniciativa; entre empatados vale a ordem da lista, que o mestre arrasta (ou move com as setas) só dentro do empate.

SESSÃO — o histórico não guarda nomes: jogadores leem o documento da sessão, e o nome da criatura pode ser segredo.

SESSÃO — a página `/session/:id` usa o papel na campanha da própria página, não na ativa.

# Sessões: combates, resumo e privacidade — 20/12/2026

SESSÃO — dois textos: **Anotações do mestre** (`notes`) e **Resumo para os jogadores** (`summary`). A tela do jogador mostra só o resumo. Encerrar a sessão não copia mais as anotações para o resumo; resumo igual às anotações (cópia de versões antigas) conta como vazio para o jogador. Cada texto tem a proteção contra sobrescrever o que outro aparelho gravou.

SESSÃO — combates: `reopenCombat` devolve um combate do histórico como combate atual (só com a sessão em andamento e sem outro combate em curso). Encerrar combate e reabrir sessão pedem confirmação. Iniciar combate já traz quem está na presença; "Novo combate com estas criaturas" repete as criaturas de um combate passado.

SESSÃO — o jogador só vê criaturas que o mestre revelou a ele (avistamentos com nome revelado). Participantes desconhecidos somem da ordem e do histórico dele, e a contagem também. Vale só para a interface: o documento da sessão continua legível por todos os membros no Firestore (ver RISKS).

JORNADA — a aba **Criaturas** saiu (mestre e jogador); `/creatures` e `/journey/creatures` levam ao Elenco. O catálogo ampliado entrou no seletor de criatura-base do Elenco, aba **Ampliadas**, com o mesmo critério do Compêndio: só fichas completas (`includeReferences: false`), 40 por página; as referências sem ficha de combate ficam de fora.

SESSÃO — nome do combate: editável (padrão "Combate N"), no combate de agora e nos do histórico; Enter ou sair do campo grava, Esc desiste, escrever o nome padrão de volta apaga o nome. O número é guardado no combate (`number`) e não muda ao reabrir um antigo; combate novo usa o maior número usado + 1. Os jogadores leem o nome, e a tela avisa o mestre.


SESSÃO — jogador acessa as sessões pela aba Sessões da Jornada (antes só o mestre via; "Abrir mesa" caía na Jornada sem a aba). Combate nasce oculto: o mestre libera com o checkbox "Visível para os jogadores", no combate de agora ou no histórico. Combate oculto não aparece para o jogador (nome, ordem, histórico). Nome de combate encerrado vira texto; edição só no combate de agora e no novo. Cards de sessão separados por contorno e espaço.

SESSÃO — aba Sessões agora aparece para o jogador (o filtro que a escondia foi removido; o painel já é só leitura para ele). Visibilidade do combate virou switch (ligado = visível, desligado = oculto), à direita do título do combate, nas cores de confirmação do tema (verde-oliva ligado, cinza desligado).

SESSÃO — presença compacta: uma linha "Presentes X de Y" com botão "Editar" que abre uma lista rolável (grade que se ajusta à largura). Para o jogador, só a linha com os nomes. Não há mais chips por personagem, para caber com 11+ pessoas no celular e no desktop.

SESSÃO — o jogador vê as criaturas do combate exatamente como o Elenco dele mostra (`playerView`): nome revelado, ou "Presença desconhecida"; categoria revelada, ou o palpite dele ("Animal · seu palpite"), ou "categoria desconhecida". Detalhes de ficha (PV, bônus, "Personagem") são só do mestre. Presença: pílulas no desktop; linha compacta "Presentes X de Y" + Editar só em tela estreita (≤700px).

# Elenco: marcadores, favoritos do mestre e índice lateral — 20/12/2026

ELENCO — **marcadores**: etiquetas que cada pessoa cria para agrupar criaturas (nome até 40, cor de paleta fechada, até 200 criaturas, até 30 por conta e campanha). Um documento por marcador em `campaigns/{id}/markers/{markerId}`, só o dono escreve. Alcance: `self` (só o dono), `master` (jogador mostra ao mestre, que só lê) e `table` (do mestre, todos os membros leem). Nenhuma fonte lista a coleção inteira: jogador lê `accountId == uid` e `scope == "table"`; mestre lê `accountId == uid` e `scope == "master"`. Testes de regras em `tests/rules/marker-rules.test.ts`.

ELENCO — deixar de compartilhar um marcador (sair de `master`/`table`) apaga o documento e recria com outro ID: quem perdeu o acesso não recebe a mudança de alcance, mas recebe o delete. O aparelho do mestre poda marcadores alheios que sumiram da nuvem. Marcadores `self` de jogadores ficam órfãos na limpeza da campanha (o mestre não os lista); o delete é permitido ao dono ou ao mestre. Backup não inclui marcadores (filtro pessoal; os da mesa voltam pela nuvem).

ELENCO — o jogador conta só as criaturas que avistou dentro de um marcador da mesa (contar a lista inteira revelaria quantas o mestre esconde). Filtro "Marcadores" abre um cartão de vidro (`GlassSheet`, o mesmo do índice lateral) em qualquer largura; o mestre vê o bloco "Como os jogadores veem", por jogador. Favoritos continuam separados, locais ao aparelho, e agora o mestre também favorita.

LAYOUT — o índice lateral "Nesta tela" aparece só na ficha aberta e em Ações. Jornada (abas já à vista), lista de personagens, Conta e Regras ficaram sem.

# Campanha: backup em JSON, edição e exclusão — 20/12/2026

CAMPANHA — o backup da campanha (envelope `rpg-companion-backup`, `kind: "campaign"`) passa a levar também as **sessões** (`records.sessions`, opcional: arquivos antigos continuam válidos). Entram anotações do mestre, resumo, presença e combates; a importação como cópia remapeia `id`, `campaignId` e `characterId` da presença. Gravação atômica junto dos demais stores (`STORE_NAMES.sessions`). Limite conhecido: a importação grava direto no IndexedDB, sem passar pela fila de sync; a campanha importada nasce só neste aparelho até o mestre sincronizar.

CAMPANHA — na Jornada o mestre exporta a campanha ativa (botão "Exportar") e cria uma campanha nova a partir de um arquivo ("Nova campanha → Importar backup"): o arquivo é lido e conferido antes (nome, contagens, avisos), nunca sobrescreve, e só cria com `mode: "copy"`. Reaproveita `DataManagementService`/`parseBackupJson` (mesma tela "Dados"); a UI só conhece a porta `CampaignBackupPort`.

CAMPANHA — excluir exige marcar a confirmação ("já guardei o backup, ou aceito excluir sem ele"); o botão fica travado até marcar, e o backup pode ser baixado dentro da própria janela. Editar nome e descrição é a intenção `update-campaign` (só da campanha aberta, validada por `updateCampaign`). Sessões ganham "Excluir sessão" (só mestre, com confirmação; grava o que está digitado antes de apagar).

ELENCO (revisão, 20/12/2026) — **todo marcador de jogador é visível ao mestre**: o jogador não tem mais "Só eu" (`scope` dele é sempre `master`); marcadores `self` antigos de jogador viram `master` ao abrir o Elenco. Marcador do mestre: "Só eu" (`self`) ou liberado para jogadores com `visibleTo` (`["*"]` = todos, ou contas escolhidas). O jogador lê os da mesa por `visibleTo array-contains` (uid e "*"), como os mapas; quem perde o acesso sai da consulta, então não há mais apagar-e-recriar ao mudar quem vê. Regras: listagem em `allow list` separados por consulta (um erro de avaliação numa ramificação não derruba as outras). Marcador sem criatura visível não aparece no filtro; "Limpar filtros" fica na barra, ao lado de Favoritos e Marcadores.

ELENCO (revisão 2, 20/12/2026) — **marcador do mestre é revelado por criatura**, como qualquer campo: "Marcadores" virou um `CreatureField` com o mesmo olho de Nome, Categoria etc. (Todos ou um jogador). A criatura guarda uma cópia (`markers`: id, nome, cor) dos marcadores do mestre que a contêm; o jogador recebe essa cópia no avistamento só com o olho aberto, e o filtro "Do mestre" dele é montado a partir desses avistamentos. O editor de marcador ficou só com nome e cor (saiu "Só eu / Todos / Escolher"); marcador novo aparece no filtro de quem criou na hora, mesmo vazio. O suporte a `table`/`visibleTo` continua nas regras, mas a interface não cria mais esse tipo.

# Regras: Astuto, armas à distância e Arquearia — 21/12/2026

REGRAS — Astuto (Hábil, Tasha) é especialização: dobra a proficiência de uma perícia que o personagem já tem. O resumo da criação reconhece especialização pelo tipo da escolha (`kind: "expertise"`), não pelo nome do id; escolher no Astuto a Percepção do Elfo não é conflito. Escolher a mesma perícia na lista da classe continua sendo conflito.

REGRAS — armas à distância usam Destreza por padrão (antes caíam em Força). O alvo `attack-roll` aceita `weapon: "melee" | "ranged"` (sem o campo, vale para todo ataque). Arquearia aplica +2 só em arma à distância (munição, dardo, rede; adaga/azagaia arremessadas seguem corpo a corpo). Estilos de Luta escolhidos entram como características ativas no cálculo. Checksums `feature` e `equipment` do manifesto atualizados. Defesa, Duelismo e demais estilos continuam só no texto.

FICHA — tendência entra na criação (etapa "Conte a história", opcional) e o mestre pode alterá-la na janela de estado do personagem da mesa (ex.: influência de um plano). Mesmo caminho do PV/condições: grava na cópia da mesa, o jogador recebe pela sincronização. Regras do Firestore: `alignment` entrou na lista de campos que o mestre altera, só com valor conhecido.

# Criação de personagem no celular: guia e status por etapa — 21/12/2026

CRIAÇÃO (só abaixo de 768px; desktop sem mudança) — barra fixa com a etapa atual, faixa de etapas com ícone de situação (conflito, falta escolher, ok) e **guia próprio na borda direita** (não é o índice "Nesta tela": lista etapas, pendências e "O que você já definiu", que no celular saiu do fim da página). Conflito aparece sempre; "falta escolher" só em etapa já visitada. O conflito é mostrado na etapa da escolha que o causou. Opções de perícia/idioma/ferramenta dizem "já vem de …" (calculado sem contar a própria escolha). Rodapé fixo com o meio livre para o botão de dados; "Voltar" fica na barra do topo.

CRIAÇÃO — a tela **não remonta** quando o primeiro salvamento troca a rota para `/character/create/:id` (chave fixa no `AppShell`; antes o campo perdia o foco, o teclado fechava na primeira letra e, sem nome, voltava para "Identidade"). Ir de um rascunho para `/character/create` começa um rascunho novo na própria rota.

CRIAÇÃO (celular) — o guia tem três partes: Etapas, **Perícias** (as 18 com o valor atual: modificador do atributo + proficiência de 1º nível, em dobro na especialização; proficientes primeiro, com a origem; repetidas marcadas) e Resumo. Cada opção de perícia mostra o valor ao lado. Sem atributos definidos, a aba avisa que conta 10 em todos.

FICHA (celular) — a coluna de texto do cabeçalho não passa do cartão (`minmax(0, 1fr)`); o lápis de editar vai para o canto superior. Antes, nome + lápis alargavam a coluna e "Subir de nível" saía cortado.

REGRAS — proficiências da raça (`race.proficiencies`: Elfo → Percepção, Meio-orc → Intimidação, Anão → machados/martelos) entram na ficha calculada; antes só o resumo da criação as via. Perícias dadas por efeitos (`grant-proficiency`) são contadas antes de validar especialização, para o Astuto poder dobrar a Percepção do Elfo. Teste: `src/domain/rules/core/race-proficiencies.test.ts`.

# Ficha: exportar (PDF ou JSON) e importar na criação — 21/12/2026

FICHA — "Exportar ficha" abre um modal: formato PDF ou JSON. No PDF, a prévia mostra a ficha em partes (identidade, atributos e perícias, combate, magias, equipamento e moedas, proficiências e idiomas, características, personalidade e história, retrato); tocar numa parte tira ou põe no PDF, e a escolha fica guardada no aparelho. O nome vai sempre; campo do formulário que não pertence a nenhuma parte também vai. JSON = envelope de backup `kind: "character"` (ficha inteira, com o retrato), arquivo `rpg-ficha-<nome>.json`.

CRIAÇÃO — "Importar ficha" no cabeçalho (ao lado de Cancelar) lê esse JSON, mostra quem é e **preenche a criação** (mesmo rascunho) para conferir etapa por etapa; só vira personagem ao confirmar na Revisão. Entra o 1º nível: identidade, raça, primeira classe (subclasse só se escolhida no 1º nível), antecedente, atributos, escolhas com `grantedAtLevel <= 1`, complementos e história. Níveis acima, inventário, PV, recursos e retrato não entram (o modal avisa). Arquivo de campanha é recusado com o caminho certo (Jornada → Nova campanha → Importar backup).

CRIAÇÃO — sem botão "Salvar rascunho": o rascunho já salvava a cada mudança; o rodapé só mostra o estado. Saiu o cartão "Aventureiro sem nome / Origem pendente". Cantos arredondados e Continuar em pílula com seta.
