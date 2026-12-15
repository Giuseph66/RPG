# Instruções do projeto RPG


## Descoberta e documentação

- Para descoberta estrutural de código, usar primeiro Codebase Memory MCP:
  `search_graph`, `trace_path`, `get_code_snippet`, `query_graph` e
  `get_architecture`.
- Reindexar o grafo quando arquivos, símbolos, rotas ou relações estruturais
  relevantes forem criados, removidos ou movidos; usar busca textual somente
  para lacunas do grafo, strings e arquivos não-código.
- Antes de planejar o trabalho, consultar `docs/criacao/` e o DAG do swarm;
  preservar decisões, ADRs, fontes e pendências.
- Atualizar artefatos de swarm quando uma mudança alterar ownership,
  dependências, handoff, risco ou checkpoint.
