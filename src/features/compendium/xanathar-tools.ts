/** Calculations for the downtime tables, using gold pieces and workweeks. */
export function mundaneCraft(price: number, workers: number) {
  if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(workers) || workers < 1) return undefined;
  return { materials: price / 2, weeks: price / 50 / workers };
}

export function training(intelligenceModifier: number) {
  if (!Number.isInteger(intelligenceModifier) || intelligenceModifier < -5 || intelligenceModifier > 10) return undefined;
  const weeks = Math.max(0, 10 - Math.max(0, intelligenceModifier));
  return { weeks, cost: weeks * 25 };
}

export function pitFightingReward(successes: number): number | undefined {
  return Number.isInteger(successes) ? [0, 50, 100, 200][successes] : undefined;
}

export function rollOpposition(random: () => number = Math.random): readonly number[] {
  return Array.from({ length: 3 }, () => 5 + Math.floor(random() * 10) + 1 + Math.floor(random() * 10) + 1);
}
