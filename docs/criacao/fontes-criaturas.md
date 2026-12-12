# Inventário de fontes de criaturas

## Escopo e snapshot

Este documento registra as fontes fornecidas para o catálogo de criaturas e o
estado observado em **2026-12-12**. Os números são um snapshot, não uma
promessa de completude: repositórios, APIs e páginas podem mudar. A coleta foi
feita para dados estruturados/documentos em
`/tmp/rpg-creatures-sources/`; imagens nunca foram baixadas.

Evidências principais:

- `/tmp/rpg-creatures-sources/manifest.json` (`updatedAt` varia conforme o
  collector; o snapshot observado estava em torno de 05:20Z);
- `/tmp/rpg-creatures-sources/metadata/source-status.json`, verificado em
  `2026-12-12T04:21:55Z`, com respostas HTTP e tipos de conteúdo;
- `/tmp/rpg-creatures-sources/metadata/non-collected.json`;
- `public/corpus/creatures/index.json.gz`, índice final gerado após a integração:
  28.973 fichas prontas e 12.815 referências; SHA-256
  `a89f115bb2e1a7c95ded85ac1f4dab789295382b58979fd3d83f9a48bbdf176d`; 7.462
  URLs de imagem remota e política `HTTPS references only; media bytes are not
  copied or downloaded`.

HTTP 200 comprova disponibilidade no momento da consulta, não licença de
redistribuição nem equivalência entre fichas. `licenseStatus` ausente,
`not-assessed`, `unknown-*` e `unverified` devem permanecer como bloqueios de
publicação até revisão jurídica/provenance específica.

## Dados coletados ou aptos à ingestão

