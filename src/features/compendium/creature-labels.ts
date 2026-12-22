import type { CreatureStatBlock, CreatureType } from "@domain/creatures";

export const CREATURE_TYPE_LABELS: Readonly<Record<CreatureType, string>> = {
  aberration: "Aberração", beast: "Besta", celestial: "Celestial", construct: "Constructo", dragon: "Dragão", elemental: "Elemental", fey: "Fada",
  fiend: "Ínfero", giant: "Gigante", humanoid: "Humanoide", monstrosity: "Monstruosidade", ooze: "Limo", plant: "Planta", undead: "Morto-vivo",
};

export const CREATURE_SIZE_LABELS: Readonly<Record<CreatureStatBlock["size"], string>> = { tiny: "Miúda", small: "Pequena", medium: "Média", large: "Grande", huge: "Enorme", gargantuan: "Imensa" };

export function challengeLabel(challenge: CreatureStatBlock["challengeRating"] | undefined): string {
  if (!challenge) return "—";
  return challenge.denominator === 1 ? String(challenge.numerator) : `${challenge.numerator}/${challenge.denominator}`;
}

const titleCase = (value: string) => value.split("-").filter(Boolean).map((word) => word.charAt(0).toLocaleUpperCase("pt-BR") + word.slice(1)).join(" ");

/**
 * Nome legível da fonte importada. O identificador técnico (ex.: `homebrew-creature-kobold-press-tome-of-beasts`)
 * vira "Homebrew · Kobold Press Tome Of Beasts"; identificadores desconhecidos aparecem como estão.
 */
export function creatureSourceLabel(sourceId: string): string {
  const id = sourceId.trim();
  let match: RegExpExecArray | null;
  if ((match = /^5e-database-(\d{4})/.exec(id))) return `SRD 5e (${match[1]})`;
  if ((match = /^5etools-(2014|current)-bestiary-(.+)$/.exec(id))) return `5etools ${match[1] === "2014" ? "2014" : "atual"} · ${match[2].toUpperCase()}`;
  if (id === "criacao-propria-mesa") return "Criação própria da mesa";
  if (id.startsWith("open5e")) return "Open5e";
  if (id.startsWith("dm-toolkit")) return "DM Toolkit";
  if (id.startsWith("your5e")) return "Your5e";
  if (id.startsWith("dnd5e-api")) return "D&D 5e API";
  if (/^srd-5-2/.test(id)) return "SRD 5.2";
  if (id.startsWith("srd")) return "SRD";
  if ((match = /^homebrew-(?:collection|creature)-(.+)$/.exec(id))) return `Homebrew · ${titleCase(match[1])}`;
  if ((match = /^unearthed-arcana-collection-unearthed-arcana-(.+)$/.exec(id))) return `Unearthed Arcana · ${titleCase(match[1])}`;
  if ((match = /^(.+)-reference-metadata$/.exec(id))) return `${titleCase(match[1])} (referência)`;
  return id;
}
