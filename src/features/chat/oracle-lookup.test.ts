import { describe, expect, it } from "vitest";
import type { ChatSource } from "@application/ports/chat-agent";
import { creatureFor, creaturePattern, mentionedCreatures, pickEntry } from "./oracle-lookup";

const source = (excerpt: string, href = "/compendium/creature"): ChatSource => ({ id: 1, kind: "rule", title: "Criaturas do catálogo", locator: "Livro e catálogo ampliado · ordem: challengeRating", excerpt, href });
const sources = [source("Conniption Bug: ND 1, PV 55, CA 13 (Catálogo ampliado · homebrew-x)\nAdder: ND 1, PV 45, CA 13 (Catálogo ampliado · open5e-v2-creatures)\nGORILA GIGANTE: ND 7, PV 157, CA 12 (Monstros p. 3)\nSem Ficha: PV não informado, CA não informada (Elenco)")];

describe("criaturas citadas pelo Oráculo", () => {
  it("lê os nomes da fonte da busca de criaturas, com PV e CA para diferenciar homônimas", () => {
    expect(mentionedCreatures(sources)).toEqual([
      { name: "Conniption Bug", hitPoints: 55, armorClass: 13 }, { name: "Adder", hitPoints: 45, armorClass: 13 },
      { name: "GORILA GIGANTE", hitPoints: 157, armorClass: 12 }, { name: "Sem Ficha" },
    ]);
  });

  it("ignora fontes que não são da busca de criaturas", () => {
    expect(mentionedCreatures([source("Nome: ND 1, PV 5, CA 5", "/compendium/spell"), { ...source("Nome: ND 1, PV 5, CA 5"), kind: "memory" }])).toEqual([]);
    expect(mentionedCreatures(undefined)).toEqual([]);
  });

  it("encontra os nomes no texto sem pegar pedaços de outras palavras, ignorando caixa", () => {
    const found = mentionedCreatures(sources), pattern = creaturePattern(found)!;
    const pieces = "Há um gorila gigante e uma adder, mas não um Madder nem Adders.".split(pattern);
    expect(pieces.filter((_, index) => index % 2 === 1)).toEqual(["gorila gigante", "adder"]);
    expect(creatureFor(found, "gorila gigante")?.name).toBe("GORILA GIGANTE");
    expect(creaturePattern([])).toBeNull();
  });

  it("o nome mais longo vence e caracteres especiais não quebram a busca", () => {
    const pattern = creaturePattern([{ name: "Ape" }, { name: "Giant Ape (Alpha)" }])!;
    expect("Giant Ape (Alpha) e Ape".split(pattern).filter((_, index) => index % 2 === 1)).toEqual(["Giant Ape (Alpha)", "Ape"]);
  });

  it("entre homônimas escolhe a de mesmos PV e CA", () => {
    const entries = [{ name: "Adder", hitPoints: 10, armorClass: 11 }, { name: "Adder", hitPoints: 45, armorClass: 13 }, { name: "Adder King", hitPoints: 45, armorClass: 13 }];
    expect(pickEntry(entries, { name: "adder", hitPoints: 45, armorClass: 13 })).toBe(entries[1]);
    expect(pickEntry(entries, { name: "Adder" })).toBe(entries[0]);
    expect(pickEntry(entries, { name: "Cobra" })).toBeUndefined();
  });
});
