import { describe, expect, it, vi } from "vitest";

import type { ConditionInstance } from "@domain/contracts/character";
import { asEntityId, asRulesetId, asUuid } from "@domain/contracts/ids";
import { MASTER_CONDITION_ORIGIN } from "@domain/character/master-conditions";
import { click, mount } from "@components/ui/testUtils";

import { ConditionList } from "./ConditionList";

const ruleset = asRulesetId("phb-ptbr-local-2017");
const ref = (id: string) => ({ rulesetId: ruleset, entityId: asEntityId(id) });
const names: Record<string, string> = { prone: "Caído", exhaustion: "Exaustão", blinded: "Cego" };
const master = (id: string, n: number, severity?: number): ConditionInstance => ({ id: asUuid(`00000000-0000-4000-8000-00000000001${n}`), definitionRef: ref(id), origin: MASTER_CONDITION_ORIGIN, ...(severity === undefined ? {} : { severity }) });
const own = (id: string, n: number, severity?: number): ConditionInstance => ({ id: asUuid(`00000000-0000-4000-8000-00000000002${n}`), definitionRef: ref(id), origin: { kind: "table-decision", description: "Marcada na ficha." }, ...(severity === undefined ? {} : { severity }) });

function render(conditions: ConditionInstance[], canEdit: boolean, onChange = vi.fn()) {
  return mount(
    <ConditionList
      conditions={conditions}
      options={Object.entries(names).map(([id, name]) => ({ ref: ref(id), name }))}
      canEdit={canEdit}
      nameOf={(definition) => names[String(definition.entityId)] ?? String(definition.entityId)}
      originOf={(condition) => condition.origin.kind === "table-decision" ? condition.origin.description : "Aplicada"}
      hintFor={() => ({})}
      onChange={onChange}
      createCondition={(definition) => ({ id: asUuid("00000000-0000-4000-8000-000000000050"), definitionRef: definition, origin: { kind: "table-decision", description: "Marcada na ficha." } })}
    />,
  );
}

describe("ConditionList", () => {
  it("condição aplicada pelo mestre não tem botão de remover, nem para o dono da ficha", async () => {
    const mounted = await render([master("prone", 1), own("blinded", 2)], true);
    expect(mounted.container.querySelector('button[aria-label="Remover Caído"]')).toBeNull();
    expect(mounted.container.querySelector('button[aria-label="Remover Cego"]')).not.toBeNull();
    await mounted.unmount();
  });

  it("nível de exaustão do mestre aparece, mas só o mestre altera", async () => {
    const mounted = await render([master("exhaustion", 1, 3)], true);
    expect(mounted.container.querySelector('[aria-label="Nível de Exaustão: 3 de 6"]')).not.toBeNull();
    expect(mounted.container.querySelector('button[aria-label="Aumentar nível de Exaustão"]')).toBeNull();
    expect(mounted.container.querySelector('button[aria-label="Diminuir nível de Exaustão"]')).toBeNull();
    await mounted.unmount();
  });

  it("exaustão marcada pelo próprio jogador pode mudar de nível", async () => {
    const onChange = vi.fn();
    const mounted = await render([own("exhaustion", 1, 2)], true, onChange);
    await click(mounted.container.querySelector('button[aria-label="Aumentar nível de Exaustão"]') as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ severity: 3 })]);
    await mounted.unmount();
  });

  it("sem permissão de edição a ficha só mostra o estado", async () => {
    const mounted = await render([own("prone", 1)], false);
    expect(mounted.container.querySelector("select")).toBeNull();
    expect(mounted.container.querySelector('button[aria-label="Remover Caído"]')).toBeNull();
    expect(mounted.container.textContent).toContain("Caído");
    await mounted.unmount();
  });
});
