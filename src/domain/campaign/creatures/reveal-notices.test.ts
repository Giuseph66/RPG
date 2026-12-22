import { describe, expect, it } from "vitest";

import { asAccountId, asIsoTimestamp, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";

import { CREATURE_SCHEMA_VERSION, sightingId, type CreatureSighting } from "./index";
import { clearNotices, dismissNotice, isRevealLedger, MAX_STACKED_NOTICES, reconcileReveals } from "./reveal-notices";

const account = asAccountId("player-ana");
const campaignId = asUuid("00000000-0000-4000-8000-00000000ca01");
const creature = (index: number) => asUuid(`00000000-0000-4000-8000-00000000c00${index}`);
const at = (second: number) => asIsoTimestamp(`2026-12-20T14:32:${String(second).padStart(2, "0")}.000Z`);
const sighting = (index: number, second: number, revealed: CreatureSighting["revealed"] = {}, kind?: CreatureSighting["kind"]): CreatureSighting => ({
  id: sightingId(creature(index), account), campaignId, creatureId: creature(index), accountId: account, schemaVersion: CREATURE_SCHEMA_VERSION,
  revision: asRevision(1), ...(kind ? { kind } : {}), revealed, createdAt: at(0), updatedAt: at(second),
});
const empty = reconcileReveals(undefined, []);

describe("avisos de revelação", () => {
  it("o que já estava revelado na primeira leitura não vira aviso", () => {
    const ledger = reconcileReveals(undefined, [sighting(1, 1, { name: "Lobo" })]);
    expect(ledger.notices).toEqual([]);
    expect(reconcileReveals(ledger, [sighting(1, 1, { name: "Lobo" })])).toBe(ledger);
  });

  it("avisa criatura nova, campo novo e campo alterado com o horário do mestre", () => {
    const first = reconcileReveals(empty, [sighting(1, 5)]);
    expect(first.notices).toEqual([{ creatureId: creature(1), isNew: true, revealed: [], updated: [], at: at(5) }]);
    const read = dismissNotice(first, creature(1));
    const named = reconcileReveals(read, [sighting(1, 7, { name: "Lobo" }, "enemy")]);
    expect(named.notices).toEqual([{ creatureId: creature(1), isNew: false, revealed: ["name", "kind"], updated: [], at: at(7) }]);
    const renamed = reconcileReveals(clearNotices(named), [sighting(1, 9, { name: "Lobo atroz" }, "enemy")]);
    expect(renamed.notices).toEqual([{ creatureId: creature(1), isNew: false, revealed: [], updated: ["name"], at: at(9) }]);
  });

  it("vários toques do mestre na mesma criatura formam um aviso só", () => {
    let ledger = reconcileReveals(empty, [sighting(1, 1)]);
    ledger = reconcileReveals(ledger, [sighting(1, 2, { appearance: "Vulto" })]);
    ledger = reconcileReveals(ledger, [sighting(1, 3, { appearance: "Vulto enorme", hitPoints: "37" })]);
    expect(ledger.notices).toEqual([{ creatureId: creature(1), isNew: true, revealed: ["appearance", "hitPoints"], updated: [], at: at(3) }]);
  });

  it("esconder não avisa e retira o que esperava; mostrar de novo avisa", () => {
    const shown = reconcileReveals(empty, [sighting(1, 1, { name: "Lobo" })]);
    const hidden = reconcileReveals(shown, []);
    expect(hidden.notices).toEqual([]);
    // Lista que falhou por um instante e voltou igual: nada de novo.
    expect(reconcileReveals(hidden, [sighting(1, 1, { name: "Lobo" })]).notices).toEqual([]);
    expect(reconcileReveals(hidden, [sighting(1, 8, { name: "Lobo" })]).notices[0]).toMatchObject({ isNew: true, revealed: ["name"], at: at(8) });

    const known = reconcileReveals(undefined, [sighting(1, 1)]);
    const field = reconcileReveals(known, [sighting(1, 2, { race: "Fera" })]);
    expect(field.notices).toHaveLength(1);
    expect(reconcileReveals(field, [sighting(1, 3)]).notices).toEqual([]);
  });

  it("empilha só os três mais recentes; o excedente continua guardado e não volta à pilha", () => {
    const all = [1, 2, 3, 4].map((index) => sighting(index, index));
    const ledger = reconcileReveals(reconcileReveals(empty, all.slice(0, 3)), all);
    expect(ledger.notices.map((notice) => notice.creatureId)).toEqual([creature(4), creature(3), creature(2), creature(1)]);
    expect(ledger.notices.filter((notice) => !notice.stashed)).toHaveLength(MAX_STACKED_NOTICES);
    expect(ledger.notices[3]).toMatchObject({ creatureId: creature(1), stashed: true });
    const after = reconcileReveals(dismissNotice(ledger, creature(4)), all);
    expect(after.notices.filter((notice) => !notice.stashed)).toHaveLength(2);
    // Novidade na guardada: volta ao topo.
    const back = reconcileReveals(after, [sighting(1, 9, { name: "Lobo" }), ...all.slice(1)]);
    expect(back.notices[0]).toMatchObject({ creatureId: creature(1), revealed: ["name"] });
    expect(back.notices[0]!.stashed).toBeUndefined();
  });

  it("dispensar não apaga do histórico, e o que já era conhecido entra como visto", () => {
    const start = reconcileReveals(undefined, [sighting(1, 1, { name: "Lobo" })]);
    expect(start.history).toEqual([{ creatureId: creature(1), isNew: true, revealed: ["name"], updated: [], at: at(1) }]);
    let ledger = reconcileReveals(start, [sighting(1, 2, { name: "Lobo", race: "Fera" })]);
    ledger = reconcileReveals(ledger, [sighting(1, 3, { name: "Lobo", race: "Fera", hitPoints: "37" })]);
    // Toques seguidos antes de ver: uma revelação só, com o horário da última.
    expect(ledger.history!.map((notice) => [notice.at, notice.revealed])).toEqual([[at(3), ["race", "hitPoints"]], [at(1), ["name"]]]);
    expect(clearNotices(ledger).history).toEqual(ledger.history);
    const { history: _history, ...old } = ledger;
    expect(reconcileReveals(old, [sighting(1, 3, { name: "Lobo", race: "Fera", hitPoints: "37" })]).history).toEqual([ledger.history![0]]);
  });

  it("recusa registro corrompido do aparelho", () => {
    expect(isRevealLedger(JSON.parse(JSON.stringify(reconcileReveals(empty, [sighting(1, 1, { name: "Lobo" })]))))).toBe(true);
    for (const bad of [null, {}, { version: 1, seen: {}, notices: [{ creatureId: 1 }] }, { version: 1, seen: { a: null }, notices: [] }]) expect(isRevealLedger(bad)).toBe(false);
  });
});
