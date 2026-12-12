import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CaretDown, Check } from "@phosphor-icons/react";
import styles from "./filter-select.module.css";

export interface FilterOption {
  readonly value: string;
  readonly label: string;
}

/** O que o botão mostra: "Todos", o único escolhido, dois nomes ou "N escolhidos". */
function summary(labels: readonly string[], allLabel: string, countLabel: (count: number) => string): string {
  if (labels.length === 0) return allLabel;
  if (labels.length <= 2) return labels.join(", ");
  return countLabel(labels.length);
}

/**
 * Seleção múltipla no tema do app (listbox com `aria-multiselectable`). A lista fica aberta enquanto se marca;
 * a primeira linha ("Todos…") limpa tudo. Setas, Home/End, Espaço/Enter marcam, Esc fecha, a inicial pula.
 */
export function FilterSelect({ label, allLabel, values, options, countLabel, onChange }: {
  readonly label: string;
  /** Primeira linha da lista e texto do botão quando nada está marcado. */
  readonly allLabel: string;
  readonly values: readonly string[];
  readonly options: readonly FilterOption[];
  readonly countLabel: (count: number) => string;
  readonly onChange: (values: readonly string[]) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  // Linha 0 é "Todos"; as opções reais começam na 1.
  const rows: readonly FilterOption[] = [{ value: "", label: allLabel }, ...options];
  const chosen = new Set(values);
  const chosenLabels = options.filter((option) => chosen.has(option.value)).map((option) => option.label);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  const close = (restoreFocus = true) => { setOpen(false); if (restoreFocus) buttonRef.current?.focus(); };
  const toggle = (index: number) => {
    if (index === 0) { if (values.length) onChange([]); return; }
    const option = rows[index];
    if (!option) return;
    // Mantém a ordem das opções (ND 1/8 antes de ND 1), não a ordem do clique.
    onChange(options.map((item) => item.value).filter((value) => value === option.value ? !chosen.has(value) : chosen.has(value)));
  };

  const jumpByLetter = (key: string) => {
    const now = Date.now();
    const plain = (text: string) => text.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
    typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + key, at: now };
    const match = rows.findIndex((row, index) => index > 0 && plain(row.label).startsWith(plain(typed.current.text)));
    if (match >= 0) setActive(match);
  };

  const onButtonKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) { event.preventDefault(); setActive(0); setOpen(true); }
  };
  const onListKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const last = rows.length - 1;
    const moves: Record<string, () => number> = {
      ArrowDown: () => Math.min(last, active + 1), ArrowUp: () => Math.max(0, active - 1),
      Home: () => 0, End: () => last, PageDown: () => Math.min(last, active + 6), PageUp: () => Math.max(0, active - 6),
    };
    if (moves[event.key]) { event.preventDefault(); setActive(moves[event.key]!()); return; }
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(active); return; }
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); return; }
    if (event.key === "Tab") { close(false); return; }
    if (event.key.length === 1 && /\S/.test(event.key)) jumpByLetter(event.key);
  };

  return <div ref={rootRef} className={styles.root} data-open={open || undefined}>
    <span id={`${id}-label`} className={styles.label}>{label}</span>
    <button ref={buttonRef} type="button" className={styles.trigger} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-labelledby={`${id}-label ${id}-value`}
      onClick={() => (open ? close() : (setActive(0), setOpen(true)))} onKeyDown={onButtonKey}>
      <span id={`${id}-value`} className={styles.value}>{summary(chosenLabels, allLabel, countLabel)}</span>
      {values.length ? <span className={styles.count} aria-hidden="true">{values.length}</span> : null}
      <CaretDown className={styles.caret} size={15} weight="bold" aria-hidden="true" />
    </button>
    {open ? <div className={styles.popup}>
      <ul ref={listRef} id={`${id}-list`} className={styles.list} role="listbox" aria-multiselectable="true" tabIndex={-1} aria-labelledby={`${id}-label`} aria-activedescendant={`${id}-option-${active}`} onKeyDown={onListKey}>
        {rows.map((row, index) => {
          const selected = index === 0 ? values.length === 0 : chosen.has(row.value);
          return <li key={row.value || "all"} id={`${id}-option-${index}`} data-index={index} role="option" aria-selected={selected}
            className={[styles.option, index === 0 ? styles.allOption : ""].filter(Boolean).join(" ")} data-active={index === active || undefined}
            onPointerEnter={() => setActive(index)} onClick={() => { setActive(index); toggle(index); }}>
            <span className={styles.box} aria-hidden="true">{selected ? <Check size={12} weight="bold" /> : null}</span>
            <span className={styles.optionLabel}>{row.label}</span>
          </li>;
        })}
      </ul>
      <div className={styles.footer}>
        <span>{values.length ? `${values.length} marcado${values.length === 1 ? "" : "s"}` : "Nenhum filtro"}</span>
        <button type="button" onClick={() => close()}>Pronto</button>
      </div>
    </div> : null}
  </div>;
}
