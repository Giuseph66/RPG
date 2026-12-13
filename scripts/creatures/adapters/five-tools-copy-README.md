# Herança `_copy` do 5etools

`five-tools-copy.mjs` resolve documentos 5etools com `monster._copy` antes da
normalização do importer. O mapa é global entre todos os arquivos fornecidos e
usa `name+source` case-insensitive somente para lookup. O registro final mantém
o `name` e o `source` do filho; campos ausentes são herdados do alvo e campos
presentes no filho prevalecem.

Uso mínimo:

```js
import { resolveFiveToolsCopies } from "./five-tools-copy.mjs";

const result = resolveFiveToolsCopies({
  files: [{ sourceRef: "bestiary-mm.json", data: mmJson }],
  templates: templateJson, // data/bestiary/template.json
});
// result.records: cópias resolvidas + registros sem _copy
// result.errors: cópias retidas por alvo ausente, ciclo, template ou operação
// result.audit: input, copied, resolvedCopies, withheld e errorCodes
```

Templates reais devem ser passados em `templates` (o JSON de
`data/bestiary/template.json`, ou seu campo `monsterTemplate`). Seus `_root`
são aplicados antes dos `_mod`, e seus `_mod` são concatenados aos do copy.
Variáveis 5etools como `<$title_short_name$>`, `<$spell_dc__cha$>` e
`<$to_hit__str$>` são resolvidas antes das operações.

O `_mod` é aplicado na ordem usada pelo 5etools, depois da herança:
propriedades específicas, `_` (operações sem propriedade) e `*` (operações
globais). A implementação cobre os modos observados nos arquivos atuais: `replaceTxt`, `replaceArr`, `appendArr`,
`prependArr`, `insertArr`, `removeArr`, `appendIfNotExistsArr`, `replaceSpells`,
`addSpells`, `removeSpells`, `addSkills` e `setProp`. A operação textual usa
substituição global, respeita `flags` (por exemplo, `i`) e não altera tags
`{@...}` salvo quando a fonte pede `tagInsensitive`.

`_templates` não é expandido: cópias que o usam são retidas com
`templates-not-provided` ou `template-missing`. O mesmo ocorre com qualquer
modo desconhecido ou operação inválida; não há emissão silenciosa de um bloco
parcialmente herdado.
O importer deve anexar os objetos de `errors` ao relatório de omissões e só
normalizar `records`. Com o `template.json` atual, a auditoria dos 4.692
registros resolve os 1.146 `_copy` e não retém nenhum por herança.

```sh
node --test scripts/creatures/adapters/five-tools-copy.test.mjs
```
