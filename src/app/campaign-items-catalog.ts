import type { CompendiumCatalogItem } from "@application/compendium/types";
import { buildEquipmentDefinition, type CampaignItem } from "@domain/campaign/items";
import type { RulesetRef } from "@domain/contracts/ids";
import { CATEGORY_LABELS, describeEffects } from "@features/campaign-items/labels";

/**
 * Item avulso aprovado na jornada como entrada de Regras → Equipamentos. Fica marcado como da jornada
 * para a lista separá-lo do livro (como criaturas do livro e ampliadas). O texto de busca inclui os
 * apelidos "item da jornada/campanha/avulso" e o resumo dos efeitos.
 */
export function catalogItemFromCampaignItem(item: CampaignItem, ruleset: RulesetRef): CompendiumCatalogItem {
  const effects = describeEffects(item.draft);
  return {
    entityType: "equipment",
    ruleset,
    origin: "campaign",
    aliases: ["item da jornada", "item da campanha", "item avulso"],
    // A categoria já aparece na linha ("Equipamento · …"); o resumo traz o que o item faz, ou a categoria se for um objeto comum.
    summary: effects || CATEGORY_LABELS[item.draft.category],
    definition: buildEquipmentDefinition(item),
  };
}
