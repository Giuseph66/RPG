/** Wire format emitted by scripts/creatures/importer.mjs. */
export interface ImportedCreatureSourceRef {
  readonly sourceId: string;
  readonly sourceName: string;
  readonly url?: string;
  readonly license?: string;
  readonly licenseStatus?: string;
  readonly restrictions?: readonly string[];
  readonly chapter?: string;
  readonly section: string;
}

export interface ImportedCreatureImageRef {
  readonly url: string;
  readonly origin?: "remote";
  readonly sourceId: string;
  readonly license?: string;
  readonly attribution?: string;
  readonly sourceRefs?: readonly string[];
}

export interface ImportedCreatureRecord {
  readonly id: string;
  readonly name: string;
  readonly sourceId: string;
  readonly sourceEntryId: string;
  readonly fingerprint: string;
  readonly statBlock: Record<string, unknown>;
  readonly image?: ImportedCreatureImageRef;
}

/** Reference-only entry retained when the source does not publish a complete stat block. */
export interface ImportedCreatureReferenceSummary {
  readonly status: "metadata" | "dynamic";
  readonly description?: string;
  readonly publisher?: string;
  readonly book?: string;
  readonly knownProperties?: Readonly<Record<string, string | number>>;
  readonly missingFields?: readonly string[];
  readonly scalingNotes?: string;
  readonly sourceUrl?: string;
}

export interface ImportedCreatureReference {
  readonly id: string;
  readonly name: string;
  readonly sourceId: string;
  readonly sourceEntryId: string;
  readonly status: "metadata" | "dynamic";
  readonly reference: ImportedCreatureReferenceSummary;
}

export interface ImportedCreatureCatalog {
  readonly schemaVersion: 1;
  readonly records: readonly ImportedCreatureRecord[];
  readonly references?: readonly ImportedCreatureReference[];
  readonly sources: readonly Record<string, unknown>[];
  readonly audit: Readonly<Record<string, unknown>>;
}
