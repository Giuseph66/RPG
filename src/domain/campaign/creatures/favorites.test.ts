import { describe, expect, it } from "vitest";

import { FAVORITE_NOTE_MAX, activeFavorites, isCastFavorites, setFavoriteNote, toggleFavorite } from "./favorites";

describe("favoritos do elenco", () => {
  it("marca, desmarca e só escreve mensagem em quem é favorito", () => {
    const marked = toggleFavorite({}, "lobo", "2026-12-20T14:00:00.000Z");
    expect(marked).toEqual({ lobo: { note: "", at: "2026-12-20T14:00:00.000Z" } });
    expect(setFavoriteNote(marked, "lobo", "Meu preferido").lobo?.note).toBe("Meu preferido");
    // Anotação não depende de favorito: cria a entrada desligada.
    expect(setFavoriteNote(marked, "urso", "x").urso).toEqual({ note: "x", at: "", off: true });
    expect(setFavoriteNote(marked, "urso", "")).toBe(marked);
    // Desligar guarda a nota; ligar de novo devolve a mesma nota.
    const off = toggleFavorite(marked, "lobo", "depois");
    expect(off.lobo?.off).toBe(true);
    expect(activeFavorites(off)).toEqual({});
    expect(activeFavorites(toggleFavorite(setFavoriteNote(off, "lobo", "Guardada"), "lobo", "de novo")).lobo?.note).toBe("Guardada");
  });

  it("apara a mensagem ao limite e recusa registro corrompido", () => {
    const marked = toggleFavorite({}, "lobo", "t");
    expect(setFavoriteNote(marked, "lobo", "x".repeat(FAVORITE_NOTE_MAX + 20)).lobo?.note).toHaveLength(FAVORITE_NOTE_MAX);
    expect(isCastFavorites(marked)).toBe(true);
    for (const bad of [null, [], { lobo: null }, { lobo: { note: 1, at: "t" } }, { lobo: { note: "x".repeat(FAVORITE_NOTE_MAX + 1), at: "t" } }]) expect(isCastFavorites(bad)).toBe(false);
  });
});
