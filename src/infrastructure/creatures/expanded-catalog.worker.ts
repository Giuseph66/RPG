/**
 * Catálogo ampliado fora da thread da interface. Descomprimir e montar o índice (~23 MB de JSON,
 * 41 mil entradas) e varrer as entradas a cada busca travava a tela por mais de um segundo.
 */
import { createExpandedCreatureCatalog, type ExpandedCreatureCatalog } from "@application/creatures";
import type { CreatureStatBlock } from "@domain/creatures";
import type { CatalogWorkerRequest, CatalogWorkerResponse } from "./expanded-catalog-protocol";

let catalog: ExpandedCreatureCatalog | undefined;
const scope = self as unknown as { onmessage: ((event: MessageEvent<CatalogWorkerRequest>) => void) | null; postMessage(message: CatalogWorkerResponse): void };

async function run(request: Extract<CatalogWorkerRequest, { readonly type: "call" }>): Promise<unknown> {
  if (!catalog) throw new Error("Catálogo ampliado não iniciado.");
  switch (request.method) {
    case "loadIndex": {
      // As entradas ficam aqui; copiar 41 mil objetos de volta anularia o ganho. Quem chama só precisa saber se carregou.
      const result = await catalog.loadIndex();
      return result.ok ? { ok: true, value: { ...result.value, entries: [] } } : result;
    }
    case "search": return catalog.search(request.args[0] as Parameters<ExpandedCreatureCatalog["search"]>[0]);
    case "getById": return catalog.getById(request.args[0] as string);
    case "getReferenceById": return catalog.getReferenceById(request.args[0] as string);
    case "clear": catalog.clear(); return undefined;
  }
}

scope.onmessage = (event) => {
  const request = event.data;
  if (request.type === "init") {
    catalog = createExpandedCreatureCatalog({ existing: request.existing as readonly CreatureStatBlock[] });
    return;
  }
  void run(request).then(
    (result) => scope.postMessage({ id: request.id, ok: true, result, status: catalog?.status() ?? { source: "idle" } }),
    (cause: unknown) => scope.postMessage({ id: request.id, ok: false, message: cause instanceof Error ? cause.message : "Falha no catálogo ampliado.", status: catalog?.status() ?? { source: "idle" } }),
  );
};
