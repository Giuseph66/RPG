import type { ExpandedCreatureCatalog } from "@application/creatures";

export type CatalogWorkerMethod = "loadIndex" | "search" | "getById" | "getReferenceById" | "clear";
export type CatalogStatus = ReturnType<ExpandedCreatureCatalog["status"]>;

export type CatalogWorkerRequest =
  | { readonly type: "init"; readonly existing: readonly unknown[] }
  | { readonly type: "call"; readonly id: number; readonly method: CatalogWorkerMethod; readonly args: readonly unknown[] };

export type CatalogWorkerResponse =
  | { readonly id: number; readonly ok: true; readonly result: unknown; readonly status: CatalogStatus }
  | { readonly id: number; readonly ok: false; readonly message: string; readonly status: CatalogStatus };
