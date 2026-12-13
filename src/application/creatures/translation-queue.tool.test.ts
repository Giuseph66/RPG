/**
 * Ferramenta de desenvolvimento (não é teste): monta a fila de missões de tradução a partir do corpus de criaturas.
 *   TRANSLATION_WORK=.translation-work npx vitest run src/application/creatures/translation-queue.tool.test.ts
 * Roda aqui, e não em Node puro, porque precisa do tradutor local (TypeScript) para pular o que já sai completo em português.
 */
import { describe, it } from "vitest";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { localizeText, FIXED_TEXT_NAMES } from "./localize-creature";
import { translationKey } from "./translation-store";

const WORK = process.env.TRANSLATION_WORK;
const CORPUS = "public/corpus/creatures";
const SHARDS = "public/corpus/creature-translations";
const MAX_UNITS = 60, MAX_CHARS = 24_000, MIN_TEXT = 12, MAX_TEXT = 6_000;
const ENGLISH = /\b(the|and|of|that|with|its|must|each|which|within|until|target|can't|isn't|doesn't|or|is|are|has|have)\b/gi;

interface Unit { k: string; creature: string; type: string; kind: string; name: string; text: string; f: number; chunks: Set<string> }

describe.skipIf(!WORK)("fila de tradução", () => {
  it("monta as missões", () => {
    const work = WORK!;
    const units = new Map<string, Unit>();
    let occurrences = 0, skippedDone = 0, skippedShort = 0, skippedLong = 0;
    const add = (chunk: string, creature: string, type: string, kind: string, name: string, text: string | undefined) => {
      if (!text) return;
      occurrences += 1;
      const key = translationKey(name, text);
      const known = units.get(key);
      if (known) { known.f += 1; known.chunks.add(chunk); return; }
      if (text.length < MIN_TEXT) { skippedShort += 1; return; }
      if (text.length > MAX_TEXT) { skippedLong += 1; return; }
      // O tradutor local só entra no lugar da fila quando deixa o texto sem inglês; pela metade, volta para a fila.
      const local = localizeText(text);
      if (local !== text && (local.match(ENGLISH)?.length ?? 0) < 2) { skippedDone += 1; return; }
      units.set(key, { k: key, creature, type, kind, name, text, f: 1, chunks: new Set([chunk]) });
    };
    for (const file of readdirSync(CORPUS).filter((entry) => entry.endsWith(".json.gz") && entry !== "index.json.gz")) {
      const chunk = file.replace(/\.json\.gz$/, "");
      const doc = JSON.parse(gunzipSync(readFileSync(join(CORPUS, file))).toString());
      for (const record of doc.records ?? doc) {
        const block = record.statBlock; if (!block) continue;
        const sections: [string, any[]][] = [["habilidade", block.traits ?? []], ["ação", block.actions ?? []], ["ação bônus", block.bonusActions ?? []], ["reação", block.reactions ?? []], ["ação lendária", block.legendaryActions?.actions ?? []], ["ação de covil", block.lairActions ?? []], ["efeito regional", block.regionalEffects ?? []]];
        for (const [kind, items] of sections) for (const item of items) add(chunk, block.name, block.creatureType, kind, item.name ?? "", item.description);
        add(chunk, block.name, block.creatureType, "conjuração", FIXED_TEXT_NAMES.spellcasting, block.spellcasting?.description);
        add(chunk, block.name, block.creatureType, "conjuração inata", FIXED_TEXT_NAMES.innateSpellcasting, block.innateSpellcasting?.description);
        add(chunk, block.name, block.creatureType, "introdução das ações lendárias", FIXED_TEXT_NAMES.legendaryIntro, block.legendaryActions?.description);
      }
    }
    // O que já está nas partes das traduções (inclusive o piloto) não volta para a fila.
    const done = new Set<string>();
    if (existsSync(SHARDS)) for (const file of readdirSync(SHARDS).filter((entry) => entry.endsWith(".pt-BR.json.gz"))) for (const key of Object.keys(JSON.parse(gunzipSync(readFileSync(join(SHARDS, file))).toString()).entries)) done.add(key);
    // Traduções do piloto (arquivo único antigo) passam para as partes por bloco, sem gastar tokens de novo.
    const legacy = join(SHARDS, "pt-BR.json");
    if (existsSync(legacy)) {
      const old = JSON.parse(readFileSync(legacy, "utf8")).entries as Record<string, { n: string; t: string }>;
      const seed: Record<string, Record<string, { n: string; t: string }>> = {};
      for (const [key, entry] of Object.entries(old)) { const unit = units.get(key); if (!unit) continue; for (const chunk of unit.chunks) (seed[chunk] ??= {})[key] = entry; done.add(key); }
      mkdirSync(work, { recursive: true });
      writeFileSync(join(work, "seed.json"), JSON.stringify(seed));
      console.log("SEED", Object.keys(old).length, "entradas do piloto em", Object.keys(seed).length, "blocos");
    }
    const pending = [...units.values()].filter((unit) => !done.has(unit.k)).sort((a, b) => b.f - a.f || a.text.length - b.text.length);

    rmSync(join(work, "missions"), { recursive: true, force: true });
    mkdirSync(join(work, "missions"), { recursive: true });
    let batch: Unit[] = [], chars = 0, count = 0;
    const flush = () => {
      if (!batch.length) return;
      count += 1;
      const id = `m-${String(count).padStart(5, "0")}`;
      writeFileSync(join(work, "missions", `${id}.json`), JSON.stringify({ id, attempt: 0, units: batch.map((unit, index) => ({ id: `u${String(index + 1).padStart(2, "0")}`, k: unit.k, creature: unit.creature, type: unit.type, kind: unit.kind, name: unit.name, text: unit.text, chunks: [...unit.chunks] })) }));
      batch = []; chars = 0;
    };
    for (const unit of pending) {
      if (batch.length >= MAX_UNITS || chars + unit.text.length > MAX_CHARS) flush();
      batch.push(unit); chars += unit.text.length + unit.name.length;
    }
    flush();
    // Curva de cobertura: a fila está em ordem de frequência, então as primeiras missões resolvem mais fichas.
    const curve: Record<string, number> = {};
    const totalOccurrences = pending.reduce((n, unit) => n + unit.f, 0) || 1;
    let running = 0, missionOf = 0, inBatch = 0, charsInBatch = 0;
    for (const unit of pending) {
      if (inBatch >= MAX_UNITS || charsInBatch + unit.text.length > MAX_CHARS) { missionOf += 1; inBatch = 0; charsInBatch = 0; }
      inBatch += 1; charsInBatch += unit.text.length + unit.name.length; running += unit.f;
      if ([50, 100, 200, 400, 800, 1200, 1752].includes(missionOf + 1)) curve[String(missionOf + 1)] = Math.round(1000 * running / totalOccurrences) / 10;
    }
    console.log("CURVA", JSON.stringify(curve));
    const totalChars = pending.reduce((n, u) => n + u.text.length + u.name.length, 0);
    const covered = pending.reduce((n, u) => n + u.f, 0);
    console.log("FILA", JSON.stringify({ occurrences, unique: units.size, alreadyDone: done.size, skippedLocalComplete: skippedDone, skippedShort, skippedLong, pendingUnits: pending.length, pendingOccurrences: covered, missions: count, megaChars: Math.round(totalChars / 1e5) / 10 }));
  }, 600_000);
});
