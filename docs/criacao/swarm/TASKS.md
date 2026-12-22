# Tarefas de implementação — registro canônico

**Estado vigente em 04/10/2026:** as reservas e reaberturas corretivas ao final deste documento prevalecem sobre os aceites históricos. Nenhum gate desta rodada está DONE antes da prova integrada.

IMPLEMENTAÇÃO DO SOFTWARE INICIADA. `CORE-001`, `DATA-001`, `DATA-002`, `DATA-003`, `DATA-004`, `DATA-005`, `DICE-001`, `DICE-002`, `ITEM-001`, `RULE-001`, `UI-001`, `UI-002` e `STATE-001` estão `DONE`; `SPELL-001`, `ITEM-002` e `CHAR-002` estão em execução com Luna.

43 tarefas, IDs estáveis. O campo “bloqueia” é o inverso exato de “dependências”; [DEPENDENCIES](DEPENDENCIES.md) deriva deste registro. Contratos comuns estão em 09/10/11 e dados/schemas; DATA-001 os materializa antes dos consumidores. Pendências semânticas de fonte continuam registradas em decisoes/PENDENCIAS, nunca resolvidas por default silencioso.

Arquivos abaixo são caminhos PROPOSTOS, não criados nesta etapa. `**` inclui apenas descendentes da área nomeada. Testes unitários locais `*.test.ts(x)` podem ser colocados pelo owner dentro da própria área; suítes transversais possuem owners QA exclusivos. Alterar configuração compartilhada exige handoff a CORE-001, inclusive durante PWA.

## CORE-001 — Fundação e ferramentas planejadas

- ID: `CORE-001`
- Título: Fundação e ferramentas planejadas.
- Status: `DONE` — aceite e gates concluídos.
- Responsável: `/root/core_foundation`.
- Lane/modelo/esforço: Codex `gpt-5.6-terra` / `high`.
- Workspace: branch `main`, workspace compartilhado; revisão-base `1674737`.
- Reserva: `2026-09-11T13:00:35-04:00`; aceite: `2026-09-11T13:17:46-04:00`.
- Prioridade: P0.
- Dependências: nenhuma.
- Bloqueia: DATA-001, UI-001.
- Escopo: Criar futuramente esqueleto React/TypeScript/Vite, scripts de validação e composição vazia; registrar dependências aprovadas. Nesta etapa documental nada é instalado.
- Arquivos próprios: `.gitignore`; `package.json`; `package-lock.json`; `tsconfig.json`; `tsconfig.app.json`; `tsconfig.node.json`; `vite.config.ts`; `index.html`; `src/main.tsx`; `src/app/bootstrap.tsx`; `src/app/bootstrap.test.tsx`; `tests/setup.ts`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/03-ARQUITETURA.md`; `docs/criacao/decisoes/ADR-0001-stack.md`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Estrutura mínima inicia sem feature fictícia; aliases e fronteiras documentados; scripts distinguem checagem de tipo, testes e build; ausência de backend/API obrigatória.
- Testes: Na implementação: smoke do bootstrap, checagem de tipos e bundle de produção após autorização aplicável; provar ausência de chamadas externas obrigatórias.
- Evidência de aceite: `npm run typecheck` exit 0; `npm test` exit 0 (1/1); `npm run build` exit 0 (Vite 8.3.0, 15 módulos). Mudança delimitada aceita em `2026-09-11T14:38-04:00` (pedidos UI-001/DATA-003): `import "@styles/index.css"` + `/// <reference types="vite/client" />` em `src/main.tsx`; `fake-indexeddb@6.2.5` devDependency + `import "fake-indexeddb/auto"` em `tests/setup.ts`; typecheck 0 erros, 236 testes, build emite CSS. Revisão Luna e Claude Sonnet; correção TS7 executada por Claude Sonnet MCP. Execução dos gates caiu para Terra porque o MCP one-shot exigiu aprovação interna não encaminhável.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: DATA-001, UI-001. Passo principal: 00.

## DATA-001 — Congelar contratos compartilhados

