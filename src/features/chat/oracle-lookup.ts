import type { ChatSource } from "@application/ports/chat-agent";
import { normalizeCreatureSearchText } from "@application/creatures";

/** What the Oracle's own search said about a creature: enough to tell same-named ones apart. */
export interface MentionedCreature {
  readonly name: string;
  readonly hitPoints?: number;
  readonly armorClass?: number;
}

/**
 * Creatures an answer can link: the lines of the creature search source ("Nome: ND 1, PV 45, CA 13 (origem)").
 * Read from the saved sources, so answers from earlier conversations work too.
 */
export function mentionedCreatures(sources: readonly ChatSource[] | undefined): readonly MentionedCreature[] {
  const found = new Map<string, MentionedCreature>();
  for (const source of sources ?? []) {
    if (source.kind !== "rule" || source.href !== "/compendium/creature") continue;
    for (const line of source.excerpt.split("\n")) {
      const match = /^(.{3,100}?): (?:ND [^,]+, )?PV (\d+|não informado), CA (\d+|não informada)/.exec(line);
      if (!match) continue;
      const hitPoints = Number(match[2]), armorClass = Number(match[3]);
      found.set(normalizeCreatureSearchText(match[1]), { name: match[1], ...(Number.isFinite(hitPoints) ? { hitPoints } : {}), ...(Number.isFinite(armorClass) ? { armorClass } : {}) });
    }
  }
  return [...found.values()];
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One pattern for every name, longest first so "Giant Ape" wins over "Ape". Null when there is nothing to link. */
export function creaturePattern(creatures: readonly MentionedCreature[]): RegExp | null {
  const names = [...new Set(creatures.map((item) => item.name))].sort((a, b) => b.length - a.length);
  return names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${names.map(escape).join("|")})(?![\\p{L}\\p{N}])`, "giu") : null;
}

/** Text in the answer → the creature it names. */
export function creatureFor(creatures: readonly MentionedCreature[], text: string): MentionedCreature | undefined {
  const key = normalizeCreatureSearchText(text);
  return creatures.find((item) => normalizeCreatureSearchText(item.name) === key);
}

/** Said creature → the index entry: same name first, then the same hit points and armor class when several share it. */
export function pickEntry<T extends { readonly name: string; readonly hitPoints?: number; readonly armorClass?: number }>(entries: readonly T[], wanted: MentionedCreature): T | undefined {
  const key = normalizeCreatureSearchText(wanted.name);
  const same = entries.filter((entry) => normalizeCreatureSearchText(entry.name) === key);
  return same.find((entry) => entry.hitPoints === wanted.hitPoints && entry.armorClass === wanted.armorClass) ?? same[0];
}