| Link exato | Tipo e situação no snapshot | Evidência local e contagem | Licença/restrição comprovada |
| --- | --- | --- | --- |
| `https://github.com/5etools-mirror-3/5etools-src` | Repositório/fonte; usado para localizar dados. | `5etools-current/`; 115 arquivos, 4.692 registros. | README coletado declara MIT para o projeto; isso não certifica automaticamente direitos dos blocos, livros ou imagens. O catálogo mantém `unknown-data-license`. |
| `https://github.com/5etools-mirror-3/5etools-src/tree/main/data/bestiary` | Índice de bestiários 5etools. | Metadados HTTP 200; os JSON foram obtidos pelos caminhos raw. | Mesma ressalva do repositório; não inferir licença de conteúdo apenas do README. |
| `https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/bestiary/index.json` | Índice JSON primário do bestiário atual. | Alimentou a coleta de 115 arquivos/4.692 registros em `5etools-current/`; falhas 0. | `licenseStatus: not-assessed` no manifesto de coleta. |
| `https://github.com/5etools-mirror-3/5etools-2014-src` | Repositório 5etools 2014. | `5etools-2014/`; 96 arquivos, 3.809 registros. | README declara MIT para o projeto; conteúdo dos livros continua sem autorização individual comprovada. |
| `https://github.com/TheGiddyLimit/homebrew` | Repositório Homebrew. | 444 caminhos JSON baixados, 21.511 registros em `homebrew/creature+collection/`; revisão `6f0051e3f31b28a4ce485d36fc181be01e528008`. | Licença não avaliada pelo coletor; não redistribuir automaticamente. |
| `https://github.com/TheGiddyLimit/homebrew/tree/master/creature` | Diretório de criaturas Homebrew. | Incluído nos 444 caminhos/21.511 registros. | Sem licença homogênea comprovada para todos os autores/arquivos. |
| `https://github.com/TheGiddyLimit/homebrew/tree/master/collection` | Coleções Homebrew. | Incluído nos 444 caminhos/21.511 registros. | Mesma restrição; tratar cada arquivo/projeto como potencialmente distinto. |
| `https://github.com/TheGiddyLimit/unearthed-arcana` | Repositório UA; não é somente bestiário. | 37 caminhos, 30 registros em `unearthed-arcana/`; revisão `1b8d635f0bea408fd2a6a32b36def70f7a5b778e`. | Licença não avaliada; registros de opções de personagem não devem ser tratados como criaturas sem validação. |
| `https://api.open5e.com/v2/creatures/` | API JSON paginada de criaturas. | `open5e/records.json`: 3.541 reportados/brutos/coletados em 36 páginas (`limit=100&page=1..36`), falhas 0. | Termos/licença dos registros não foram certificados pelo coletor; preservar `source` e não presumir permissão. |
| `https://github.com/open5e/open5e-api` | Código/fonte da API. | Consultado como metadado; payload veio do endpoint, não do repositório. | Licença do código não equivale à licença de cada fonte de dados. |
| `https://www.dnd5eapi.co/api/2014/monsters` | API JSON 2014. | `dnd5e-api/records.json`: 334/334 registros, falhas 0. | Provenance/licença do payload precisa ser revista antes de distribuição. |
| `https://github.com/5e-bits/5e-database` | Banco de dados SRD/API. | Dois JSON em `datasets/5e-database/`: 334 entradas 2014 e 341 entradas 2024. | LICENSE coletada declara MIT para o software; README declara material subjacente sob OGL 1.0a. Isso não é autorização genérica para todas as versões/API; preservar a restrição. |
| `https://github.com/adkinn/srd-5.2.1` | Dataset estruturado SRD 5.2.1. | `data__monsters.json` (322 entradas), schema e LICENSE em `datasets/srd-5.2.1/`; revisão `59093fbd060d4f1e949bfb3ed1e528cbfcc20215`. | LICENSE local declara CC BY 4.0, atribuição a Wizards of the Coast/SRD 5.2.1 e indicação de alterações; aplicar a atribuição do próprio arquivo. |
| `https://github.com/mmerkes/dnd-5e-srd` | Parser/dataset SRD. | `npm__dist__data__monsters.json`: 330 monstros e schema em `datasets/srd-parser/`; revisão `f9bc4c74c5ccac72f339460575a1c46abcb78490`. | README coletado chama o projeto de WIP e diz que modelos/layout podem mudar; licença não foi encontrada no snapshot. |
| `https://github.com/your5e/monsters` | Markdown de monstros Your5e. | 330 arquivos Markdown em `datasets/your5e/`; revisão `3af75e7ead7b619ead007f9beca1ce12f627432c`. | README/LICENSE coletados declaram CC BY 4.0 para descrições e arte, com atribuição e indicação de mudanças; scripts são MIT. Atribuição deve acompanhar qualquer uso. |
| `https://apisearch.thedmstoolkit.com/` | API/documentação DM Toolkit com namespaces separados. | A documentação lista SRD 5.2, Legacy e 2024 Expanded; o namespace SRD lista 345 monstros. | A própria página declara SRD 5.2 sob CC BY 4.0; isso não se estende automaticamente aos outros namespaces ou às imagens. |
| `https://apisearch.thedmstoolkit.com/api/2024/monsters` | API JSON DM Toolkit 2024; **somente SRD 5.2**, integrada ao índice final. | Snapshot de 2026-12-12: staging `345`; `293` convertidas. Destas, `89` foram suprimidas por prioridade do catálogo manual (`88` aliases explícitos + `Piranha` por nome existente) e `204` foram adicionadas como variantes homônimas. `52` referências foram preservadas (`44` tipo composto, `8` sem stats). Zero duplicatas canônicas; nomes aparentemente novos frente ao corpus importado não geraram IDs duplicados porque já existiam no catálogo manual prioritário. | A página oficial do endpoint declara CC BY 4.0 para o SRD 5.2; preservar atribuição e origem. |
| `https://apisearch.thedmstoolkit.com/api/legacy/monsters` | Índice/detalhes DM Toolkit legacy; **5e + terceiros**, separado do SRD 5.2. | Índice `11.463` slugs; snapshot de 2026-12-12: `9.627` detalhes obtidos e `1.836` pendentes. A coleta foi parada após 429 com espera indicada pelo servidor; **não completo**. | Licença/proveniência dos terceiros não verificada; não aplicar CC BY 4.0 do namespace 2024 nem publicar como corpus autorizado. |
| `https://apisearch.thedmstoolkit.com/api/expanded` | Namespace DM Toolkit 2024 Expanded; **SRD 5.2 + homebrew aprovado**, separado do endpoint 2024. | A documentação descreve a união do baseline SRD com conteúdo comunitário; não é uma contagem adicional do staging SRD `345/345`. | O CC BY 4.0 comprovado cobre o material SRD 5.2; cada submissão homebrew exige licença/atribuição própria e não herda automaticamente essa licença. |
| `https://bfrd.net/` | Black Flag Reference Document; coleta restrita a referência. | `scripts/creatures/collect-reference-sources.mjs` consultou `page-sitemap.xml`, 14 categorias e a API WordPress somente com `slug,link,title`; 362 nomes/links, sendo 261 com o resumo curto da tabela de categoria. O corpus contém referências `metadata`, não fichas. | `robots.txt` declara `Content-Signal: search=yes,ai-train=no,use=reference`; o site informa ORC/CC BY em sua página, mas a redistribuição integral não foi presumida. |
| `https://koboldpress.com/tools/kobold-press-monsters/` | Tabela oficial de busca de monstros Kobold Press; coleta restrita a referência. | A página HTML expõe 2.134 linhas com nome, CR, tamanho, tipo, terreno e livro; o corpus contém 2.134 referências `metadata`, sem blocos de combate. | `robots.txt` declara `Content-Signal: search=yes,ai-train=no,use=reference`; termos de redistribuição integral e atribuição devem ser revisados. |

