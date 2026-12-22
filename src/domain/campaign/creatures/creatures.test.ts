import { describe, expect, it } from "vitest";

import { asAccountId, asIsoTimestamp, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";

import {
  CREATURE_SCHEMA_VERSION,
  compareGuess,
  creatureFromLegacyNpc,
  creatureImage,
  isCreatureRecord,
  isCreatureSighting,
  sameSightingContent,
  statBlockCreatureImage,
  playerView,
  projectSighting,
  revealFor,
  setRevealField,
  setRevealMarker,
  setRevealPresence,
  sightingId,
  leadingInteger,
  validateCreatureContent,
  validateGuessContent,
  type CreatureImage,
  type CreatureRecord,
} from "./index";
import type { CreatureStatBlock } from "@domain/creatures";

const at = asIsoTimestamp("2026-09-28T12:00:00.000Z");
const tester = asAccountId("player-teste");
const ana = asAccountId("player-ana");

function wolf(): CreatureRecord {
  return {
    id: asUuid("00000000-0000-4000-8000-00000000c001"),
    campaignId: asUuid("00000000-0000-4000-8000-00000000ca01"),
    schemaVersion: CREATURE_SCHEMA_VERSION,
    revision: asRevision(1),
    kind: "enemy",
    name: "Lobo atroz",
    appearance: "Um vulto enorme entre as árvores",
    race: "Lobo atroz",
    description: "",
    hitPoints: "37",
    armorClass: "14",
    abilities: "Mordida derrubadora",
    notes: "Serve à bruxa do pântano",
    reveals: [],
    createdAt: at,
    updatedAt: at,
  };
}

describe("revelações de criaturas", () => {
  it("revela marcadores separadamente e preserva revelações antigas", () => {
    const creature = { ...wolf(), markers: [{ id: "a", name: "Aliado", color: "green" as const }, { id: "b", name: "Suspeito", color: "red" as const }] };
    const legacy = setRevealField(creature, [tester], "markers", true);
    const first = setRevealMarker(legacy, [tester], "b", false);
    const second = setRevealMarker(first, [ana], "b", true);
    const projected = (account: typeof tester) => projectSighting(second, revealFor(second, account)!, { createdAt: at, updatedAt: at }, asRevision(0)).revealed.markers;
    expect(projected(tester)?.map((marker) => marker.id)).toEqual(["a"]);
    expect(projected(ana)?.map((marker) => marker.id)).toEqual(["b"]);
    const persisted = JSON.parse(JSON.stringify(second)) as CreatureRecord;
    const changed = setRevealField(persisted, [tester], "name", true);
    expect(projectSighting(changed, revealFor(changed, tester)!, { createdAt: at, updatedAt: at }, asRevision(0)).revealed.markers?.map((marker) => marker.id)).toEqual(["a"]);
    expect(projectSighting(legacy, revealFor(legacy, tester)!, { createdAt: at, updatedAt: at }, asRevision(0)).revealed.markers).toHaveLength(2);
  });

  it("revela apenas a presença sem nenhum detalhe", () => {
    const creature = setRevealPresence(wolf(), [tester], true);
    const sighting = projectSighting(creature, revealFor(creature, tester)!, { createdAt: at, updatedAt: at }, asRevision(0));
    expect(sighting.id).toBe(sightingId(creature.id, tester));
    expect(sighting.kind).toBeUndefined();
    expect(sighting.revealed).toEqual({});
    expect(playerView(sighting)).toEqual({ title: "Presença desconhecida", titleIsGuess: false, kind: "unknown", kindIsGuess: false });
  });

  it("revela campos só para a conta escolhida e nunca as notas do mestre", () => {
    let creature = setRevealField(wolf(), [tester], "appearance", true);
    creature = setRevealField(creature, [tester], "kind", true);
    expect(revealFor(creature, ana)).toBeUndefined();
    const sighting = projectSighting(creature, revealFor(creature, tester)!, { createdAt: at, updatedAt: at }, asRevision(0));
    expect(sighting.kind).toBe("enemy");
    expect(sighting.revealed).toEqual({ appearance: "Um vulto enorme entre as árvores" });
    expect(JSON.stringify(sighting)).not.toContain("bruxa");
    expect(JSON.stringify(sighting)).not.toContain("37");
  });

  it("imagem só chega ao jogador com o olho de Imagem, inclusive a arte do bloco", () => {
    const upload: CreatureImage = { kind: "upload", assetId: "00000000-0000-4000-8000-0000000a55e7", sha256: "b".repeat(64), ownerUid: "master-1" };
    const statBlock = {
      id: "lobo-atroz", name: "Lobo atroz", creatureType: "beast", size: "large", armorClass: 14, hitPoints: { average: 37 }, speeds: { walkCm: 1500 },
      abilityScores: { str: 17, dex: 15, con: 15, int: 3, wis: 12, cha: 7 }, challengeRating: { numerator: 1, denominator: 1 },
      sourceRefs: [{ sourceId: "teste", chapter: "Teste" }], image: { src: "https://example.com/lobo.png", origin: "remote", attribution: "Arte de teste" },
    } as unknown as CreatureStatBlock;
    const base: CreatureRecord = { ...wolf(), image: upload, statBlock };
    const times = { createdAt: at, updatedAt: at };

    const hidden = setRevealField(base, [tester], "statBlock", true);
    const withoutImage = projectSighting(hidden, revealFor(hidden, tester)!, times, asRevision(0));
    expect(withoutImage.revealed.image).toBeUndefined();
    expect(withoutImage.revealed.statBlock).toBeDefined();
    expect(withoutImage.revealed.statBlock).not.toHaveProperty("image");
    expect(isCreatureSighting(withoutImage)).toBe(true);

    const shown = setRevealField(hidden, [tester], "image", true);
    const withImage = projectSighting(shown, revealFor(shown, tester)!, times, asRevision(0));
    expect(withImage.revealed.image).toEqual(upload);
    expect(withImage.revealed.statBlock?.image?.src).toBe("https://example.com/lobo.png");
    expect(isCreatureSighting(withImage)).toBe(true);
    expect(isCreatureRecord(shown)).toBe(true);
    expect(sameSightingContent(withoutImage, withImage)).toBe(false);
    expect(sameSightingContent(withImage, projectSighting(shown, revealFor(shown, tester)!, times, asRevision(1)))).toBe(true);

    // A imagem do bloco pode virar a imagem da criatura no elenco.
    expect(statBlockCreatureImage(statBlock)).toEqual({ kind: "stat-block", src: "https://example.com/lobo.png", attribution: "Arte de teste" });
  });

  it("sem imagem própria, a arte do bloco do livro vale como imagem, ainda atrás do olho", () => {
    const statBlock = {
      id: "abutre", name: "Abutre", creatureType: "beast", size: "medium", armorClass: 10, hitPoints: { average: 5 }, speeds: { walkCm: 300 },
      abilityScores: { str: 7, dex: 10, con: 13, int: 2, wis: 12, cha: 4 }, challengeRating: { numerator: 0, denominator: 1 },
      sourceRefs: [{ sourceId: "teste", chapter: "Teste" }], image: { src: "https://example.com/abutre.png", origin: "remote" },
    } as unknown as CreatureStatBlock;
    const legacy: CreatureRecord = { ...wolf(), statBlock };
    expect(creatureImage(legacy)).toEqual({ kind: "stat-block", src: "https://example.com/abutre.png" });
    const presence = setRevealPresence(legacy, [tester], true);
    expect(projectSighting(presence, revealFor(presence, tester)!, { createdAt: at, updatedAt: at }, asRevision(0)).revealed.image).toBeUndefined();
    const shown = setRevealField(legacy, [tester], "image", true);
    expect(projectSighting(shown, revealFor(shown, tester)!, { createdAt: at, updatedAt: at }, asRevision(0)).revealed.image).toEqual({ kind: "stat-block", src: "https://example.com/abutre.png" });
    // A imagem própria tem prioridade sobre a arte do bloco.
    const own: CreatureImage = { kind: "stat-block", src: "https://example.com/outra.png" };
    expect(creatureImage({ ...legacy, image: own })).toEqual(own);
  });

  it("recusa imagem com link inseguro ou referência incompleta", () => {
    const content = { kind: "enemy" as const, name: "Lobo", appearance: "", race: "", description: "", hitPoints: "", armorClass: "", abilities: "", notes: "" };
    expect(validateCreatureContent({ ...content, image: { kind: "stat-block", src: "javascript:alert(1)" } }).ok).toBe(false);
    expect(validateCreatureContent({ ...content, image: { kind: "stat-block", src: "http://example.com/a.png" } }).ok).toBe(false);
    expect(validateCreatureContent({ ...content, image: { kind: "upload", assetId: "x", sha256: "curto", ownerUid: "m" } as CreatureImage }).ok).toBe(false);
    expect(validateCreatureContent({ ...content, image: { kind: "stat-block", src: "https://example.com/a.png" } }).ok).toBe(true);
  });

  it("esconder a presença remove todos os campos daquela conta", () => {
    let creature = setRevealField(wolf(), [tester, ana], "hitPoints", true);
    creature = setRevealPresence(creature, [tester], false);
    expect(revealFor(creature, tester)).toBeUndefined();
    expect(revealFor(creature, ana)?.fields).toEqual(["hitPoints"]);
  });

  it("combina o que foi revelado com o palpite do jogador", () => {
    const creature = setRevealPresence(wolf(), [tester], true);
    const sighting = projectSighting(creature, revealFor(creature, tester)!, { createdAt: at, updatedAt: at }, asRevision(0));
    expect(playerView(sighting, { kind: "animal", name: "Lobo grande" })).toEqual({ title: "Lobo grande", titleIsGuess: true, kind: "animal", kindIsGuess: true });
  });

  it("migra NPCs antigos preservando ID e categoria", () => {
    const creature = creatureFromLegacyNpc({ id: asUuid("00000000-0000-4000-8000-00000000c002"), kind: "npc", name: "Mira", description: "Cartógrafa", linkedEntityIds: [], createdAt: at, updatedAt: at }, wolf().campaignId);
    expect(creature).toMatchObject({ id: "00000000-0000-4000-8000-00000000c002", kind: "npc", name: "Mira", description: "Cartógrafa", reveals: [], revision: 0 });
  });

  it("exige nome e respeita limites", () => {
    expect(validateCreatureContent({ ...wolf(), name: "  " }).ok).toBe(false);
    expect(validateCreatureContent({ ...wolf(), hitPoints: "x".repeat(41) }).ok).toBe(false);
    // PV e CA são números: letras são recusadas, o formato antigo "37 (5d10+10)" continua valendo.
    for (const field of ["hitPoints", "armorClass"] as const) {
      expect(validateCreatureContent({ ...wolf(), [field]: "muito" }).ok).toBe(false);
      expect(validateCreatureContent({ ...wolf(), [field]: "uns 30" }).ok).toBe(false);
      expect(validateCreatureContent({ ...wolf(), [field]: "37" }).ok).toBe(true);
      expect(validateCreatureContent({ ...wolf(), [field]: "" }).ok).toBe(true);
    }
    expect(validateCreatureContent({ ...wolf(), hitPoints: "37 (5d10+10)" }).ok).toBe(true);
    expect(leadingInteger("37 (5d10+10)")).toBe("37");
    expect(leadingInteger("uns 30")).toBe("30");
    expect(leadingInteger("muito")).toBe("");
    const guess = (hitPoints: string) => validateGuessContent({ name: "", note: "", fields: { hitPoints } });
    expect(guess("30").ok).toBe(true);
    expect(guess("uns 30").ok).toBe(false);
    expect(guess("3e2").ok).toBe(false);
    expect(validateCreatureContent(wolf())).toMatchObject({ ok: true });
  });

  describe("compareGuess", () => {
    const revealed = { kind: "enemy" as const, revealed: { name: "Lobo atroz", race: "Lobo atroz", hitPoints: "37 (5d10+10)", armorClass: "14", appearance: "Vulto enorme" } };

    it("só compara o que o mestre revelou e o jogador tentou adivinhar", () => {
      const rows = compareGuess(revealed, { kind: "enemy", name: "", note: "Quer caçar", fields: { hitPoints: "uns 30", abilities: "mordida" } });
      expect(rows.map((row) => [row.field, row.verdict])).toEqual([["kind", "match"], ["hitPoints", "close"]]);
    });

    it("classifica acerto, perto e diferente", () => {
      const rows = compareGuess(revealed, { kind: "animal", name: "lobo atroz", note: "", fields: { race: "Lobo", armorClass: "20", appearance: "Um vulto enorme" } });
      const by = Object.fromEntries(rows.map((row) => [row.field, row.verdict]));
      expect(by).toEqual({ kind: "differs", name: "match", race: "close", appearance: "close", armorClass: "differs" });
    });

    it("sem palpite ou sem revelação não compara nada", () => {
      expect(compareGuess(revealed, undefined)).toEqual([]);
      expect(compareGuess({ revealed: {} }, { kind: "enemy", name: "Lobo", note: "", fields: { hitPoints: "30" } })).toEqual([]);
    });
  });
});
