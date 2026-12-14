import { describe, expect, it } from "vitest";
import { loadPhbPtBrLocal2017 } from "@data/rulepacks/phb-ptbr-local-2017";
import { TASHA_WIZARD_OPTIONAL_PACK_ID, TASHA_WIZARD_PUBLISHED_SPELL_IDS } from "@data/classes/tasha-wizard";
import type { Character } from "@domain/contracts/character";
import { spellInfoFor, spellOptionsFor } from "./character-route-data";

describe("spellInfoFor", () => {
  const loaded = loadPhbPtBrLocal2017();
  if (!loaded.ok) throw new Error(loaded.error.message);
  const info = spellInfoFor(loaded.value);

  it("reflui o texto do PDF e separa a evolução em níveis superiores", () => {
    const spell = info("bracos-de-hadar");
    expect(spell?.description[0]).toMatch(/^Você invoca o poder de Hadar, o Faminto Sombrio\. Tentáculos/);
    expect(spell?.description.join(" ")).not.toContain("\n");
    expect(spell?.higherLevels).toMatch(/^Quando você conjurar essa magia usando um espaço de magia de 2° nível/);
  });

  it("acha registros estruturados pelo nome e extrai a evolução de truques", () => {
    const fireBolt = info("fire-bolt");
    expect(fireBolt?.name).toBe("Raio de Fogo");
    expect(fireBolt?.level).toBe(0);
    expect(fireBolt?.higherLevels).toMatch(/5° nível/);
    expect(fireBolt?.description.join(" ")).not.toContain(fireBolt?.higherLevels);
  });

  it("junta palavras compostas quebradas no fim da linha", () => {
    expect(info("chicote-de-espinhos")?.description.join(" ")).toContain("corpo-a-corpo");
  });

  it("resolve as sete magias Tasha por fallback estruturado, mesmo com o pack base", () => {
    expect(TASHA_WIZARD_PUBLISHED_SPELL_IDS).toHaveLength(7);
    for (const id of TASHA_WIZARD_PUBLISHED_SPELL_IDS) {
      const spell = info(id);
      expect(spell?.name).toBeTruthy();
      expect(spell?.description.length).toBeGreaterThan(0);
      expect(spell?.source).toMatch(/^Tasha .*p\. \d+/);
    }
    expect(info("chicote-mental-de-tasha")).toMatchObject({ level: 2, school: "Encantamento", range: "27 m", castingTime: "1 ação" });
    expect(info("beberagem-caustica-de-tasha")?.duration).toBe("Concentração, até 1 minuto");
    expect(info("magia-inexistente")).toBeUndefined();
  });

  it("opções de Mago só listam as magias Tasha com o pack ligado", () => {
    const wizard = (selected: readonly string[]) => ({
      castingSources: [{ grantingRef: { entityId: "wizard" } }],
      spellSlots: [{ slotLevel: 2 }], classes: [{ classId: "wizard", level: 3 }],
      selectedSupplementIds: selected, optionalRuleSelections: [],
    }) as unknown as Character;
    const ids = (selected: readonly string[]) => spellOptionsFor(wizard(selected), loaded.value).map((option) => String(option.ref.entityId));
    const off = ids([]);
    const on = ids([TASHA_WIZARD_OPTIONAL_PACK_ID]);
    for (const id of TASHA_WIZARD_PUBLISHED_SPELL_IDS) expect(off).not.toContain(id);
    for (const id of ["chicote-eletrico", "beberagem-caustica-de-tasha", "chicote-mental-de-tasha"]) expect(on).toContain(id);
  });
});