### DM Toolkit: licença e separação dos namespaces

A página oficial do [DM's Toolkit](https://apisearch.thedmstoolkit.com/) informa
que `GET /api/2024/monsters` contém 345 registros do SRD 5.2 e identifica esse
material como **Creative Commons Attribution 4.0 International (CC BY 4.0)**.
O [SRD v5.2.1 no D&D Beyond](https://www.dndbeyond.com/srd) confirma que as
versões SRD 5.2 são disponibilizadas sob **CC-BY-4.0**. Esse suporte cobre
somente o conteúdo SRD 5.2 do namespace `/api/2024`; exige atribuição e não
concede licença para terceiros, homebrew, nomes/obras não incluídos no SRD ou
imagens externas.

Os namespaces devem permanecer distintos na proveniência: `/api/legacy` é um
arquivo de 5e + material de terceiros com licença ainda não verificada, e
`/api/expanded` combina o baseline SRD com homebrew. Portanto, uma entrada com
o mesmo nome não é deduplicada por nome e não recebe a licença do SRD por
transitividade; ficha, edição, fonte e licença determinam a identidade.

O endpoint de fontes Open5e abaixo foi consultado, mas não entrou como dados:
`https://api.open5e.com/v2/documents/` respondeu HTML em vez do JSON esperado;
foi preservado somente o estado da falha em `metadata/source-status.json`.

## Links de imagem e tokens: não coletados

Os links seguintes foram verificados como páginas/repositórios acessíveis, mas
não tiveram bytes de imagem baixados. Eles não são contados como criaturas
coletadas:

| Link exato | Tipo | Situação e limite |
| --- | --- | --- |
| `https://github.com/5etools-mirror-3/5etools-img` | Repositório de imagens | Somente metadados; não baixado. Licença/termos das imagens não certificados. |
| `https://github.com/TheGiddyLimit/homebrew-img` | Repositório de imagens Homebrew | Não baixado; direitos podem variar por autor. |
| `https://github.com/open5e/open5e-images` | Repositório de imagens Open5e | Não baixado; não presumir que acompanha a licença dos registros. |
| `https://github.com/CapsE/FreeTokens` | Repositório de tokens | Não baixado; licença de cada asset deve ser confirmada. |
| `https://opengameart.org/` | Índice de arte | Nenhum JSON de criatura coletado; selecionar asset e licença individualmente. |
| `https://game-icons.net/` | Biblioteca de ícones | Nenhum asset copiado; conferir licença/atribuição de cada ícone. |
| `https://www.tomcartos.com/token-gallery` | Galeria de tokens | Não baixado; não há autorização de redistribuição registrada. |
| `https://tornioduva.itch.io/dd-tokens-start-set` | Pacote de tokens | Não baixado; termos do pacote precisam ser aceitos separadamente. |
| `https://www.forgotten-adventures.net/` | Site de arte/tokens | Não baixado; nenhum endpoint estruturado identificado. |
| `https://rpgtokenmaker.com/` | Gerador de tokens | Ferramenta, não fonte de dados em lote; nenhum asset gerado/coletado. |

## Páginas, ferramentas e documentação não importadas

| Link exato | Tipo | Estado observado |
| --- | --- | --- |
| `https://bfrd.net/` | Site Black Flag/BFRD | Referências de nome/link e metadados de busca importadas. O sinal `use=reference` impede tratar as páginas como autorização para copiar os blocos completos; nenhuma página de detalhe ou imagem foi baixada. |
| `https://koboldpress.com/tools/kobold-press-monsters/` | Página/ferramenta Kobold Press | Referências de tabela importadas. O sinal `use=reference` limita o lote a nome/CR/tamanho/tipo/terreno/livro/link; nenhum bloco completo ou media foi coletado. |
| `https://www.monsterbrew.app/` | Aplicação web | HTML e `robots.txt` acessíveis; a aplicação expõe editor, rotas compartilhadas e 969 URLs SRD no sitemap, mas não um endpoint público de exportação/bulk para criaturas autorais. Mantida como ferramenta, sem importação. |
| `https://www.dndbeyond.com/srd` | Página SRD oficial | HTML de referência; não baixado como JSON. Não tratar a página como licença automática para copiar conteúdo. |
| `https://open5e.com/api-docs/` | Documentação Open5e | Consultada como documentação; não contém registros para o corpus. |
| `https://docs.dnd5eapi.co/` | Documentação D&D 5e API | Consultada como documentação; não contém payload do corpus. |
| `https://github.com/5e-bits/5e-srd-api` | Código da API SRD | Consultado como fonte técnica; nenhum payload adicional coletado do repositório. |
| `https://developers.cloudflare.com/r2/` | Documentação de armazenamento | Ferramenta de infraestrutura, não fonte de criaturas; não importada. |
| `https://github.com/lovell/sharp` | Biblioteca de processamento de imagens | Ferramenta; não usada para baixar ou transformar imagens neste snapshot. |

## Como o corpus é gerado

1. O collector mantém as cópias externas somente no staging temporário
   `/tmp/rpg-creatures-sources/`. O importador deve receber caminhos explícitos
   em `scripts/creatures/sources-all.example.json` e não lê a internet por
   conta própria.
2. Para uma regeneração autorizada, o fluxo documentado é:

   ```sh
   RPG_CREATURE_STAGING=/tmp/rpg-creatures-sources \
     node scripts/creatures/importer.mjs \
     --config scripts/creatures/sources-all.example.json \
     --allow-unverified \
     --output /tmp/rpg-creatures-catalog.json \
     --report /tmp/rpg-creatures-report.json

   node scripts/creatures/chunk-catalog.mjs \
     --input /tmp/rpg-creatures-catalog.json \
     --output public/corpus/creatures \
     --max-records 500
   ```

   `--allow-unverified` só permite registrar fontes ainda não comprovadas; não
   concede licença jurídica. O relatório deve conservar `licenseStatus`,
   `restrictions`, provenance, omissões e colisões.
3. `chunk-catalog.mjs` produz `public/corpus/creatures/index.json` com metadados
   de busca e chunks JSON com os blocos completos. A UI carrega o índice e
   solicita o chunk do detalhe sob demanda. A prioridade é do catálogo local
   existente; nomes iguais de fontes diferentes não são automaticamente
   fundidos. Fingerprints servem para auditoria, não substituem prova de
   equivalência.
4. O índice final contém 28.973 fichas prontas e 12.815 referências. A
   integração DM Toolkit 2024 está concluída: as 345 entradas do staging foram
   processadas, com prioridade para o catálogo manual existente, sem IDs
   duplicados canonicamente. Os 89 nomes que pareciam novos frente ao corpus
   importado já existiam nessa prioridade manual e, por isso, foram suprimidos
   como novas fichas; os 204 restantes foram mantidos como variantes
   homônimas. Esses números descrevem o snapshot cujo SHA-256 está registrado
   acima e podem mudar na próxima coleta.

O coletor de referências é deliberadamente separado do importador offline:
`node scripts/creatures/collect-reference-sources.mjs --output "$RPG_CREATURE_STAGING/external-reference/records.json"`
grava os arquivos `bfrd.json` e `kobold-press.json` no staging. Ele consulta
apenas robots.txt, sitemap/índice e campos de busca; não acessa páginas de
detalhe, não baixa imagens e não contorna autenticação, rate limit ou
Content-Signal.

## Como as imagens funcionam

O importador só preserva referências externas (`image.url`/`image.src`),
atribuição, licença e origem quando a fonte fornece esses campos. Não baixa,
redimensiona, incorpora ou copia bytes para o repositório. O índice atual
registra 7.462 referências de imagem e `imagePolicy` explicitamente proíbe
copiar mídia.

Na aplicação, a imagem é requisitada pelo navegador quando a entrada aparece;
falha de rede/URL oculta a imagem e permite nova tentativa. O service worker
aceita apenas requisições same-origin para seus caches, portanto imagens HTTPS
remotas não entram no precache nem no cache do corpus. Uma referência de imagem
não é evidência de autorização de uso: cada origem/asset ainda precisa da sua
licença e atribuição verificadas.

## DM Toolkit legacy: retomada segura

O índice legacy tem 11.463 slugs, mas a coleta é deliberadamente parcial. A API
documenta limites de **60 requisições/minuto, 1.000/hora e 10.000/dia** e o uso
de `Retry-After` para 429. O estado atual é `9.627/11.463` detalhes obtidos,
com `1.836` pendentes. O collector local usa uma requisição por vez e intervalo
de 5 s (alvo de 12/minuto), com backoff e fila persistente; a próxima retomada
segura está prevista para `2026-12-13T00:00:01Z` (`2026-12-12 20:00:01`
Cuiabá).

Para retomar, usando o mesmo staging e sem iniciar uma segunda instância:

```sh
node /tmp/dm-legacy-collector.mjs
```

O lock evita concorrência. O estado fica em:

- `/tmp/rpg-creatures-sources/dm-toolkit/legacy/index.json` — índice de slugs;
- `/tmp/rpg-creatures-sources/dm-toolkit/legacy/details/` — detalhes já obtidos;
- `/tmp/rpg-creatures-sources/dm-toolkit/legacy/retry-queue.json` — pendências;
- `/tmp/rpg-creatures-sources/dm-toolkit/legacy/full-progress.json` — progresso;
- `/tmp/rpg-creatures-sources/dm-toolkit/legacy/attempts.jsonl` — auditoria de tentativas;
- `/tmp/rpg-creatures-sources/dm-toolkit/legacy/records.json` — snapshot do subconjunto;
- `/tmp/rpg-creatures-sources/dm-toolkit/legacy/collector.lock` — proteção contra dupla execução.

PIDs são efêmeros; o arquivo de progresso e o lock são a fonte operacional.
Não há credenciais no comando nem nos artefatos documentados.

## Regra de publicação

Disponibilidade, coleta local e integração técnica são estados separados de
licença. Até existir comprovação por fonte, manter o registro no staging ou no
corpus marcado como não verificado, preservando URL, revisão, atribuição e
restrições. A ausência de um arquivo de licença não deve ser convertida em
autorização de redistribuição.
