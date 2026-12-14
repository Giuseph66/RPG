import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { click, mount } from "@components/ui/testUtils";
import type { Character } from "@domain/contracts/character";
import { asEntityId, asRulesetId } from "@domain/contracts/ids";

import { RangerCompanion } from "./RangerCompanion";

const rulesetId = asRulesetId("phb-ptbr-local-2017");
const ref = (id: string) => ({ rulesetId, entityId: asEntityId(id) });

function makeCharacter(options: { readonly level?: number; readonly beast?: string; readonly primal?: boolean; readonly subclass?: string } = {}): Character {
  return {
    classes: [{ classId: asEntityId("ranger"), level: options.level ?? 3, subclassId: asEntityId(options.subclass ?? "beast-conclave"), choices: [] }],
    choices: options.beast ? [{ choiceId: "beast-conclave.companion.3", selectedIds: [ref("beast-companion." + options.beast)], grantedAtLevel: 3, grantingRef: ref("beast-conclave-feature-level-3") }] : [],
    optionalRuleSelections: options.primal ? [{ supplementId: asEntityId("tasha-cauldron-of-everything"), optionId: asEntityId("ranger.optional-primal-companion"), selectedFeatureRefs: [] }] : undefined,
  } as unknown as Character;
}

describe("RangerCompanion", () => {
  it("não renderiza fora do Conclave da Besta", async () => {
    const view = await mount(<RangerCompanion character={makeCharacter({ subclass: "hunter-conclave" })} />);
    expect(view.container.textContent).toBe("");
    await view.unmount();
  });

  it("resume o companheiro escolhido e carrega o bloco do Apêndice A sob demanda", async () => {
    const view = await mount(<RangerCompanion character={makeCharacter({ beast: "wolf" })} proficiencyBonus={2} />);
    expect(view.container.textContent).toContain("Lobo");
    const text = view.container.textContent ?? "";
    expect(text).toContain("Ajuste por nível");
    expect(text).toContain("+1 Dado de Vida a cada nível de Patrulheiro posterior ao 3º");
    expect(text).toContain("iniciativa própria e perde Ataques Múltiplos");
    expect(text).toContain("proficiente em todos os testes de resistência");
    expect(text).not.toContain("PV mínimos");
    expect(text).not.toContain("Esquiva");
    expect(view.container.querySelector("article")).toBeNull();
    await click(view.container.querySelector("button")!);
    await act(async () => { await import("@data/creatures/catalog"); });
    await vi.waitFor(() => {
      expect(view.container.querySelector("article")?.getAttribute("aria-label")).toMatch(/lobo/i);
    });
    await view.unmount();
  });

  it("com Companheiro Primitivo mostra as três formas com CA e PV de Tasha, sem Companheiro Animal", async () => {
    const view = await mount(<RangerCompanion character={makeCharacter({ level: 5, beast: "wolf", primal: true })} proficiencyBonus={3} />);
    const text = view.container.textContent ?? "";
    for (const name of ["Fera da Terra", "Fera do Mar", "Fera do Céu"]) expect(text).toContain(name);
    expect(text).toContain("16");
    expect(text).toContain("30 (5d8)");
    expect(view.container.querySelector("[data-testid=ranger-companion-beast]")).toBeNull();
    expect(text).toContain("Não há segundo companheiro");
    await view.unmount();
  });
});
