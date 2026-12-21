import { describe, expect, it } from "vitest";

import { asEntityId, asPackVersion, asRulesetId } from "@domain/contracts/ids";
import { minimalCharacter } from "@domain/contracts/fixtures";
import { loadPhbPtBrLocal2017 } from "@data/rulepacks/phb-ptbr-local-2017";

import { draftPartialFromCharacter } from "./from-character";

describe("importar ficha na criação", () => {
  it("leva o 1º nível para conferir e deixa de fora o que vem depois", () => {
    const loaded = loadPhbPtBrLocal2017();
    if (!loaded.ok) throw new Error(loaded.error.message);
    const rulesetRef = { id: asRulesetId("phb-ptbr-local-2017"), version: asPackVersion("1.0.0") };
    const ref = (entityId: string) => ({ rulesetId: rulesetRef.id, entityId: asEntityId(entityId) });
    const character = {
      ...minimalCharacter, name: "Íria", history: "Veio do norte.",
      classes: [{ classId: asEntityId("fighter"), level: 4, choices: [], subclassId: asEntityId("champion") }],
      choices: [
        { choiceId: "fighter.skills", selectedIds: [ref("athletics"), ref("perception")], grantedAtLevel: 1, grantingRef: ref("fighter") },
        { choiceId: "fighter.asi.4", selectedIds: [ref("str")], grantedAtLevel: 4, grantingRef: ref("fighter") },
      ],
    };
    const partial = draftPartialFromCharacter(character, loaded.value);
    expect(partial.name).toBe("Íria");
    expect(partial.history).toBe("Veio do norte.");
    // Guerreiro escolhe o arquétipo no 3º nível: na criação (1º nível) ele não entra.
    expect(partial.classes).toEqual([{ classId: "fighter", level: 1, choices: [] }]);
    expect(partial.choices?.map((choice) => choice.choiceId)).toEqual(["fighter.skills"]);
    expect(partial).not.toHaveProperty("inventory");
  });
});
