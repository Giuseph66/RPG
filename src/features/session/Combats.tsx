import { useMemo } from "react";

import { Button } from "@components/ui";
import type { CampaignSession, EncounterCombatant, EncounterState, SessionCombat } from "@domain/session";
import { ArrowCounterClockwise, CaretDown, Sword, UsersThree } from "@phosphor-icons/react";

import { encounterKey, orderCombatants } from "./encounter-order";
import { EncounterBoard, type CombatOption } from "./EncounterBoard";
import type { SessionCharacterOption, SessionPanelProps } from "./types";
import styles from "./session.module.css";

const NPC_LABEL: Record<string, string> = { enemy: "Ameaça", animal: "Animal", unknown: "Criatura" };

export interface CombatsProps {
  readonly item: CampaignSession;
  readonly characters: readonly SessionCharacterOption[];
  /** Quem está marcado na presença da sessão: é o grupo que entra em todo combate novo. */
  readonly present: readonly SessionCharacterOption[];
  /** Mestre: todas as criaturas da campanha. Jogador: só as que o mestre revelou a ele. */
  readonly npcs: NonNullable<SessionPanelProps["npcs"]>;
  readonly canManage: boolean;
  readonly onSave: (encounter: EncounterState) => Promise<void>;
  readonly onFinish: () => void;
  readonly onReopen: (combatId: SessionCombat["id"]) => void;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Combates da sessão: o de agora, ou o botão de começar outro, e o histórico dos que já acabaram. */
export function Combats({ item, characters, present, npcs, canManage, onSave, onFinish, onReopen }: CombatsProps) {
  const options = useMemo<readonly CombatOption[]>(() => [
    ...characters.map((character) => ({ key: `character:${character.id}`, name: character.name, label: "Personagem", ...(character.initiative === undefined ? {} : { bonus: character.initiative }), ...(character.hitPoints ? { hitPoints: character.hitPoints } : {}) })),
    ...npcs.map((npc) => ({ key: `npc:${npc.id}`, name: npc.name, label: NPC_LABEL[npc.kind ?? ""] ?? "NPC" })),
  ], [characters, npcs]);
  const known = useMemo(() => new Set(options.map((option) => option.key)), [options]);
  const nameOf = (key: string) => options.find((option) => option.key === key)?.name ?? (key.startsWith("character:") ? "Personagem fora da mesa" : "Criatura removida");
  // O jogador só vê quem ele conhece: uma criatura que o mestre não revelou não aparece, nem na ordem nem no histórico.
  const visible = (list: readonly EncounterCombatant[]) => canManage ? list : list.filter((entry) => known.has(encounterKey(entry)));

  const liveStored = item.status === "active" ? item.encounter : undefined;
  const live = liveStored && (canManage ? liveStored : { ...liveStored, combatants: visible(liveStored.combatants) });
  // Sessões encerradas antes de existir histórico ainda têm o último combate no campo do combate atual.
  const leftover: readonly SessionCombat[] = item.status === "ended" && item.encounter?.combatants.length
    ? [{ id: item.id, round: item.encounter.round, combatants: item.encounter.combatants, endedAt: item.endedAt ?? item.updatedAt }] : [];
  const history = [...(item.combats ?? []), ...leftover].map((combat) => ({ ...combat, combatants: visible(combat.combatants) })).filter((combat) => combat.combatants.length > 0 || canManage);
  if (item.status === "planned" || (!live && !history.length && (!canManage || item.status === "ended"))) return null;

  const begin = (base?: SessionCombat) => {
    const group: EncounterCombatant[] = present.map((character) => ({ entityType: "character", entityId: character.id, initiative: 0, waiting: true }));
    const creatures: EncounterCombatant[] = (base?.combatants ?? []).filter((entry) => entry.entityType === "npc" && npcs.some((npc) => npc.id === entry.entityId))
      .map((entry) => ({ entityType: "npc", entityId: entry.entityId, initiative: 0, waiting: true }));
    void onSave({ round: 1, combatants: [...group, ...creatures] });
  };
  const canBegin = canManage && item.status === "active" && !liveStored?.combatants.length;
  const busyFighting = canManage && item.status === "active" && Boolean(liveStored?.combatants.length);
  const sessionActive = canManage && item.status === "active";

  return <section className={styles.combats} aria-labelledby={`combats-title-${item.id}`}>
    <header className={styles.combatsHeading}>
      <div><h3 id={`combats-title-${item.id}`}>Combates</h3>{canBegin ? <p className={styles.hint}>{present.length ? "Quem está presente já entra na luta. Depois você coloca as criaturas." : "Marque a presença acima para o grupo já entrar na luta."}</p> : null}</div>
      {canBegin ? <Button onClick={() => begin()}><Sword size={17} aria-hidden="true" /> Iniciar combate</Button> : null}
    </header>

    {live ? <EncounterBoard title={`Combate ${history.length + 1}`} stored={live} options={options} nameOf={nameOf} onSave={onSave} onFinish={onFinish} canManage={canManage} /> : null}

    {history.length ? <>
      <h4 className={styles.pastHeading}>Combates encerrados <span>{history.length}</span></h4>
      <ol className={styles.combatHistory} aria-label="Combates encerrados">{history.map((combat, index) => ({ combat, number: index + 1 })).reverse().map(({ combat, number }) => {
        const creatures = combat.combatants.filter((entry) => entry.entityType === "npc").map((entry) => nameOf(encounterKey(entry)));
        const ordered = orderCombatants(combat.combatants);
        return <li key={String(combat.id)}><details>
          <summary>
            <span className={styles.combatBadge} aria-hidden="true"><Sword size={18} weight="duotone" /></span>
            <span className={styles.combatCopy}>
              <strong>Combate {number}</strong>
              <span className={styles.combatMeta}><span>{plural(combat.round, "rodada", "rodadas")}</span><span><UsersThree size={14} aria-hidden="true" /> {plural(combat.combatants.length, "participante", "participantes")}</span></span>
              {creatures.length ? <span className={styles.combatFoes}>Contra {creatures.join(", ")}</span> : null}
            </span>
            <CaretDown className={styles.caret} size={18} aria-hidden="true" />
          </summary>
          <div className={styles.pastBody}>
            <ol className={styles.pastOrder}>{ordered.map((entry, position) => <li key={encounterKey(entry)}><span className={styles.pastPosition}>{entry.waiting ? "–" : position + 1}</span><span className={styles.pastName}>{nameOf(encounterKey(entry))}</span><span className={styles.pastScore}><span className={styles.visuallyHidden}>Iniciativa </span>{entry.waiting ? "–" : entry.initiative}</span></li>)}</ol>
            {sessionActive && combat.id !== item.id ? <div className={styles.pastActions}>
              <Button size="sm" variant="secondary" disabled={busyFighting} onClick={() => onReopen(combat.id)}><ArrowCounterClockwise size={16} aria-hidden="true" /> Reabrir combate</Button>
              <Button size="sm" variant="ghost" disabled={busyFighting} onClick={() => begin(combat)}>Novo combate com estas criaturas</Button>
              {busyFighting ? <p className={styles.hint}>Encerre o combate de agora para reabrir ou repetir um combate antigo.</p> : null}
            </div> : null}
          </div>
        </details></li>;
      })}</ol>
    </> : null}
  </section>;
}
