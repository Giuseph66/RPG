import { afterEach, describe, expect, it, vi } from "vitest";
import { createExpandedCreatureCatalogClient } from "./expanded-catalog-client";

const offline = () => new Response("offline", { status: 503 });

describe("cliente do catálogo ampliado", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("sem Worker, roda na própria thread e não promete trabalho em segundo plano", async () => {
    vi.stubGlobal("Worker", undefined);
    vi.stubGlobal("fetch", vi.fn(async () => offline()));
    const client = createExpandedCreatureCatalogClient({ existing: [] });
    expect(client.runsInBackground).toBe(false);
    const result = await client.search({ query: "lobo" });
    expect(result.ok).toBe(false);
  });

  it("se o Worker falhar, os pedidos pendentes e os seguintes caem na thread principal", async () => {
    const created: FakeWorker[] = [];
    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null;
      onerror: ((event: Event) => void) | null = null;
      onmessageerror: (() => void) | null = null;
      readonly posted: unknown[] = [];
      terminated = false;
      constructor() { created.push(this); }
      postMessage(message: unknown) { this.posted.push(message); }
      terminate() { this.terminated = true; }
    }
    vi.stubGlobal("Worker", FakeWorker);
    const fetcher = vi.fn(async () => offline());
    vi.stubGlobal("fetch", fetcher);
    const client = createExpandedCreatureCatalogClient({ existing: [] });
    expect(client.runsInBackground).toBe(true);
    const pending = client.search({ query: "lobo" });
    const worker = created[0]!;
    expect(worker.posted).toEqual([{ type: "init", existing: [] }, { type: "call", id: 1, method: "search", args: [{ query: "lobo" }] }]);
    worker.onerror?.(Object.assign(new Event("error"), { preventDefault() {} }));
    expect(worker.terminated).toBe(true);
    // Respondido pela thread principal: o índice offline não carrega, mas o pedido não fica pendurado.
    await expect(pending).resolves.toMatchObject({ ok: false });
    expect(fetcher).toHaveBeenCalled();
    await expect(client.search({})).resolves.toMatchObject({ ok: false });
    expect(created).toHaveLength(1);
  });
});
