import type { Alignment } from "@domain/contracts/character";
import type { CampaignCharacterAdjustment } from "@features/collaboration/types";

export interface SheetEditValues {
  readonly hp: number;
  readonly tempHp: number;
  readonly conditionIds: readonly string[];
  readonly exhaustionLevel?: number;
  readonly adjustments: readonly CampaignCharacterAdjustment[];
  readonly alignment?: Alignment;
}

/**
 * O mestre abre o estado da ficha e o jogador continua jogando. Ao salvar, vale só o que o mestre mudou desde
 * que abriu (`opened` → `edited`), aplicado sobre a ficha como ela está agora (`current`).
 */
export function rebaseSheetEdit(opened: SheetEditValues, edited: SheetEditValues, current: SheetEditValues): SheetEditValues {
  const removedConditions = opened.conditionIds.filter((id) => !edited.conditionIds.includes(id));
  const addedConditions = edited.conditionIds.filter((id) => !opened.conditionIds.includes(id) && !current.conditionIds.includes(id));
  const same = (left: CampaignCharacterAdjustment, right: CampaignCharacterAdjustment) =>
    left.target === right.target && left.amount === right.amount && left.reason === right.reason;
  const removedAdjustments = new Set(opened.adjustments.filter((item) => !edited.adjustments.some((next) => next.id === item.id)).map((item) => String(item.id)));
  const changedAdjustments = edited.adjustments.filter((item) => {
    const before = opened.adjustments.find((previous) => previous.id === item.id);
    return !before || !same(before, item);
  });
  // Nível de exaustão: só vale o que o mestre mudou; sem mudança, fica o nível atual da ficha.
  const exhaustionLevel = edited.exhaustionLevel === opened.exhaustionLevel ? current.exhaustionLevel : edited.exhaustionLevel;
  return {
    ...(exhaustionLevel === undefined ? {} : { exhaustionLevel }),
    hp: edited.hp === opened.hp ? current.hp : edited.hp,
    tempHp: edited.tempHp === opened.tempHp ? current.tempHp : edited.tempHp,
    // Tendência: só muda se o mestre mudou; senão fica a da ficha atual.
    alignment: edited.alignment === opened.alignment ? current.alignment : edited.alignment,
    conditionIds: [...current.conditionIds.filter((id) => !removedConditions.includes(id)), ...addedConditions],
    adjustments: [
      ...current.adjustments.filter((item) => !removedAdjustments.has(String(item.id)) && !changedAdjustments.some((next) => next.id === item.id)),
      ...changedAdjustments,
    ],
  };
}
