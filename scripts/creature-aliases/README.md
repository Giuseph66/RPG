# Aliases de criaturas

`aliases.json` é uma tabela offline, auditável e conservadora para o importador Node.

Cada item em `aliases` tem:

- `stableId`: ID já existente do catálogo do Apêndice A ou ID determinístico do verbete textual único;
- `originalPortuguese`: nome presente na fonte local;
- `aliasEnglish`: nome original em inglês;
- `source`: fonte local do registro;
- `englishSourceId`: índice correspondente do catálogo estruturado 2014, quando existe.

O índice 2014 confirma 92 dos 95 registros do Apêndice A e todos os seis verbetes textuais que não aparecem no catálogo atual. `Seahorse`, `Giant Seahorse` e `Gorilla` não aparecem no índice SRD 2014; permanecem com `englishSourceId: null` e marcação explícita `not-in-dnd5eapi-2014`, sem serem tratados como equivalências estruturais confirmadas.

Os 25 verbetes do Livro do Jogador que repetem criaturas do Apêndice A ficam em `bookTextCollapsed`. Eles preservam o ID textual gerado pelo compêndio, mas apontam `reusedStableId` para o registro atual; isso mantém a prioridade do catálogo existente. Só os seis verbetes textuais exclusivos entram como novos itens em `aliases`.

Consumidor mínimo:

```js
import aliases from "./scripts/creature-aliases/aliases.json" with { type: "json" };
const byEnglish = new Map(aliases.aliases.map((entry) => [entry.aliasEnglish, entry.stableId]));
```

Validação local:

```sh
node --test scripts/creature-aliases/aliases.test.mjs
```
