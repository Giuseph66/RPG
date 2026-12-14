import { describe, expect, it } from "vitest";
import type { ChoiceDefinition, ChoiceSelection } from "@domain/contracts/primitives";
import { asUuid } from "@domain/contracts/ids";

import { BOOK_OF_ANCIENT_SECRETS_ID, TOME_PACT_ID, hitPointGainFor, missingChoiceMessage, missingChoices, pruneObsoleteSelections, reviewIssues } from "./review";

const ruleset = "phb-ptbr-local-2017";
const selection = (choiceId: string, ...ids: string[]) => ({ choiceId, selectedIds: ids.map((entityId) => ({ rulesetId: ruleset, entityId })), grantedAtLevel: 3, grantingRef: { rulesetId: ruleset, entityId: "warlock" } }) as unknown as ChoiceSelection;
const choice = (id: string, kind: string, min: number, max: number) => ({ id, kind, count: { min, max }, optionSet: { kind: "explicit", options: [] }, prerequisites: [], unique: true, sourceRefs: [] }) as unknown as ChoiceDefinition;
const rollId = asUuid("00000000-0000-4000-8000-000000000001");

describe("hitPointGainFor", () => {
  it("preserva a origem: fixo = média, rolado no app = 'rolled', informado = 'manual'", () => {
    expect(hitPointGainFor("average", 10, 10, rollId)).toEqual({ amount: 6, gain: { kind: "fixed-average", amount: 6 } });
    expect(hitPointGainFor("manual", 10, 10, rollId)).toEqual({ amount: 10, gain: { kind: "manual", amount: 10 } });
    expect(hitPointGainFor("rolled", 8, 3, rollId).gain).toEqual({ kind: "rolled", amount: 3, rollId });
  });

  it("limita o resultado ao dado e nunca grava 'rolled' sem rollId", () => {
    expect(hitPointGainFor("manual", 8, 99, rollId).amount).toBe(8);
    expect(hitPointGainFor("manual", 8, 0, rollId).amount).toBe(1);
    expect(hitPointGainFor("manual", 8, Number.NaN, rollId).amount).toBe(5);
    expect(hitPointGainFor("rolled", 8, 7, undefined).gain).toEqual({ kind: "fixed-average", amount: 5 });
  });
});

describe("pruneObsoleteSelections", () => {
  const allow = () => true;

  it("mantém os truques do Tomo só com o Pacto do Tomo", () => {
    const tome = [selection("warlock.pact-boon.3", TOME_PACT_ID), selection("warlock.tome-cantrips.3", "luz", "prestidigitacao", "orientacao")];
    expect(pruneObsoleteSelections(tome, allow)).toHaveLength(2);
    const chain = [selection("warlock.pact-boon.3", "pact-boon.chain"), selection("warlock.tome-cantrips.3", "luz")];
    expect(pruneObsoleteSelections(chain, allow).map((entry) => entry.choiceId)).toEqual(["warlock.pact-boon.3"]);
    expect(pruneObsoleteSelections([selection("warlock.tome-cantrips.3", "luz")], allow)).toEqual([]);
  });

  it("descarta a troca para o Livro de Segredos Antigos quando o pré-requisito saiu", () => {
    const swap = selection("warlock.invocation-swap.3", "invocation.agonizing-blast", BOOK_OF_ANCIENT_SECRETS_ID);
    const picks = [selection("warlock.pact-boon.3", "pact-boon.blade"), swap];
    const allowed = (invocationId: string) => invocationId !== BOOK_OF_ANCIENT_SECRETS_ID;
    expect(pruneObsoleteSelections(picks, allowed).map((entry) => entry.choiceId)).toEqual(["warlock.pact-boon.3"]);
    expect(pruneObsoleteSelections(picks, allow)).toHaveLength(2);
  });

  it("rituais do Livro só ficam com Tomo e com a invocação (trocada agora ou já tida)", () => {
    const rituals = selection("warlock.rituals.3", "deteccao-de-magia", "alarme");
    const tomeSwap = [selection("warlock.pact-boon.3", TOME_PACT_ID), selection("warlock.invocation-swap.3", "invocation.agonizing-blast", BOOK_OF_ANCIENT_SECRETS_ID), rituals];
    expect(pruneObsoleteSelections(tomeSwap, allow).map((entry) => entry.choiceId)).toContain("warlock.rituals.3");
    const chain = [selection("warlock.pact-boon.3", "pact-boon.chain"), selection("warlock.invocation-swap.3", "invocation.agonizing-blast", BOOK_OF_ANCIENT_SECRETS_ID), rituals];
    expect(pruneObsoleteSelections(chain, allow).map((entry) => entry.choiceId)).not.toContain("warlock.rituals.3");
    expect(pruneObsoleteSelections([rituals], allow)).toEqual([]);
    expect(pruneObsoleteSelections([rituals], allow, new Set([TOME_PACT_ID, BOOK_OF_ANCIENT_SECRETS_ID]))).toHaveLength(1);
  });

  it("descarta rituais quando a troca esquece o Livro, a troca é limpa ou o Pacto muda, sem tocar no histórico", () => {
    const rituals = selection("warlock.rituals.3", "deteccao-de-magia", "alarme");
    const owned = new Set([TOME_PACT_ID, BOOK_OF_ANCIENT_SECRETS_ID]);
    const forget = selection("warlock.invocation-swap.3", BOOK_OF_ANCIENT_SECRETS_ID, "invocation.agonizing-blast");
    expect(pruneObsoleteSelections([forget, rituals], allow, owned).map((entry) => entry.choiceId)).toEqual(["warlock.invocation-swap.3"]);
    const gain = selection("warlock.invocation-swap.3", "invocation.agonizing-blast", BOOK_OF_ANCIENT_SECRETS_ID);
    const deny = (id: string) => id !== BOOK_OF_ANCIENT_SECRETS_ID;
    expect(pruneObsoleteSelections([selection("warlock.pact-boon.3", TOME_PACT_ID), gain, rituals], deny).map((entry) => entry.choiceId)).toEqual(["warlock.pact-boon.3"]);
    expect(pruneObsoleteSelections([selection("warlock.pact-boon.3", "pact-boon.blade"), rituals], allow, owned).map((entry) => entry.choiceId)).toEqual(["warlock.pact-boon.3"]);
    expect(owned.has(BOOK_OF_ANCIENT_SECRETS_ID)).toBe(true);
  });
});

