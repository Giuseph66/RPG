import { describe, expect, it } from "vitest";

import { minimalCharacter } from "@domain/contracts/fixtures";
import { type Character, type ResourceState } from "@domain/contracts/character";
import { asEntityId, asUuid } from "@domain/contracts/ids";

import { adjustClassResource } from "./class-resource";

const RESOURCE_ID = asUuid("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");

function character(spent = 1): Character {
  const resource: ResourceState = {
    id: RESOURCE_ID,
    definitionRef: { rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId("cleric.channel-divinity") },
    ownerInstanceId: minimalCharacter.id,
    spent,
  };
  return { ...minimalCharacter, resources: [resource] };
}

describe("adjustClassResource", () => {
  it("ajusta sem mutar a ficha recebida", () => {
    const current = character();
    const result = adjustClassResource(current, { resourceId: String(RESOURCE_ID), expectedSpent: 1, delta: 1, capacity: 2 });
    expect(result).toEqual({ ok: true, value: expect.objectContaining({ resources: [{ ...current.resources[0], spent: 2 }] }) });
    expect(current.resources[0].spent).toBe(1);
  });

  it("rejeita ajuste obsoleto sem escrever", () => {
    const current = character(2);
    const result = adjustClassResource(current, { resourceId: String(RESOURCE_ID), expectedSpent: 1, delta: 1, capacity: 3 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("conflict");
    expect(current.resources[0].spent).toBe(2);
  });

  it("rejeita sair dos limites e recurso ausente", () => {
    const current = character(0);
    const over = adjustClassResource(current, { resourceId: String(RESOURCE_ID), expectedSpent: 0, delta: -1, capacity: 2 });
    expect(over.ok).toBe(false);
    const missing = adjustClassResource(current, { resourceId: "missing", expectedSpent: 0, delta: 1, capacity: 2 });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error.code).toBe("not-found");
  });
});
