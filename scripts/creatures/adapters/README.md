# Creature source adapters

Adapters convert one source record into a source-neutral record consumed by the
creature importer. They do not assign stable catalog IDs and do not download
images.

```js
import { adaptCreature } from "./index.mjs";

const converted = adaptCreature("open5e-v2", record, { sourceId: "open5e" });
```

The result is:

```text
{
  sourceEntryId,
  name,
  statBlock,       // domain-shaped fields, without id/sourceRefs
  image?: { url },
  source: { sourceId?, sourceName?, url?, license?, publisher?, section? },
  sourceText?: {}, // source fields without a safe domain equivalent
  unmapped: []
}
```

`open5e-v2` accepts an item from `/v2/creatures/` (including the documented
`type`/`size` objects and full ability names). `dm-toolkit` accepts both a
single record and the live envelope `{ data: { properties: ... } }`, including
the 2024 and legacy property spellings. Legacy JSON strings such as
`data-Actions` and `data-Traits` are decoded without inventing defaults.

Structured actions retain attack bonus, reach/range, damage dice, usage and
manual-resolution markers where the source provides them. Text that cannot be
represented safely by the domain remains in `sourceText` or is named in
`unmapped`. Only HTTPS image URLs are returned; insecure URLs are reported as
`image:not-https`.

The importer should merge `statBlock` into its normalized record, add its own
stable `id`/`sourceRefs`, and apply its source-license policy. The adapter does
not infer missing required fields and therefore may return a partial `statBlock`
for the importer to withhold and report.