- ID: `DATA-001`
- Título: Congelar contratos compartilhados.
- Status: `DONE` — correção Luna aceita após testes focalizados 28/28; checagem de tipos sem erros nos próprios paths, com adaptação downstream delegada a DATA-003.
- Responsável: `/root/fix_data_contracts`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; fallback autorizado porque Claude Code está indisponível.
- Workspace: branch `main`, workspace compartilhado; base CORE-001 aceita (working tree não commitado).
- Reserva/heartbeat: `2026-09-11T16:55:56-04:00`; aceite anterior preservado como histórico no campo de evidência.
- Prioridade: P0.
- Dependências: CORE-001.
- Bloqueia: DATA-002, DATA-003, DICE-001, STATE-001.
- Escopo: Converter especificações em tipos únicos para definições, agregados, comandos, resultados, IDs, RNG e ports de repositories; resolver pendências de contrato antes dos consumidores.
- Arquivos próprios: `src/domain/contracts/**`; `src/application/ports/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Character, Campaign, SpellDefinition, DiceExpression/DiceRoll, RuleResult, ConditionDefinition e ResourceDefinition têm origem única; revisão CAS, schemaVersion e rulesetVersion distinguíveis; contrato revisado pelo integrador.
- Testes: Fixtures de fronteira válidas/inválidas e checagem de tipos dos consumidores; nenhuma dependência React, DOM, IndexedDB ou pacote de UI nos contratos.
- Evidência de aceite: 36 arquivos em `src/domain/contracts/**` (+`definitions/`, `fixtures.ts`, `contracts.test.ts`, `README.md`) e `src/application/ports/**`; `CONTRACTS_VERSION = "1.0.0"`; `npx vitest run src/domain/contracts/contracts.test.ts` 21/21; `tsc -b` sem erro nos paths próprios (erros concorrentes apenas em UI-001 em andamento); grep react/DOM/indexedDB vazio. Decisões registradas no handoff: `RuleResult.status` discriminante; `Command.payload` vincula rolagens por `Uuid[]`; `CharacterDraft` com schema próprio sem `revision`; `RuleModifierTarget` ganhou `attack-roll`/`ability-check`; `ArmorCategory` em primitives (ciclo); sem alias `CastResolution` (usar `RuleResult`). Pendência aberta: ND fracionário não modelado (abrir contra DATA-001 se necessário); `UnitOfWork.run(fn)` sem contexto de transação — DATA-003 pode solicitar extensão.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: DATA-002, DATA-003, DICE-001, STATE-001. Passo principal: 03.

## UI-001 — Tokens e componentes fundamentais

- ID: `UI-001`
- Título: Tokens e componentes fundamentais.
- Status: `DONE` — correções Luna aceitas: typecheck, 152 testes UI/estilos e 324 testes globais passaram.
- Responsável: `/root/fix_ui_foundation`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Workspace: branch `main`, workspace compartilhado; base CORE-001 aceita (working tree não commitado).
- Reserva/heartbeat: `2026-09-11T13:41:00-04:00`.
- Prioridade: P0.
- Dependências: CORE-001.
- Bloqueia: UI-002.
- Escopo: Definir valores futuros de tokens por direção aprovada; primitives, foco, modais e feedback próprios, sem lógica RPG.
- Arquivos próprios: `src/styles/**`; `src/components/ui/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/05-DESIGN-SYSTEM.md`; `docs/criacao/interface/modais.md`; `docs/criacao/13-ACESSIBILIDADE.md`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Paleta validada por contraste; controles com estados; AppModal/ConfirmModal/BottomSheet não usam alert/confirm/prompt; teclado e reduced motion previstos.
- Testes: Componentes: foco, retorno, busy/disabled/erro, toque, nomes acessíveis; matriz de contraste dos tokens; revisão visual em largura pequena.
- Evidência de aceite: `src/styles/{tokens.css,tokens.ts,global.css,index.css,contrast.ts,css-modules.d.ts}` + testes; `src/components/ui/**` (Button, IconButton, Input, Select, Tabs, Badge, SectionCard, ProgressBar, VisuallyHidden, feedback/{AppModal,ConfirmModal,BottomSheet,Drawer,Popover,ContextMenu,InlineStatus,LiveRegion}, internal hooks). `tsc -b` 0 erros; `vitest run` 21 files/170 testes; `vite build` ok; grep alert/confirm/prompt/@domain vazio. Matriz de contraste executável (20 pares, texto ≥4.5:1, indicadores ≥3:1) em `contrast.test.ts`. Decisões: modal manual `role=dialog` (jsdom 29 sem `showModal`/`inert`), `aria-disabled` + `disabledReason`, spacing em rem, `color-mix()` para hover. Limitações: fonte tipográfica licenciada pendente; revisão visual 320px/leitor de tela não executada (UI-005/A11Y-001); `inert` real não provável em jsdom. Pedido aberto a CORE-001: `import "@styles/index.css"` em `src/main.tsx`.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: UI-002. Passo principal: 01.

## DATA-002 — Loader e núcleo do rule pack

- ID: `DATA-002`
- Título: Loader e núcleo do rule pack.
- Status: `DONE` — integração de condições aceita em `2026-09-11T19:03:00-04:00`.
- Responsável: `/root/wire_condition_rulepack`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: manifesto declara `spell: 6`/`condition: 15` (checksums `8e1fdd97`/`7e539456`); 19 testes focais de rulepack, typecheck e `git diff --check` passaram.
- Workspace: branch `main`, workspace compartilhado; base DATA-001 aceita.
- Histórico: correção anterior de manifesto/schema por `/root/fix_rulepack`, aceita após testes focalizados 28/28 em `2026-09-11T16:55:56-04:00`.
- Prioridade: P0.
- Dependências: DATA-001.
- Bloqueia: RULE-001, DATA-004, DATA-005, SPELL-001, ITEM-001.
- Escopo: Implementar carregamento/versionamento e índice básico do pack phb-ptbr-local-2017; separar definições imutáveis de estado; preservar sourceRef e pendências.
- Arquivos próprios: `src/data/rulepacks/**`; `src/data/rules/**`; `src/data/abilities/**`; `src/data/skills/**`; `src/data/dice/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/dados/README.md`; `docs/criacao/dados/ids.md`; `docs/criacao/dados/regras-estaticas.md`; `src/domain/contracts/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: IDs estáveis e referências verificáveis; edição divergente não é substituída automaticamente; loader informa pack ausente/incompatível; índice não copia longos textos do livro.
- Testes: IDs duplicados, referência órfã, versão incompatível, alteração de label/tradução e arquivo de pack inválido.
- Evidência de aceite: `src/data/{abilities,skills,dice,rules}/` + `src/data/rulepacks/{manifest,checksum,validate,load,lookup,index}.ts` + `phb-ptbr-local-2017/index.ts`; `npx vitest run src/data` 60/60; `tsc -b` 0 erros; grep react/DOM/eval vazio. `validateRulePack` acumula erros (códigos fechados: invalid-id, duplicate-id, missing-source, foreign-source, dangling-reference, cycle, incompatible-schema, invalid-version, invalid-number); `resolveRulesetRef` exato; checksum FNV-1a canônico. Dívidas: `PLACEHOLDER_PROGRESSION` (1 nível) a substituir por DATA-005; pendência de citação de página "Introdução — Dados" em `src/data/dice/dice.ts`; `has-proficiency`/idiomas sem resolução cruzada. Integração: owners de catálogo NÃO editam `phb-ptbr-local-2017/index.ts`; exportam do próprio path e coordenador reabre DATA-002 para wiring ao fim da onda de conteúdo.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: RULE-001, DATA-004, DATA-005, SPELL-001, ITEM-001. Passo principal: 08.

## DATA-003 — Repositories locais e transações base

- ID: `DATA-003`
- Título: Repositories locais e transações base.
- Status: `DONE` — persistência Luna aceita: transação compartilhada, CAS, recovery, assets, histórico e preferências cobertos.
- Responsável: `/root/complete_persistence`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Workspace: branch `main`, workspace compartilhado; base DATA-001 aceita + CORE-001 mudança (`fake-indexeddb@6.2.5` em `tests/setup.ts`).
- Reserva/heartbeat: Luna reservada em `2026-09-11T17:09:00-04:00`; reserva Claude histórica encerrada em `2026-09-11T16:55:56-04:00`.
- Prioridade: P0.
- Dependências: DATA-001.
- Bloqueia: STATE-001, DATA-006.
- Escopo: Criar adapter IndexedDB, atomicidade por agregado/revisão CAS e persistência inicial recuperável; ports desacoplam UI. Esta base antecede fichas, apesar de acabamento estar no passo 14.
- Arquivos próprios: `src/infrastructure/persistence/indexeddb/**`; `src/infrastructure/preferences/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/08-PERSISTENCIA-LOCAL.md`; `docs/criacao/dados/persistencia.md`; `src/application/ports/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Criar/ler/gravar/listar agregados e anexos por ports; conflito de revisão é erro tipado; settings pequenos em localStorage; commit confirmado antes de status salvo.
- Testes: Round trip, atualização concorrente em duas conexões, falha de transação/quota, leitura inexistente e reabertura; harness isolado não representa prova offline final.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: STATE-001, DATA-006. Passo principal: 14.

## DICE-001 — Engine de dados pura

- ID: `DICE-001`
- Título: Engine de dados pura.
- Status: `DONE` — correção aceita; 7 testes próprios passaram. Typecheck global aguarda adaptação de DATA-003, fora deste ownership.
- Responsável: `/root/fix_dice`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; fallback autorizado porque Claude Code está indisponível.
- Workspace: branch `main`, workspace compartilhado; base DATA-001 aceita.
- Reserva/heartbeat: `2026-09-11T16:55:56-04:00`; aceite anterior preservado como histórico no campo de evidência.
- Prioridade: P0.
- Dependências: DATA-001.
- Bloqueia: RULE-001, DICE-002.
- Escopo: Validar DiceExpression, faces suportadas, modificadores e modos elegíveis; produzir parcelas e total com RNG injetado.
- Arquivos próprios: `src/domain/dice/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/regras/testes.md`; `src/domain/contracts/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: d4/d6/d8/d10/d12/d20/d100 e sinais suportados; vantagem/desvantagem conforme fonte; nenhuma dependência de UI/storage; resultado reproduzível com RNG fixo.
- Testes: Limites faces/quantidade, negativos inválidos para quantidade, modificador negativo, limites do RNG, escolha dos d20 e soma individual/total.
- Evidência de aceite: `src/domain/dice/{validate-expression,parse-formula,random-source,roll,roll-plan,ability-scores,reroll,index}.ts` + 7 suítes; `npx vitest run src/domain/dice` 66/66; `tsc -b` 0 erros; grep Math.random/react/DOM/indexedDB vazio. Tabela de casos determinísticos de 11-DICE-ENGINE coberta; rejeição não consome RNG (`calls===0`); rejection sampling sobre `crypto.getRandomValues`; empate advantage → índice 0; `RNG_VERSION = "platform-rejection-v1"`; id/timestamp injetados via `meta`. Sem pedido a DATA-001.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: RULE-001, DICE-002. Passo principal: 04.

## STATE-001 — Estado local e serviços de aplicação

- ID: `STATE-001`
- Título: Estado local e serviços de aplicação.
- Status: `DONE` — estado Luna aceito: typecheck e 10 testes de hidratação, autosave, conflitos, retry e subscriptions passaram.
- Responsável: `/root/build_application_state`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Reserva/heartbeat: Luna reservada em `2026-09-11T17:25:00-04:00`.
- Prioridade: P0.
- Dependências: DATA-001, DATA-003.
- Bloqueia: UI-002, CHAR-002, UI-003, MAP-001, JOUR-001.
- Escopo: Criar external stores por agregado com useSyncExternalStore consumido pela UI; comandos, seleção, autosave serializado e erros; Context apenas injeção/UI pequena.
- Arquivos próprios: `src/application/character/**`; `src/application/campaign/**`; `src/application/settings/**`; `src/application/dice/**`; `src/application/state/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/03-ARQUITETURA.md`; `docs/criacao/08-PERSISTENCIA-LOCAL.md`; `src/application/ports/**`; `src/domain/contracts/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Hidratação não sobrescreve registros; seleção de ID e revisão impede resultado tardio em outro personagem; debounce não perde última alteração; conflito não é last-write-wins silencioso.
- Testes: Alterações rápidas, troca de agregado durante gravação, erro com draft preservado, retry idempotente, fechamento e subscribers por seletor.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: UI-002, CHAR-002, UI-003, MAP-001, JOUR-001. Passo principal: 03.

## UI-002 — Shell, navegação e header

- ID: `UI-002`
- Título: Shell, navegação e header.
- Status: `DONE` — shell, overlay host e rota profunda aceitos: testes, typecheck e prova em navegador desktop/mobile.
- Responsável: `/root/fix_deep_route_reload`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Reserva/heartbeat: Luna reservada em `2026-09-11T17:36:00-04:00`.
- Prioridade: P0.
- Dependências: UI-001, STATE-001.
- Bloqueia: DICE-002, CHAR-002, UI-003, MAP-001, JOUR-001, COMP-001.
- Escopo: Implementar quatro destinos, rotas subordinadas, regiões fixas, estado de boot e host global de overlays; header apresenta seletores injetados.
- Arquivos próprios: `src/components/layout/**`; `src/app/router.tsx`; `src/app/routes.ts`; `src/features/settings/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/interface/app-shell.md`; `docs/criacao/interface/header.md`; `docs/criacao/interface/navegacao.md`; `src/application/state/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Personagem/Ações/Jornada/Compêndio únicos; Dados button global; header se adapta com zoom; sem imports IndexedDB; falta de personagem permite Compêndio e dados avulsos.
- Testes: Rotas profundas, foco ao navegar, breakpoint sem duplicação, hidratação com erro, ausência de personagem e safe area.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: DICE-002, CHAR-002, UI-003, MAP-001, JOUR-001, COMP-001. Passo principal: 02.

## RULE-001 — Rules Engine e valores derivados

- ID: `RULE-001`
- Título: Rules Engine e valores derivados.
- Status: `DONE` — engine Luna aceita; typecheck e 4 testes focais passaram.
- Responsável: `/root/build_rules_engine`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Workspace: branch `main`, workspace compartilhado; base DATA-001, DATA-002, DICE-001 aceitas.
- Reserva/heartbeat: Luna reservada em `2026-09-11T17:12:00-04:00`; reserva Claude histórica encerrada em `2026-09-11T16:55:56-04:00`.
- Prioridade: P0.
- Dependências: DATA-002, DICE-001.
- Bloqueia: CHAR-001, CHAR-002, ITEM-002, RULE-002, SPELL-002.
- Escopo: Implementar pipeline puro e proveniência de atributo/proficiência/perícia/resistência/iniciativa/CA/percepção/CD/ataque mágico/PV; exceções explícitas.
- Arquivos próprios: `src/domain/rules/core/**`; `src/domain/rules/derived/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/personagem/atributos.md`; `docs/criacao/personagem/pericias.md`; `src/domain/contracts/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Entrada e snapshot não são mutados; modificadores têm fonte/escopo; bônus não duplicados; ausência de regra retorna resultado não suportado tipado.
- Testes: Casos determinísticos das fórmulas e limites de nível, fontes concorrentes de CA, proficiência/expertise e condição afetando teste.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CHAR-001, CHAR-002, ITEM-002, RULE-002, SPELL-002. Passo principal: 06.

## DICE-002 — Overlay e histórico de dados

- ID: `DICE-002`
- Título: Overlay e histórico de dados.
- Status: `DONE` — overlay Luna aceito: 6 testes focais e fluxo mobile real (abertura, 1d20 e histórico) validados no navegador.
- Responsável: `/root/build_dice_overlay`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Reserva/heartbeat: Luna reservada em `2026-09-11T17:55:00-04:00`.
- Prioridade: P1.
- Dependências: DICE-001, UI-002.
- Bloqueia: CORE-002.
- Escopo: Construir conteúdo único de dados para FAB/header/contexto; resultados individuais, histórico local via aplicação e re-rolagem com novo ID.
- Arquivos próprios: `src/features/dice/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/interface/dice-overlay.md`; `src/domain/dice/**`; `src/application/dice/**`; `src/components/ui/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Abre nos quatro destinos, respeita modo elegível/reduced motion e devolve foco; header não duplica RNG; histórico não repete custo de ação.
- Testes: Expressão inválida, retorno de foco, chamadas únicas ao engine, re-rolagem, erro de gravação do histórico e anúncio acessível.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CORE-002. Passo principal: 04.

## DATA-004 — Raças e sub-raças do material

- ID: `DATA-004`
- Título: Raças e sub-raças do material.
- Status: `DONE` — catálogo Luna aceito: 3 testes focais e typecheck passaram.
- Responsável: `/root/build_race_content`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Reserva/heartbeat: aceite registrado após validação em `2026-09-11T17:41:00-04:00`.
- Prioridade: P1.
- Dependências: DATA-002.
- Bloqueia: CHAR-001, COMP-001.
- Escopo: Codificar catálogo racial exclusivamente da fonte atual, relações sub-raça, proficiências, idiomas, deslocamento e escolhas com origem.
- Arquivos próprios: `src/data/races/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/personagem/racas/**`; `docs/criacao/14-CONTEUDO-E-FONTES.md`; `src/data/rulepacks/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Todas entradas documentadas da fonte possuem ID/sourceRef; escolha incompleta permanece escolha, sem default inventado; sem mistura de suplementos.
- Testes: Referências pai/sub-raça, opções obrigatórias, efeitos raciais por nível e labels localizados independentes do ID.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CHAR-001, COMP-001. Passo principal: 08.

## DATA-005 — Classes, subclasses, antecedentes e talentos

- ID: `DATA-005`
- Título: Classes, subclasses, antecedentes e talentos.
- Status: `DONE` — conteúdo Luna aceito: 6 testes focais e typecheck verdes; wiring delegado ao owner DATA-002.
- Responsável: `/root/build_class_content`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Workspace: branch `main`, workspace compartilhado; base DATA-001, DATA-002, DICE-001 aceitas.
- Reserva/heartbeat: Luna reservada em `2026-09-11T17:09:00-04:00`; reserva Claude histórica encerrada em `2026-09-11T16:55:56-04:00`.
- Prioridade: P1.
- Dependências: DATA-002.
- Bloqueia: CHAR-001, CHAR-004, RULE-002, SPELL-002, COMP-001.
- Escopo: Codificar progressão e escolhas do material, com pendências isoladas por capacidade; multiclasse/talentos identificados como opções e fase posterior quando fora V1.
- Arquivos próprios: `src/data/classes/**`; `src/data/subclasses/**`; `src/data/backgrounds/**`; `src/data/feats/**`; `src/data/progression/**`; `src/data/character-templates/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/personagem/classes/**`; `docs/criacao/personagem/antecedentes/**`; `docs/criacao/personagem/talentos/**`; `docs/criacao/personagem/progressao.md`; `docs/criacao/decisoes/PENDENCIAS.md`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Classes/subclasses/antecedentes/talentos catalogados com fontes; tabelas não inferidas de outra edição; divergências do Patrulheiro bloqueiam só mecânicas envolvidas.
- Testes: Cobertura por nível, referência classe/subclasse, escolhas concedidas, recursos recuperáveis e rejeição de tabela ambígua.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CHAR-001, CHAR-004, RULE-002, SPELL-002, COMP-001. Passo principal: 08.

## CHAR-001 — Domínio de criação e validação

- ID: `CHAR-001`
- Título: Domínio de criação e validação.
- Status: `DONE` — revisão focal aceita em `2026-09-11T18:55:00-04:00`.
- Responsável: `/root/build_character_creation_domain`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/domain/character/creation` passou (3/3); `git diff --check` passou. Typecheck global aguarda o término de `RULE-002` em escrita.
- Prioridade: P1.
- Dependências: RULE-001, DATA-004, DATA-005, ITEM-001, SPELL-001.
- Bloqueia: CHAR-003, CHAR-004.
- Escopo: Construir criação como decisões validadas: origem, atributos, proficiências, equipamento inicial e capacidades; agregado final consistente.
- Arquivos próprios: `src/domain/character/creation/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/personagem/criacao-personagem.md`; `src/domain/contracts/**`; `src/domain/rules/derived/**`; `src/data/races/**`; `src/data/classes/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Criação exige escolhas obrigatórias; valores derivados vêm do engine; alteração de opção invalida escolhas incompatíveis com explicação; personagem válido tem ruleset/version e schemaVersion.
- Testes: Combinações válidas/invalidas, pontos/rolagem de atributos conforme método, escolhas repetidas, proficiência duplicada e fonte não resolvida.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CHAR-003, CHAR-004. Passo principal: 07.

## CHAR-002 — Ficha rápida e expandida

- ID: `CHAR-002`
- Título: Ficha rápida e expandida.
- Status: `DONE` — revisão focal aceita em `2026-09-11T18:45:00-04:00`.
- Responsável: `/root/build_character_sheet`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/features/character/sheet/CharacterSheet.test.tsx` passou (3/3); `npm run typecheck` e `git diff --check` passaram.
- Prioridade: P1.
- Dependências: UI-002, RULE-001, STATE-001.
- Bloqueia: CHAR-003, UI-004.
- Escopo: Expor campos das três páginas da ficha, listas acionáveis, proveniência, vida/recursos e estados; edição via aplicação.
- Arquivos próprios: `src/features/character/sheet/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/interface/pagina-personagem.md`; `docs/criacao/personagem/ficha.md`; `src/domain/contracts/**`; `src/components/ui/**`; `src/application/character/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Visões compartilham mesmo agregado; atributos/perícias/resistências e estados críticos legíveis; formulário preserva draft; narrativas/identidade não são omitidas.
- Testes: Mapeamento dos campos da ficha, rolagem contextual, PV temporários separados, 0 PV, condições, fonte de bônus e reload real.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CHAR-003, UI-004. Passo principal: 05.

## CHAR-003 — Wizard de criação e seleção

- ID: `CHAR-003`
- Título: Wizard de criação e seleção.
- Status: `DONE` — revisão focal aceita em `2026-09-11T19:11:00-04:00`.
- Responsável: `/root/build_character_creation_wizard`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/features/character/creation src/features/character/selection` passou (5/5); `npm run typecheck` e `git diff --check` passaram.
- Prioridade: P1.
- Dependências: CHAR-001, CHAR-002.
- Bloqueia: CORE-002, DATA-006.
- Escopo: Criar etapas navegáveis com escolhas, validação, resumo, confirmação e save inicial único; retomar draft explicitamente.
- Arquivos próprios: `src/features/character/creation/**`; `src/features/character/selection/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/personagem/criacao-personagem.md`; `src/domain/character/creation/**`; `src/application/character/**`; `src/components/ui/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Voltar preserva escolhas compatíveis; conclusão só após validação e commit; falha não cria múltiplas fichas; seletores usam IDs estáveis.
- Testes: Fluxo completo por classe representativa, erro em cada etapa, alterar raça/classe, repetir confirmar e falha de persistência.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CORE-002, DATA-006. Passo principal: 07.

## CHAR-004 — Progressão e escolhas de nível

- ID: `CHAR-004`
- Título: Progressão e escolhas de nível.
- Status: `DONE` — revisão focal aceita em `2026-09-11T19:22:00-04:00`.
- Responsável: `/root/build_character_creation_wizard` (lane reutilizada).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/domain/character/progression src/features/character/progression` passou (6/6); `npm run typecheck` e `git diff --check` passaram.
- Prioridade: P1.
- Dependências: CHAR-001, DATA-005.
- Bloqueia: CORE-002, DATA-006, QA-001.
- Escopo: Implementar progressão de nível/XP e resolução de escolhas, atualização de recursos/PV/capacidades; opções posteriores ficam delimitadas.
- Arquivos próprios: `src/domain/character/progression/**`; `src/features/character/progression/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/personagem/progressao.md`; `docs/criacao/regras/multiclasses.md`; `src/domain/contracts/**`; `src/data/progression/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Prévia lista ganhos e escolhas; commit único após resolução; valores não sobrescrevem recursos atuais sem política; opções não suportadas não aparecem como prontas.
- Testes: Limiares XP, níveis consecutivos, PV por método, troca/adição de escolhas, tentativa de salto sem decisões e rollback de falha.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CORE-002, DATA-006, QA-001. Passo principal: 08.

## CHAR-005 — Exportação PDF da ficha

- ID: `CHAR-005`
- Título: Exportação PDF da ficha.
- Status: `DONE` — tradução e quarta página revisadas em 15/12/2026.
- Responsável: `/root/character_pdf_export`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `medium`; Claude Code indisponível conforme override vigente.
- Workspace: branch `main`, workspace compartilhado; revisão-base `da191a3155d7b759c5f8754073285fed1f375a13`.
- Prioridade: P1.
- Dependências: CHAR-002, UI-002.
- Bloqueia: nenhuma.
- Escopo: Preencher o formulário PDF anexado, preservar seu visual, acrescentar páginas para dados excedentes e ajustar a posição do botão.
- Arquivos próprios: `src/features/character/sheet/**`; integração autorizada em `src/app/router.tsx`.
- Testes: Validação autorizada em 15/12/2026.
- Critério de aceite: PDF exportado a partir do formulário original. Botão após o inventário, largura total no celular e alinhado à esquerda no desktop.
- Evidência: download do AcroForm original preenchido via `pdf-lib` no navegador. Chromium confirmou botão após inventário e responsividade. Exportação respeita `hideRace`, `hideClass` e `hideBackground`; tendências são localizadas em português, por exemplo `true-neutral` → `Neutro`. Typecheck passou e teste focal passou 17/17.
- Handoff: 27 testes focados e build passaram. Chromium validou equipamento sem estado, proficiências em português e Monge / Caminho da Sombra com Sabedoria. Prévia de quatro páginas revisada; texto longo continua em páginas com o mesmo cabeçalho. Caminho da rota devolvido a UI-002. Passo principal: 05.

## SPELL-001 — Catálogo de magias e acesso

- ID: `SPELL-001`
- Título: Catálogo de magias e acesso.
- Status: `DONE` — revisão do coordenador aceita em `2026-09-11T18:39:00-04:00`.
- Responsável: `/root/build_spell_content_retry`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `src/data/spells/**`; `npx vitest run src/data/spells` passou (5/5); `git diff --check` passou. Catálogo cobre seis registros canônicos e declara `partial` para as demais magias, sem fabricar dados.
- Prioridade: P1.
- Dependências: DATA-002.
- Bloqueia: CHAR-001, SPELL-002, COMP-001.
- Escopo: Codificar dados estruturados de magias/truques, listas por classe e referências conforme fonte; conteúdo narrativo integral fora do requisito.
- Arquivos próprios: `src/data/spells/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/magia/schema-magia.md`; `docs/criacao/magia/classes/**`; `docs/criacao/magia/truques.md`; `src/domain/contracts/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: IDs, nível/escola/componentes/tempo/alcance/duração/concentração/ritual e fonte completos ou explicitamente pendentes; conhecido/preparado não guardado na definição.
- Testes: Validação do schema, links de classe, componentes com custo/consumo, nível zero, concentração/ritual e fontes ausentes.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CHAR-001, SPELL-002, COMP-001. Passo principal: 10.

## ITEM-001 — Catálogo de equipamentos

- ID: `ITEM-001`
- Título: Catálogo de equipamentos.
- Status: `DONE` — checksum publicado atualizado; validação do pack passou em 17/12/2026.
- Responsável: `/root/build_equipment_content`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Reserva/heartbeat: handoff temporário para o manifesto concluído em `2026-12-17`; caminho devolvido a DATA-002.
- Prioridade: P1.
- Dependências: DATA-002.
- Bloqueia: CHAR-001, ITEM-002, COMP-001.
- Escopo: Codificar armas, armaduras, escudos, ferramentas e itens com propriedades, peso/valor e fontes; quantidades pertencem ao inventário.
- Arquivos próprios: `src/data/equipment/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/equipamento/README.md`; `docs/criacao/equipamento/armas.md`; `docs/criacao/equipamento/armaduras.md`; `docs/criacao/equipamento/ferramentas.md`; `src/domain/contracts/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Propriedades de armas e fórmulas de armadura são dados tipados; escudo separado; unidades/moedas explícitas; itens não existem como estados globais mutáveis.
- Testes: IDs/propriedades válidas, unidade de peso, valor monetário, referência de proficiência e fórmula de armadura.
- Evidência: nome canônico de `leather-armor` agora é `Armadura de couro`; teste de catálogo valida nome e busca por “armadura”. Focal 4/4.
- Correção complementar: checksum `equipment` atualizado de `dc3203c4` para `b7536b8a`; validação do pack 13/13 e integração do pack 4/4.
- Handoff: correção integrada. Consumidores seguem liberados: CHAR-001, ITEM-002, COMP-001. Passo principal: 11.

## ITEM-002 — Domínio de inventário e equipamento

- ID: `ITEM-002`
- Título: Domínio de inventário e equipamento.
- Status: `DONE` — revisão focal aceita em `2026-09-11T18:45:00-04:00`.
- Responsável: `/root/build_inventory_domain`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/domain/inventory/inventory.test.ts` passou (8/8); `npm run typecheck` e `git diff --check` passaram.
- Prioridade: P1.
- Dependências: RULE-001, ITEM-001.
- Bloqueia: RULE-002, UI-004, QA-001.
- Escopo: Implementar instâncias, quantidade, moedas, equipamento ativo e cálculo de impacto no personagem; regras opcionais explicitamente configuradas.
- Arquivos próprios: `src/domain/inventory/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/equipamento/inventario.md`; `src/data/equipment/**`; `src/domain/contracts/**`; `src/domain/rules/derived/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Equipar/desequipar não muta definição; evita quantidade negativa; CA/propriedades/proficiência recalculadas por regras; carga variante só quando habilitada.
- Testes: Transferência/remoção do item equipado, quantidades fracionárias inválidas, moedas, armadura/escudo e regra opcional desligada.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: RULE-002, UI-004, QA-001. Passo principal: 11.

## RULE-002 — Combate, condições, descanso e morte

- ID: `RULE-002`
- Título: Combate, condições, descanso e morte.
- Status: `DONE` — revisão focal aceita em `2026-09-11T19:00:00-04:00`.
- Responsável: `/root/build_combat_rules`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/domain/rules/combat src/domain/rules/conditions src/domain/rules/rest` passou (7/7); `npm run typecheck` e `git diff --check` passaram. Handoff obrigatório: DATA-002 publica `src/data/conditions/**` no rule pack.
- Prioridade: P0.
- Dependências: RULE-001, ITEM-002, DATA-005.
- Bloqueia: SPELL-002, UI-003, COMP-001, QA-001.
- Escopo: Implementar transições puras para ataque/dano/cura, temporários, resistências, condições, concentração sob dano, morte e descansos; nenhuma resolução automática de alvo desconhecido.
- Arquivos próprios: `src/domain/rules/combat/**`; `src/domain/rules/conditions/**`; `src/domain/rules/rest/**`; `src/data/conditions/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/regras/**`; `docs/criacao/magia/concentracao.md`; `src/domain/contracts/**`; `src/domain/inventory/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: RuleResult descreve efeitos e fontes; dano/cura/0 PV e descanso são atômicos; concentração produz solicitação de teste/efeito conforme contrato; condições persistem por instância.
- Testes: Casos de dano/resistência/temporários, crítico, 0 PV, morte/estabilização, repetição de comando, descanso curto/longo e condições sobrepostas.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: SPELL-002, UI-003, COMP-001, QA-001. Passo principal: 09.

## SPELL-002 — Conjuração e recursos mágicos

- ID: `SPELL-002`
- Título: Conjuração e recursos mágicos.
- Status: `DONE` — revisão focal aceita em `2026-09-11T19:13:00-04:00`.
- Responsável: `/root/build_combat_rules` (lane reutilizada).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/domain/spells/spells.test.ts src/data/spells/spells.test.ts` passou (11/11); `npm run typecheck` e `git diff --check` passaram.
- Prioridade: P0.
- Dependências: RULE-001, RULE-002, SPELL-001, DATA-005.
- Bloqueia: UI-003, QA-001.
- Escopo: Implementar acesso/preparação, slots, Pact Magic, ritual, componentes e concentração; escalar efeitos só conforme fonte suportada.
- Arquivos próprios: `src/domain/spells/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/magia/**`; `src/data/spells/**`; `src/domain/contracts/**`; `src/data/classes/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Origem de conjuração e pool de recursos explícitos; truque/ritual não consome slot indevido; cancelar/substituir concentração e falhar componente não perde recurso; regra pendente retorna indisponível.
- Testes: Preparado/conhecido, slot esgotado, nível superior, componentes consumidos, ritual por classe, Pact Magic e concentração substituída.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: UI-003, QA-001. Passo principal: 10.

## UI-003 — Página Ações e execução de capacidades

- ID: `UI-003`
- Título: Página Ações e execução de capacidades.
- Status: `DONE` — revisão focal aceita em `2026-09-11T19:23:00-04:00`.
- Responsável: `/root/build_combat_rules` (lane reutilizada).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/features/actions/Actions.test.tsx` passou (7/7); `npm run typecheck` e `git diff --check` passaram.
- Prioridade: P0.
- Dependências: UI-002, RULE-002, SPELL-002, STATE-001.
- Bloqueia: CORE-002.
- Escopo: Construir ataques, magia, recursos, itens utilizáveis, descanso e concentração como capacidades interativas; custo/efeito antes de confirmar.
- Arquivos próprios: `src/features/actions/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/interface/pagina-acoes.md`; `src/domain/contracts/**`; `src/application/character/**`; `src/components/ui/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Cada capacidade tem operações elegíveis, motivos de bloqueio e referência; clique duplo não duplica gasto; cancelamento preserva estado; origem mágica/slot explícitos.
- Testes: Ataque e dano separados, conjuração com substituição, recurso 0, descanso cancelado, falha commit, trocas de personagem e formas não suportadas.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CORE-002. Passo principal: 09.

## UI-004 — Interface de inventário

- ID: `UI-004`
- Título: Interface de inventário.
- Status: `DONE` — revisão focal aceita em `2026-09-11T18:53:00-04:00`.
- Responsável: `/root/build_inventory_ui`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/features/inventory` passou (7/7); `git diff --check` passou. Typecheck global adiado enquanto `RULE-002` estava em escrita.
- Prioridade: P1.
- Dependências: ITEM-002, CHAR-002.
- Bloqueia: CORE-002.
- Escopo: Gerenciar lista/tabela, quantidade, moedas e equipamento por instância, com efeitos explicados.
- Arquivos próprios: `src/features/inventory/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/interface/pagina-personagem.md`; `docs/criacao/equipamento/inventario.md`; `src/domain/inventory/**`; `src/components/ui/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Operações equivalentes em mobile/desktop; item equipado sempre identificado; remover equipado mostra efeito; peso/valor exibem unidade e regra ativa.
- Testes: Quantidade inválida, equipar e CA recalculada, ordenação preservando IDs, teclado, estado vazio e erro de gravação.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CORE-002. Passo principal: 11.

## MAP-001 — Mapas, anexos e marcadores

- ID: `MAP-001`
- Título: Mapas, anexos e marcadores.
- Status: `DONE` — revisão focal aceita em `2026-09-11T19:04:00-04:00`.
- Responsável: `/root/build_campaign_map`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/domain/campaign/maps/maps.test.ts src/features/journey/map/MapViewer.test.tsx` passou (6/6); `npm run typecheck` e `git diff --check` passaram.
- Prioridade: P1.
- Dependências: UI-002, STATE-001.
- Bloqueia: CORE-002, DATA-006.
- Escopo: Criar mapa local por imagem, pan/zoom, lista alternativa, locais/pins e posição opcional; dados por ports de campanha/anexos.
- Arquivos próprios: `src/features/journey/map/**`; `src/domain/campaign/maps/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/interface/mapa.md`; `src/domain/contracts/**`; `src/application/campaign/**`; `src/components/ui/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Coordenadas normalizadas independem do zoom; anexos validam tamanho/tipo; marker não apaga nota implicitamente; sem VTT/multiplayer.
- Testes: Round trip de marcador, resize, teclado, anexo ausente/grande/quota e consistência metadado+imagem.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CORE-002, DATA-006. Passo principal: 12.

## JOUR-001 — Campanha, diário, missões e NPCs

- ID: `JOUR-001`
- Título: Campanha, diário, missões e NPCs.
- Status: `DONE` — revisão focal aceita em `2026-09-11T19:12:00-04:00`.
- Responsável: `/root/build_campaign_map` (lane reutilizada).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/domain/campaign/journal src/features/journey/journal src/features/journey/campaign` passou (11/11); `npm run typecheck` e `git diff --check` passaram.
- Prioridade: P1.
- Dependências: UI-002, STATE-001.
- Bloqueia: CORE-002, DATA-006.
- Escopo: Criar campanha local, registros de sessão, notas, objetivos/NPCs e vínculos a locais; editor com draft e autosave.
- Arquivos próprios: `src/features/journey/journal/**`; `src/features/journey/campaign/**`; `src/domain/campaign/journal/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/interface/pagina-jornada.md`; `src/domain/contracts/**`; `src/application/campaign/**`; `src/components/ui/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Notas e campanha restauram offline; texto não executa HTML; objetivo concluído não concede XP; apagar campanha explicita alcance e backup.
- Testes: Edição/reload, vínculos ausentes, troca de campanha com draft, exclusão cancelada, concorrência e conteúdo malformado.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CORE-002, DATA-006. Passo principal: 12.

## COMP-001 — Compêndio local e favoritos

- ID: `COMP-001`
- Título: Compêndio local e favoritos.
- Status: `DONE` — cobertura do catálogo aceita em 2026-09-12 após publicar as nove categorias que antes apareciam como `Pendente`.
- Responsável: `/root/build_campaign_map`, `/root/build_combat_rules`, `/root/publish_rules_and_rest`, `/root/publish_combat_movement_adventure` e coordenador (integração/QA).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / high; revisão independente Claude Code `claude-sonnet`.
- Evidência: o catálogo passou de 1.319 para 1.383 entradas únicas: Regras (9), Combate (9), Atributos (6), Perícias (18), Descanso (6), Movimentação (7) e Aventura (9); Armas (37) e Armaduras (13) são recortes dos equipamentos. `QA-004-revalidacao-cobertura-compendio-2026-09-12.md` registra 24/24 testes focais, 533/533 completos, typecheck, build, diff check e smoke em 5183. Aventura declara cobertura mecânica parcial, sem campanhas, PNJs, mapas ou procedimentos do Mestre.
- Prioridade: P1.
- Dependências: UI-002, RULE-002, DATA-004, DATA-005, SPELL-001, ITEM-001.
- Bloqueia: CORE-002, PWA-001.
- Escopo: Construir índice/busca por nome/categoria/tags e detalhes referenciados, com carga por categoria e favoritos por IDs.
- Arquivos próprios: `src/features/compendium/**`; `src/application/compendium/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/interface/pagina-compendio.md`; `src/data/rulepacks/**`; `src/domain/contracts/**`; `src/components/ui/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Categorias planejadas navegáveis; alias Regras mesmo destino; busca local determinística; detalhe mostra fonte; favorito não altera definição nem concede habilidade.
- Testes: Acentos/caixa/tags, retorno preservando filtros, favorito órfão, categoria pendente, offline e carga inicial sem corpus integral.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: CORE-002, PWA-001. Passo principal: 13.

## CORE-002 — Integrar features e serviços reais

- ID: `CORE-002`
- Título: Integrar features e serviços reais.
- Status: `DONE` — integração reaceita em 2026-09-12: seleção, diário e gestão de dados estão montados com serviços reais; rotas e mesa 3D usam carregamento sob demanda.
- Responsável: `/root/build_combat_rules`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / high.
- Evidência: `QA-004-completude-2026-09-12.md` registra 17 arquivos/108 testes focais, 92 arquivos/586 testes completos, typecheck, build e diff check aprovados; smoke em 5184 confirmou `/character`, `/journey` e `/settings/data`, sem tocar 5173. A entrada ficou em 541815 bytes e `PhysicalDiceStage` (three/cannon-es) em chunk lazy separado.
- Prioridade: P0.
- Dependências: DICE-002, CHAR-003, CHAR-004, UI-003, UI-004, MAP-001, JOUR-001, COMP-001.
- Bloqueia: PWA-001, UI-005, QA-002.
- Escopo: Conectar factories/exports públicos das features aos serviços e rotas, sem editar interior de módulos alheios; remover substitutos de integração.
- Arquivos próprios: `src/app/feature-registry.ts`; na etapa de adoção posterior ao registry, `src/app/bootstrap.tsx`; `src/app/router.tsx`; testes focais em `src/app/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `src/app/bootstrap.tsx`; `src/app/router.tsx`; `src/application/ports/**`; `src/domain/contracts/**`; `src/features/**`; `docs/criacao/swarm/HANDOFF.md`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Quatro destinos exercitam engines e repositories reais; fixtures/mocks não mascaram ausência de persistência ou custo; bootstrap e roteador adotam o registry por composição explícita; fronteiras de importação respeitadas.
- Testes: Smoke integrado criar→rolar→agir→nota→recarregar e checagem dos imports; regressões encaminhadas ao dono do módulo.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: PWA-001, UI-005, QA-002. Passo principal: 18.

### Retomada de integração — aceite em 2026-09-12

- `/root/wire_missing_surfaces` publicou seleção de personagem, diário e backup/importação no roteador com serviços reais, preservando rotas profundas, foco e dados locais. A QA confirmou o carregamento do diário e a superfície de backup/importação navegável, sem APIs inventadas.

## DATA-006 — Backup, migrações e recuperação completa

- ID: `DATA-006`
- Título: Backup, migrações e recuperação completa.
- Status: `DONE` — revisão focal aceita em `2026-09-11T19:33:00-04:00`.
- Responsável: `/root/build_character_creation_wizard` (lane reutilizada).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/application/transfer src/infrastructure/persistence/migrations src/features/data-management` passou (6/6); `npm run typecheck` e `git diff --check` passaram.
- Prioridade: P0.
- Dependências: DATA-003, CHAR-003, CHAR-004, JOUR-001, MAP-001.
- Bloqueia: PWA-001, QA-002.
- Escopo: Completar import/export versionados de personagem/campanha com anexos, validação, migrações, reset seletivo/completo e recuperação de corrupção.
- Arquivos próprios: `src/infrastructure/persistence/migrations/**`; `src/application/transfer/**`; `src/features/data-management/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/08-PERSISTENCIA-LOCAL.md`; `docs/criacao/dados/migracoes.md`; `src/application/ports/**`; `src/domain/contracts/**`; `src/infrastructure/persistence/indexeddb/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Exportação→importação preserva identidade/vínculos conforme política; versão futura rejeitada sem apagar dados; import preview define conflito antes do commit; reset próprio preserva outros agregados.
- Testes: Round trip real com anexos, migrações encadeadas, JSON inválido/malicioso, IDs colidentes, quota, corrupção, falha atômica e backup manual.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: PWA-001, QA-002. Passo principal: 14.

## PWA-001 — Instalação, cache e atualização offline

- ID: `PWA-001`
- Título: Instalação, cache e atualização offline.
- Status: `DONE` — worker e adoção por bootstrap aceitos em `2026-09-11T19:43:00-04:00`.
- Responsável: `/root/build_combat_rules` (lane reutilizada).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run src/app/bootstrap.test.tsx src/infrastructure/pwa/pwa.test.ts` passou (13/13); `npm run typecheck` e `git diff --check` passaram. Atualização espera decisão explícita do host/UI.
- Prioridade: P0.
- Dependências: CORE-002, DATA-006, COMP-001.
- Bloqueia: UI-005, QA-003.
- Escopo: Adicionar manifest/ícones e service worker versionado, shell/corpus necessário offline, fallback e atualização segura sem reload forçado.
- Arquivos próprios: `src/infrastructure/pwa/**`; `public/manifest.webmanifest`; `public/icons/**`; `public/offline.html`; na adoção posterior ao worker, `src/app/bootstrap.tsx`; `index.html`; testes focais em `src/app/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/07-PWA-OFFLINE.md`; `src/app/bootstrap.tsx`; `vite.config.ts`; `src/application/transfer/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Instalação orientada por plataforma; worker é registrado pela composição; rotas profundas e sessão funcionam offline após preparo; atualização espera operação/salvamento; dados IndexedDB não são apagados por limpeza de cache.
- Testes: Primeira instalação, relaunch sem rede, asset antigo, atualização com draft, falta de storage, Safari/iOS e Android/desktop em matriz documentada.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: UI-005, QA-003. Passo principal: 15.

## UI-005 — Auditoria responsiva e orçamento visual

- ID: `UI-005`
- Título: Auditoria responsiva e orçamento visual.
- Status: `DONE` — correção do overflow e matriz aceita em `2026-09-11T20:04:00-04:00`.
- Responsável: `/root/build_character_creation_wizard` (lane reutilizada).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: matriz Playwright em 4 destinos × 5 larguras passou (20/20); correção mínima em CSS do compêndio; `npm run typecheck` e `git diff --check` passaram. Limites reais restantes estão em `docs/implementacao/responsividade/QA-002.md`.
- Prioridade: P1.
- Dependências: CORE-002, PWA-001.
- Bloqueia: A11Y-001.
- Escopo: Provar layouts mobile/tablet/desktop e documentar correções por proprietário; esta tarefa não edita CSS/feature alheia.
- Arquivos próprios: `tests/responsive/**`; `docs/implementacao/responsividade/**`; após achado reproduzido, somente `src/features/compendium/compendium.module.css` e `src/components/layout/layout.module.css` para a correção correspondente.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/06-RESPONSIVIDADE.md`; `docs/criacao/04-WIREFRAMES.md`; `src/components/layout/**`; `src/features/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: 320–1440 CSS px, paisagem e zoom sem controle encoberto; quatro destinos invariáveis; dados/mapa funcionam sem hover; correções aceitas pelos owners.
- Testes: Cenários visuais e interativos: header/FAB/safe area, textos longos, teclado virtual, tabelas e alteração de breakpoint durante edição.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: A11Y-001. Passo principal: 16.

## A11Y-001 — Auditoria de acessibilidade

- ID: `A11Y-001`
- Título: Auditoria de acessibilidade.
- Status: `DONE` — R3-03/R4-01 aceitos na rodada 5 de QA-004 em 2026-09-12: mount frio alcança o skip link e navegação interna foca o novo título.
- Responsável: `/root/fix_initial_skip_focus`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / medium.
- Evidência: 9 testes focais AppShell/a11y passaram, typecheck e diff check passaram; QA-004 confirmou no Chromium o primeiro Tab, foco no novo título e retorno do diálogo. Limites estão em `docs/implementacao/acessibilidade/A11Y-001.md`.
- Prioridade: P1.
- Dependências: UI-005.
- Bloqueia: QA-004.
- Escopo: Executar plano AA e acessibilidade manual, registrando correções por owner; relatórios/testes exclusivos.
- Arquivos próprios: `tests/accessibility/**`; `docs/implementacao/acessibilidade/**`; após achado real reproduzido, somente `src/features/dice/DiceOverlay.tsx`; `src/features/dice/DiceOverlay.test.tsx`; `src/components/ui/feedback/internal/useReturnFocus.ts`; `src/components/ui/feedback/AppModal/AppModal.test.tsx` para a correção de retorno de foco.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/13-ACESSIBILIDADE.md`; `src/components/ui/**`; `src/features/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Teclado/foco/leitor de tela/contraste/zoom/reduced motion provados nos fluxos críticos; limitações explicitadas; sem declaração baseada só em scanner.
- Testes: Percurso completo sem mouse, diálogos/retorno de foco, dados anunciados uma vez, mapa por lista, 200/400% e contrastes reais.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: QA-004. Passo principal: 17.

## QA-001 — Prova determinística de regras

- ID: `QA-001`
- Título: Prova determinística de regras.
- Status: `DONE` — revisão focal aceita em `2026-09-11T20:02:00-04:00`.
- Responsável: `/root/build_campaign_map` (lane reutilizada).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run tests/rules/transversal-rules.test.ts` passou (6/6); `npm run typecheck` e `git diff --check` passaram.
- Prioridade: P0.
- Dependências: RULE-002, SPELL-002, ITEM-002, CHAR-004.
- Bloqueia: QA-004.
- Escopo: Construir suíte transversal de cenários rastreáveis à fonte para engine, dados, magia, progressão e equipamento.
- Arquivos próprios: `tests/rules/**`; `tests/fixtures/rules/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/12-TESTES.md`; `docs/criacao/regras/**`; `docs/criacao/magia/**`; `src/domain/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Casos de referência independentes da implementação com RNG controlado; pendências não viram expectativas inventadas; suite demonstra fórmulas, exceções e interações.
- Testes: Limites e combinações de proficiência/CA, dano/concentração/morte, descanso/Pact Magic, slots/ritual e nível/equipamento.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: QA-004. Passo principal: 18.

## QA-002 — Integração de sessão e persistência

- ID: `QA-002`
- Título: Integração de sessão e persistência.
- Status: `DONE` — revisão focal aceita em `2026-09-11T19:38:00-04:00`.
- Responsável: `/root/build_character_creation_wizard` (lane reutilizada).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npx vitest run tests/integration/session-persistence.integration.test.ts` passou (6/6); `git diff --check` passou. O typecheck global aguarda conclusão do PWA em escrita.
- Prioridade: P0.
- Dependências: CORE-002, DATA-006.
- Bloqueia: QA-003.
- Escopo: Provar fluxos completos com banco real de teste e múltiplas abas; capturar evidência de atomicidade e recuperação.
- Arquivos próprios: `tests/integration/**`; `tests/fixtures/backups/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/12-TESTES.md`; `docs/criacao/08-PERSISTENCIA-LOCAL.md`; `src/app/**`; `src/application/**`; `src/infrastructure/persistence/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Sessão persiste após recarga; conflitos/quota não perdem original; export/import campanha inclui anexos; nenhum mock conta como prova ponta a ponta.
- Testes: Criar, dano/cura, rolar, conjurar, inventário, nota/mapa, reload, duas abas, migração falha e reset seletivo.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: QA-003. Passo principal: 18.

## QA-003 — Prova de offline e atualização

- ID: `QA-003`
- Título: Prova de offline e atualização.
- Status: `DONE` — revisão focal aceita em `2026-09-11T19:48:00-04:00`.
- Responsável: `/root/build_combat_rules` (lane reutilizada).
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / `high`; Claude Code indisponível.
- Evidência: `npm run build` passou; `npx vitest run tests/offline/production-artifact.test.ts src/infrastructure/pwa/pwa.test.ts` passou (9/9); Chromium validou artifact em preview 4174 sem tocar 5173. Limites de update real estão em `docs/implementacao/offline/QA-003-evidence.md`.
- Prioridade: P0.
- Dependências: PWA-001, QA-002.
- Bloqueia: QA-004.
- Escopo: Validar PWA no artefato de produção, eventos de atualização e recuperação com rede desligada.
- Arquivos próprios: `tests/offline/**`; `docs/implementacao/offline/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/07-PWA-OFFLINE.md`; `src/infrastructure/pwa/**`; `tests/integration/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Shell e conteúdo necessário disponíveis offline; recarga profunda funciona; nova versão não apaga storage/draft; versões/plataformas da prova registradas.
- Testes: Cold/warm start, airplane mode, asset desatualizado, ativação adiada, falha cache e sessão durante atualização.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: QA-004. Passo principal: 18.

## QA-004 — Aceite final integrado

- ID: `QA-004`
- Título: Aceite final integrado.
- Status: `DONE` — aceite local integrado revalidado em 2026-09-12, inclusive para rascunhos de diário, chunks lazy offline e guarda global de erro.
- Rodada 2 (2026-09-11T23:10-04:00): criação de personagem ligada de ponta a ponta pelo coordenador (`creationService` real + wizard montado em `/character/create`, provado ao vivo — "Etapa 1 de 9: Identidade"; raça/classe ficam vazias até DATA-004/005 saírem do placeholder, limitação de conteúdo, não de wiring). Dano/cura manual ganharam valor real digitável (antes fixo em 5); ataque ganhou campo de CA do alvo real (antes sempre `needsInput`). Dispatchers de Campanha/Registros/Diário implementados (`src/application/campaign/{campaign-dispatcher,campaign-record-dispatcher,journal-dispatcher}.ts`) e ligados; `CampaignPanel`/`CampaignRecords` (quests/NPCs) funcionam de graça via `campaign.quests`/`campaign.npcs` já expostos pelo componente `JourneyCampaign`. Provado ao vivo: criar campanha real → "Ativa: Campanha de teste" persistido. 520/520 testes, typecheck e build limpos.
  Pendente após rodada 2: Diário (`JournalWorkspace`/`JournalEditor`) ainda não montado no router (coleção separada da campanha, exige fetch assíncrono próprio); `CharacterSelection`/`DataManagementPanel` (export/import) nunca montados em nenhuma rota; recursos de personagem/features de classe (`spend-resource`) sem resolvedor de domínio; uso de item consumível não coberto; exclusão de campanha com conteúdo não é atômica (sem UnitOfWork); conteúdo de raças/classes/magias/equipamento ainda placeholder (DATA-004/005/SPELL-001/ITEM-001).
- Responsável: coordenador; revalidação e R3-01 em `/root/build_campaign_map`, R3-02 em `/root/build_combat_rules`, R3-03 em `/root/fix_initial_skip_focus`.
- Lane/modelo/esforço: coordenador `gpt-5.6-sol` / high; Codex `gpt-5.6-luna` / medium ou high; revisão independente Claude Code `claude-sonnet`.
- Prioridade: P0.
- Dependências: QA-001, QA-003, A11Y-001.
- Bloqueia: REL-001.
- Escopo: Consolidar matriz de aceite, riscos, performance em dispositivo representativo e regressões remanescentes; sem editar funcionalidades.
- Arquivos próprios: `docs/implementacao/qa/**`; `tests/acceptance/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/swarm/QA.md`; `docs/criacao/swarm/CHECKPOINTS.md`; `tests/rules/**`; `tests/integration/**`; `tests/offline/**`; `tests/accessibility/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Todos gates obrigatórios têm prova e revisão; nenhuma pendência bloqueadora marcada resolvida por mock; features limitadas explicitamente expostas; ausência de backend confirmada.
- Testes: Roteiro de sessão real, orçamento de carga/compêndio/imagem, uso de memória e regressões dos achados corrigidos.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: REL-001. Passo principal: 18.

### Retomada de completude — 2026-09-12

- Aceite: gasto de recurso de classe via `spend-resource`, uso de consumível com comando e persistência, exclusão `campaign-and-content` atômica, telas montadas e divisão de bundle por rota foram verificados em `docs/implementacao/qa/QA-004-completude-2026-09-12.md`.
- Evidência: 17 arquivos/110 testes focais, 92 arquivos/588 testes completos, typecheck, build e `git diff --check` passaram; smoke em 5184 e preview de produção em 5185 confirmaram rotas, overlay desktop/móvel, lazy load do dado físico e reutilização offline de chunk `/assets/`. A entrada final de 541932 bytes ficou dentro do limite de 642400; 5173 não foi usada.
- Limites preservados: nenhum comando inventa regra de mesa/fonte. Conteúdo parcial e as 19 decisões em `decisoes/PENDENCIAS.md` continuam explícitos e sem inferência. Android/iOS físicos, Safari, leitor de tela nativo, zoom físico, CAS entre abas reais e atualização do worker em sessão real exigem ambientes externos.

### Revalidação PWA — 2026-09-12

- Aceite: a atualização PWA permanece bloqueada para diário `dirty`/`saving`/`conflict`/`error` e libera em `clean`/`saved`; chunks já requisitados em `/assets/` são reutilizados offline, sem cache dinâmico de navegação ou API.
- Evidência: 20 testes locais de PWA/diário, revalidação QA focal 17 arquivos/110 testes, suíte completa 92 arquivos/588 testes, typecheck, build e diff check passaram. Smoke em 5184 e preview de produção em 5185 confirmaram o fluxo; processos auxiliares foram encerrados e 5173 não foi tocada.
- Correção aceita: a guarda geral em `bootstrap.tsx` agora lista `error`, mesmo quando o store informa `hasPendingChanges: false`. O teste focal 8/8, a suíte completa, typecheck, build e diff check passaram; a entrada final é 541932 bytes.

### Rodada 3 — revalidação bloqueada (2026-09-12)

- Evidência: `docs/implementacao/qa/QA-004-revalidacao-2026-09-12.md`. `npm test` passou (86 arquivos, 520 testes), typecheck, build e `git diff --check` passaram; preview isolado em 5183, sem uso da porta 5173; matriz de aceite saiu `0`; recarga offline do compêndio passou.
- R3-01 — `COMP-001` reaberto para `/root/build_campaign_map`: `/compendium` recebe filtros estáticos e nenhum callback de busca/seleção; digitar `adaga` nem selecionar um resultado atualiza a UI. Ownership: `src/app/router.tsx`, testes de router/compêndio e somente os props de Compendium indispensáveis.
- R3-02 — `CORE-002` reaberto para `/root/build_combat_rules`: campanha criada existe no IndexedDB, mas não volta ativa após reload porque o bootstrap não a hidrata. Ownership: bootstrap e serviço/testes de campanha necessários à restauração.
- R3-03 — `A11Y-001` reaberto para `/root/fix_initial_skip_focus`: `AppShell` foca `h1#route-title` já no mount inicial; o primeiro Tab ignora o skip link. Ownership: AppShell e testes focais de acessibilidade.
- R3-04 — risco não bloqueador: o badge de offline no compêndio é estático; a revalidação observou worker e cache ativos, mas não simulou ausência de suporte/registro. Manter explícito na entrega se não houver estado verificável.

### Rodada 4 — revalidação bloqueada (2026-09-12)

- Evidência: `docs/implementacao/qa/QA-004-revalidacao-rodada4-2026-09-12.md`. `npm test` passou (87 arquivos, 526 testes), typecheck, build e `git diff --check` passaram; preview isolado em 5183 e matriz de aceite saíram limpos. R3-01 (busca/detalhe do Compêndio), R3-02 (campanha após reload), R3-03 (primeiro Tab), dado persistido e PWA offline foram provados no build.
- R4-01 — `A11Y-001` permanece reaberto para `/root/fix_initial_skip_focus`: no mount frio o skip link é correto, mas após clicar navegação interna o `h1` existe sem ser programaticamente focável, e o foco fica no botão da navegação. Ownership: AppShell e testes focais de acessibilidade; preservar os dois comportamentos.

### Rodada 5 — aceite concedido (2026-09-12)

- Evidência: `docs/implementacao/qa/QA-004-revalidacao-rodada5-2026-09-12.md`. `npm test` passou (87 arquivos, 526 testes), typecheck, build e `git diff --check` passaram; preview isolado em 5183 e matriz de aceite saíram limpos, sem tocar a porta 5173.
- R4-01 aceito: no navegador real, o mount frio deixa o primeiro Tab no skip link; `/` → `/compendium` move o foco para `h1#compendium-title`; o diálogo de dados devolve foco ao abridor. Compêndio, campanha após reload, histórico de dado e PWA offline também foram provados no build.
- Limitações não bloqueadoras para REL-001: sem backend; backup/importação e diário/anexos não estão provados na UI; plataforma móvel, leitores de tela nativos, zoom real, CAS entre abas e atualização do worker durante draft não foram exercitados. O badge offline ainda é estático fora do cenário cacheado comprovado.

### Rodada 6 — cobertura do Compêndio aceita (2026-09-12)

- Evidência: `docs/implementacao/qa/QA-004-revalidacao-cobertura-compendio-2026-09-12.md`. Os testes focais passaram 24/24; a suíte completa passou 88 arquivos/533 testes; typecheck, build e `git diff --check` passaram. A prévia isolada em 5183 confirmou as nove categorias sem `Pendente`, fonte e favorito de verbete estático, e subconjuntos isolados de Armas/Armaduras. A porta 5173 permaneceu intocada.
- Aceite: `COMP-001`, `QA-004` e `REL-001` podem ser concluídos. Aventura fica declarada como cobertura mecânica parcial; o 404 local de `favicon.ico` não afetou nenhuma rota ou gate.

## REL-001 — Polimento documental e entrega futura

- ID: `REL-001`
- Título: Polimento documental e entrega futura.
- Status: `DONE` — documentação de entrega atualizada e revisada a partir do aceite integrado em 2026-09-12.
- Responsável: `/root/update_release_coverage_docs` e coordenador.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / medium.
- Evidência: `docs/implementacao/entrega/{README,RELEASE-NOTES,CHECKLIST}.md` registra as rotas montadas, backup/importação pela UI, `spend-resource`, `consume-item`, transação atômica e divisão do dado 3D; preserva 1.383 entradas, conteúdo parcial, limites de PWA e as 19 decisões sem resposta. A revisão referencia o aceite local em `QA-004-completude-2026-09-12.md` e não anuncia prova física inexistente.
- Prioridade: P1.
- Dependências: QA-004.
- Bloqueia: nenhuma; encerra entrega.
- Escopo: Consolidar instruções de uso/backup/instalação, release notes e pendências; ajustes de UI/código retornam ao owner e gate afetado.
- Arquivos próprios: `docs/implementacao/entrega/**`.
- Arquivos somente leitura: `docs/criacao/00-START-HERE.md`; `docs/criacao/09-MODELO-DE-DADOS.md`; `docs/criacao/10-RULES-ENGINE.md`; `docs/criacao/11-DICE-ENGINE.md`; `docs/criacao/dados/schemas.md`; `docs/criacao/swarm/AGENT-PROTOCOL.md`; `docs/criacao/02-ESCOPO.md`; `docs/implementacao/qa/**`; `docs/implementacao/offline/**`; `docs/implementacao/acessibilidade/**`.
- Arquivos proibidos: todo caminho fora dos arquivos próprios, inclusive documentos canônicos de contratos, outras features, catálogos e configurações; mudança cruzada via handoff. O agente não altera este registro diretamente: coordenador é o único escritor do status.
- Critério de aceite: Entrega descreve versão/pack, limites, backup manual e prova; nenhum item planejado é anunciado como implementado; correção tardia reabre validação afetada.
- Testes: Checklist editorial de comportamento demonstrado, caminhos de recuperação e correspondência entre release notes e evidências.
- Handoff: entregar exports públicos/contratos usados, arquivos tocados, casos provados com comandos/resultados, limitações e pendências ao coordenador; consumidores destravados somente após revisão e `DONE`: entrega final. Passo principal: 19.

## Expansão offline-first e acabamento visual

Esta fase substitui o limite de escopo local-only por solicitação explícita do usuário. A escrita local continua imediata; serviços remotos entram como sincronização assíncrona e nunca como pré-condição para uso offline.

## DATA-007 — Integridade referencial local

- ID: `DATA-007`
- Status: `DONE` — integridade local aceita antes de qualquer replicação remota.
- Responsável: Claude Sonnet e `/root/validate_local_relationships`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / high.
- Dependências: DATA-003, DATA-006.
- Bloqueia: CLOUD-001, RULE-003.
- Escopo: Tornar consistentes personagem↔campanha, mapas↔campanha/assets, reset seletivo e backup/importação; preservar CAS e atomicidade.
- Arquivos próprios: `src/infrastructure/persistence/indexeddb/**`; `src/application/transfer/**`; testes focais correspondentes.
- Critério de aceite: nenhuma relação pendente após delete/reset/import; filtros de campanha não vazam mapas; copy/replace são distintos e recuperáveis.
- Evidência: 32 testes focais, typecheck e diff check passaram; delete/reset agora preservam personagens, campanhas, maps, assets, drafts, recibos, histórico e recovery de modo transacional.

## CLOUD-001 — Contas, Firebase e sincronização offline-first

- ID: `CLOUD-001`
- Status: `BLOCKED` — implementação e QA local aceitas; ativação/publicação do projeto Firebase ainda é externa.
- Responsável: coordenador; Console Firebase pelo usuário.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / high; override atual mantém Claude Code indisponível.
- Dependências: DATA-007.
- Bloqueia: QA-005.
- Escopo: Auth, vínculo mestre/jogadores, Firestore/Storage, outbox local, CAS remoto, conflitos explícitos e migração opt-in sem retirar IndexedDB como escrita imediata.
- Critério de aceite: operação offline local, reconexão assíncrona idempotente, membership protegido por regra e nenhum overwrite silencioso.
- Evidência: Auth/local identity, outbox transacional, push/pull com hidratação idempotente, memberships, sessões, assets com hash, cleanup remoto retomável e regras Firestore/Storage validados por testes/emulador. Aceite local: 122 arquivos e 760 testes, typecheck, build e diff check; browser validou criação, vínculo, presença persistida, 1440/320 e PWA com cache aquecido.
- Bloqueio externo: habilitar Authentication (Email/Senha), Firestore e Storage; autorizar domínio; publicar `firestore.rules`, `storage.rules` e índices; então validar duas contas reais e sincronização entre dispositivos.

## THEME-001 — Identidade preto e carmim

- ID: `THEME-001`
- Status: `DONE` — tokens e superfícies de todas as rotas revalidados em desktop/mobile.
- Responsável: `/root/refactor_crimson_theme`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / high.
- Dependências: UI-001, UI-002.
- Bloqueia: QA-005.
- Escopo: Fundo `#000`, superfícies vinho, carmim e contraste/foco AA em desktop e mobile, sem reduzir acessibilidade ou navegação.
- Arquivos próprios: `src/styles/**`; `src/components/ui/**`; `src/components/layout/**`; estilos de feature coordenados por handoff.
- Critério de aceite: tokens sem cinza-carvão como fundo, contraste testado, estados de controle consistentes e telas responsivas.
- Evidência: 159 testes de UI/styles, 80 de contraste e smoke em 320/390 px passaram; `scrollWidth === innerWidth` nas rotas auditadas.

## DICE-003 — Catálogo 3D e orçamento de renderização

- ID: `DICE-003`
- Status: `DONE` — catálogo, contrato e orçamento físico aceitos.
- Responsável: `/root/optimize_physical_dice`.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / high.
- Dependências: DICE-001, DICE-002.
- Bloqueia: QA-005.
- Escopo: Usar de forma consistente os modelos de `public/dice`, suportar apenas faces com semântica explícita e reduzir custo de d100/mobile sem alterar resultado textual.
- Arquivos próprios: `src/domain/dice/**`; `src/domain/contracts/primitives.ts`; `src/features/dice/**`; testes focais.
- Critério de aceite: selector e engine concordam; cena pausa quando ociosa, respeita reduced motion e mantém foco/acessibilidade.
- Evidência: 108 testes focais, build, diff check e smoke d100/d120 desktop/mobile passaram; lista fechada cobre os 20 modelos de `public/dice`.

## RULE-003 — Correção de regras e relacionamentos derivados

- ID: `RULE-003`
- Status: `DONE` — correções de domínio, dispatcher e persistência aceitas.
- Responsável: `/root/repair_core_rules`, `/root/complete_rule_commands` e coordenador.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / high.
- Dependências: DATA-007, RULE-002, SPELL-002, ITEM-002.
- Bloqueia: QA-005.
- Escopo: Corrigir efeitos de magia, dano/morte/concentração, descanso, CA/inventário, ownership de recurso e dispatcher persistível de condições.
- Critério de aceite: resultados de domínio seguem fonte/contrato, preservam recibos e não automatizam decisões ainda pendentes.
- Evidência: 56 testes focais de comandos/regras, mais cobertura de combate, descanso, recursos, efeitos de magia, condições e criação Anão; suíte final, typecheck e build verdes.

## QA-005 — Aceite offline-first, visual e 3D

- ID: `QA-005`
- Status: `BLOCKED` — aceite local concluído; depende da ativação Firebase externa de CLOUD-001.
- Responsável: coordenador; Console Firebase pelo usuário.
- Lane/modelo/esforço: Codex `gpt-5.6-luna` / high.
- Dependências: CLOUD-001, THEME-001, DICE-003, RULE-003.
- Bloqueia: nenhuma.
- Escopo: testes de fluxo sessão→personagem→recurso→dado, reconexão, conflito, desktop/mobile e orçamento 3D em porta auxiliar.
- Evidência local: 122 arquivos/760 testes, typecheck, build e diff check; browser em portas auxiliares confirmou criação, Journey, vínculo personagem↔campanha, sessão/presença persistida, desktop 1440, mobile 320/390, d100/d120 e PWA cacheado offline.
- Bloqueio externo: confirmação com Firebase publicado e duas contas reais; matriz de dispositivos físicos permanece externa.

## Reabertura corretiva — QA de 04/10/2026

Pedido vigente: corrigir todos os problemas de `Testes/`, incluindo P1/P2 e regressões automatizadas. Revisão-base `948adc2cae6a2f42ae5ea3e069b72bcbd96fcb12`; checkout compartilhado `/home/jesus/Progetos/RPG`; início/heartbeat 2026-10-04T23:02:07-04:00. Aceites históricos acima não aprovam esta rodada. Claude indisponível conforme override ativo em AGENTS; fallback nativo `gpt-5.6-luna`, `xhigh`, profundidade 1, três workers. Testes/build/reteste autorizados pela sessão de QA e correção sem perguntas. Coordenador somente integra/revisa e mantém metadados.

Reservas disjuntas IN_PROGRESS, predecessores locais já aceitos:

| Executor | IDs reabertos / dependências | Escrita exclusiva temporária | Aceite e handoff |
| --- | --- | --- | --- |
| `/root/corrigir_colaboracao` | CLOUD-001, MAP-001, JOUR-001; DATA-007 local aceito | `src/features/journey/**`, `src/features/collaboration/**`, `src/features/account/**`, `src/application/collaboration/**`, `src/application/sync/**`, `src/application/assets/**`, `src/infrastructure/cloud/**`, `firestore.rules`, `storage.rules`, `firebase.json`; testes nesses paths | Palpite sem crash; mapa/diário compartilháveis, erros/status acionáveis; objetivos/missões acessíveis; regras preservam privacy. `Testes/correcao-colaboracao.md`. Publicação remota só após correção concreta validada e evidência de acesso autorizado. |
| `/root/corrigir_jogabilidade` | RULE-002/003, SPELL-002, UI-003, STATE-001, UI-002, CORE-001/002; contratos/dados existentes aceitos | `src/app/**`, `src/application/character/**`, `src/application/state/**`, `src/application/campaign/**`, `src/features/actions/**`, `src/domain/rules/**`, `src/domain/spells/**`, `src/domain/inventory/**`, `src/domain/character/**`; testes nesses paths | Morte conforme fonte; descanso correto/atualizado; executar prévias/ações/magia; vínculo jogador e finalização ficha; bootstrap/router/actions tests confiáveis. `Testes/correcao-jogabilidade.md`. Integra pedidos de router dos outros owners. |
| `/root/corrigir_interface` | CHAR-002/003, UI-001, COMP-001, DATA-006; domínio/repositories existentes aceitos | `src/features/character/creation/**`, `src/features/character/selection/**`, `src/features/character/sheet/**`, `src/features/compendium/**`, `src/application/compendium/**`, `src/features/data-management/**`, `src/application/transfer/**`, `src/components/ui/**`, `src/styles/**`; testes nesses paths | Wizard mobile legível/validado, alvos adequados, magia inicial coerente, copy/replace executáveis e atômicos, testes modal/compêndio válidos. `Testes/correcao-interface.md`. |

Paths fora das reservas requerem reserva explícita antes de edição. Um escritor por path; consumidores encaminham integração ao owner. Sem novas dependências, sem alterar dados reais ou inventar regras. QA-004/005 e REL-001 reabertos para revisão após produtores; desempenho/bundle e validação integrada serão alocados na segunda onda. DONE somente com diff revisado, provas focais e prova real pertinente; pendências externas permanecem explícitas.

Ajuste de reserva (04/10/2026): `corrigir_colaboracao` também possui `src/application/membership/**`, `src/application/session/**`, `src/application/campaign/**`, `src/domain/campaign/**`, `src/application/campaign-log/**`. Esses paths saem da reserva de jogabilidade (que não edita `src/application/campaign/**`). Integração bootstrap/router permanece com jogabilidade; contratos/ports não são transferidos automaticamente. Necessário pelo grafo atual de memberships/sessões e publicação de mapa.

Reserva adicional corrigir_colaboracao: `src/infrastructure/persistence/indexeddb/outbox-repository.ts` e `outbox-repository.test.ts`, recuperação de operações syncing abandonadas após reload. Nenhum outro adapter IndexedDB transferido. Coordenador identificou edição antes da reserva; regularizada sem conflito de writer, agente orientado a solicitar paths antes de futuras expansões.

Reserva adicional corrigir_jogabilidade: `src/data/classes/**` (inclui testes), escolhas iniciais de magia Bardo e grants/proficiências se necessário, conforme fonte/pack existente. Wizard continua corrigir_interface; assinatura integrada por handoff. Interface entregou 44 testes focais; revisão parcial, C13 escolhas de magia ainda pendente do domínio.

Segunda onda parcial — corrigir_interface continua writer de seus paths e recebe `vite.config.ts`, `src/features/dice/**`, `src/data/compendium/**`, `src/data/correto/**` exclusivamente para diagnóstico/redução de carga inicial (sem mudanças de conteúdo/regras). Pode produzir build/sourcemap diagnóstico com dependências existentes; não reduzir apenas nome/tamanho do entry se a carga inicial total permanecer igual. Bootstrap/router permanecem jogabilidade, integração via handoff. QA UI/backup mobile e produção permitida em dados sintéticos; viewport retornar ao original. Handoff adicional `Testes/correcao-performance.md`, evidências `Testes/evidencias/correcao-ui-*` e `correcao-performance-*`. No máximo três workers.

Reserva adicional corrigir_interface: `src/infrastructure/pwa/**` para preservar atualização/cache offline quando a divisão do bundle mudar, com prova de upgrade e cache aquecido; não mudar schema local.

Segunda onda jogabilidade: integração/triagem continua IN_PROGRESS; reserva adicional `src/data/rulepacks/manifest.ts` (checksum de classes alteradas, já revisado com 30 testes), `src/features/inventory/**`, `tests/setup.ts`, `tests/integration/**`, `tests/acceptance/**` para correções/provas pertinentes. Seus paths anteriores permanecem. Objetivo inclui zerar falhas bootstrap/router, sem diminuir cobertura/mascarar WebGL global; coordenar Dice/Compendium com interface. Suíte final/test/build em `Testes/evidencias/correcao-*`. QA jogador Chrome 4173 e colaboração com mestre ficam autorizados após build atual. Código/UI de terceiros segue ownership correspondente.

Reserva adicional corrigir_jogabilidade: `src/data/spells/**` para restaurar bônus/escala declarados na fonte local (Curar Ferimentos/Palavra Curativa), com manifesto/checksum e testes pertinentes. Sem liberação automática dos contratos; field existente preferível quando semântica suficiente.

Colaboração REVIEW (04/10/2026): typecheck/build e 79 testes focais passaram; emulador demonstrou mapas/diários 403 sem schemaVersion e 200 com envelope corrigido. Suíte integral durante alteração concorrente de catálogo falhou por checksum de spells ainda não atualizado pelo owner. Sem publicação remota. Segunda onda do mesmo executor: QA mestre real no IAB localhost5173 com sessão sintética existente, pareado ao QA jogador Chrome4173 de jogabilidade; sem novo writer de src/app. Handoff de validação `Testes/correcao-colaboracao.md` e capturas `evidencias/correcao-mestre-*`. Aceite depende da integração do router e prova de dupla conta.

Reserva adicional corrigir_jogabilidade: `src/components/layout/**` para corrigir estado de conexão do header (pending não equivale a live; erro de permissão não equivale a offline) e testes de composição. Journey/Collaboration continuam colaboração; props de sync integradas pelo router owner.

Transferência explícita para fechar performance: `src/app/bootstrap.tsx`, `src/app/bootstrap.test.tsx`, `src/app/feature-registry.ts`, `src/app/feature-registry.test.ts` e novo helper se necessário `src/app/lazy-compendium.ts` agora exclusivos de corrigir_interface; jogabilidade NÃO os edita, mantém router/routes/character-route-data e demais paths. Performance ainda IN_PROGRESS: entry 4471kB não reduziu carga; implementar lazy real sob esta reserva. QA Bardo encontrou 0 truques e 3 magias elegíveis, correção de conteúdo fica com jogabilidade; inventário 36px é jogabilidade em src/features/inventory/**. Backup copy/replace real precisa IAB (Chrome bloqueou upload file URI); persistência deve ser demonstrada.

Reserva adicional performance: `src/assets/icons/**` para corrigir alcance estático de Gi* sem alterar semântica/seleção de ícones; corrigir_interface mantém writer. `src/components/layout/**` segue jogabilidade: request de lazy DiceOverlay por handoff, não writer paralelo. Interface integra bootstrap/controller/Firebase/catalog conforme reserva; raiz continua sem implementar produto.

Reserva complementar formalizada — jogabilidade: `src/domain/contracts/definitions/spell.ts` para campo opcional compatível `bonusPerCastingSourceAbility` (os demais contratos não são transferidos); `src/data/rulepacks/phb-ptbr-local-2017/index.test.ts` e `tests/srd/relatorio.md` (relatório gerado pelos testes do catálogo alterado). Auditar todos consumidores do bônus de cura e regressões Bardo/Clérigo/ASI/upcast. Campo legado permanece compatível, sourceRefs continuam autoridade. Alterações atuais revisadas estruturalmente, aceite ainda depende de prova.

- Reserva complementar de correção C17: `public/pwa-worker.js` pertence exclusivamente a `corrigir_interface`, junto da política de cache PWA, para atualização verificável e compatível com chunks sob demanda.

- QA complementar IAB pela raiz: delegação dessa superfície tornou-se tecnicamente indisponível (`Browser is not available: iab` nos filhos); o IAB continua disponível na sessão principal. A raiz assume exclusivamente importação/backup e mestre visual pareado, conforme exceção quando não há delegação possível. Produto e gates de build/teste continuam com os owners. Evidências `Testes/evidencias/correcao-raiz-*` e capturas de mestre já realizadas.

- Recuperação 05/10: owners nativos encerraram com limite de uso confirmado. Sem delegação disponível, raiz assume somente correções restantes comprovadas e QA complementar; ownership anterior fica suspenso até retomada explícita. Primeira reserva exata: fluxo de importação em `src/app/router.tsx`, `src/app/bootstrap.tsx` e seus testes, por snapshot stale reproduzido após substituir backup. Não há novo worker ou mudança de modelo.

- 05/10 retomada após verificação oficial: ordinaryUsageAllowed=true, janela7%; colaboração/interface reativados, jogador anterior não pôde retomar (agent thread limit), substituído por `jogador_qa_final` Luna xhigh, limitado a Chrome e `Testes/correcao-jogador-final.md`/evidências respectivas. Produto volta aos owners. Interface reassume bootstrap com a correção flush/hydrate da raiz já aprovada no foco14 e recebe exclusivamente DataManagementRoute em router para fechamento de recovery/preview de backup. Demais trechos de router preservados; ninguém escreve esses paths em paralelo. Gate final completo reservado à interface quando cloud estiver estável.

- Interface: reserva adicional de `src/features/settings/SettingsPanel.tsx`, teste/tipos locais diretamente necessários e somente SettingsRoute em router, para acesso visível a Backup e recuperação usando navegação existente. Não autoriza outras seções do router.

- Recuperação de capacidade 05/10: ambos owners de produto encerraram novamente com Selected model is at capacity, confirmado por list_agents e tentativas repetidas no mesmo modelo permitido. Delegação de codificação indisponível; raiz assume exclusivamente CreateCharacterRoute em router.tsx/teste direto e CharacterCreationWizard.tsx/teste direto para ciclo seguro de draft já materializado. Nenhum overwrite de ficha existente; opção de cópia com novo ID; draft original preservado até criação concluída. Owners anteriores ficam suspensos nesses trechos até devolução explícita. QA jogador segue separado.

## Fechamento C05/C10 — revisão raiz

- C05 handoff53 focais/emulador aceitou nova regra, mas mapper legado sem scope ainda retornava raiz; revisão recusou aceite e devolveu namespace via operation.ownerUid autoritativo, teste legado com raiz de outro dono e callsite publishExisting ownerUid. Sem deploy antes desse reparo. Bootstrap portrait permanece cloud até handback.
- C10 QA integrada comprovou mutação antecipada de PV durante rolagem em revisão com confirmação bloqueada; Cancelar não desfaz. fechar_validacao corrige fluxo de prévia/slot/commit; depois assume handler dice bootstrap quando cloud devolver arquivo. Gate final depois de ambos estáveis.
- C18 mestre recebeu PV7/10 após reload; jogador recebeu Rodada2 e Em turno sem comandos de mestre. Captura completa correcao-mestre-pv-rodada-final.jpg verificada visualmente.

## Fechamento final — 05/10/2026

C05 privado aprovado local/remoto: regras publicadas, dois retratos novos owner correto, raízes de terceiros preservadas; GUI Sincronizado. C10 correção e QA passaram: revisão mostra slot/efeito, confirmação única aplica/gasta, cancelamento e roll isolado preservam PV/slot/reload. Correção de diagnóstico: a mutação legada registrada ocorreu após Confirmar execução; não se atribui à simples rolagem, pois controlador só registra histórico. Gate final1083/1 ignorado, typecheck/build0; assert do mock revisado e suíte repetida. Todos os owners concluíram/devolveram fonte; raiz revisou evidências e reindexou grafo8484/22208. C03 é a única pendência externa: bucket404 e billing false; nenhum compromisso financeiro autorizado. Estado de retomada em Testes/evidencias/correcao-fechamento-estado.json; não repetir matriz/gates sem mudança de fonte ou backend.

## Reabertura C03 — orientação base64 do usuário (05/10/2026)

Usuário reafirmou armazenamento dos mapas em base64. A premissa de Storage obrigatório foi rejeitada; MAP-001/CLOUD-001 e QA pertinente reabertos, sem ativar faturamento. Claude permanece indisponível pelo override vigente; reutilizar Luna xhigh, até3 filhos/profundidade1. Migration: preservar mapas antigos/local/retry/offline e publicar novos em base64 no Firestore, inclusive imagens grandes dentro do limite vigente10MiB, com fragmentos se necessário.

Reserva fechar_sync_retratos: contrato de transporte de mapas/AssetTransfer, novo adapter Firestore base64 e teste direto, integração bootstrap/cloud exports, map-publication e teste direto, consumidores diretos indispensáveis (declarar antes). Entregar esquema congelado antes de implementação para regras; nenhum write em firestore.rules. Não alterar fluxos de retratos/PV/wizard.

Reserva fechar_validacao: firestore.rules e teste/emulador isolado pertinente, índices apenas dos campos base64 se necessários, Testes/correcao-mapas-base64-regras.md. Aguardar esquema do produtor antes de editar regras. Revisar autorização mestre/visibilidade mapa/jogador e publicação completa/privacidade de bytes; não editar adapter/contratos/bootstrap.

jogador_fechamento fica QA Chrome, sem produto; será acionado após fonte/regras prontas. Raiz coordena/revisa/QA mestre e registros Testes/swarm. Gate final somente após integração estável.

## C03 base64 — integração revisada em 05/10/2026

Adapter e regras harmonizados, sem timestamps fora do contrato. Regras e override `chunks.data` publicados no Firestore existente com status 0. Mestre confirmou upload de 4.447 bytes e de 1.573.919 bytes; leitura remota administrativa reconstruiu conteúdo e conferiu digests, 1 e 3 chunks respectivamente. Emulador autenticado executou 2 testes com round-trip do adapter real e ACL. Focos: 39 testes; gate atual: 1.090 passaram/3 ignorados, typecheck/build status 0. Reindexação: 8.562 nós/22.421 arestas.

Produto devolvido pelos dois owners; nenhuma dependência ou faturamento ativado. Aceite final ainda aguarda QA Chrome jogador: renderização/reload/mobile e ocultação pareada. Raiz mantém ownership de consolidação e IAB mestre; jogador mantém Chrome e seu relatório. Não modificar produto nem repetir gates sem falha nova comprovada.

Retomada após interrupção: workers anteriores indisponíveis no inventário. Produto permanece devolvido, gates preservados; raiz consolida apenas relatórios. Reserva QA final exclusivamente Chrome e `Testes/correcao-mapas-base64-jogador.md` para `jogador_base64_ocultacao`, Luna xhigh, sem produto/testes/deps. Critério fechado: mapa grande ocultado sai do atlas/UI após sync/reload; pequeno público permanece imagem real. Servidor Vite 5173 reiniciado sem alterar fonte.

Atualização da retomada: `followup_task` do owner original foi aceito assincronamente e apareceu depois no inventário. Substituto `jogador_base64_ocultacao` interrompido imediatamente, sem reservar produto. Chrome/relatório novamente exclusivos de `jogador_fechamento`; não há dois operadores simultâneos autorizados.

## C03 — aceite final em 05/10/2026

MAP-001/CLOUD-001 no escopo da correção base64 aprovados. QA jogador confirmou grande ausente após ocultação/reload sem limpar cache; pequeno público continua imagem real. Mestre e jogador retomados após reinício Vite com dados persistidos. Gates atuais 1.090/3 ignorados, typecheck/build 0, regras 2/2 executadas separadamente, diff check limpo. Produto devolvido, QA/relatórios fechados, reservas corretivas C03 liberadas. Pendência anterior de Storage retirada: não é requisito de novos mapas base64. Outros gates históricos/dispositivos fora desta rodada não são promovidos por inferência.

## C19 — investigação após captura do usuário

Reserva read-only de sighting producer/fila/mapping/Rules/worker para diagnosticar_sighting, Luna xhigh. Nenhuma edição de produto/test/build/deploy até handback com mecanismo plausível comprovado. Raiz inspeciona Chrome da campanha afetada e consolida Testes. Não limpar dados/outbox nem trocar conta. Erro permission-denied está sendo apresentado como Conflito remoto; separar sintoma da causa.
# Complementos e criaturas — 11/11/2026

Reserva vigente sobre a revisão `09ec599`, workspace compartilhado. Usuário autorizou implementar e validar sem novas confirmações; produto exclusivamente por três workers Luna `xhigh`, profundidade 1. Modelo Luna exposto nesta sessão: `gpt-6-luna`; Claude permanece indisponível conforme override. Coordenador mantém somente integração documental. Alterações prévias em `CharacterCreationWizard.tsx` e `mapping.ts` devem ser preservadas.

| ID | Estado | Owner | Entrada e dependência | Saída e aceite |
| --- | --- | --- | --- | --- |
| SUP-01 | REVIEW | fontes_complementos | Cinco anexos locais; contratos de SUP-02 antes do catálogo | Extração integral rastreável, Fada, opções Patrulheiro Tasha, criaturas/Ariel com fonte e testes focais |
| SUP-02 | IN_PROGRESS | regras_retomada | Fonte local vigente e extrações SUP-01 | Contratos aditivos, bestas vistas, sugestões aprováveis e Forma Selvagem persistente; PV/retorno/excedente íntegros |
| SUP-03 | IN_PROGRESS | interface_retomada | APIs SUP-02 e conteúdo SUP-01 antes da integração | Wizard, catálogo/blocos, mestre/jogador e ficha transformada; testes e prova de interface |
| SUP-QA | WAITING | interface_retomada (Luna xhigh) | SUP-01/02/02P/03 em REVIEW; aguardar liberação da coordenação | Uma rodada global de testes/typecheck/build, logs, diff check e smoke curto de produção; revisão do coordenador |

| SUP-QA-FORMA | IN_PROGRESS | regras_retomada (Luna xhigh) | API SUP-02 e pack local; produto com SUP-02 | Regressões novas de entrada/saída, PV/overflow/temp, derivados/equipamento e falhas; bugs retornam ao owner |

## Recuperação SUP — 12/11/2026

Inventário autoritativo confirmou somente a raiz ativa; handles anteriores ausentes. Três workers Luna xhigh novos substituem reservas antigas, sem sobreposição ativa. Alterações staged preservadas. SUP-02 foi dividido para executar regras e persistência em paralelo.

| ID | Estado | Owner | Entrada e dependência | Saída e aceite |
| --- | --- | --- | --- | --- |
| SUP-02P | REVIEW | persistencia_retomada | Contratos de criaturas existentes; coordenação com SUP-02 | Migração v5→v6, backup/import/cleanup, proposta/review/outbox atômicos; focais88 e emulador3; aguarda gates globais |

SUP-QA global aguarda regras, persistência e UI estabilizadas; ainda não há gate final verde.

Revisão independente curta de SUP-02P: após handback de produto, persistencia_retomada lê somente os hunks de descanso/pools e CA da forma já testados, reportando defeitos a B; sem escrita/testes/gates extras. Não revisa Tireless/velocidade ainda em produção nem amplia escopo.

Revisão SUP de fidelidade do catálogo: persistencia_retomada recebe auditoria somente de leitura dos95 blocos de `src/data/creatures/catalog.ts` contra as extrações locais do Apêndice A. Conferir valores/ações e declarar cobertura efetiva, sem normalizar a fonte nem usar regras externas. Não há transferência de escrita de produto; divergências concretas voltam à coordenação/owner. Regras e UI continuam em integração; persistência permanece REVIEW e gates globais aguardam liberação.

| ID | Estado | Owner | Entrada e dependência | Saída e aceite |
| --- | --- | --- | --- | --- |
| SUP-CAT | IN_PROGRESS | persistencia_retomada (Luna xhigh) | Auditoria95/95; transferência exclusiva de catalog.ts/teste | Corrigir5 deslocamentos e segmentações de ações/traços/variantes comprovadas, preserving tipagem existente; relatório completo e focais verdes antes da janela de browser/gate global |

SUP-02P continua REVIEW; SUP-CAT é correção de fonte independente, autorizada somente após divergências concretas. A tarefa read-only anterior foi encerrada com achados, sem aceitar o catálogo por contagem/números básicos apenas.

## Validação integrada — 13/11/2026

SUP-02, SUP-QA-FORMA e SUP-CAT passam a REVIEW, fonte congelada após focais e handoffs respectivos. SUP-02P permanece REVIEW. UI implementada e focais43/2 revisados; SUP-03 permanece IN_PROGRESS exclusivamente pelo QA de runtime pendente.

SUP-QA passa a IN_PROGRESS com `persistencia_retomada` (Luna xhigh): testes globais, typecheck, build e ambos diff checks; relatório `Testes/complementos-qa-geral.md`. `interface_retomada` conserva navegador/capturas e smoke do artefato após build verde. Execuções podem ocorrer em paralelo sobre a fonte congelada; falhas retornam ao owner, e mudanças posteriores invalidam as provas afetadas. Nenhum checkpoint final foi aceito ainda.

Reabertura corretiva após rodada verde1282/7: SUP-02 IN_PROGRESS somente reconciliação de recurso gratuito duplicado no Ranger11; SUP-03 IN_PROGRESS inclui chave estável por CastingSource em magias raciais+classe. SUP-QA aguarda ambos handbacks para nova execução na fonte final. Não aceitar duplicação como limitação nem adulterar fixtures para ocultá-la. B mantém ownership de spell-state/progressão/testes; C de CharacterSheet/teste. Scripts/JSONs de QA continuam fora do produto.

Atualização da integração: pool duplicado, chave React e composição opt-in no bootstrap corrigidos. B devolveu SUP-02 a REVIEW após corrigir preview de Druidismo racial manual e publicar rolagem canônica de Incansável; C ainda valida casts reais. QA de dois perfis locais por P encontrou captura tardia de `event.currentTarget` na nota de revisão; C corrigiu seu formulário e passou 17 testes. P retoma aprovação real, transportando backups manualmente entre perfis; somente o membership inicial é fixture. SUP-03 e SUP-QA continuam IN_PROGRESS; gates finais aguardam congelamento de produto.

14/11: SUP-02 reaberto somente para integração de concentração/prévias. A prévia canônica rejeita primeiro alvo ausente; UI resolve a entrada localmente e não vê a validação posterior de concentração. `concentration:end` também aparece sem preview. B e C corrigem suas respectivas fronteiras; sem autorização implícita de substituir concentração, sem gasto incorreto observado. P concluiu replay de envio/aprovação/revelação por backup manual em perfis persistentes e agora verifica a mesma criatura no catálogo de formas com um personagem válido importado pela UI. Gate global continua aguardando estabilidade.

Concentração corrigida e provada em browser: modo normal bloqueado, encerramento explícito aplicado e Fogo das Fadas por espaço com gasto exclusivo; Aumentar/Reduzir e Reforço gratuito também aplicados com pools separados. B corrigiu atualização do snapshot após linkToCampaign (5 testes), P retesta catálogo sem reload. SUP-03 permanece IN_PROGRESS por variante de Reforço e por consumo da ação do turno: cast com actionCost=action confirmou recurso/concentração, mas o controle ativo ainda mostrava ação disponível. C possui correção estreita do callback/controlador e regressões de sucesso/falha/cancelamento, sem alterações de regra ou transporte por inferência. Gates aguardam fonte congelada.

## Fechamento vigente SUP — 14/11/2026

SUP-01, SUP-02, SUP-02P, SUP-03, SUP-CAT, SUP-QA-FORMA e SUP-QA: concluídos no escopo desta extensão, após revisão da coordenação. SUP-CP1/2/3/4 aceitos. Evidência consolidada e limites: [SUP-ENTREGA.md](SUP-ENTREGA.md). Rodada7:1.308 testes passaram/7 condicionais ignorados,176 arquivos passaram/4 condicionais ignorados; typecheck/build/diffs verdes. Dist7: saída por Inconsciente atualiza card8→17 sem reload; remover condição, nova transformação e reload preservam forma8/original17/uso2 de2, sem erros de console. Falhas históricas anteriores estão superadas por esta prova, sem apagar seus registros.

Não há deploy nem prova de sincronização hospedada; fluxo entre papéis usou perfis separados e transporte por backup, e ACL foi verificada em emulador. Checkpoints históricos CP0–CP9 não são promovidos por este aceite SUP.


NAV-CRIATURAS — IN_PROGRESS. Pedido14/11: remover aba dedicada do Compêndio; acesso de gerenciamento no contexto Personagens para mestre e seção Criaturas/Gerenciar na ficha de Druida nível2+. Tela dedicada reaproveita catálogo: mestre completo, druida somente bestas. Regras mantém categoria de busca comum. Owner criaturas_navegacao, Luna xhigh; foco UI/rotas, sem migração/domínio.

NAV-CRIATURAS correção de escopo do usuário14/11: catálogo em ABA PRINCIPAL própria /creatures, somente conta tipoMestre; retirar adições de Elenco/Jornada e de Regras. Manter acesso contextual Druida2+ na ficha. Reusar único writer Luna existente, sem novos agentes; QA anterior interrompido e escopo reduzido.

NAV-CRIATURAS — concluído14/11 após correção de escopo: destino principal /creatures visível/guardado por Account.preferredCampaignRole=master, sem fallback de papel da campanha. Leitura de conta sem criação; resolução vinculada a ator/hidratação e relida na navegação. Removidos catálogo de Elenco e aba/categoria especial de Regras. Ficha Druida2+ preserva Criaturas/Gerenciar em rota contextual com bestas, avistamento explícito e retorno. Catálogo mestre oferece link ao gerenciamento de campanha preexistente. Único writer Luna existente; QA paralela interrompida após orientação de velocidade. Typecheck e focais finais3 arquivos/27 testes passaram, rodada abrangente anterior8/74 passou; diffcheck limpo. Sem build/suíteglobal ou QAvisual final alegados. Servidor próprio novo localhost5174 iniciado após listeners anteriores saírem, dados/perfis antigos preservados.

NAV-CRIATURAS correção vigente: usuário esclareceu que Criaturas é ABA INTERNA DE JORNADA, não sidebar. Remover item global; catálogo fora Elenco. Grade responsiva mobile/desktop e filtros combináveis tipo/tamanho/PV/CA/busca livre sem mínimo de caracteres. Mesmo writer Luna existente; focais/typecheck, sem nova delegação paralela.

NAV-CRIATURAS fechamento vigente: aba INTERNA Jornada→Criaturas, contaMestre somente, fora sidebar/Elenco/Regras. Alias /creatures redireciona /journey/creatures; acesso contextual Druida2+ preservado. Busca livre no bloco sem mínimo de caracteres, filtros combinados tipo/tamanho/PVmin-max/CAmin-max e limpar. Cards3/2/1colunas conforme viewport; controles mobile2colunas com busca/limpar em largura total. Typecheck passou e focais5 arquivos/34 testes passaram; diffcheck limpo. Sem browser final/build/suíteglobal alegados. Único writer Luna reutilizado, nenhum novo agente nesta correção. Esta entrada substitui o aceite anterior de aba global.

REGRAS-LINGUAGENS IN_PROGRESS: adicionar categoria Linguagens na busca de Regras e entradas informativas com falantes típicos/raças, escrita/dialetos/detalhes presentes nas fontes locais. Sem alterar concessões/personagens. Mesmo writer Luna reutilizado, foco menor diff + typecheck/focais.

## ORACULO-BUSCA — 14/12/2026

| ID | Estado | Owner | Escopo e aceite |
| --- | --- | --- | --- |
| ORACULO-BUSCA | REVIEW | oraculo_busca | Busca completa implementada para livro/campanha/catálogo ampliado: min/max CA, PV, ND, seis atributos e cinco velocidades; pairar; texto/categoria de traços e ações; ordenação numérica. Ausentes falham filtros. Metadados do índice preservam chunks lazy. Índice regenerado de chunks versionados: 41.788 entradas; 28.973 fichas prontas; 12.815 referências; 28.973 atributos; 28.946 velocidades; 28.948 com ações; 97 hashes de chunks/referências conferidos. Testes/lint/build não executados por instrução. Falta aceite após validação autorizada. Paths: `src/application/chat/catalog-queries.ts`, `src/application/chat/game-agent.ts`, `src/application/creatures/expanded-catalog.ts`, `scripts/creatures/chunk-catalog.mjs`, `public/corpus/creatures/index.json.gz`. |

## Expansão de criaturas — 11/12/2026

Usuário autorizou pesquisa, implementação e testes; catálogo existente tem prioridade sobre duplicatas. Base `f70b7912`, branch `chat`, workspace compartilhado. Todas as lanes são Luna xhigh, profundidade 1; Claude indisponível e usuário determinou Luna.

| ID | Estado | Owner | Escopo e aceite |
| --- | --- | --- | --- |
| CRIATURAS-IMG | REVIEW | imagens | Tipo opcional e apresentação acessível; 3 arquivos focais/15 testes e typecheck aprovados. Contrato `image?: CreatureImageReference` com caminhos locais, origem e metadados; sem imagens atribuídas ainda. |
| CRIATURAS-IMPORT | REVIEW | catalogo_retomada | Importação DM Toolkit 2024/SRD 5.2 CC BY 4.0 aceita após correção e auditoria independente: entrada345, convertidas293, 89 suprimidas por prioridade do catálogo manual (88 aliases + Piranha), 204 variantes homônimas adicionadas, 52 referências preservadas (44 tipo composto/8 stats ausentes), 0 duplicatas canônicas. Focais Node38/38 + Vitest4/4. Corpus 28.973 fichas + 12.815 referências; 97 chunks/hashes e metadata de licença verificados, zero divergências. Teste cobre `{count, results}`, fingerprint direto e preserva homônimos. Índice SHA-256 `a89f115bb2e1a7c95ded85ac1f4dab789295382b58979fd3d83f9a48bbdf176d`. Claude Sonnet codificou; execução/gates em fallback Luna por bloqueio de comandos no MCP. Próxima coleta legacy permanece em CRIATURAS-COLETA. |
| CRIATURAS-ART | IN_PROGRESS | imagens | Reserva 2026-12-11T23:30:00-04:00. Selecionar imagens licenciadas e inequívocas para criaturas existentes, empacotar assets locais e manifesto por ID; paths exclusivos `public/assets/creatures/**` e `src/data/creatures/image-manifest*`. Sem modificar catálogo ou integração. Testar existência, segurança, licença e correspondência; reportar cobertura real e limites. |

Correção do usuário: **não baixar ou versionar imagens**. CRIATURAS-ART interrompida; owner remove somente assets que adicionou. CRIATURAS-IMG reaberta para URLs HTTPS externas, fallback offline/erro e testes; somente referências de origem/atribuição serão registradas.

| CRIATURAS-ALIASES | REVIEW | fontes | Mapeamento de 95 criaturas estruturadas e 6 verbetes exclusivos; 98 aliases conferidos no índice SRD, 3 marcados não presentes; 5 testes aprovados. Consumidor informado. |
| CRIATURAS-IMAGENS-REMOTAS | REVIEW | imagens | 94 URLs HTTPS, conferidas por HEAD 200/image/png, associadas aos 95 registros atuais; enxame de piranhas sem equivalente inequívoco. 6 testes, typecheck e diff check aprovados; nenhuma imagem baixada. |
| CRIATURAS-REVISAO | REVIEW | fontes | Revisão encontrou perdas de ações, sentidos, imunidades e reações, além de incompatibilidade com Open5e v2 e DM Toolkit; correções solicitadas ao importador. Lote ainda não aceito. |
| CRIATURAS-QA-IMG | REVIEW | imagens | Browser isolado: imagem real, erro, retry manual, retorno `online` e ausência sem placeholder comprovados. 15 testes focais, typecheck e diff check aprovados. |
| CRIATURAS-IMG-FONTES | REVIEW | imagens | URLs de fluff 5etools, ilustrações Open5e, homebrew e D&D API verificadas por HEAD; padrões comunicados aos owners. Nenhuma imagem baixada. |
| CRIATURAS-ADAPTERS | REVIEW | fontes | Adapters Open5e v2 e DM Toolkit com fixtures reais e 12 testes; contrato comunicado ao owner do importador, integração ainda pendente. |
| CRIATURAS-INDICE-IMAGENS | REVIEW | imagens | Índice reproduzível: 2.854 criaturas/2.913 URLs em 98 arquivos, cinco testes aprovados; contrato enviado ao importador. Nenhuma imagem baixada. |
| CRIATURAS-COLETA | IN_PROGRESS | fontes | Lotes 5etools, Open5e, D&D API, DM Toolkit 2024, 444 arquivos homebrew, UA e SRDs coletados. DM Toolkit legacy: 9.627/11.463 fichas processadas, 1.836 pendentes; resposta 429 em 12/12 às 18:16:22Z informou “Retry in 20618s”. Coletor único retomado PID2365386, sessão52855, aguardando backoff absoluto até 13/12 às 00:00:01Z (12/12 às 20:00:01 Cuiabá); nenhuma requisição antes do prazo. Parser/persistência Retry-After validados em teste local4/4. DM Toolkit 2024 integrado separadamente. Estado em `/tmp/rpg-creatures-sources/dm-toolkit/legacy/full-progress.json`. Nenhuma imagem baixada. |
| CRIATURAS-AUDITORIA-5ETOOLS | REVIEW | imagens | 1.146/4.692 registros usam `_copy`, 916 com `_mod`; outras perdas de resistências, legendárias e velocidades comunicadas ao importador. |
| CRIATURAS-HERANCA | IN_PROGRESS | catalogo_retomada | Ownership `five-tools-copy*` transferido após interrupção para validar `renameArr` e `replaceName`; versão anterior resolveu 1.146 cópias do conjunto principal. |
| CRIATURAS-YOUR5E | REVIEW | fontes | Parser de 330/330 Markdown; cinco testes, 807 ações, 24 reações e 30 blocos lendários; contrato enviado ao importador. |
| CRIATURAS-ESCALA-UI | REVIEW | imagens | Indexação prévia, renderização inicial de 48 cards e expansão por lotes; filtro reinicia paginação. Teste com 12.000 criaturas e sete focais aprovados. |
| CRIATURAS-QA-ALIASES | REVIEW | imagens | 101 aliases e 25 referências do livro revistos; 98 conferidos na API 2014 e três ausências explicitadas, sem divergências encontradas. |
| CRIATURAS-INTEGRACAO-ANALISE | REVIEW | fontes | Identificou impactos em RulePack, rotas Jornada, Compêndio, chat, Druida e prewarm do service worker; recomendou índice leve e chunks por demanda sem incorporar 107 MB ao bundle. |
| CRIATURAS-QA-HERANCA | REVIEW | imagens | Divergências em `_preserve`, templates internos e nomes curtos corrigidas; 12 testes e resolução de 1.146/1.146 cópias. Importador informado para regeneração. |
| CRIATURAS-PROVEDOR | IN_PROGRESS | fontes | Implementar provedor e interface de catálogo externo em chunks, automaticamente disponível na busca, com carga sob demanda e fallback; ownership `src/application/creatures/**` (novos arquivos), `src/features/compendium/ExpandedCreatureCatalog*` e testes associados. Contrato do índice a combinar com catalogo. Não modificar RulePack nem arquivos do owner de importação. |
| CRIATURAS-ROTAS | REVIEW | imagens | Busca ampliada ligada em Jornada→Criaturas e Regras, com fallback e permissão preservada; 17 testes de rota, typecheck e diff check aprovados. Depende do corpus final para QA integrado. |
| CRIATURAS-DRUIDA-ANALISE | REVIEW | imagens | Bestas ampliadas são apenas consulta; fluxo seguro existente exige adoção em campanha, revelação e avistamento antes de Forma Selvagem. |
| CRIATURAS-ADOTAR | REVIEW | imagens | Mestre pode persistir ficha completa na campanha ativa, sem revelação automática; duplicatas rejeitadas. 23 testes focais, typecheck e diff check aprovados. Avistamento permanece explícito. |
| CRIATURAS-QA-RUNTIME | IN_PROGRESS | imagens | QA browser isolado do corpus real, pesquisa, imagem, adoção de besta e fallback; sem alterar dados do usuário. Registrar snapshot e limitações. |
| CRIATURAS-QA-PWA | REVIEW | fontes | Corpus fora do precache inicial; testes PWA 13/13. Encontrada falha de quota no cache do worker e indicação de edição inferida sem evidência: correções abertas. |
| CRIATURAS-CACHE | REVIEW | fontes | Worker preserva resposta de rede se cache falhar; edição inferida removida da interface. 27 testes e typecheck aprovados. |
| CRIATURAS-FONTES-DOC | IN_PROGRESS | fontes | Registrar inventário verificável dos links solicitados, tipos, uso, restrições reais e comandos de reprodução em `docs/criacao/fontes-criaturas.md`; separar fontes de conteúdo, imagem e ferramentas, sem alegar cobertura final prematura. |
| CRIATURAS-COMPRESSAO | IN_PROGRESS | fontes | Adicionar suporte a índice/chunks gzip no provider, cache e testes; generator permanece com catalogo. Conteúdo e IDs preservados; falha em navegadores sem descompressão gera fallback explícito para o catálogo atual. |
| CRIATURAS-DRUIDA-FIX | IN_PROGRESS | imagens | Bug comprovado no browser: besta adotada e revelada não aparece no catálogo do Druida, apesar de reveal e sighting. Investigar e corrigir nos paths previamente reservados de router e wild-shape-service, com teste de regressão e replay isolado. Se precisar outros paths solicitar reserva antes. |
| CRIATURAS-DM-REVISAO | REVIEW | claude-haiku-cli | MCP disponível não permite Haiku; CLI autorizada pelo usuário revisou adapter em leitura. Hipóteses de perda em CA, metadados e ações encaminhadas a catalogo_retomada para reprodução e testes; não há escrita por Haiku. |
| CRIATURAS-REFERENCIAS | IN_PROGRESS | fontes | Provider e interface ampliados para referências incompletas/dinâmicas pesquisáveis, identificadas como tais e sem adoção até ficha válida; ownership `src/application/creatures/**`, `src/features/compendium/ExpandedCreatureCatalog*` e testes. Contrato de dados/chunks coordenado com catalogo_retomada. |
| CRIATURAS-QA-CORRECOES | IN_PROGRESS | imagens | Investigar e corrigir achados de privacidade entre contas na projeção do druida, concorrência na adoção e referrer de imagens. Ownership previamente reservado de router/wild-shape/StatBlock e, se necessário, `src/application/campaign/creature-service*` e testes diretamente pertinentes. Provider/componente continua com fontes. |

Checkpoint de coleta/deduplicação — 12/12/2026: foco vigente é cobertura de dados e identidade canônica, conforme pedido do usuário; trabalho visual fica fora desta retomada. `CRIATURAS-COLETA` mantém ownership de `/tmp/rpg-creatures-sources/dm-toolkit/legacy/**`; respeitar o `Retry-After` do serviço até 13/12 às 00:00:01Z (12/12 às 20:00:01 Cuiabá) e não tentar antes disso. `CRIATURAS-IMPORT` mantém ownership exclusivo de `scripts/creatures/**`, `src/data/creatures/imported/**` e `public/corpus/creatures/**`; lote 2024 foi integrado e aceito após corrigir a metadata de `index.sources`. Auditoria independente confirmou 28.973 fichas, 12.815 referências, 97 chunks válidos, zero duplicatas canônicas/IDs e metadata de licença coerente com report. O corpus ainda não cobre 1.836 itens legacy pendentes por limite diário da API. Fonte 2024/SRD 5.2 tem licença CC BY 4.0 verificada; legacy/expanded não. Auditoria somente de leitura cruzou o inventário de URLs solicitado com arquivos/índice; lacunas ficam registradas em `CRIATURAS-FONTES-DOC`. Mesmo nome com ficha canônica diferente é variante e deve ser preservada. Referências incompletas devem continuar explícitas, nunca descartadas como duplicatas.
