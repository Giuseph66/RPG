import type { MouseEvent } from "react";
import { X } from "@phosphor-icons/react";
import type { DefinitionRef } from "@domain/contracts/ids";
import { EXHAUSTION_CONDITION_ID, EXHAUSTION_MAX_LEVEL } from "@domain/character/master-conditions";
import { conditionStyle } from "@features/character/sheet/condition-style";
import type { ConditionPin } from "./condition-pins";
import styles from "./collaboration.module.css";

export interface MasterConditionOption {
  readonly ref: DefinitionRef;
  readonly name: string;
}

export interface MasterConditionsFieldProps {
  readonly options: readonly MasterConditionOption[];
  readonly selectedIds: readonly string[];
  readonly exhaustionLevel: number;
  readonly onChangeIds: (next: readonly string[]) => void;
  readonly onChangeLevel: (level: number) => void;
  /** Explicações fixadas (cards ao lado do diálogo) e o clique que as abre. */
  readonly pins: readonly ConditionPin[];
  readonly onTogglePin: (id: string) => void;
  /** Só no desktop: sem ele, botão direito e meio ficam com o comportamento de sempre. */
  readonly pinsEnabled: boolean;
}

const LEVELS = Array.from({ length: EXHAUSTION_MAX_LEVEL }, (_, index) => index + 1);

/** Condições aplicadas pelo mestre: o que está ativo em cima, o que falta embaixo, e o nível de exaustão junto da condição. */
export function MasterConditionsField({ options, selectedIds, exhaustionLevel, onChangeIds, onChangeLevel, pins, onTogglePin, pinsEnabled }: MasterConditionsFieldProps) {
  const byId = new Map(options.map((option) => [String(option.ref.entityId), option]));
  const active = selectedIds.flatMap((id) => {
    const option = byId.get(id);
    return option ? [{ id, option }] : [];
  });
  const available = options.filter((option) => !selectedIds.includes(String(option.ref.entityId)));
  const add = (id: string) => onChangeIds([...selectedIds, id]);
  const remove = (id: string) => onChangeIds(selectedIds.filter((entry) => entry !== id));
  const pinOf = (id: string) => pins.find((pin) => pin.id === id)?.dock;

  /** Botão direito ou do meio fixa a explicação. Sem `pinsEnabled`, nada muda. */
  function pinHandlers(id: string) {
    if (!pinsEnabled) return {};
    return {
      onContextMenu: (event: MouseEvent<HTMLElement>) => { event.preventDefault(); onTogglePin(id); },
      // `auxclick` do botão do meio (o direito já é tratado acima); sem isso o clique do meio aplicaria a condição.
      onAuxClick: (event: MouseEvent<HTMLElement>) => { if (event.button === 1) { event.preventDefault(); onTogglePin(id); } },
      // Evita o rolamento automático do navegador com o botão do meio.
      onMouseDown: (event: MouseEvent<HTMLElement>) => { if (event.button === 1) event.preventDefault(); },
    };
  }

  return (
    <fieldset className={styles.conditionsField}>
      <legend>Condições</legend>
      <p className={styles.conditionsHint}>
        Só você aplica e retira. O jogador vê as condições na ficha, sem poder mudá-las.
        {pinsEnabled ? " Botão direito ou do meio: fixa a explicação da regra ao lado." : null}
      </p>

      {options.length === 0 ? <p className={styles.conditionsHint}>As condições aparecem quando o catálogo de regras estiver carregado.</p> : null}

      <h4 className={styles.conditionsHeading}>Ativas <span>{active.length}</span></h4>
      {active.length === 0 ? <p className={styles.conditionsEmpty}>Nenhuma condição ativa.</p> : (
        <ul className={styles.activeList}>
          {active.map(({ id, option }) => {
            const style = conditionStyle(id);
            const isExhaustion = id === EXHAUSTION_CONDITION_ID;
            const dock = pinOf(id);
            return (
              <li key={id} className={styles.activeRow} data-tone={style.tone} data-kind={isExhaustion ? "level" : undefined}>
                <div className={styles.activeTop}>
                  <span className={styles.activeName} data-pinned={dock} title={pinsEnabled ? "Botão direito ou do meio: fixar a explicação" : undefined} {...pinHandlers(id)}>
                    <style.Icon size={16} weight="duotone" aria-hidden="true" />{option.name}
                  </span>
                  <button type="button" className={styles.activeRemove} aria-label={`Remover ${option.name}`} onClick={() => remove(id)}><X size={14} aria-hidden="true" /></button>
                </div>
                {isExhaustion ? (
                  <div className={styles.levelPicker} role="group" aria-label={`Nível de ${option.name}`}>
                    <span className={styles.levelPickerLabel}>Nível</span>
                    {LEVELS.map((level) => (
                      <button key={level} type="button" className={styles.levelButton} aria-pressed={exhaustionLevel === level} aria-label={`Nível ${level} de ${EXHAUSTION_MAX_LEVEL}`} onClick={() => onChangeLevel(level)}>{level}</button>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {available.length > 0 ? (
        <>
          <h4 className={styles.conditionsHeading}>Aplicar</h4>
          <div className={styles.addGrid}>
            {available.map((option) => {
              const id = String(option.ref.entityId);
              const style = conditionStyle(id);
              const dock = pinOf(id);
              return (
                <button key={id} type="button" className={styles.addChip} data-tone={style.tone} data-pinned={dock} aria-label={`Aplicar ${option.name}`} title={pinsEnabled ? "Botão direito ou do meio: fixar a explicação" : undefined} onClick={() => add(id)} {...pinHandlers(id)}>
                  <style.Icon size={14} weight="duotone" aria-hidden="true" />{option.name}
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </fieldset>
  );
}
