import { describe, expect, it } from "vitest";

import type { ConditionInstance } from "@domain/contracts/character";
import { asEntityId, asRulesetId, asUuid } from "@domain/contracts/ids";

import { applyMasterConditions, exhaustionLevelField, exhaustionLevelOf, isMasterCondition, MASTER_CONDITION_ORIGIN } from "./master-conditions";

const ruleset = asRulesetId("phb-ptbr-local-2017");
const ref = (id: string) => ({ rulesetId: ruleset, entityId: asEntityId(id) });
const instance = (id: string, n: number, origin: ConditionInstance["origin"] = MASTER_CONDITION_ORIGIN, severity?: number): ConditionInstance => ({
  id: asUuid(`00000000-0000-4000-8000-00000000000${n}`),
  definitionRef: ref(id),
  origin,
  ...(severity === undefined ? {} : { severity }),
});
const player = { kind: "table-decision" as const, description: "Marcada na ficha." };
const newId = () => asUuid("00000000-0000-4000-8000-000000000099");
const lookup = (id: string) => (["prone", "exhaustion", "blinded"].includes(id) ? ref(id) : undefined);

describe("condições aplicadas pelo mestre", () => {
  it("reconhece a origem do mestre e não confunde com a marcada na ficha", () => {
    expect(isMasterCondition(instance("prone", 1))).toBe(true);
    expect(isMasterCondition(instance("prone", 1, player))).toBe(false);
  });

  it("mantém o que continua marcado, retira o desmarcado e aplica o novo com a origem do mestre", () => {
    const current = [instance("prone", 1), instance("blinded", 2)];
    const next = applyMasterConditions(current, { conditionIds: ["blinded", "exhaustion"] }, lookup, newId);
    expect(next.map((entry) => String(entry.definitionRef.entityId))).toEqual(["blinded", "exhaustion"]);
    expect(next[1]?.origin).toEqual(MASTER_CONDITION_ORIGIN);
  });

  it("exaustão nova nasce no nível 1 quando o mestre não escolheu nível (sem severidade o efeito não vale)", () => {
    const [added] = applyMasterConditions([], { conditionIds: ["exhaustion"] }, lookup, newId);
    expect(added?.severity).toBe(1);
  });

  it("exaustão recebe o nível escolhido, mesmo se já estava na ficha", () => {
    const next = applyMasterConditions([instance("exhaustion", 1, MASTER_CONDITION_ORIGIN, 2)], { conditionIds: ["exhaustion"], exhaustionLevel: 5 }, lookup, newId);
    expect(next[0]?.severity).toBe(5);
    const added = applyMasterConditions([], { conditionIds: ["exhaustion"], exhaustionLevel: 3 }, lookup, newId);
    expect(added[0]?.severity).toBe(3);
  });

  it("não mexe no nível de quem não é exaustão e ignora ids sem definição", () => {
    const next = applyMasterConditions([instance("prone", 1)], { conditionIds: ["prone", "inexistente"], exhaustionLevel: 4 }, lookup, newId);
    expect(next).toHaveLength(1);
    expect(next[0]?.severity).toBeUndefined();
  });

  it("nível efetivo: sem severidade vale 1 e o valor fica entre 1 e 6", () => {
    expect(exhaustionLevelOf(instance("exhaustion", 1))).toBe(1);
    expect(exhaustionLevelOf(instance("exhaustion", 1, MASTER_CONDITION_ORIGIN, 9))).toBe(6);
  });

  it("campo de exaustão da projeção só existe quando há exaustão", () => {
    expect(exhaustionLevelField([instance("prone", 1)])).toEqual({});
    expect(exhaustionLevelField([instance("exhaustion", 1, MASTER_CONDITION_ORIGIN, 3)])).toEqual({ exhaustionLevel: 3 });
  });
});
