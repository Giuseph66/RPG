import { describe, expect, it } from "vitest";

import { asEntityId } from "@domain/contracts/ids";
import { appendixACreatures } from "./catalog";
import { applyCreatureImageManifest, CREATURE_IMAGE_MANIFEST } from "./image-manifest";

describe("CREATURE_IMAGE_MANIFEST", () => {
  it("mantém 94 associações HTTPS únicas com registro de origem", () => {
    const entries = Object.entries(CREATURE_IMAGE_MANIFEST);
    const currentIds = new Set(appendixACreatures.map((creature) => String(creature.id)));
    expect(entries).toHaveLength(94);
    expect(new Set(entries.map(([, entry]) => entry.src)).size).toBe(entries.length);

    for (const [creatureId, entry] of entries) {
      const imageUrl = new URL(entry.src);
      const sourceUrl = new URL(entry.sourceUrl);
      expect(creatureId).toMatch(/^appendix-a-/);
      expect(currentIds.has(creatureId)).toBe(true);
      expect(imageUrl.protocol).toBe("https:");
      expect(imageUrl.hostname).toBe("www.dnd5eapi.co");
      expect(imageUrl.pathname).toMatch(/^\/api\/images\/monsters\/[a-z0-9-]+\.png$/);
      expect(sourceUrl.href).toMatch(/^https:\/\/www\.dnd5eapi\.co\/api\/2014\/monsters\/[a-z0-9-]+$/);
      expect(entry.sourceId).toContain("dnd5eapi-2014:");
      expect(entry.attribution).toContain("D&D 5e API");
      expect(entry.origin).toBe("remote");
    }
  });

  it("enriquece registros existentes sem mudar IDs, campos publicados ou não-mapeados", () => {
    const originalWolf = appendixACreatures.find((creature) => creature.id === asEntityId("appendix-a-lobo"));
    const enriched = applyCreatureImageManifest(appendixACreatures);
    const wolf = enriched.find((creature) => creature.id === asEntityId("appendix-a-lobo"));
    const piranhaSwarm = enriched.find((creature) => creature.id === asEntityId("appendix-a-enxame-de-piranhas"));

    expect(enriched).toHaveLength(appendixACreatures.length);
    expect(enriched.map((creature) => creature.id)).toEqual(appendixACreatures.map((creature) => creature.id));
    expect(originalWolf?.image).toBeUndefined();
    expect(wolf?.name).toBe("LOBO");
    expect(wolf?.armorClass).toBe(originalWolf?.armorClass);
    expect(wolf?.hitPoints).toEqual(originalWolf?.hitPoints);
    expect(wolf?.image?.src).toBe("https://www.dnd5eapi.co/api/images/monsters/wolf.png");
    expect(wolf?.image?.origin).toBe("remote");
    expect(piranhaSwarm?.image).toBeUndefined();
  });
});
