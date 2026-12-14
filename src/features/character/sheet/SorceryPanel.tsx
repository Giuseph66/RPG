import { useState } from "react";

import type { Character } from "@domain/contracts/character";
import { SLOT_CREATION_COST, adjustSorceryPoints, chosenMetamagic, convertPointsToSlot, convertSlotToPoints, metamagicCost, spendMetamagic, type MetamagicInfo, type SorceryResult } from "@domain/spells/sorcery";

import styles from "./character-sheet.module.css";

export interface SorceryPanelProps {
  readonly character: Character;
  readonly resourceStateId: string;
  readonly capacity: number | undefined;
  readonly canEdit: boolean;
  /** Aplica uma transformação pura sobre a ficha gravada (persistência normal da ficha). */
  readonly onApply: (transform: (current: Character) => SorceryResult) => string;
}

const SPELL_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** Fonte de Magia e Metamagia: gasto manual de pontos, criação de espaços extras temporários e conversão. Pacto nunca é alterado. */
export function SorceryPanel({ character, resourceStateId, capacity, canEdit, onApply }: SorceryPanelProps) {
  const [message, setMessage] = useState<string>();
  const [spellLevel, setSpellLevel] = useState(1);
  const resource = character.resources.find((entry) => entry.id === resourceStateId);
  if (!resource || capacity === undefined) return null;
  const remaining = Math.max(0, capacity - resource.spent);
  const levels = Object.keys(SLOT_CREATION_COST).map(Number).sort((a, b) => a - b);
  const metamagic = chosenMetamagic(character);
  const run = (transform: (current: Character) => SorceryResult) => setMessage(onApply(transform));
  const slotsAt = (level: number) => character.spellSlots.filter((slot) => slot.kind === "spellcasting" && slot.slotLevel === level);
  const hasCasterSlots = character.spellSlots.some((slot) => slot.kind === "spellcasting");

  const costLabel = (info: MetamagicInfo) => (info.cost === "spell-level" ? "custo = círculo da magia (mín. 1)" : `${info.cost} ${info.cost === 1 ? "ponto" : "pontos"}`);

  return (
    <section className={styles.sorceryPanel} aria-label="Fonte de Magia">
      <h3 className={styles.spellColumnTitle}>Pontos de Feitiçaria<span>{remaining}/{capacity}</span></h3>
      <p className={styles.sorceryHint}>Saldo disponível: {remaining} de {capacity}. Recupera no descanso longo; gastos e conversões abaixo são sempre confirmados manualmente.</p>
      {metamagic.length > 0 ? (
        <>
          <h4 className={styles.spellColumnTitle}>Metamagia</h4>
          <p className={styles.sorceryHint}>Gaste pontos só quando aplicar a opção a uma magia; nada é cobrado automaticamente.</p>
          {metamagic.map((info) => {
            const cost = metamagicCost(info, spellLevel);
            const variable = info.cost === "spell-level";
            return (
              <div className={styles.sorceryRow} key={info.id}>
                <span className={styles.sorceryMeta}><strong>{info.name}</strong><small>{costLabel(info)}</small></span>
                {canEdit ? (
                  <>
                    {variable ? (
                      <label>
                        Círculo{" "}
                        <select aria-label={`Círculo da magia para ${info.name}`} value={spellLevel} onChange={(event) => setSpellLevel(Number(event.target.value))}>
                          {SPELL_LEVELS.map((level) => <option key={level} value={level}>{level === 0 ? "Truque" : `${level}º`}</option>)}
                        </select>
                      </label>
                    ) : null}
                    <button type="button" className={styles.moreLink} disabled={cost === undefined || remaining < cost} aria-label={`Gastar ${cost ?? "?"} ponto(s) em ${info.name}`} onClick={() => run((current) => spendMetamagic(current, { resourceStateId, capacity, optionId: info.id, ...(variable ? { spellLevel } : {}) }))}>Gastar (−{cost ?? "?"})</button>
                  </>
                ) : null}
              </div>
            );
          })}
        </>
      ) : null}
      {canEdit ? (
        <>
          <div className={styles.sorceryRow}>
            <button type="button" className={styles.moreLink} disabled={remaining < 1} onClick={() => run((current) => adjustSorceryPoints(current, { resourceStateId, capacity, delta: 1 }))}>Gastar 1 ponto</button>
            <button type="button" className={styles.moreLink} disabled={resource.spent < 1} onClick={() => run((current) => adjustSorceryPoints(current, { resourceStateId, capacity, delta: -1 }))}>Recuperar 1 ponto</button>
          </div>
          <p className={styles.sorceryHint}>Criar espaço adiciona um espaço extra temporário (some no descanso longo); não recupera um espaço gasto.</p>
          {levels.map((level) => {
            const cost = SLOT_CREATION_COST[level];
            const canCreate = hasCasterSlots && remaining >= cost;
            const canSacrifice = resource.spent > 0 && slotsAt(level).some((slot) => slot.spent < 1);
            return (
              <div className={styles.sorceryRow} key={level}>
                <span>{level}º círculo</span>
                <button type="button" className={styles.moreLink} disabled={!canCreate} aria-label={`Criar espaço de ${level}º círculo por ${cost} pontos`} onClick={() => run((current) => convertPointsToSlot(current, { resourceStateId, capacity, slotLevel: level }))}>Criar (−{cost})</button>
                <button type="button" className={styles.moreLink} disabled={!canSacrifice} aria-label={`Converter espaço de ${level}º círculo em ${level} pontos`} onClick={() => run((current) => convertSlotToPoints(current, { resourceStateId, capacity, slotLevel: level }))}>Converter (+{level})</button>
              </div>
            );
          })}
        </>
      ) : null}
      {message ? <p className={styles.muted} role="status">{message}</p> : null}
    </section>
  );
}
