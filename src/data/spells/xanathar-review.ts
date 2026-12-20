import type { SpellDefinition } from "@domain/contracts/definitions/spell";
import { XANATHAR_SPELL_SPECS } from "./xanathar-spell-specs";

/**
 * Aplica a revisão semântica sobre a entrada OCR. Identidade, fonte, nível, escola, ritual,
 * concentração e classes permanecem as da entrada base (conferidas contra docs/xanathar nos testes).
 * Entrada sem especificação é devolvida intacta; o teste garante que não existe nenhuma.
 */
export function reviewXanatharSpell(base: SpellDefinition): SpellDefinition {
  const spec = XANATHAR_SPELL_SPECS[base.id];
  if (!spec) return base;
  const tags = [...new Set([...base.tags, ...(base.level === 0 ? ["cantrip"] : []), ...(base.concentration ? ["concentration"] : []), ...(base.ritual ? ["ritual"] : []), ...(spec.tags ?? [])])];
  return {
    ...base,
    tags,
    castingTime: spec.time ?? { kind: "action" },
    range: spec.range,
    components: spec.comp,
    duration: spec.dur,
    targetType: spec.target,
    ...(spec.area ? { area: spec.area } : {}),
    ...(spec.save ? { savingThrow: spec.save } : {}),
    attackType: spec.attack ?? "none",
    // Caminho "resolvido na mesa": o motor só aplica dano/cura à própria ficha (ver xanathar-spell-specs.ts).
    damage: [],
    healing: [],
    higherLevels: spec.higher,
    effects: [{ kind: "narrative", description: spec.effect }],
    automationStatus: "assisted",
    pendingDecisionIds: [],
  };
}
