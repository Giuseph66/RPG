import { describe, expect, it } from "vitest";

import { buildActivityRecords, clearActivity, dismissActivity, isActivityLedger, reconcileActivity, QUIET_MS, type ActivityRecord, type ActivitySources } from "./activity-notices";

const ana = "player-ana";
const gui = "player-gui";
const at = (minutes: number) => new Date(Date.UTC(2026, 11, 20, 14, 0, 0) + minutes * 60_000).toISOString();
const rec = (key: string, minutes: number, over: Partial<ActivityRecord> = {}): ActivityRecord => ({ key, kind: "journal", actorId: ana, label: "Diário", at: at(minutes), digest: at(minutes), ...over });

describe("avisos do mestre", () => {
  it("o que já existia na primeira leitura é ponto de partida: entra no histórico, não vira aviso", () => {
    const first = reconcileActivity(undefined, [rec("journal:1", 0)]);
    expect(first.notices).toEqual([]);
    expect(first.history).toHaveLength(1);
    expect(reconcileActivity(first, [rec("journal:1", 0)])).toBe(first);
  });

  it("avisa o que é novo e o que mudou, e junta tudo da mesma coisa num aviso só", () => {
    let ledger = reconcileActivity(undefined, []);
    ledger = reconcileActivity(ledger, [rec("journal:1", 1)]);
    expect(ledger.notices).toMatchObject([{ key: "journal:1", updated: false, at: at(1) }]);
    // Digitando: salva de novo logo em seguida, sem alertar outra vez nem mudar o horário.
    ledger = reconcileActivity(ledger, [rec("journal:1", 3, { label: "Diário 2" })]);
    expect(ledger.notices).toMatchObject([{ at: at(1), label: "Diário 2" }]);
    // Voltou depois de muito tempo: é uma edição nova.
    ledger = reconcileActivity(dismissActivity(ledger, "journal:1"), [rec("journal:1", 40)]);
    expect(ledger.notices).toMatchObject([{ key: "journal:1", updated: true, at: at(40) }]);
    expect(Date.parse(at(40)) - Date.parse(at(1))).toBeGreaterThan(QUIET_MS);
  });

  it("dispensar e limpar não apagam o histórico; proposta que sumiu deixa de pedir atenção", () => {
    let ledger = reconcileActivity(undefined, []);
    ledger = reconcileActivity(ledger, [rec("item-proposal:9", 1, { kind: "item-proposal", digest: "1" }), rec("guess:2", 2, { kind: "guess" })]);
    expect(ledger.notices.map((notice) => notice.key)).toEqual(["guess:2", "item-proposal:9"]);
    expect(dismissActivity(ledger, "guess:2").history).toHaveLength(2);
    expect(clearActivity(ledger).history).toHaveLength(2);
    expect(reconcileActivity(ledger, [rec("guess:2", 2, { kind: "guess" })]).notices.map((notice) => notice.key)).toEqual(["guess:2"]);
  });

  it("só os três mais recentes ficam na pilha; o resto segue contando", () => {
    const ledger = reconcileActivity(reconcileActivity(undefined, []), [1, 2, 3, 4].map((n) => rec(`journal:${n}`, n)));
    expect(ledger.notices.map((notice) => notice.stashed === true)).toEqual([false, false, false, true]);
  });

  it("lista que falhou por um instante e voltou igual não vira novidade", () => {
    let ledger = reconcileActivity(reconcileActivity(undefined, []), [rec("journal:1", 1)]);
    ledger = clearActivity(ledger);
    ledger = reconcileActivity(ledger, []);
    expect(reconcileActivity(ledger, [rec("journal:1", 1)]).notices).toEqual([]);
  });

  it("recusa registro corrompido do aparelho", () => {
    expect(isActivityLedger(JSON.parse(JSON.stringify(reconcileActivity(undefined, [rec("journal:1", 1)]))))).toBe(true);
    for (const bad of [null, {}, { version: 1, seen: {}, notices: [{ key: 1 }], history: [] }, { version: 1, seen: { a: {} }, notices: [], history: [] }]) expect(isActivityLedger(bad)).toBe(false);
  });
});

describe("fontes da atividade", () => {
  const base: ActivitySources = { selfId: "mestre", guesses: [], creatureNames: new Map([["c1", "Lobo atroz"]]), journal: [], creatureProposals: [], itemProposals: [], participants: [], characters: [] };

  it("transforma o que os jogadores fizeram e ignora o próprio mestre, o vazio e o que já foi resolvido", () => {
    const records = buildActivityRecords({
      ...base,
      guesses: [{ id: "g1", creatureId: "c1", accountId: ana, revision: 2, updatedAt: at(1), filled: true }, { id: "g2", creatureId: "c1", accountId: gui, revision: 1, updatedAt: at(1), filled: false }],
      journal: [{ id: "j1", title: " ", authorId: ana, updatedAt: at(2) }, { id: "j2", title: "Meu", authorId: "mestre", updatedAt: at(2) }, { id: "j3", title: "Antigo", updatedAt: at(2) }],
      creatureProposals: [{ id: "p1", proposedBy: ana, status: "pending", name: "Urso", revision: 1, updatedAt: at(3) }, { id: "p2", proposedBy: ana, status: "approved", name: "Gato", revision: 2, updatedAt: at(3) }],
      itemProposals: [{ id: "i1", proposedBy: gui, status: "pending", name: "Espada", revision: 1, updatedAt: at(4) }],
      participants: [{ accountId: ana, role: "player", status: "active", createdAt: at(0) }, { accountId: "mestre", role: "master", status: "active", createdAt: at(0) }, { accountId: gui, role: "player", status: "invited", createdAt: at(0) }],
      characters: [{ id: "f1", name: "Brenna", ownerUid: ana, updatedAt: at(5) }, { id: "f2", name: "Orc", ownerUid: "mestre", updatedAt: at(5) }, { id: "f3", name: "NPC", ownerUid: ana, castSheet: true, updatedAt: at(5) }],
    });
    expect(records.map((item) => [item.key, item.label])).toEqual([
      ["guess:g1", "Lobo atroz"], ["journal:j1", "Sem título"], ["creature-proposal:p1", "Urso"], ["item-proposal:i1", "Espada"], ["participant:player-ana", ""], ["character:f1", "Brenna"],
    ]);
  });
});
