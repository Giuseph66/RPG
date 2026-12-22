import { useEffect, useMemo, useState } from "react";
import { EyeIcon as Eye } from "@phosphor-icons/react";

import { AppModal, InlineStatus } from "@components/ui";
import type { Character } from "@domain/contracts/character";
import type { RulePack } from "@domain/contracts/definitions/rulepack";
import type { Uuid } from "@domain/contracts/ids";
import { CharacterSheet } from "@features/character/sheet";
import type { SightingBeast } from "@features/character/sheet/types";
import { Inventory } from "@features/inventory";
import { useCharacterCustomItems } from "./campaign-items-route";
import { carryingFor, conditionOptionsFor, equipmentInfo, hasDruidLevelTwo, inventoryViewsFor, spellInfoFor, spellOptionsFor, traitRowsFor } from "./character-route-data";
import type { FeatureRegistry } from "./feature-registry";
import styles from "./character-view-modal.module.css";

export interface CharacterViewModalProps {
  readonly registry: FeatureRegistry;
  readonly pack?: RulePack;
  readonly characterId: Uuid;
  /** Muda a cada leitura do sync: a ficha aberta acompanha o jogador. */
  readonly syncHydration?: object;
  readonly onClose: () => void;
}

/**
 * Ficha completa só para leitura, para o mestre. Lê com `get`: `select` trocaria o personagem ativo,
 * e o serviço de edição (que grava no ativo) nunca chega à ficha nem ao inventário.
 */
export function CharacterViewModal({ registry, pack, characterId, syncHydration, onClose }: CharacterViewModalProps) {
  const [character, setCharacter] = useState<Character>();
  const [error, setError] = useState<string>();
  const service = registry.character.service;
  useEffect(() => {
    let active = true;
    void service.get(characterId).then((loaded) => {
      if (!active) return;
      if (loaded.ok) { setCharacter(loaded.value); setError(undefined); }
      else setError(loaded.error.message);
    }, () => { if (active) setError("Não foi possível abrir a ficha. Feche e tente de novo."); });
    return () => { active = false; };
  }, [service, characterId, syncHydration]);

  return (
    <AppModal open fullScreen title={character ? `Ficha de ${character.name || "personagem sem nome"}` : "Ficha do personagem"} onClose={onClose} className={styles.dialog} headerActions={<span className={styles.badge}><Eye size={16} aria-hidden="true" /> Só leitura</span>}>
      {error ? <InlineStatus tone="error" assertive>{error}</InlineStatus> : null}
      {character ? <CharacterView registry={registry} pack={pack} character={character} syncHydration={syncHydration} /> : error ? null : <InlineStatus tone="info">Carregando ficha…</InlineStatus>}
    </AppModal>
  );
}

function CharacterView({ registry, pack, character, syncHydration }: { readonly registry: FeatureRegistry; readonly pack?: RulePack; readonly character: Character; readonly syncHydration?: object }) {
  const { summaryById } = useCharacterCustomItems(registry, character, undefined, false, undefined, syncHydration);
  const wildShape = registry.creatures?.wildShape;
  const druid = Boolean(wildShape && hasDruidLevelTwo(character, pack));
  const beasts = useMemo<readonly SightingBeast[]>(() => {
    const listed = druid ? wildShape?.listCatalog({ selectedSupplementIds: character.selectedSupplementIds }) : undefined;
    return listed?.ok ? listed.value.map((creature) => ({ id: String(creature.id), name: creature.name, origin: "book" as const })) : [];
  }, [druid, wildShape, character]);
  const effectiveCharacter = wildShape?.effective(character) ?? character;
  const { derived } = registry.character.bindSheetProps({ character: effectiveCharacter });
  const { service: _service, ...sheet } = registry.character.bindSheetProps({
    character,
    effectiveCharacter,
    ...(derived ? { derived } : {}),
    traitRows: traitRowsFor(pack, character),
    equipmentInfo: (entityId) => equipmentInfo(pack, entityId),
    spellOptions: spellOptionsFor(character, pack),
    spellInfo: spellInfoFor(pack),
    conditionOptions: conditionOptionsFor(pack),
    ...(druid ? { wildShape: { eligibleBeasts: [], bookBeasts: beasts, supplementBeasts: [] } } : {}),
  });
  return (
    <div className={styles.content}>
      <CharacterSheet {...sheet} readOnly />
      <Inventory readOnly items={inventoryViewsFor(character, pack, summaryById)} currency={character.currency} carrying={carryingFor(character, derived, pack)} />
    </div>
  );
}
