import { describe, expect, it } from "vitest";

import { foldText, matchTier, searchOptions, stemWord } from "./search";

const names = (options: readonly string[], query: string) => searchOptions(options, query, (name) => name);

describe("foldText", () => {
  it("ignora maiúsculas, acentos, pontuação e espaços extras", () => {
    expect(foldText("RAÇÃO")).toBe("racao");
    expect(foldText("  Corda-de   cânhamo!! ")).toBe("corda de canhamo");
    expect(foldText("Rações de viagem (1 dia)")).toBe("racoes de viagem 1 dia");
  });
});

describe("stemWord", () => {
  it("aceita plural simples sem exagerar", () => {
    expect(stemWord("racoes")).toBe("racao");
    expect(stemWord("racao")).toBe("racao");
    expect(stemWord("espadas")).toBe("espada");
    expect(stemWord("pregos")).toBe("prego");
    // Tirar "es" em geral transformaria "estrepes" em "estrep"; só o "s" final sai.
    expect(stemWord("estrepes")).toBe("estrepe");
    expect(stemWord("estrepe")).toBe("estrepe");
  });
});

describe("searchOptions", () => {
  const catalog = [
    "Rações de viagem (1 dia)",
    "Corda de cânhamo",
    "Armadura de couro",
    "Espada longa",
    "Estrepes",
    "Tocha",
  ];

  it("acha 'racao' com e sem acento, maiúsculas e plural", () => {
    for (const query of ["racao", "RAÇÃO", "ração", "racoes", "Racoes"]) {
      expect(names(catalog, query)).toEqual(["Rações de viagem (1 dia)"]);
    }
  });

  it("acha por palavras fora de ordem", () => {
    expect(names(catalog, "de couro armadura")).toEqual(["Armadura de couro"]);
    expect(names(catalog, "corda canhamo")).toEqual(["Corda de cânhamo"]);
    expect(names(catalog, "canhamo   corda-")).toEqual(["Corda de cânhamo"]);
  });

  it("acha plural e singular nos dois sentidos", () => {
    expect(names(catalog, "espadas")).toEqual(["Espada longa"]);
    expect(names(catalog, "estrepe")).toEqual(["Estrepes"]);
    expect(names(catalog, "estrepes")).toEqual(["Estrepes"]);
  });

  it("não acha o que não tem nenhuma palavra da busca", () => {
    expect(names(catalog, "amuleto")).toEqual([]);
    expect(names(catalog, "corda amuleto")).toEqual([]);
  });

  it("aceita trecho dentro de uma palavra como último recurso", () => {
    expect(names(catalog, "pada")).toEqual(["Espada longa"]);
  });

  it("mostra primeiro o nome que começa com a busca, depois palavras inteiras, depois o resto", () => {
    const options = ["Bainha de espada", "Espadinha", "Espada longa"];
    // "espad" começa "Espadinha" e "Espada longa"; "Bainha de espada" só tem a palavra no meio.
    expect(names(options, "espad")).toEqual(["Espadinha", "Espada longa", "Bainha de espada"]);
    // Palavra inteira ("Bainha de espada") vem antes de prefixo de palavra ("Bainha espadachim").
    expect(names(["Bainha espadachim", "Bainha de espada"], "espada")).toEqual(["Bainha de espada", "Bainha espadachim"]);
  });

  it("mantém a ordem do catálogo dentro da mesma relevância", () => {
    expect(names(["Corda de seda", "Corda de cânhamo"], "corda")).toEqual(["Corda de seda", "Corda de cânhamo"]);
  });

  it("com busca vazia devolve o catálogo na ordem original", () => {
    expect(names(catalog, "   ")).toEqual(catalog);
  });

  it("corta em 60 só depois de ordenar, para o melhor resultado não ficar de fora", () => {
    const filler = Array.from({ length: 70 }, (_, index) => `Pedra ${index} de tocha`);
    const result = names([...filler, "Tocha"], "tocha");
    expect(result).toHaveLength(60);
    expect(result[0]).toBe("Tocha");
  });

  it("busca só de stopwords ainda acha algo", () => {
    expect(names(["Armadura de couro", "Tocha"], "de")).toEqual(["Armadura de couro"]);
  });

  it("matchTier informa a faixa de relevância", () => {
    expect(matchTier("Rações de viagem (1 dia)", "racao")).toBe(0);
    expect(matchTier("Espada longa", "longa")).toBe(1);
    expect(matchTier("Espadinha", "espada")).toBeUndefined();
    expect(matchTier("Espada longa", "pada")).toBe(3);
    expect(matchTier("Tocha", "")).toBe(0);
  });
});
