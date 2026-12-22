import { describe, expect, it } from "vitest";
import { sortCreatures, type SortKeys } from "./sorting";

const item = (name: string, overrides: Partial<SortKeys> = {}): SortKeys => ({ name, kind: "npc", revealed: 0, favorite: false, ...overrides });
const names = (items: readonly SortKeys[]) => items.map((entry) => entry.name);

describe("ordenação do Elenco", () => {
  const list = [
    item("Zé", { kind: "animal", revealed: 1, markerName: "Culto" }),
    item("álvaro", { kind: "enemy", revealed: 3 }),
    item("Bruna", { kind: "npc", revealed: 2, markerName: "Aliados" }),
    item("Carlos", { kind: "npc", revealed: 2 }),
  ];

  it("padrão mantém a ordem original", () => {
    expect(names(sortCreatures(list, "default", (entry) => entry))).toEqual(["Zé", "álvaro", "Bruna", "Carlos"]);
  });

  it("alfabética ignora acento e caixa", () => {
    expect(names(sortCreatures(list, "alpha", (entry) => entry))).toEqual(["álvaro", "Bruna", "Carlos", "Zé"]);
  });

  it("categoria segue a ordem das categorias (NPC, ameaça, animal) e depois o nome", () => {
    expect(names(sortCreatures(list, "category", (entry) => entry))).toEqual(["Bruna", "Carlos", "álvaro", "Zé"]);
  });

  it("marcadores agrupa por nome do marcador e deixa os sem marcador no fim", () => {
    expect(names(sortCreatures(list, "marker", (entry) => entry))).toEqual(["Bruna", "Zé", "álvaro", "Carlos"]);
  });

  it("mais reveladas põe quem tem mais informação primeiro, com desempate por nome", () => {
    expect(names(sortCreatures(list, "revealed", (entry) => entry))).toEqual(["álvaro", "Bruna", "Carlos", "Zé"]);
  });

  it("favoritas vêm primeiro em qualquer ordem", () => {
    const withFavorite = [...list, item("Yara", { favorite: true })];
    expect(names(sortCreatures(withFavorite, "alpha", (entry) => entry))[0]).toBe("Yara");
    expect(names(sortCreatures(withFavorite, "default", (entry) => entry))[0]).toBe("Yara");
  });
});
