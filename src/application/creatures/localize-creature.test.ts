import { describe, expect, it } from "vitest";
import type { CreatureStatBlock } from "@domain/creatures";
import { asCentimeters } from "@domain/contracts/primitives";
import { localizeAlignment, localizeCreature, localizeText } from "./localize-creature";

const creature: CreatureStatBlock = {
  id: "x" as CreatureStatBlock["id"], name: "Aalpamac", creatureType: "monstrosity", size: "huge", alignment: "C E", armorClass: 16,
  hitPoints: { average: 136 }, speeds: { walkCm: asCentimeters(305), swimCm: asCentimeters(1219) },
  abilityScores: { str: 21, dex: 10, con: 19, int: 2, wis: 16, cha: 10 }, sourceRefs: [],
  senses: [{ kind: "darkvision", rangeCm: asCentimeters(1829), description: "." }], languages: ["Common", "telepathy 120 ft.", "understands Elvish but can't speak"],
  conditionImmunities: ["charmed", "Poisoned"],
  traits: [{ id: "a", name: "Amphibious", description: "The aalpamac can breathe air and water." }, { id: "b", name: "Distance Distortion Aura", description: "The presence of an aalpamac distorts vision." }],
  actions: [{ id: "c", name: "Bite", description: "mw 8 to hit, reach 10 ft., one target. 14 (2d8 + 5) piercing damage." }],
};

describe("tradução das fichas importadas", () => {
  it("traduz termos, medidas no padrão do livro e mantém o texto próprio no original", () => {
    const result = localizeCreature(creature);
    expect(result.name).toBe("Aalpamac");
    expect(result.alignment).toBe("caótico e mau");
    expect(Number(result.speeds.walkCm)).toBe(300);
    expect(Number(result.speeds.swimCm)).toBe(1200);
    expect(result.senses?.[0]).toMatchObject({ kind: "visão no escuro", description: undefined });
    expect(Number(result.senses?.[0]?.rangeCm)).toBe(1800);
    expect(result.languages).toEqual(["Comum", "telepatia 36 m", "compreende Élfico, mas não fala"]);
    expect(result.conditionImmunities).toEqual(["enfeitiçado", "envenenado"]);
    expect(result.traits?.[0]).toMatchObject({ name: "Anfíbio", description: "A criatura respira ar e água." });
    expect(result.traits?.[1]?.description).toBe("The presence of an aalpamac distorts vision.");
    expect(result.actions?.[0]?.name).toBe("Mordida");
    // A ficha original não é alterada.
    expect(creature.actions?.[0]?.name).toBe("Bite");
  });

  it("traduz as três formas de linha de ataque", () => {
    expect(localizeText("mw 8 to hit, reach 10 ft., one target. 14 (2d8 + 5) piercing damage."))
      .toBe("Ataque Corpo-a-Corpo com Arma: +8 para atingir, alcance 3 m, um alvo. Acerto: 14 (2d8 + 5) de dano perfurante.");
    expect(localizeText("Melee Weapon Attack: +6 to hit, reach 5 ft., one target. Hit: 8 (1d8 + 4) slashing damage, or 9 (1d10 + 4) slashing damage if used with two hands."))
      .toBe("Ataque Corpo-a-Corpo com Arma: +6 para atingir, alcance 1,5 m, um alvo. Acerto: 8 (1d8 + 4) de dano cortante, ou 9 (1d10 + 4) de dano cortante se usada com as duas mãos.");
    expect(localizeText("Melee Attack Roll: +6, reach 5 ft. Hit: 8 (1d8 + 4) Slashing damage plus 3 (1d6) Poison damage."))
      .toBe("Ataque Corpo-a-Corpo: +6 para atingir, alcance 1,5 m. Acerto: 8 (1d8 + 4) de dano cortante mais 3 (1d6) de dano de veneno.");
    expect(localizeText("rw 4 to hit, range 150/600 ft., one target. 6 (1d8 + 2) piercing damage, and the target is grappled (escape 13)."))
      .toBe("Ataque à Distância com Arma: +4 para atingir, distância 45/180 m, um alvo. Acerto: 6 (1d8 + 2) de dano perfurante, e o alvo fica agarrado (CD 13 para escapar).");
  });

  it("descarta alinhamento corrompido na fonte", () => {
    expect(localizeAlignment("[object Object] [object Object]")).toBeUndefined();
    expect(localizeAlignment("Lawful Evil")).toBe("leal e mau");
  });

  it("não traduz uma frase solta de um texto longo, que costuma falar do alvo", () => {
    const text = "On a failure, the creature is diseased for 1d4 hours. The diseased creature can breathe only underwater.";
    expect(localizeText(text)).toBe(text);
    expect(localizeText("The aboleth makes three tentacle attacks.")).toBe("A criatura faz três ataques de Tentáculo.");
    expect(localizeCreature({ ...creature, languages: ["Deep Speech, telepathy 120 ft."] }).languages).toEqual(["Dialeto Subterrâneo", "telepatia 36 m"]);
  });
});

