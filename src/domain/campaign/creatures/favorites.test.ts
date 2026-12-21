import { describe, expect, it } from "vitest";

import { FAVORITE_NOTE_MAX, isCastFavorites, setFavoriteNote, toggleFavorite } from "./favorites";

describe("favoritos do elenco", () => {
  it("marca, desmarca e só escreve mensagem em quem é favorito", () => {
    const marked = toggleFavorite({}, "lobo", "2026-12-20T14:00:00.000Z");
    expect(marked).toEqual({ lobo: { note: "", at: "2026-12-20T14:00:00.000Z" } });
    expect(setFavoriteNote(marked, "lobo", "Meu preferido").lobo?.note).toBe("Meu preferido");
    expect(setFavoriteNote(marked, "urso", "x")).toBe(marked);
    expect(toggleFavorite(marked, "lobo", "depois")).toEqual({});
  });

  it("apara a mensagem ao limite e recusa registro corrompido", () => {
    const marked = toggleFavorite({}, "lobo", "t");
    expect(setFavoriteNote(marked, "lobo", "x".repeat(FAVORITE_NOTE_MAX + 20)).lobo?.note).toHaveLength(FAVORITE_NOTE_MAX);
    expect(isCastFavorites(marked)).toBe(true);
    for (const bad of [null, [], { lobo: null }, { lobo: { note: 1, at: "t" } }, { lobo: { note: "x".repeat(FAVORITE_NOTE_MAX + 1), at: "t" } }]) expect(isCastFavorites(bad)).toBe(false);
  });
});
