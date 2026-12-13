import { afterEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { chunkBaseName, loadCreatureTranslations, resetCreatureTranslationsForTests, translationKey, translationShardUrl } from "./translation-store";
import { gzipSync } from "node:zlib";
import { FIXED_TEXT_NAMES } from "./localize-creature";
import { localizeCreature } from "./localize-creature";
import type { CreatureStatBlock } from "@domain/creatures";
import { asCentimeters } from "@domain/contracts/primitives";

const block: CreatureStatBlock = {
  id: "x" as CreatureStatBlock["id"], name: "Aalpamac", creatureType: "monstrosity", size: "huge", armorClass: 16, hitPoints: { average: 136 }, speeds: { walkCm: asCentimeters(300) },
  abilityScores: { str: 21, dex: 10, con: 19, int: 2, wis: 16, cha: 10 }, sourceRefs: [],
  traits: [{ id: "a", name: "Distance Distortion Aura", description: "The presence of an aalpamac distorts the vision of creatures within 60 feet of it." }],
};

describe("traduções à parte", () => {
  afterEach(() => { resetCreatureTranslationsForTests(); vi.unstubAllGlobals(); });

  it("a chave do navegador é igual à do script de importação", async () => {
    const script = await import("../../../scripts/creature-translations/key.mjs") as { translationKey: (name: string, text: string) => string };
    for (const [name, text] of [["Bite", "Melee Weapon Attack: +5 to hit"], ["Aura de Distorção", "Texto com acentuação — e símbolos ½ ⚔"], ["", ""]] as const) {
      expect(translationKey(name, text)).toBe(script.translationKey(name, text));
    }
    expect(createRequire).toBeTypeOf("function");
  });

  it("cada bloco tem a sua parte: o endereço sai do nome do bloco", () => {
    expect(chunkBaseName("5etools-2014-003.json.gz")).toBe("5etools-2014-003");
    expect(chunkBaseName("/corpus/creatures/homebrew-creature-012.json.gz?catalog=abc")).toBe("homebrew-creature-012");
    expect(translationShardUrl("open5e-002.json.gz")).toBe("/corpus/creature-translations/open5e-002.pt-BR.json.gz");
  });

  it("baixa uma vez por bloco, aceita só entradas válidas e falha em silêncio sem arquivo", async () => {
    const entry = { n: "Aura", t: "A presença distorce a visão." };
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ entries: { a: entry, b: { n: "x" }, c: { n: "y", t: "  " } } })));
    const first = await loadCreatureTranslations("x-001.json.gz", fetcher as unknown as typeof fetch);
    expect([...first.keys()]).toEqual(["a"]);
    expect(await loadCreatureTranslations("x-001.json.gz", fetcher as unknown as typeof fetch)).toBe(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("/corpus/creature-translations/x-001.pt-BR.json.gz");
    await loadCreatureTranslations("x-002.json.gz", fetcher as unknown as typeof fetch);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect((await loadCreatureTranslations(undefined, fetcher as unknown as typeof fetch)).size).toBe(0);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect((await loadCreatureTranslations("y.json.gz", (async () => new Response("", { status: 404 })) as unknown as typeof fetch)).size).toBe(0);
  });

  it("lê a parte em gzip cru, como o servidor estático entrega", async () => {
    // O jsdom não traz o descompressor; o do Node faz o mesmo papel que o do navegador.
    vi.stubGlobal("DecompressionStream", (await import("node:stream/web")).DecompressionStream);
    const bytes = gzipSync(JSON.stringify({ entries: { k: { n: "Nome", t: "Texto" } } }));
    const result = await loadCreatureTranslations("gz.json.gz", (async () => new Response(bytes)) as unknown as typeof fetch);
    expect(result.get("k")).toEqual({ name: "Nome", text: "Texto" });
  });

  it("traduz também conjuração, conjuração inata e a introdução das ações lendárias", () => {
    const withCasting: CreatureStatBlock = {
      ...block,
      spellcasting: { description: "The mage is a 5th-level spellcaster." },
      innateSpellcasting: { description: "The mage can cast light at will.", innate: true },
      legendaryActions: { description: "The mage can take 3 legendary actions.", actions: [] },
    };
    const store = new Map([
      [translationKey(FIXED_TEXT_NAMES.spellcasting, "The mage is a 5th-level spellcaster."), { name: "x", text: "O mago é um conjurador de 5º nível." }],
      [translationKey(FIXED_TEXT_NAMES.innateSpellcasting, "The mage can cast light at will."), { name: "x", text: "O mago conjura luz à vontade." }],
      [translationKey(FIXED_TEXT_NAMES.legendaryIntro, "The mage can take 3 legendary actions."), { name: "x", text: "O mago pode executar 3 ações lendárias." }],
    ]);
    const translated = localizeCreature(withCasting, store);
    expect(translated.spellcasting?.description).toBe("O mago é um conjurador de 5º nível.");
    expect(translated.innateSpellcasting?.description).toBe("O mago conjura luz à vontade.");
    expect(translated.legendaryActions?.description).toBe("O mago pode executar 3 ações lendárias.");
    expect(withCasting.spellcasting?.description).toBe("The mage is a 5th-level spellcaster.");
  });

  it("a tradução à parte vale sobre a local e não altera a ficha original", () => {
    const trait = block.traits![0]!;
    const store = new Map([[translationKey(trait.name, trait.description), { name: "Aura de Distorção de Distância", text: "A presença de um aalpamac distorce a visão das criaturas a até 18 m dele." }]]);
    const translated = localizeCreature(block, store);
    expect(translated.traits?.[0]).toMatchObject({ name: "Aura de Distorção de Distância", description: "A presença de um aalpamac distorce a visão das criaturas a até 18 m dele." });
    expect(block.traits?.[0]?.name).toBe("Distance Distortion Aura");
    // Sem tradução no arquivo, o texto fica como a tradução local deixaria (no original).
    expect(localizeCreature(block, new Map()).traits?.[0]?.description).toBe(trait.description);
  });
});
