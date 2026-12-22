import { describe, expect, it } from "vitest";

import { togglePin, unpinRemoved, type ConditionPin } from "./condition-pins";

const dockOf = (pins: readonly ConditionPin[], id: string) => pins.find((pin) => pin.id === id)?.dock;

describe("explicações fixadas do mestre", () => {
  it("a primeira vai para a direita e a segunda para a esquerda", () => {
    const first = togglePin([], "frightened");
    expect(dockOf(first, "frightened")).toBe("right");
    const second = togglePin(first, "blinded");
    expect(dockOf(second, "blinded")).toBe("left");
    expect(dockOf(second, "frightened")).toBe("right");
  });

  it("com as duas laterais ocupadas, a da direita vira flutuante e a nova entra na direita", () => {
    const pins = togglePin(togglePin(togglePin([], "frightened"), "blinded"), "charmed");
    expect(dockOf(pins, "frightened")).toBe("float");
    expect(dockOf(pins, "blinded")).toBe("left");
    expect(dockOf(pins, "charmed")).toBe("right");
  });

  it("fixar a mesma condition de novo fecha a explicação", () => {
    const pins = togglePin(togglePin([], "frightened"), "blinded");
    expect(togglePin(pins, "frightened").map((pin) => pin.id)).toEqual(["blinded"]);
  });

  it("tirar uma condition ativa tira a explicação dela, e só dela", () => {
    const pins = togglePin(togglePin([], "frightened"), "blinded");
    expect(unpinRemoved(pins, ["frightened", "blinded"], ["blinded"]).map((pin) => pin.id)).toEqual(["blinded"]);
  });

  it("explicação de uma condição só de 'Aplicar' sobrevive a outras remoções", () => {
    const pins = togglePin([], "charmed");
    expect(unpinRemoved(pins, ["poisoned"], [])).toEqual(pins);
  });
});
