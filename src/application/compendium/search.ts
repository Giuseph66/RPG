import { canonicalCategory, COMPENDIUM_CATEGORIES, COMPENDIUM_CATEGORY_SUBSET_TAG, type CompendiumFilters, type CompendiumIndexEntry, type CompendiumSearchResult } from "./types";

export function normalizeSearchText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim().replace(/\s+/g, " ");
}

function score(entry: CompendiumIndexEntry, query: string): number | undefined {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return 0;
  const terms = normalizedQuery.split(" ").filter(Boolean);
  const title = normalizeSearchText(entry.title);
  const aliases = entry.aliases.map(normalizeSearchText);
  const tags = entry.tags.map(normalizeSearchText);
  if (!terms.every((term) => entry.searchText.includes(term))) return undefined;
  if (title === normalizedQuery) return 0;
  if (title.startsWith(normalizedQuery)) return 1;
  if (title.includes(normalizedQuery)) return 2;
  if (aliases.some((alias) => alias === normalizedQuery)) return 3;
  if (aliases.some((alias) => alias.includes(normalizedQuery))) return 4;
  if (tags.some((tag) => terms.includes(tag))) return 5;
  return 6;
}

export function searchCompendium(index: readonly CompendiumIndexEntry[], requested: Partial<CompendiumFilters> = {}): CompendiumSearchResult {
  const category = canonicalCategory(requested.category);
  // O tipo de criatura só existe dentro da categoria Criaturas; fora dela não pode filtrar escondido.
  const creatureTypes = category === "creature" && requested.creatureTypes?.length ? requested.creatureTypes : undefined;
  const challenges = category === "creature" && requested.challenges?.length ? requested.challenges : undefined;
  const filters: CompendiumFilters = { query: requested.query ?? "", category, tag: requested.tag, favoriteOnly: requested.favoriteOnly, ...(creatureTypes ? { creatureTypes } : {}), ...(challenges ? { challenges } : {}) };
  const normalizedTag = filters.tag ? normalizeSearchText(filters.tag) : undefined;
  const categoryDescriptor = filters.category ? COMPENDIUM_CATEGORIES.find((candidate) => candidate.id === filters.category) : undefined;
  const categoryTarget = categoryDescriptor?.targetId ?? filters.category;
  const categorySubsetTag = filters.category ? COMPENDIUM_CATEGORY_SUBSET_TAG[filters.category] : undefined;
  const scoped = index
    .filter((entry) => !filters.category || (entry.category === categoryTarget && (!categorySubsetTag || entry.tags.includes(categorySubsetTag))))
    .filter((entry) => !normalizedTag || entry.tags.some((tag) => normalizeSearchText(tag) === normalizedTag))
    .filter((entry) => !creatureTypes || (entry.creatureType !== undefined && creatureTypes.includes(entry.creatureType)))
    .filter((entry) => !challenges || (entry.challenge !== undefined && challenges.includes(entry.challenge)));
  const ranked = scoped
    .map((entry) => ({ entry, score: score(entry, filters.query) }))
    .filter((result): result is { readonly entry: CompendiumIndexEntry; readonly score: number } => result.score !== undefined)
    .sort((a, b) => a.score - b.score || normalizeSearchText(a.entry.title).localeCompare(normalizeSearchText(b.entry.title), "pt-BR") || a.entry.key.localeCompare(b.entry.key, "en"));
  const entries = ranked.map(({ entry }) => entry);
  return { entries, filters };
}
