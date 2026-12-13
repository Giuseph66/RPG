import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { ChatSource } from "@application/ports/chat-agent";
import type { CreatureIndexEntry, ExpandedCreatureCatalog } from "@application/creatures";
import { click, mount, type Mounted } from "@components/ui/testUtils";
import { OracleAnswer } from "./OracleAnswer";
import { OracleLookupModal } from "./OracleLookupModal";

let view: Mounted;
afterEach(() => view.unmount());

const listing: ChatSource = { id: 1, kind: "rule", title: "Criaturas do catálogo", locator: "Livro e catálogo ampliado", href: "/compendium/creature", excerpt: "Conniption Bug: ND 1, PV 55, CA 13 (Catálogo ampliado · homebrew-x)\nAdder: ND 1, PV 45, CA 13 (Catálogo ampliado · open5e-v2-creatures)" };
const content = "Há **1.044 bestas**. Exemplos:\n\n- **Conniption Bug** — ND 1, 55 PV\n- Adder — ND 1, 45 PV";

it("transforma só os nomes listados pelo Oráculo em botões que abrem a ficha", async () => {
  const onLookup = vi.fn();
  view = await mount(<OracleAnswer content={content} time="agora" trace={{ model: "m", durationMs: 1, tokens: 1, sources: [listing], tools: [], notices: [] }} onLookup={onLookup} />);
  const links = [...view.container.querySelectorAll<HTMLButtonElement>("button[aria-haspopup='dialog']")];
  expect(links.map((item) => item.textContent)).toEqual(["Conniption Bug", "Adder"]);
  await click(links[1]);
  expect(onLookup).toHaveBeenCalledWith({ kind: "creature", creature: { name: "Adder", hitPoints: 45, armorClass: 13 } });
});

it("sem janela de consulta ou sem busca de criaturas, o texto fica como está", async () => {
  view = await mount(<OracleAnswer content={content} time="agora" trace={{ model: "m", durationMs: 1, tokens: 1, sources: [listing], tools: [], notices: [] }} />);
  expect(view.container.querySelectorAll("button[aria-haspopup='dialog']")).toHaveLength(0);
  await view.unmount();
  view = await mount(<OracleAnswer content={content} time="agora" onLookup={() => {}} />);
  expect(view.container.querySelectorAll("button[aria-haspopup='dialog']")).toHaveLength(0);
});

it("oferece pesquisar nas regras quando um trecho é selecionado", async () => {
  const onLookup = vi.fn();
  view = await mount(<OracleAnswer content="Role um teste de Furtividade contra a Percepção passiva." time="agora" onLookup={onLookup} />);
  const text = view.container.querySelector("p")!.firstChild!;
  const range = document.createRange();
  range.setStart(text, 17); range.setEnd(text, 28);
  range.getBoundingClientRect = () => ({ left: 50, right: 150, top: 100, bottom: 120, width: 100, height: 20, x: 50, y: 100, toJSON: () => ({}) });
  await act(async () => { const picked = document.getSelection()!; picked.removeAllRanges(); picked.addRange(range); document.dispatchEvent(new Event("selectionchange")); });
  const button = [...view.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Pesquisar nas regras"))!;
  expect(button).toBeTruthy();
  await click(button);
  expect(onLookup).toHaveBeenCalledWith({ kind: "search", query: "Furtividade" });
  expect([...view.container.querySelectorAll("button")].some((item) => item.textContent?.includes("Pesquisar nas regras"))).toBe(false);
});

const entry = (id: string, name: string, hitPoints: number): CreatureIndexEntry => ({ id, name, status: "ready", creatureType: "beast", size: "tiny", challengeRating: { numerator: 1, denominator: 1 }, hitPoints, armorClass: 13, sourceId: "homebrew-x", source: "expanded" });
function catalog(entries: readonly CreatureIndexEntry[]) {
  const search = vi.fn(async () => ({ ok: true as const, value: { entries, total: entries.length, offset: 0, limit: 40, hasMore: false, source: "network" as const } }));
  const getById = vi.fn(async () => ({ ok: false as const, error: { code: "not-found" as const, message: "sem ficha" } }));
  return { search, getById, instance: { search, getById, getReferenceById: getById, loadIndex: vi.fn(), clear: vi.fn(), status: () => ({ source: "idle" as const }) } as unknown as ExpandedCreatureCatalog };
}

it("abre a ficha da criatura ampliada certa, sem sair da conversa", async () => {
  const fake = catalog([entry("a", "Adder", 10), entry("b", "Adder", 45)]);
  const onClose = vi.fn();
  view = await mount(<OracleLookupModal request={{ kind: "creature", creature: { name: "Adder", hitPoints: 45, armorClass: 13 } }} sources={{ creatures: () => fake.instance }} onClose={onClose} />);
  await vi.waitFor(() => expect(fake.getById).toHaveBeenCalledWith("b"));
  expect(document.body.textContent).toContain("Criatura ampliada");
});

it("quando não acha a ficha, explica e oferece a pesquisa em vez de ficar mudo", async () => {
  const fake = catalog([]);
  view = await mount(<OracleLookupModal request={{ kind: "creature", creature: { name: "Fantasma" } }} sources={{ creatures: () => fake.instance }} onClose={() => {}} />);
  await vi.waitFor(() => expect(document.body.textContent).toContain("Não achei a ficha de Fantasma"));
});

it("a pesquisa mostra criaturas ampliadas e abre a escolhida", async () => {
  const fake = catalog([entry("a", "Adder", 10)]);
  view = await mount(<OracleLookupModal request={{ kind: "search", query: "adder" }} sources={{ creatures: () => fake.instance }} onClose={() => {}} />);
  await vi.waitFor(() => expect(document.body.textContent).toContain("Criaturas ampliadas"));
  expect(document.body.textContent).toContain("Miúda · ND 1");
  expect(fake.search).toHaveBeenCalledWith(expect.objectContaining({ query: "adder", source: "expanded" }));
  const row = [...document.querySelectorAll<HTMLButtonElement>("ul button")].find((item) => item.textContent?.includes("Adder"))!;
  await click(row);
  await vi.waitFor(() => expect(fake.getById).toHaveBeenCalledWith("a"));
});
