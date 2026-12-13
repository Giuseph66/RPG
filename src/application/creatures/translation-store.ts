/**
 * Traduções de textos de criaturas feitas à parte (pt-BR). A ficha original nunca é alterada, então o texto em inglês
 * continua disponível ("Mostrar texto em inglês"). A chave é um hash curto de nome + texto originais, o que reaproveita a
 * mesma tradução em todas as fichas que repetem a habilidade.
 *
 * Em partes: um arquivo por bloco (chunk) do catálogo, `<bloco>.pt-BR.json.gz`. Abrir uma criatura baixa só a parte dela.
 */
export const CREATURE_TRANSLATIONS_BASE = "/corpus/creature-translations";

export interface CreatureTranslation { readonly name: string; readonly text: string }
export type CreatureTranslations = ReadonlyMap<string, CreatureTranslation>;

/** cyrb53: 53 bits, determinístico e igual no navegador e nos scripts (`scripts/creature-translations/key.mjs`). */
export function translationKey(name: string, text: string): string {
  const input = `${name}\u0000${text}`;
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** "…/5etools-2014-003.json.gz" → "5etools-2014-003". */
export const chunkBaseName = (chunk: string): string => (chunk.split(/[?#]/)[0] ?? chunk).split("/").pop()!.replace(/\.json(?:\.gz)?$/, "");
export const translationShardUrl = (chunk: string): string => `${CREATURE_TRANSLATIONS_BASE}/${chunkBaseName(chunk)}.pt-BR.json.gz`;

const NONE: CreatureTranslations = new Map();
const loading = new Map<string, Promise<CreatureTranslations>>();

function parse(raw: unknown): CreatureTranslations {
  const entries = raw && typeof raw === "object" ? (raw as { entries?: unknown }).entries : undefined;
  if (!entries || typeof entries !== "object") return NONE;
  const map = new Map<string, CreatureTranslation>();
  for (const [key, value] of Object.entries(entries)) {
    const item = value as { n?: unknown; t?: unknown };
    if (typeof item?.n === "string" && typeof item.t === "string" && item.t.trim()) map.set(key, { name: item.n, text: item.t });
  }
  return map;
}

/** O servidor pode entregar o gzip já descomprimido (Content-Encoding) ou os bytes crus; os dois casos funcionam. */
async function readJson(response: Response): Promise<unknown> {
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream !== "function") return undefined;
    const body = new Response(bytes).body;
    if (!body) return undefined;
    return JSON.parse(await new Response(body.pipeThrough(new DecompressionStream("gzip"))).text());
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

/** Baixa a parte do bloco uma vez por sessão. Sem arquivo ou sem rede: vazio, e a ficha aparece no original. */
export function loadCreatureTranslations(chunk: string | undefined, fetcher: typeof fetch = (...args) => fetch(...args)): Promise<CreatureTranslations> {
  if (!chunk) return Promise.resolve(NONE);
  const url = translationShardUrl(chunk);
  let pending = loading.get(url);
  if (!pending) {
    pending = fetcher(url).then(async (response) => (response.ok ? parse(await readJson(response)) : NONE)).catch(() => { loading.delete(url); return NONE; });
    loading.set(url, pending);
  }
  return pending;
}

export function resetCreatureTranslationsForTests(): void { loading.clear(); }
