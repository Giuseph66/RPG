/**
 * Busca tolerante do seletor "Adicionar item". Função pura, sem React, para ser testada isoladamente.
 *
 * - Ignora maiúsculas, acentos, pontuação e espaços extras ("RAÇÃO", "racao", "  ração  ").
 * - Acha por qualquer palavra do nome, em qualquer ordem ("de couro armadura" → "Armadura de couro").
 * - Aceita plural simples ("racoes" → "ração", "espadas" → "espada"): só tira um "s" final e
 *   troca "oes/aes" por "ao". Não tira "es" em geral, para não quebrar "estrepes" → "estrep".
 * - Ordena por relevância, e a ordem do catálogo desempata: nome que começa com a busca; depois
 *   palavras inteiras; depois prefixo de palavra; por último, trecho dentro do nome.
 */

/** Palavras curtas que quase sempre só atrapalham a busca ("armadura DE couro"). */
const STOPWORDS: ReadonlySet<string> = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "as", "os", "em", "para", "com"]);

/** Minúsculas, sem acento, e qualquer pontuação ou espaço vira um único espaço. */
export function foldText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Radical simples para comparar singular e plural. Sempre aplicado aos dois lados. */
export function stemWord(token: string): string {
  if (token.length > 4 && /[oa]es$/.test(token)) return `${token.slice(0, -3)}ao`;
  if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1);
  return token;
}

function tokens(value: string): readonly string[] {
  const folded = foldText(value);
  return folded === "" ? [] : folded.split(" ");
}

/** Palavras úteis da busca; se a busca for só stopwords ("de"), usa as próprias palavras. */
function queryWords(query: string): readonly string[] {
  const all = tokens(query);
  const content = all.filter((token) => !STOPWORDS.has(token));
  return content.length > 0 ? content : all;
}

/**
 * Relevância de um nome para a busca: 0 melhor, 3 pior, `undefined` quando não casa.
 * Busca vazia casa tudo com relevância 0.
 */
export function matchTier(name: string, query: string): number | undefined {
  const folded = foldText(query);
  if (folded === "") return 0;
  const words = queryWords(query).map(stemWord);
  const nameStems = tokens(name).map(stemWord);
  const nameKey = nameStems.join(" ");
  if (words.length > 0 && nameKey.startsWith(words.join(" "))) return 0;
  if (words.length > 0 && words.every((word) => nameStems.includes(word))) return 1;
  if (words.length > 0 && words.every((word) => nameStems.some((stem) => stem.startsWith(word)))) return 2;
  // Último recurso: o trecho digitado aparece em algum ponto do nome (ex.: "pada" em "Espada").
  if (foldText(name).includes(folded)) return 3;
  return undefined;
}

/**
 * Filtra e ordena as opções pela busca. Mantém a ordem original dentro de cada faixa de
 * relevância (sort estável) e corta no `limit` só depois de ordenar, para o melhor resultado
 * não ficar de fora do corte.
 */
export function searchOptions<T>(options: readonly T[], query: string, getName: (option: T) => string, limit = 60): readonly T[] {
  const ranked: { readonly option: T; readonly tier: number; readonly index: number }[] = [];
  options.forEach((option, index) => {
    const tier = matchTier(getName(option), query);
    if (tier !== undefined) ranked.push({ option, tier, index });
  });
  ranked.sort((a, b) => a.tier - b.tier || a.index - b.index);
  return ranked.slice(0, limit).map((entry) => entry.option);
}
