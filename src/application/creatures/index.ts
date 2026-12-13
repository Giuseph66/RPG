export {
  CREATURE_CATALOG_CACHE_NAME,
  CREATURE_INDEX_SCHEMA_VERSION,
  DEFAULT_CREATURE_INDEX_URL,
  DEFAULT_CREATURE_RESULT_LIMIT,
  createExpandedCreatureCatalog,
  normalizeCreatureSearchText,
} from "./expanded-catalog";
export { localizeAlignment, localizeCreature, localizeText } from "./localize-creature";
export { CREATURE_TRANSLATIONS_BASE, chunkBaseName, loadCreatureTranslations, translationKey, translationShardUrl } from "./translation-store";
export type { CreatureTranslation, CreatureTranslations } from "./translation-store";
export type {
  CreatureCatalogCache,
  CreatureCatalogError,
  CreatureCatalogErrorCode,
  CreatureCatalogResult,
  CreatureCatalogSearchResult,
  CreatureCatalogEntryStatus,
  CreatureChunkDescriptor,
  CreatureIndexEntry,
  CreatureIndexDocument,
  CreatureReferenceDetail,
  CreatureReferenceSummary,
  CreatureSearchFilters,
  ExpandedCreatureCatalog,
  ExpandedCreatureCatalogOptions,
} from "./expanded-catalog";
