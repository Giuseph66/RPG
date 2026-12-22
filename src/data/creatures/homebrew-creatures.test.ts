import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isCreatureStatBlock } from "@domain/creatures";
import { creatureSourceLabel } from "@features/compendium/creature-labels";
import { appendixACreatures } from "./catalog";
import { homebrewCreatures } from "./homebrew-creatures";

describe("criaturas próprias da mesa", () => {
  it("são blocos válidos, identificados como criação própria e sem colidir com o livro", () => {
    const bookIds = new Set(appendixACreatures.map((creature) => creature.id));
    for (const creature of homebrewCreatures) {
      expect(isCreatureStatBlock(creature)).toBe(true);
      expect(bookIds.has(creature.id)).toBe(false);
      expect(creature.sourceRefs.every((ref) => creatureSourceLabel(String(ref.sourceId)) === "Criação própria da mesa")).toBe(true);
    }
  });

  it("levam a ilustração publicada com o aplicativo", () => {
    for (const creature of homebrewCreatures) {
      expect(creature.image?.origin).toBe("bundled");
      expect(existsSync(`public${creature.image!.src}`)).toBe(true);
    }
  });
});
