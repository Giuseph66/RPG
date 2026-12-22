import { describe, expect, it } from "vitest";

import { asEntityId, asIsoTimestamp, asPackVersion, asRulesetId, asUuid } from "@domain/contracts/ids";
import { loadPhbPtBrLocal2017 } from "@data/rulepacks/phb-ptbr-local-2017";
import { equipmentBundles } from "@data/equipment/bundles";
import { createCharacterDraft } from "@domain/character/creation";

import { grantedElsewhere } from "./granted";
import { skillValues } from "./skills";
import { buildCreationSummary } from "@domain/character/creation";
import { buildStepNotes, friendlyIssue, stepOfIssue, stepTone, type GuideStep } from "./step-status";

const choiceSteps = new Map<string, GuideStep>([["fighter.skills", "class"], ["human.language", "race"]]);

describe("guia da criação: situação das etapas", () => {
  it("cada pendência vai para a etapa em que se resolve", () => {
    expect(stepOfIssue("raceRef", choiceSteps)).toBe("race");
    expect(stepOfIssue("classes", choiceSteps)).toBe("class");
    expect(stepOfIssue("abilityGeneration.baseScores", choiceSteps)).toBe("ability-scores");
    expect(stepOfIssue("choices.fighter.skills", choiceSteps)).toBe("class");
    expect(stepOfIssue("choices.human.language", choiceSteps)).toBe("race");
  });

  it("troca ids internos por nomes", () => {
    expect(friendlyIssue({ field: "choices.fighter.skills", message: 'Escolha "fighter.skills" aceita athletics.' }, () => "Perícias · Guerreiro", { athletics: "Atletismo" })).toBe("Escolha “Perícias · Guerreiro” aceita Atletismo.");
  });

  it("o conflito fica onde a opção foi marcada, sem repetir a versão crua", () => {
    const notes = buildStepNotes({
      conflicts: [{ id: "skill:athletics", severity: "warning", step: "background", message: "Atletismo vem de duas fontes." }],
      issues: [{ code: "duplicate-choice", field: "choices.fighter.skills", message: "Proficiência em athletics foi concedida mais de uma vez." }],
      openChoices: [], choiceSteps, labelOf: () => undefined, pickedIn: new Map([["athletics", "class" as const]]),
    });
    expect(notes.get("class")?.map((note) => note.message)).toEqual(["Atletismo vem de duas fontes."]);
    expect(notes.get("background")).toBeUndefined();
  });

  it("conflito aparece sempre; o que falta só depois de passar pela etapa", () => {
    const missing = [{ id: "a", tone: "missing" as const, message: "Falta" }];
    expect(stepTone(missing, false)).toBe("idle");
    expect(stepTone(missing, true)).toBe("missing");
    expect(stepTone([{ id: "b", tone: "conflict", message: "x" }], false)).toBe("conflict");
    expect(stepTone(undefined, true)).toBe("done");
  });

  it("aponta o que a ficha já recebe de outra fonte, sem contar a própria escolha", () => {
    const loaded = loadPhbPtBrLocal2017();
    if (!loaded.ok) throw new Error(loaded.error.message);
    const rulesetRef = { id: asRulesetId("phb-ptbr-local-2017"), version: asPackVersion("1.0.0") };
    const ref = (entityId: string) => ({ rulesetId: rulesetRef.id, entityId: asEntityId(entityId) });
    const created = createCharacterDraft({
      id: asUuid("abababab-abab-4bab-8bab-abababababab"), rulesetRef, createdAt: asIsoTimestamp("2024-01-01T00:00:00.000Z"),
      partial: {
        raceRef: ref("human"), backgroundRef: ref("soldier"), classes: [{ classId: asEntityId("fighter"), level: 1, choices: [] }],
        choices: [{ choiceId: "fighter.skills", selectedIds: [ref("perception")], grantedAtLevel: 1, grantingRef: ref("fighter") }],
      },
    });
    if (!created.ok) throw new Error(created.error.message);
    const granted = grantedElsewhere({ rulePack: loaded.value, equipmentBundles }, created.value, "fighter.skills");
    expect(granted.get("athletics")).toContain("Antecedente");
    expect(granted.has("perception")).toBe(false);
  });

  it("dá o valor de cada perícia: atributo mais proficiência nas que a ficha tem", () => {
    const loaded = loadPhbPtBrLocal2017();
    if (!loaded.ok) throw new Error(loaded.error.message);
    const rulesetRef = { id: asRulesetId("phb-ptbr-local-2017"), version: asPackVersion("1.0.0") };
    const ref = (entityId: string) => ({ rulesetId: rulesetRef.id, entityId: asEntityId(entityId) });
    const created = createCharacterDraft({
      id: asUuid("acacacac-acac-4cac-8cac-acacacacacac"), rulesetRef, createdAt: asIsoTimestamp("2024-01-01T00:00:00.000Z"),
      partial: {
        raceRef: ref("human"), backgroundRef: ref("soldier"), classes: [{ classId: asEntityId("fighter"), level: 1, choices: [] }],
        abilityGeneration: { method: "standard-array", baseScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 } },
      },
    });
    if (!created.ok) throw new Error(created.error.message);
    const values = skillValues(buildCreationSummary({ rulePack: loaded.value, equipmentBundles }, created.value));
    expect(values).toHaveLength(18);
    // Humano +1: FOR 16 (+3) com proficiência do Soldado; Arcanismo só o atributo (INT 13, +1).
    expect(values.find((entry) => entry.id === "athletics")).toMatchObject({ value: 5, proficient: true, from: "Soldado" });
    expect(values.find((entry) => entry.id === "arcana")).toMatchObject({ value: 1, proficient: false });
  });
});
