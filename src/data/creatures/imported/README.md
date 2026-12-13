# Catálogo importado de criaturas

O catálogo intermediário é saída gerada, não fonte manual; o repositório mantém apenas o relatório e os chunks lazy publicados. O snapshot gzip atual contém 28.973 fichas prontas e 12.815 referências incompletas (64 chunks de combate + 33 chunks de referência), após 47.731 entradas normalizadas, 5.943 duplicidades, 12.920 colisões e 12.815 omissões explícitas. A cobertura é integral para registros identificáveis: 12.815/12.815 têm referência, 0 foram suprimidos por duplicidade exata comprovada. Coincidência de nome não é prova de igualdade quando faltam AC, HP, atributos, tamanho ou ND; o catálogo existente continua priorizado pelo provider. A classificação das omissões é `metadata-only: 11.526` (inclui 9.011 DM Toolkit legacy, 362 BFRD e 2.134 Kobold Press), `dynamic-statblock: 562`, `unsupported-union/enum: 446`, `unresolved-inheritance: 0` e `missing-required-fields: 281`. Todos os `statBlock`s aceitos passam `isCreatureStatBlock`; ações lendárias sem limite publicado, atributos inválidos e campos obrigatórios ausentes ficam no relatório ou em `sourceText`, sem valores inventados. Referências preservam descrição, editora/livro, propriedades escalares conhecidas, campos ausentes, classificação e URL HTTPS quando disponível, mas não são adotáveis como bloco de combate. BFRD e Kobold Press foram coletados somente como metadata/link de referência, pois os sites sinalizam `use=reference`; nenhum bloco de detalhe ou mídia foi baixado. A coleta DM Toolkit legacy continua incremental fora do repositório; o relatório registra o subconjunto efetivamente processado. Fontes com licença desconhecida permanecem marcadas em `sources`, `licenseStatus` e `restrictions`; isso registra procedência, não concede autorização de redistribuição. Equivalência estatística isolada nunca descarta um homônimo: fingerprints e nomes ambíguos geram colisões para auditoria. O JSON original fica em diretório temporário durante a geração. Nenhuma fonte externa ou imagem é baixada automaticamente: imagens permanecem como URLs HTTPS externas, com atribuição/licença quando a fonte fornecer.

## Execução

1. Coloque cópias JSON obtidas de forma autorizada fora do repositório, por exemplo em `tmp/creatures/`.
2. Edite `scripts/creatures/sources.json` com `id`, `path`, `adapter` (`5etools`, `open5e`, `open5e-v2`, `dm-toolkit` ou `auto`), `license` e `redistributable: true` somente quando houver autorização verificável. O baseline de aliases inglês→IDs existentes fica em `scripts/creature-aliases/aliases.json` e é carregado por `existing.aliasesPath`.
3. Defina `RPG_CREATURE_STAGING` para a raiz do staging (a configuração padrão espera `srd-5.2.1/data/monsters.json`) e execute `node scripts/creatures/importer.mjs`. Sem staging legível o comando recusa sobrescrever a saída.

Para coletar as referências públicas de BFRD/Kobold Press, sem buscar fichas ou
imagens, execute `node scripts/creatures/collect-reference-sources.mjs
--output "$RPG_CREATURE_STAGING/external-reference/records.json"`. O coletor
também grava `bfrd.json` e `kobold-press.json`, que são as entradas usadas por
`sources-all.example.json`; ele só consulta robots.txt, sitemap/índice e os
campos de busca/metadados autorizados pelos sites.

O comando grava o catálogo intermediário e `import-report.json` nos caminhos fornecidos. Para não duplicar ~95 MB no repositório, gere o intermediário em `/tmp` e publique somente os chunks:

```sh
RPG_CREATURE_STAGING=/caminho/staging node scripts/creatures/importer.mjs --config scripts/creatures/sources-all.example.json --allow-unverified --output /tmp/rpg-creatures-catalog.json --report /tmp/rpg-creatures-report.json
node scripts/creatures/chunk-catalog.mjs --input /tmp/rpg-creatures-catalog.json --output public/corpus/creatures --max-records 500
```

