# Índice remoto de imagens de criaturas

`index.mjs` lê o `fluff-index.json` e cada JSON de fluff do 5etools, extraindo
somente referências HTTPS de imagens. O gerador não faz `HEAD`/`GET` das URLs de
imagem e não grava bytes de mídia no repositório.

## Gerar

```sh
node scripts/creature-images/index.mjs
```

Também aceita um índice local ou uma fonte alternativa:

```sh
node scripts/creature-images/index.mjs \
  --fluff-index scripts/creature-images/fixtures/fluff-index.json \
  --image-base https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/ \
  --output scripts/creature-images/index.json
```

O comando padrão baixa apenas JSON público do `5etools-src` e grava o resultado
em `scripts/creature-images/index.json`. Esse arquivo é regenerável e leve em
comparação com os acervos de imagens.

## Contrato para o importer

O índice tem `schemaVersion: 1`, `records` e `audit`. Cada registro é único por
`key`, formada pelo nome e pelo código de fonte exatos (`name|source`), sem
normalização destrutiva. O worker de dados deve procurar primeiro a combinação
exata do registro local com esse par; em seguida pode usar seus aliases normais.
Para exibir a primeira arte, use `record.images[0].url`; se houver mais de uma,
elas permanecem em `record.images`. `sourceRefs`, `hrefType`, `path`, dimensão,
alt/caption/credit e outros metadados disponíveis são preservados quando
fornecidos pela fonte.

O importer deve tratar a imagem como opcional: ausência de registro ou falha de
rede não invalida a criatura. Não derive URL a partir de slug/nome. URLs internas
do 5etools são construídas somente a partir de `href.path` seguro, com encoding
por segmento; URLs externas só entram quando são HTTPS sem credenciais.

## Testes

```sh
node --test scripts/creature-images/index.test.mjs
```

As fixtures reproduzem a forma dos JSONs reais de fluff: duplicidade de fonte,
nome repetido em fontes diferentes, Unicode/apóstrofo, URL externa, caminho
malformado e ausência de imagens.
