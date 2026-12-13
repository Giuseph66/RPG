# Contrato Your5e Markdown

Importação:

```js
import { adaptYour5eFile, adaptYour5eMarkdown } from "./your5e-index.mjs";
const converted = adaptYour5eMarkdown(markdown, { sourceId: "your5e" });
```

O retorno segue o contrato dos adapters:

```text
{
  sourceEntryId,
  name,
  statBlock,       // sem id/sourceRefs; o importer atribui esses campos
  image?,          // só quando imageBaseUrl explícito resolver o caminho
  source,
  sourceText?,
  unmapped
}
```

O parser cobre os 330 documentos coletados: subtítulo de tamanho/tipo/alinhamento,
AC, HP/dados, velocidade, tabela de seis atributos e saves, perícias,
resistências/imunidades/vulnerabilidades, condições, sentidos, idiomas, ND/XP/PB,
traits, ações, bônus, reações, ações lendárias, conjuração e equipamento.

Tamanhos alternativos ficam com o primeiro tamanho publicado para compatibilidade
com o modelo, enquanto o subtítulo original e `size:multiple` são preservados.
Enxames usam o tipo explícito do subtítulo (`beast` ou `undead`) e `isSwarm: true`.

Os Markdown Your5e encontrados só contêm caminhos locais (`images/...`) para
ilustrações. Sem `imageBaseUrl`, o adapter não inventa URL nem baixa mídia:
preserva `sourceText.imagePath` e registra `image:local-relative` em `unmapped`.
