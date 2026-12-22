import { describe, expect, it } from "vitest";
import { mundaneCraft, pitFightingReward, rollOpposition, training } from "./xanathar-tools";

describe("Xanathar downtime tools", () => {
  it("calculates material cost and shares crafting time without rounding", () => {
    expect(mundaneCraft(200, 2)).toEqual({ materials: 100, weeks: 2 });
    expect(mundaneCraft(25, 1)).toEqual({ materials: 12.5, weeks: 0.5 });
    expect(mundaneCraft(100, 0)).toBeUndefined();
  });
  it("does not penalize training for a negative Intelligence modifier", () => {
    expect(training(-2)).toEqual({ weeks: 10, cost: 250 });
    expect(training(3)).toEqual({ weeks: 7, cost: 175 });
    expect(training(1.5)).toBeUndefined();
  });
  it("covers arena prizes and independent opposition rolls", () => {
    expect([0, 1, 2, 3].map(pitFightingReward)).toEqual([0, 50, 100, 200]);
    expect(pitFightingReward(4)).toBeUndefined();
    const rolls = [0, 0.9, 0.1, 0.2, 0.8, 0.9];
    expect(rollOpposition(() => rolls.shift()!)).toEqual([16, 10, 24]);
  });
});
