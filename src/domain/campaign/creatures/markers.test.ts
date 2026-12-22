import { describe, expect, it } from "vitest";

import type { AccountId, IsoTimestamp, Uuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { MARKER_CREATURES_MAX, MARKER_SCHEMA_VERSION, groupMarkers, isCreatureMarker, matchesMarkers, toggleMarkerCreature, validateMarkerContent, visibleMembers, type CreatureMarker } from "./markers";

const campaignId = "00000000-0000-4000-8000-0000000000c1" as Uuid;
const master = "master" as AccountId;
const ana = "ana" as AccountId;
const bia = "bia" as AccountId;
const at = "2026-12-20T00:00:00.000Z" as IsoTimestamp;
const marker = (id: string, accountId: AccountId, scope: CreatureMarker["scope"], creatureIds: readonly string[] = [], visibleTo: readonly string[] = scope === "table" ? ["*"] : []): CreatureMarker => ({
  id: id as Uuid, campaignId, accountId, scope, name: id, color: "gold", creatureIds: creatureIds as Uuid[], visibleTo,
  schemaVersion: MARKER_SCHEMA_VERSION, revision: asRevision(1), createdAt: at, updatedAt: at,
});

describe("marcadores do elenco", () => {
  it("valida nome, cor e alcance conforme o papel", () => {
    expect(validateMarkerContent({ name: "  Mobs   que eu odeio ", color: "red", scope: "master" }, false)).toEqual({ ok: true, value: { name: "Mobs que eu odeio", color: "red", scope: "master", visibleTo: [] } });
    expect(validateMarkerContent({ name: " ", color: "red", scope: "master" }, false).ok).toBe(false);
    expect(validateMarkerContent({ name: "x".repeat(41), color: "red", scope: "master" }, false).ok).toBe(false);
    expect(validateMarkerContent({ name: "Culto", color: "pink" as never, scope: "master" }, false).ok).toBe(false);
    // Jogador não tem "só eu": o mestre precisa ver todo marcador de jogador.
    expect(validateMarkerContent({ name: "Culto", color: "red", scope: "self" }, false).ok).toBe(false);
    expect(validateMarkerContent({ name: "Culto", color: "gold", scope: "table" }, false).ok).toBe(false);
    expect(validateMarkerContent({ name: "Culto", color: "gold", scope: "table" }, true).ok).toBe(false);
    expect(validateMarkerContent({ name: "Culto", color: "gold", scope: "table", visibleTo: ["*", "ana"] }, true)).toEqual({ ok: true, value: { name: "Culto", color: "gold", scope: "table", visibleTo: ["*"] } });
    expect(validateMarkerContent({ name: "Culto", color: "gold", scope: "table", visibleTo: ["ana", "ana"] }, true)).toEqual({ ok: true, value: { name: "Culto", color: "gold", scope: "table", visibleTo: ["ana"] } });
    expect(validateMarkerContent({ name: "Culto", color: "gold", scope: "self", visibleTo: ["ana"] }, true)).toEqual({ ok: true, value: { name: "Culto", color: "gold", scope: "self", visibleTo: [] } });
    expect(validateMarkerContent({ name: "Culto", color: "gold", scope: "master" }, true).ok).toBe(false);
  });

  it("separa o que cada pessoa vê e repete a regra de alcance sobre cópias antigas", () => {
    const all = [marker("meu", ana, "master"), marker("da-mesa", master, "table"), marker("so-bia", master, "table", [], [bia]), marker("segredo", master, "self"), marker("da-bia", bia, "master")];
    const player = groupMarkers(all, ana, false, campaignId);
    expect(player.mine.map((item) => item.id)).toEqual(["meu"]);
    expect(player.table.map((item) => item.id)).toEqual(["da-mesa"]);
    expect(player.players.size).toBe(0);
    const gm = groupMarkers(all, master, true, campaignId);
    expect(gm.mine.map((item) => item.id).sort()).toEqual(["da-mesa", "segredo", "so-bia"]);
    // Marcador liberado só para a Bia: a Ana não vê, a Bia vê.
    expect(groupMarkers(all, bia, false, campaignId).table.map((item) => item.id).sort()).toEqual(["da-mesa", "so-bia"]);
    expect([...gm.players.entries()].map(([owner, list]) => [owner, list.map((item) => item.id)])).toEqual([[ana, ["meu"]], [bia, ["da-bia"]]]);
  });

  it("conta só criaturas visíveis e filtra por qualquer marcador escolhido", () => {
    const table = marker("culto", master, "table", ["c1", "c2", "c3"]);
    expect(visibleMembers(table, new Set(["c1"]))).toEqual(["c1"]);
    expect(matchesMarkers("c2", new Set(), [table])).toBe(true);
    expect(matchesMarkers("c2", new Set(["culto"]), [table])).toBe(true);
    expect(matchesMarkers("c9", new Set(["culto"]), [table])).toBe(false);
  });

  it("põe e tira criatura respeitando o limite", () => {
    const base = marker("m", ana, "self", ["c1"]);
    expect(toggleMarkerCreature(base, "c1" as Uuid)).toEqual({ ok: true, value: [] });
    expect(toggleMarkerCreature(base, "c2" as Uuid)).toEqual({ ok: true, value: ["c1", "c2"] });
    const full = marker("f", ana, "self", Array.from({ length: MARKER_CREATURES_MAX }, (_, index) => `c${index}`));
    expect(toggleMarkerCreature(full, "novo" as Uuid).ok).toBe(false);
    expect(isCreatureMarker(base)).toBe(true);
    expect(isCreatureMarker({ ...base, scope: "todos" })).toBe(false);
  });
});
