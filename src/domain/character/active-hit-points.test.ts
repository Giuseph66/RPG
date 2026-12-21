import { describe, expect, it } from "vitest";

import { minimalCharacter } from "@domain/contracts/fixtures";

import { activeHitPoints } from "./active-hit-points";

describe("activeHitPoints", () => {
  it("sem forma, usa o PV base e o máximo calculado", () => {
    expect(activeHitPoints({ hp: { current: 8, temp: 2 } }, 12)).toEqual({ current: 8, temporary: 2, maximum: 12 });
  });

  it("com forma selvagem, usa o PV da forma e o teto da forma, não o PV base", () => {
    const character = {
      ...minimalCharacter,
      hp: { current: 9, temp: 0 },
      transformation: { formHp: { current: 30, temp: 4 }, formMaximumHitPoints: 40 },
    } as unknown as Parameters<typeof activeHitPoints>[0];
    expect(activeHitPoints(character, 12)).toEqual({ current: 30, temporary: 4, maximum: 40 });
  });

  it("PV atual cai até o máximo novo quando o máximo diminui (ex.: exaustão reduz pela metade)", () => {
    expect(activeHitPoints({ hp: { current: 10, temp: 0 } }, 5)).toEqual({ current: 5, temporary: 0, maximum: 5 });
  });
});
