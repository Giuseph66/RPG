import { createExpandedCreatureCatalog, type ExpandedCreatureCatalog } from "@application/creatures";
import type { CreatureStatBlock } from "@domain/creatures";
import type { CatalogStatus, CatalogWorkerMethod, CatalogWorkerRequest, CatalogWorkerResponse } from "./expanded-catalog-protocol";

export interface ExpandedCreatureCatalogClient extends ExpandedCreatureCatalog {
  /** True quando o trabalho pesado roda num Worker: dá para aquecer o índice sem travar a tela. */
  readonly runsInBackground: boolean;
}

/**
 * Mesma interface do catálogo ampliado, com o índice num Web Worker. Sem suporte a Worker (testes, navegadores antigos)
 * ou se o Worker falhar, cada chamada pendente e as seguintes caem no catálogo da própria thread, sem perder pedidos.
 *
 * Diferença única: `loadIndex()` resolve com o documento sem `entries`, que ficam no Worker; use `search()` para listar.
 */
export function createExpandedCreatureCatalogClient(options: { readonly existing: readonly CreatureStatBlock[] }): ExpandedCreatureCatalogClient {
  let local: ExpandedCreatureCatalog | undefined;
  const inThread = () => (local ??= createExpandedCreatureCatalog({ existing: options.existing }));
  if (typeof Worker === "undefined") return Object.assign(inThread(), { runsInBackground: false });

  let worker: Worker | undefined;
  let broken = false;
  let sequence = 0;
  let status: CatalogStatus = { source: "idle" };
  const pending = new Map<number, { readonly method: CatalogWorkerMethod; readonly args: readonly unknown[]; readonly resolve: (value: unknown) => void; readonly reject: (cause: unknown) => void }>();

  const runInThread = (method: CatalogWorkerMethod, args: readonly unknown[]): Promise<unknown> => {
    const catalog = inThread() as unknown as Record<CatalogWorkerMethod, (...values: readonly unknown[]) => unknown>;
    return Promise.resolve().then(() => catalog[method](...args));
  };

  const fail = () => {
    broken = true;
    worker?.terminate();
    worker = undefined;
    for (const [id, call] of pending) { pending.delete(id); runInThread(call.method, call.args).then(call.resolve, call.reject); }
  };

  const start = (): Worker | undefined => {
    if (worker || broken) return worker;
    try {
      worker = new Worker(new URL("./expanded-catalog.worker.ts", import.meta.url), { type: "module", name: "catalogo-criaturas" });
    } catch {
      broken = true;
      return undefined;
    }
    worker.onmessage = (event: MessageEvent<CatalogWorkerResponse>) => {
      const response = event.data;
      const call = pending.get(response.id);
      if (!call) return;
      pending.delete(response.id);
      status = response.status;
      if (response.ok) call.resolve(response.result);
      else call.reject(new Error(response.message));
    };
    worker.onerror = (event) => { event.preventDefault(); fail(); };
    worker.onmessageerror = () => fail();
    worker.postMessage({ type: "init", existing: options.existing } satisfies CatalogWorkerRequest);
    return worker;
  };

  const call = <T>(method: CatalogWorkerMethod, ...args: readonly unknown[]): Promise<T> => {
    const target = start();
    if (!target) return runInThread(method, args) as Promise<T>;
    return new Promise<T>((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { method, args, resolve: resolve as (value: unknown) => void, reject });
      target.postMessage({ type: "call", id, method, args } satisfies CatalogWorkerRequest);
    });
  };

  return {
    runsInBackground: true,
    loadIndex: () => call("loadIndex"),
    search: (filters) => call("search", filters ?? {}),
    getById: (id) => call("getById", id),
    getReferenceById: (id) => call("getReferenceById", id),
    clear: () => { void call("clear"); },
    status: () => (broken && local ? local.status() : status),
  };
}
