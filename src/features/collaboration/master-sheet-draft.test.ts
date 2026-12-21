import { describe, expect, it } from "vitest";

import { asUuid } from "@domain/contracts/ids";

import { draftProblem, normalizeDraft, reconcileSaved, sameDraft, type SheetDraft } from "./master-sheet-draft";

const adjustment = { id: asUuid("00000000-0000-4000-8000-000000000001"), target: "armor-class" as const, amount: -2, reason: "Maldição" };
const base: SheetDraft = { hp: 8, tempHp: 0, conditionIds: ["prone"], adjustments: [] };

describe("estado de ajuste do mestre", () => {
  it("nível de exaustão só existe com a condição marcada", () => {
    expect(normalizeDraft({ ...base, exhaustionLevel: 4 }).exhaustionLevel).toBeUndefined();
    expect(normalizeDraft({ ...base, conditionIds: ["exhaustion"] }).exhaustionLevel).toBe(1);
  });

  it("compara ignorando a ordem das condições e o nível sem exaustão", () => {
    expect(sameDraft({ ...base, conditionIds: ["prone", "blinded"] }, { ...base, conditionIds: ["blinded", "prone"] })).toBe(true);
    expect(sameDraft(base, { ...base, hp: 7 })).toBe(false);
    expect(sameDraft(base, { ...base, adjustments: [adjustment] })).toBe(false);
  });

  it("recusa PV fora da faixa e nível de exaustão fora de 1 a 6", () => {
    expect(draftProblem({ ...base, hp: -1 })).toBeDefined();
    expect(draftProblem({ ...base, hp: 13 }, 12)).toBeDefined();
    expect(draftProblem({ ...base, hp: Number.NaN })).toBeDefined();
    expect(draftProblem({ ...base, conditionIds: ["exhaustion"], exhaustionLevel: 7 })).toBeDefined();
    expect(draftProblem({ ...base, hp: 12, conditionIds: ["exhaustion"], exhaustionLevel: 6 }, 12)).toBeUndefined();
  });

  it("depois de salvar, a ficha devolvida vale: o rascunho e a base recebem o que o servidor guardou", () => {
    const opened = base;
    const sent = { ...base, hp: 5 };
    const server = { ...base, hp: 3, tempHp: 2 };      // o jogador levou dano enquanto a janela estava aberta
    const result = reconcileSaved(opened, sent, server, { ...sent });
    expect(result.draft).toMatchObject({ hp: 3, tempHp: 2 });
    expect(result.baseline).toMatchObject({ hp: 3, tempHp: 2 });
  });

  it("PV enviado acima do máximo novo volta do servidor já limitado (10 enviado, 5 devolvido)", () => {
    const sent = { ...base, hp: 10 };
    const result = reconcileSaved(base, sent, { ...base, hp: 5 }, { ...sent });
    expect(result.draft.hp).toBe(5);
    expect(result.baseline.hp).toBe(5);
  });

  it("não sobrescreve o que o mestre digitou durante o salvamento", () => {
    const sent = { ...base, hp: 5 };
    const current = { ...base, hp: 6 };
    const result = reconcileSaved(base, sent, { ...base, hp: 5 }, current);
    expect(result.draft.hp).toBe(6);
    expect(result.baseline.hp).toBe(5);
  });
});
