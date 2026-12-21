import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { ArrowsDownUp, CaretDown, Check } from "@phosphor-icons/react";

import { SORT_OPTIONS, type CreatureSort } from "./sorting";
import styles from "./creatures.module.css";

/**
 * Lista suspensa própria (no lugar do `<select>` nativo): visual do app, teclado completo
 * (setas, Home/End, Enter/Espaço, Esc) e fecha ao tocar fora. O foco fica no botão; o item ativo vai em `aria-activedescendant`.
 */
export function SortMenu({ value, onChange, open, onOpenChange, triggerRef }: {
  readonly value: CreatureSort;
  readonly onChange: (value: CreatureSort) => void;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(0, SORT_OPTIONS.findIndex((option) => option.value === value));
  const [active, setActive] = useState(selectedIndex);
  const label = SORT_OPTIONS[selectedIndex].label;

  useEffect(() => { if (open) setActive(selectedIndex); }, [open, selectedIndex]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) onOpenChange(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open, onOpenChange]);

  const pick = (index: number) => {
    onChange(SORT_OPTIONS[index].value);
    onOpenChange(false);
    triggerRef.current?.focus();
  };
  const last = SORT_OPTIONS.length - 1;
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const move = (next: number) => { event.preventDefault(); if (open) setActive(next); else onOpenChange(true); };
    if (event.key === "ArrowDown") move(Math.min(active + 1, last));
    else if (event.key === "ArrowUp") move(Math.max(active - 1, 0));
    else if (event.key === "Home" && open) move(0);
    else if (event.key === "End" && open) move(last);
    else if ((event.key === "Enter" || event.key === " ") && open) { event.preventDefault(); pick(active); }
    else if (event.key === "Escape" && open) { event.preventDefault(); event.stopPropagation(); onOpenChange(false); }
    else if (event.key === "Tab" && open) onOpenChange(false);
  };

  return <div ref={root} className={styles.sortMenuRoot}>
    <button ref={triggerRef} type="button" className={styles.sortTrigger} title="Ordenar por" aria-label={`Ordenar por: ${label}`}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-activedescendant={open ? `${listId}-${active}` : undefined}
      onClick={() => onOpenChange(!open)} onKeyDown={onKeyDown}>
      <ArrowsDownUp size={16} aria-hidden="true" />
      <span>{label}</span>
      <CaretDown size={14} weight="bold" aria-hidden="true" data-open={open || undefined} />
    </button>
    {open ? <ul id={listId} role="listbox" aria-label="Ordenar por" className={styles.sortMenu}>
      {SORT_OPTIONS.map((option, index) => <li key={option.value} id={`${listId}-${index}`} role="option" aria-selected={option.value === value} data-active={index === active || undefined}
        onPointerEnter={() => setActive(index)} onClick={() => pick(index)}>
        <span>{option.label}</span>{option.value === value ? <Check size={16} weight="bold" aria-hidden="true" /> : null}
      </li>)}
    </ul> : null}
  </div>;
}