Por padrão, lê os nomes e blocos estruturados de `src/data/creatures/catalog.ts` e os nomes textuais de `src/data/correto/creatures.ts` e os trata como autoridade. A prioridade existente exige nome/ID ou alias explícito; fingerprints estatísticos nunca autorizam descarte isoladamente e servem apenas para auditoria de colisões. Com `sources.json` vazio, o comando recusa sobrescrever o catálogo; `--allow-empty` é necessário para gerar saída vazia deliberadamente.

`--allow-unverified` permite ingerir fontes cuja redistribuição ainda não foi comprovada, sempre preservando `licenseStatus`, `restrictions` e a auditoria; não deve ser interpretado como autorização jurídica. Imagens são somente referências (`image.url`); o importador aceita URLs HTTPS explícitas (inclusive `illustration`, `properties.imageUrl`, `images[].href.url` e caminhos com `imageBaseUrl`), não baixa bytes nem copia assets.

`scripts/creatures/source-inventory.json` registra a contagem auditada de arquivos/registros das fontes examinadas, inclusive aquelas retidas por licença desconhecida. Ele não contém os JSONs externos; faça staging local fora do repositório e deixe cada omissão/licença explícita no relatório.

`imageIndexPath` aponta para `scripts/creature-images/index.json`. O índice casa somente `name|source` exato e fornece URLs HTTPS remotas, créditos e referências de origem; nenhuma mídia é copiada para o projeto.

Para repetir o lote multi-fonte, use `scripts/creatures/sources-all.example.json` com `RPG_CREATURE_STAGING` apontando para a raiz que contém `5etools-current/`, `5etools-2014/`, `homebrew/`, `unearthed-arcana/`, `open5e/`, `dnd5e-api/` e `dm-toolkit/`. Os `templatePath` apontam para `template.json` externo ao repositório; diretórios são expandidos em auditorias por arquivo, e `_copy`/`_mod` 5etools são resolvidos quando os templates estão disponíveis. O lote DM Toolkit legacy ainda é apenas o subconjunto de detalhes já coletado; a coleta integral é incremental. Your5e Markdown aguarda o parser dedicado, sem ser descartado silenciosamente.

## Integração e desempenho

O contrato para a busca é `ImportedCreatureCatalog.records`: cada item tem `id`, `name`, `sourceId`, `sourceEntryId`, `statBlock`, `sourceRefs` e `image.url` remoto opcional. O índice lazy preserva também `aliases`/`existingId` quando houver equivalência comprovada, além de HP, CA e enxame para filtros. Referências usam entradas com `status: "metadata" | "dynamic"` e `referenceChunk`; o chunk contém `{ id, reference: { status, description?, publisher?, book?, knownProperties?, missingFields?, scalingNotes?, sourceUrl? } }`. Referências nunca entram em `getById`/adoção. Cada descritor de chunk inclui `sha256` (SHA-256 dos bytes gzip publicados) e `contentSha256` (SHA-256 dos bytes JSON descomprimidos, incluindo newline); ambos valem para fichas e referências. O módulo `index.ts` exporta apenas tipos, evitando importar o corpus inteiro no bundle; a tela de compêndio deve carregar o índice sob demanda e buscar o chunk do resultado. O relatório agregado atual ocupa 18.396.790 bytes. O gerador `scripts/creatures/chunk-catalog.mjs` produz índice gzip de busca e chunks gzip de até 500 registros; o índice atual ocupa 1.540.254 bytes gzip, há 64 chunks de fichas com 16.399.906 bytes gzip e 33 chunks de referências com 6.204.117 bytes gzip (124.314.470 bytes descomprimidos). Para produção, a tela deve carregar apenas o índice no bootstrap e buscar o chunk do resultado sob demanda.

O JSON contém blocos normalizados, `sourceRefs`, IDs determinísticos, fingerprint de estatísticas, imagens opcionais e auditoria de duplicidades/colisões/omissões. Campos obrigatórios ausentes geram omissão explícita; o pipeline não inventa valores. Homônimos com fingerprints diferentes permanecem como candidatos separados e entram em `collisions` para revisão.

Para publicar novamente o formato lazy no provider, execute o fluxo acima. O `index.json` é o índice de busca; os chunks referenciados carregam os blocos completos sob demanda. O comando não baixa nem copia imagens.
