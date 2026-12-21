import { describe, expect, it } from "vitest";

import { STATIC_COMPENDIUM_ITEMS } from "@data/compendium";

function bookRuleText(name: string): string {
  for (const entry of STATIC_COMPENDIUM_ITEMS) {
    const definition = entry.definition;
    if ("kind" in definition && definition.kind === "book-rule" && definition.name === name) return definition.text;
  }
  return "";
}

describe("texto da regra Exaustão no compêndio", () => {
  const text = bookRuleText("Exaustão");

  it("mostra os seis níveis como itens de lista, cada um em seu bloco", () => {
    const blocks = text.split("\n\n");
    const levels = blocks.filter((block) => block.startsWith("•"));
    expect(levels).toEqual([
      "• Nível 1: Desvantagem em testes de habilidade.",
      "• Nível 2: Deslocamento reduzido à metade.",
      "• Nível 3: Desvantagem nas jogadas de ataque e testes de resistência.",
      "• Nível 4: Máximo de pontos de vida reduzido à metade.",
      "• Nível 5: Deslocamento reduzido a 0.",
      "• Nível 6: Morte.",
    ]);
  });

  it("não deixa a tabela achatada numa frase só nem o cabeçalho repetido", () => {
    expect(text).not.toContain("Nível Efeito");
    expect(text.startsWith("EXAUSTÃO")).toBe(false);
    expect(text.split("\n\n").some((block) => block.startsWith("Se uma criatura que já possui"))).toBe(true);
  });
});
