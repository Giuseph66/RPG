import { describe, expect, it } from "vitest";

import { asUuid } from "@domain/contracts/ids";
import { rebaseSheetEdit } from "./rebase-sheet-edit";

const adjustment = (suffix: string, amount: number) => ({ id: asUuid(`00000000-0000-4000-8000-0000000000${suffix}`), target: "armor-class" as const, amount, reason: "Mesa" });

describe("rebaseSheetEdit", () => {
  it("aplica só o que o mestre mudou sobre a ficha que o jogador continuou editando", () => {
    const opened = { hp: 10, tempHp: 0, conditionIds: ["prone", "blinded"], adjustments: [adjustment("01", 1), adjustment("02", 2)] };
    const edited = { hp: 4, tempHp: 0, conditionIds: ["blinded", "poisoned"], adjustments: [adjustment("02", 3), adjustment("03", 1)] };
    const current = { hp: 9, tempHp: 5, conditionIds: ["prone", "blinded", "grappled"], adjustments: [adjustment("01", 1), adjustment("02", 2), adjustment("04", 1)] };
    expect(rebaseSheetEdit(opened, edited, current)).toEqual({
      hp: 4,
      tempHp: 5,
      conditionIds: ["blinded", "grappled", "poisoned"],
      adjustments: [adjustment("04", 1), adjustment("02", 3), adjustment("03", 1)],
    });
  });

  it("não desfaz o PV do jogador quando o mestre só mexeu em condições", () => {
    const opened = { hp: 10, tempHp: 0, conditionIds: [], adjustments: [] };
    expect(rebaseSheetEdit(opened, { ...opened, conditionIds: ["prone"] }, { ...opened, hp: 2 })).toMatchObject({ hp: 2, conditionIds: ["prone"] });
  });

  it("aplica o nível de exaustão escolhido pelo mestre e mantém o da ficha quando ele não mexeu", () => {
    const opened = { hp: 10, tempHp: 0, conditionIds: ["exhaustion"], adjustments: [], exhaustionLevel: 2 };
    expect(rebaseSheetEdit(opened, { ...opened, exhaustionLevel: 4 }, { ...opened, exhaustionLevel: 1 })).toMatchObject({ exhaustionLevel: 4 });
    expect(rebaseSheetEdit(opened, opened, { ...opened, exhaustionLevel: 3 })).toMatchObject({ exhaustionLevel: 3 });
  });
});