describe("reviewIssues", () => {
  const issue = (code: string, field: string, blocking = false) => ({ code, field, blocking });
  const isSwap = (id: string) => /swap/.test(id);
  const missing = [{ choiceId: "sorcerer.spells.3", title: "t", missing: 1, expected: 1 }];

  it("não repete como pendência do domínio o que já virou aviso de escolha faltante", () => {
    const issues = [issue("required-choice", "choices.sorcerer.spells.3"), issue("required-choice", "choices.sorcerer.metamagic.3")];
    expect(reviewIssues(issues, missing, isSwap).map((entry) => entry.field)).toEqual(["choices.sorcerer.metamagic.3"]);
  });

  it("nunca avisa troca omitida, mas mantém o que bloqueia e outros códigos", () => {
    const issues = [issue("required-choice", "choices.warlock.invocation-swap.3"), issue("required-choice", "choices.ranger.druidic-warrior-cantrip-swap.2", true), issue("invalid-choice", "choices.sorcerer.spells.3")];
    expect(reviewIssues(issues, missing, isSwap).map((entry) => entry.field)).toEqual(["choices.ranger.druidic-warrior-cantrip-swap.2", "choices.sorcerer.spells.3"]);
  });
});

describe("missingChoices", () => {
  const options = {
    titleOf: (id: string) => id,
    isSwap: (entry: ChoiceDefinition) => /swap/.test(entry.id),
    isAlternative: (entry: ChoiceDefinition) => /\.asi\.|\.feat\./.test(entry.id),
    hasOptions: () => true,
  };

  it("avisa o que falta sem tratar trocas como obrigatórias", () => {
    const choices = [choice("sorcerer.metamagic.3", "other", 0, 2), choice("sorcerer.spells.3", "spell", 0, 1), choice("sorcerer.spell-swap.3", "spell", 0, 2)];
    const result = missingChoices(choices, [selection("sorcerer.metamagic.3", "careful-spell")], options);
    expect(result.map((entry) => [entry.choiceId, entry.missing, entry.expected])).toEqual([["sorcerer.metamagic.3", 1, 2], ["sorcerer.spells.3", 1, 1]]);
    expect(missingChoiceMessage(result[0])).toBe("sorcerer.metamagic.3: faltam 1 de 2.");
    expect(missingChoiceMessage(result[1])).toContain("nada escolhido");
  });

  it("aumento de atributo e talento são alternativas: um aviso só, e nenhum se uma delas foi usada", () => {
    const choices = [choice("fighter.asi.4", "other", 0, 2), choice("fighter.feat.4", "feat", 0, 1)];
    expect(missingChoices(choices, [], options)).toHaveLength(1);
    expect(missingChoices(choices, [selection("fighter.feat.4", "alert")], options)).toEqual([]);
  });

  it("ignora escolhas sem nenhuma opção disponível", () => {
    expect(missingChoices([choice("sorcerer.spells.3", "spell", 0, 1)], [], { ...options, hasOptions: () => false })).toEqual([]);
  });
});
