/**
 * The expanded catalogue is served from `public/corpus/creatures` in lazy
 * chunks. Keep this module type-only so a synchronous JSON import cannot pull
 * the complete corpus into the application bundle.
 */
export type { ImportedCreatureCatalog, ImportedCreatureImageRef, ImportedCreatureRecord, ImportedCreatureReference, ImportedCreatureReferenceSummary, ImportedCreatureSourceRef } from "./types";
