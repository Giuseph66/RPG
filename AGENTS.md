# Instruções do projeto RPG


## Descoberta e documentação

- Para descoberta estrutural de código, usar primeiro Codebase Memory MCP:
  `search_graph`, `trace_path`, `get_code_snippet`, `query_graph` e
  `get_architecture`.
- Não inicie reindexação automática. Ao precisar atualizar o grafo por mudança
  estrutural relevante, execute `npm run index:codebase` apenas uma vez por vez.
  Não chame `index_repository` diretamente. Os demais agentes usam o grafo
  existente e não iniciam indexações. Se o grafo estiver incompleto, use busca
  textual localizada e continue o trabalho.
- Antes de indexar, verifique se já há indexações ativas do Codebase e observe
  o uso de CPU e memória. Se houver indexação deste projeto em andamento ou o
  computador estiver sobrecarregado, não inicie outra. Continue com o grafo
  existente ou busca localizada e informe o usuário se a atualização for necessária.
- Execute testes focados nos arquivos ou fluxos alterados. Use `npm test --`
  seguido do caminho de um arquivo de teste, com um trabalhador por padrão.
  Não execute a suíte completa, auditorias abrangentes, lint ou build sem pedido
  explícito do usuário. Nunca rode arquivos de teste em paralelo neste projeto.
- Antes de planejar o trabalho, consultar `docs/criacao/` e o DAG do swarm;
  preservar decisões, ADRs, fontes e pendências.
- Atualizar artefatos de swarm quando uma mudança alterar ownership,
  dependências, handoff, risco ou checkpoint.
