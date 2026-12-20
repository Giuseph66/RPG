import { describe, expect, it } from "vitest";
import { xanatharFeats } from "@data/feats/xanathar";
import { xanatharInvocationFeatures } from "@data/invocations";
import { findSpell } from "@data/spells/spells";
import { xanatharSpells } from "@data/spells/xanathar";

describe("conteúdo integrado de Xanathar", () => {
  it("expõe as 95 magias com IDs da fonte, listas de classe e resumo assistido", () => {
    expect(xanatharSpells).toHaveLength(95);
    expect(new Set(xanatharSpells.map(({ id }) => id)).size).toBe(95);
    for (const spell of xanatharSpells) {
      expect(String(spell.id)).toMatch(/^magia-/);
      expect(spell.classes.length).toBeGreaterThan(0);
      expect(spell.automationStatus).toBe("assisted");
      expect(spell.effects[0]?.kind).toBe("narrative");
      expect(findSpell(String(spell.id))?.name).toBe(spell.name);
      expect(spell.sourceRefs[0]?.sourceId).toBe("xanathar-guide-to-everything");
    }
  });

  it("expõe os 15 talentos raciais com elegibilidade e detalhes", () => {
    expect(xanatharFeats).toHaveLength(15);
    expect(new Set(xanatharFeats.map(({ id }) => id)).size).toBe(15);
    for (const feat of xanatharFeats) {
      expect(String(feat.id)).toMatch(/^talento-/);
      expect(feat.prerequisites.length).toBeGreaterThan(0);
      expect(feat.grants.length).toBeGreaterThan(0);
      expect(feat.sourceRefs[0]?.sourceId).toBe("xanathar-guide-to-everything");
    }
  });

  it("publica as 14 invocações como opções de feature assistidas", () => {
    expect(xanatharInvocationFeatures).toHaveLength(14);
    expect(new Set(xanatharInvocationFeatures.map(({ id }) => id)).size).toBe(14);
    for (const feature of xanatharInvocationFeatures) {
      expect(String(feature.id)).toMatch(/^invocacao-/);
      expect(feature.tags).toEqual(expect.arrayContaining(["invocation", "evolution-option"]));
      expect(feature.automationStatus).toBe("assisted");
      expect(feature.effects[0]?.kind).toBe("narrative");
    }
  });
});
