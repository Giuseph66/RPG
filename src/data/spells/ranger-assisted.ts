import { asEntityId } from "@domain/contracts/ids";
import type { SpellDefinition } from "@domain/contracts/definitions/spell";
import { asCopperPieces } from "@domain/contracts/primitives";
import { EXTRACTED_PHB_SPELLS } from "./spells-book-catalog";

const reagents: Readonly<Record<string, string>> = {
  "protecao-contra-o-bem-e-mal": "holy-water",
  "circulo-magico": "magic-circle-powder",
  "circulo-de-teletransporte": "teleportation-circle-inks",
};

const byId = new Map(EXTRACTED_PHB_SPELLS.map((entry) => [entry.id, entry]));

/** Na aba Ações do patrulheiro, permite registrar a conjuração das magias textuais
 * do livro básico. A regra de acesso, os recursos e a concentração continuam no domínio.
 * Alvos externos e efeitos narrativos são resolvidos na mesa. */
export function rangerTableSpell(spell: SpellDefinition, sourceId: string): SpellDefinition {
  if (spell.id === "forma-eterea" && sourceId.startsWith("horizon-walker.xanathar.")) {
    return {
      ...spell, castingTime: { kind: "bonus-action" },
      duration: { kind: "rounds", amount: 1, unit: "round", endTriggers: [{ kind: "end-of-turn", whose: "caster" }] },
      effects: [{ kind: "narrative", description: "Passo Etéreo termina no fim do turno atual." }],
    };
  }
  if (spell.automationStatus !== "blocked" || !spell.tags.includes("book-catalog")
    || spell.pendingDecisionIds.length !== 1 || spell.pendingDecisionIds[0] !== "PEND-SPELL-STRUCTURE"
    || spell.damage.length || spell.healing.length || spell.effects.length) return spell;
  const entry = byId.get(spell.id);
  if (!entry) return spell;
  const duration = entry.duration.match(/(\d+) (hora|minuto|rodada)/i);
  if (!duration && entry.duration !== "Instantânea") return spell;
  const amount = Number(duration?.[1]);
  const unit = duration?.[2].toLowerCase();
  const endTriggers = spell.concentration ? [{ kind: "concentration-ends" as const }] : [];
  const material = spell.components.material;
  const cost = entry.components.match(/([\d.]+)\s*po\b/i);
  const reagent = reagents[spell.id];
  const summary = entry.description.replace(/\s+/g, " ").split(/(?<=\.)\s/)[0];
  return {
    ...spell,
    components: material && (cost || reagent) ? { ...spell.components, material: {
      ...material,
      ...(cost ? { costCp: asCopperPieces(Number(cost[1].replaceAll(".", "")) * 100) } : {}),
      ...(reagent ? { requiredItemKind: asEntityId(reagent), consumed: true } : {}),
    } } : spell.components,
    duration: !duration ? { kind: "instantaneous", endTriggers: [] }
      : unit === "hora" ? { kind: "hours", unit: "hour", amount, endTriggers }
      : unit === "minuto" ? { kind: "minutes", unit: "minute", amount, endTriggers }
      : { kind: "rounds", unit: "round", amount, endTriggers },
    targetType: { type: "mixed", restrictions: [], visibilityRequired: false, manualResolution: true },
    effects: [{ kind: "narrative", description: `${summary} Alcance de ${entry.range.toLocaleLowerCase("pt-BR")}. Duração de ${entry.duration.toLocaleLowerCase("pt-BR")}.` }],
    automationStatus: "assisted", pendingDecisionIds: [],
  };
}
