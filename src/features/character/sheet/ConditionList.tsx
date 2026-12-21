import { useState } from "react";
import { Minus, Plus, X } from "@phosphor-icons/react";
import { Badge, Button } from "@components/ui";
import type { ConditionInstance } from "@domain/contracts/character";
import type { DefinitionRef } from "@domain/contracts/ids";
import type { RuleHintProps } from "@features/compendium";
import { EXHAUSTION_MAX_LEVEL, exhaustionLevelOf, isExhaustion, isMasterCondition } from "@domain/character/master-conditions";
import { conditionStyle } from "./condition-style";
import styles from "./condition-list.module.css";

export interface ConditionListProps {
  readonly conditions: readonly ConditionInstance[];
  /** Condições que o próprio jogador pode marcar na ficha. */
  readonly options?: readonly { readonly ref: DefinitionRef; readonly name: string }[];
  /** Ficha editável pelo dono. Condições do mestre continuam travadas mesmo assim. */
  readonly canEdit: boolean;
  readonly nameOf: (ref: DefinitionRef) => string;
  readonly originOf: (condition: ConditionInstance) => string;
  readonly hintFor: (name: string) => RuleHintProps;
  readonly onChange: (next: readonly ConditionInstance[]) => void;
  readonly createCondition: (ref: DefinitionRef) => ConditionInstance;
}

export function ConditionList({ conditions, options, canEdit, nameOf, originOf, hintFor, onChange, createCondition }: ConditionListProps) {
  const [conditionToAdd, setConditionToAdd] = useState("");
  const available = (options ?? []).filter((option) => !conditions.some((entry) => entry.definitionRef.entityId === option.ref.entityId));
  const setLevel = (condition: ConditionInstance, level: number) => onChange(conditions.map((entry) => (entry.id === condition.id ? { ...entry, severity: level } : entry)));
  const addSelected = () => {
    const option = available.find((entry) => String(entry.ref.entityId) === conditionToAdd);
    if (!option) return;
    onChange([...conditions, createCondition(option.ref)]);
    setConditionToAdd("");
  };

  return (
    <div className={styles.root}>
      <h3>Condições ativas</h3>

      {conditions.length === 0 ? (
        <p className={styles.empty}>Nenhuma condição ativa.</p>
      ) : (
        <ul className={styles.list}>
          {conditions.map((condition) => {
            const name = nameOf(condition.definitionRef);
            const style = conditionStyle(String(condition.definitionRef.entityId));
            const locked = isMasterCondition(condition);
            const editable = canEdit && !locked;
            const level = exhaustionLevelOf(condition);
            return (
              <li key={condition.id} className={styles.row}>
                <div className={styles.main}>
                  <span {...hintFor(name)}>
                    <Badge tone={style.tone}><style.Icon size={14} weight="duotone" aria-hidden="true" />{name}</Badge>
                  </span>
                  <span className={styles.origin}>{originOf(condition)}</span>
                  {isExhaustion(condition) ? (
                    <span className={styles.levels} aria-label={`Nível de ${name}: ${level} de ${EXHAUSTION_MAX_LEVEL}`}>
                      {editable ? <button type="button" className={styles.step} aria-label={`Diminuir nível de ${name}`} disabled={level <= 1} onClick={() => setLevel(condition, level - 1)}><Minus size={14} aria-hidden="true" /></button> : null}
                      <span className={styles.pips} aria-hidden="true">{Array.from({ length: EXHAUSTION_MAX_LEVEL }, (_, index) => <span key={index} className={index < level ? styles.pipOn : styles.pipOff} />)}</span>
                      <small>{level}/{EXHAUSTION_MAX_LEVEL}</small>
                      {editable ? <button type="button" className={styles.step} aria-label={`Aumentar nível de ${name}`} disabled={level >= EXHAUSTION_MAX_LEVEL} onClick={() => setLevel(condition, level + 1)}><Plus size={14} aria-hidden="true" /></button> : null}
                    </span>
                  ) : null}
                </div>
                {editable ? <button type="button" className={styles.remove} aria-label={`Remover ${name}`} onClick={() => onChange(conditions.filter((entry) => entry.id !== condition.id))}><X size={16} aria-hidden="true" /></button> : null}
              </li>
            );
          })}
        </ul>
      )}

      {canEdit && available.length > 0 ? (
        <div className={styles.add}>
          <select aria-label="Condição para adicionar" value={conditionToAdd} onChange={(event) => setConditionToAdd(event.target.value)}>
            <option value="">Marcar condição…</option>
            {available.map((option) => <option key={String(option.ref.entityId)} value={String(option.ref.entityId)}>{option.name}</option>)}
          </select>
          <Button size="sm" variant="secondary" disabled={!conditionToAdd} onClick={addSelected}>Marcar</Button>
        </div>
      ) : null}
    </div>
  );
}
