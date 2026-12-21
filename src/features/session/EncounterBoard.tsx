import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { EncounterCombatant, EncounterState } from "@domain/session";
import { Button, Input } from "@components/ui";
import { Crown, DotsSixVertical, FlagCheckered, Plus, SkipForward, X } from "@phosphor-icons/react";
import { CombatName } from "./CombatName";
import { VisibilitySwitch } from "./VisibilitySwitch";
import { encounterKey, moveWithinTie, orderCombatants, tieRange } from "./encounter-order";
import styles from "./session.module.css";

interface Drag {
  readonly key: string;
  readonly from: number;
  readonly to: number;
  readonly offset: number;
  /** Altura de uma linha com o espaço até a próxima: quanto as vizinhas abrem caminho. */
  readonly step: number;
}

export interface CombatOption {
  readonly key: string;
  readonly name: string;
  readonly label: string;
  /** Bônus de iniciativa da ficha, para lembrar na hora de somar o dado. */
  readonly bonus?: number;
  readonly hitPoints?: { readonly current: number; readonly maximum?: number };
}

/** Iniciativa na própria linha: Enter grava e pula para o próximo que ainda não disse a sua. */
function InitiativeField({ combatant, name, onCommit }: { readonly combatant: EncounterCombatant; readonly name: string; readonly onCommit: (initiative: number | undefined) => void }) {
  const [text, setText] = useState<string>();
  const commit = () => {
    if (text === undefined) return;
    setText(undefined);
    const value = Number(text);
    if (text.trim() === "") { if (!combatant.waiting) onCommit(undefined); } else if (Number.isInteger(value) && (combatant.waiting || value !== combatant.initiative)) onCommit(value);
  };
  return <input type="number" step={1} className={styles.initiativeInput} aria-label={`Iniciativa de ${name}`} data-waiting={combatant.waiting} placeholder="?" value={text ?? (combatant.waiting ? "" : String(combatant.initiative))}
    onChange={(event) => setText(event.currentTarget.value)} onFocus={(event) => event.currentTarget.select()} onBlur={commit}
    onKeyDown={(event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const waiting = [...(event.currentTarget.closest("ol")?.querySelectorAll<HTMLInputElement>("input[data-waiting]") ?? [])];
      const next = waiting.slice(waiting.indexOf(event.currentTarget) + 1).concat(waiting).find((field) => field !== event.currentTarget);
      if (next) next.focus(); else event.currentTarget.blur();
    }} />;
}

export function EncounterBoard({ title, defaultTitle, stored, options, nameOf, onSave, onFinish, canManage, visible, onVisible }: {
  /** Nome mostrado: o do mestre, ou "Combate N". */
  readonly title: string;
  /** Nome padrão, para o campo voltar a ele quando o mestre apaga o nome. */
  readonly defaultTitle: string;
  readonly stored: EncounterState;
  readonly options: readonly CombatOption[];
  readonly nameOf: (key: string) => string;
  readonly onSave: (encounter: EncounterState) => Promise<void>;
  readonly onFinish: () => void;
  readonly canManage: boolean;
  readonly visible: boolean;
  readonly onVisible: (visible: boolean) => void;
}) {
  const [selected, setSelected] = useState("");
  const [initiative, setInitiative] = useState("");
  // Estado já mostrado e ainda sendo gravado: a tela responde na hora, e duas mudanças seguidas partem uma da outra.
  const pending = useRef<EncounterState>(undefined);
  const changes = useRef(0);
  const [, setShown] = useState(0);
  const [drag, setDrag] = useState<Drag>();
  const start = useRef<{ readonly y: number; readonly tops: readonly number[]; readonly first: number; readonly last: number }>(undefined);
  const list = useRef<HTMLOListElement>(null);
  const refocus = useRef<string>(undefined);
  const encounter = pending.current ?? stored;

  function change(update: (current: EncounterState) => EncounterState) {
    const token = ++changes.current;
    const next = update(pending.current ?? stored);
    pending.current = next;
    setShown(token);
    void onSave(next).finally(() => { if (token === changes.current) { pending.current = undefined; setShown(-token); } });
  }
  const ordered = useMemo(() => orderCombatants(encounter.combatants), [encounter.combatants]);
  const hasTie = ordered.some((_, index) => { const { first, last } = tieRange(ordered, index); return last > first; });

  const available = options.filter((option) => !ordered.some((entry) => encounterKey(entry) === option.key));
  const waiting = ordered.filter((entry) => entry.waiting).length;
  const ready = ordered.length - waiting;

  const nextTurn = () => change((current) => {
    const turns = orderCombatants(current.combatants).filter((entry) => !entry.waiting);
    const index = turns.findIndex((entry) => encounterKey(entry) === current.activeCombatantKey);
    if (!turns.length) return current;
    return { ...current, round: current.round + (index === turns.length - 1 && index >= 0 ? 1 : 0), activeCombatantKey: encounterKey(turns[(index + 1) % turns.length]!) };
  });
  const add = () => {
    const option = available.find((candidate) => candidate.key === selected);
    const score = initiative.trim() === "" ? undefined : Number(initiative);
    if (!option || (score !== undefined && !Number.isInteger(score))) return;
    const [entityType, entityId] = option.key.split(":") as [EncounterCombatant["entityType"], EncounterCombatant["entityId"]];
    change((current) => ({ ...current, combatants: [...current.combatants, { entityType, entityId, ...(score === undefined ? { initiative: 0, waiting: true as const } : { initiative: score }) }] }));
    setSelected(""); setInitiative("");
  };
  const setScore = (key: string, score: number | undefined) => change((current) => ({ ...current, combatants: current.combatants.map((entry) => encounterKey(entry) !== key ? entry
    : { entityType: entry.entityType, entityId: entry.entityId, ...(score === undefined ? { initiative: 0, waiting: true as const } : { initiative: score }) }) }));
  const remove = (key: string) => change((current) => ({ ...current, combatants: current.combatants.filter((entry) => encounterKey(entry) !== key), activeCombatantKey: current.activeCombatantKey === key ? undefined : current.activeCombatantKey }));
  const move = (from: number, to: number) => {
    const combatants = moveWithinTie(ordered, from, to);
    if (combatants !== ordered) change((current) => ({ ...current, combatants }));
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>, index: number) => {
    if (event.button !== 0 || !list.current) return;
    const tops = [...list.current.children].map((row) => (row as HTMLElement).offsetTop);
    const { first, last } = tieRange(ordered, index);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    start.current = { y: event.clientY, tops, first, last };
    setDrag({ key: encounterKey(ordered[index]!), from: index, to: index, offset: 0, step: tops[first + 1]! - tops[first]! });
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const origin = start.current;
    if (!drag || !origin) return;
    const home = origin.tops[drag.from]!;
    // A linha não sai do empate: acima e abaixo a iniciativa é outra.
    const offset = Math.min(Math.max(event.clientY - origin.y, origin.tops[origin.first]! - home), origin.tops[origin.last]! - home);
    let to = drag.from;
    for (let index = origin.first; index <= origin.last; index += 1) if (Math.abs(origin.tops[index]! - home - offset) < Math.abs(origin.tops[to]! - home - offset)) to = index;
    setDrag({ ...drag, offset, to });
  };
  const endDrag = (commit: boolean) => {
    if (drag && commit) move(drag.from, drag.to);
    start.current = undefined;
    setDrag(undefined);
  };
  const onHandleKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const to = event.key === "ArrowUp" ? index - 1 : event.key === "ArrowDown" ? index + 1 : undefined;
    if (to === undefined) return;
    event.preventDefault();
    const { first, last } = tieRange(ordered, index);
    if (to < first || to > last) return;
    refocus.current = encounterKey(ordered[index]!);
    move(index, to);
  };
  // Mover a linha no documento tira o foco da alça; quem usa teclado continua de onde estava.
  useEffect(() => {
    if (!refocus.current) return;
    list.current?.querySelector<HTMLElement>(`[data-handle="${refocus.current}"]`)?.focus();
    refocus.current = undefined;
  }, [ordered]);

  const shift = (index: number): number => {
    if (!drag) return 0;
    if (index === drag.from) return drag.offset;
    if (drag.to > drag.from && index > drag.from && index <= drag.to) return -drag.step;
    if (drag.to < drag.from && index < drag.from && index >= drag.to) return drag.step;
    return 0;
  };

  return <div className={styles.encounter}>
    <header className={styles.encounterHeading}>
      <h4>{canManage ? <CombatName value={encounter.name ?? ""} fallback={defaultTitle} onCommit={(name) => change((current) => { const { name: _old, ...rest } = current; return name ? { ...rest, name } : rest; })} /> : title}</h4><span className={styles.headerEnd}>{canManage ? <VisibilitySwitch visible={visible} onChange={onVisible} /> : null}<span className={styles.roundBadge}>Rodada <strong>{encounter.round}</strong></span></span></header>
    {canManage && available.length ? <form className={styles.encounterAdd} onSubmit={(event) => { event.preventDefault(); add(); }}>
      <label><span>Colocar na luta</span><select value={selected} onChange={(event) => setSelected(event.currentTarget.value)}><option value="">Personagem ou criatura</option>{available.map((option) => <option key={option.key} value={option.key}>{option.name} · {option.label}</option>)}</select></label>
      <Input label="Iniciativa" type="number" step={1} value={initiative} onChange={(event) => setInitiative(event.currentTarget.value)} placeholder="Depois" />
      <Button type="submit" size="sm" disabled={!selected || (initiative.trim() !== "" && !Number.isInteger(Number(initiative)))}><Plus size={16} aria-hidden="true" /> Adicionar</Button>
    </form> : null}
    {canManage && waiting ? <p className={styles.tieHint}>{waiting === 1 ? "Falta 1 iniciativa." : `Faltam ${waiting} iniciativas.`} Digite na linha de cada um; a ordem se arruma sozinha.</p> : null}
    {canManage && hasTie ? <p className={styles.tieHint}><DotsSixVertical size={18} weight="bold" aria-hidden="true" /> Empate na iniciativa: arraste para escolher quem age antes.</p> : null}
    {ordered.length ? <ol ref={list} className={styles.turnOrder} data-dragging={drag ? true : undefined}>{ordered.map((combatant, index) => {
      const key = encounterKey(combatant);
      const option = options.find((candidate) => candidate.key === key);
      const active = encounter.activeCombatantKey === key;
      const { first, last } = tieRange(ordered, index);
      const offset = shift(index);
      const hitPoints = option?.hitPoints ? `PV ${option.hitPoints.current}${option.hitPoints.maximum === undefined ? "" : `/${option.hitPoints.maximum}`}` : undefined;
      const bonus = combatant.waiting && option?.bonus !== undefined ? `bônus ${option.bonus >= 0 ? "+" : "−"}${Math.abs(option.bonus)}` : undefined;
      return <li key={key} data-active={active || undefined} data-dragged={drag?.key === key || undefined} data-waiting={combatant.waiting} style={offset ? { transform: `translateY(${offset}px)` } : undefined}>
        {canManage && hasTie ? last > first ? <button type="button" className={styles.dragHandle} data-handle={key} aria-label={`Mover ${nameOf(key)} no empate de iniciativa ${combatant.initiative}. Posição ${index - first + 1} de ${last - first + 1}. Use as setas para cima e para baixo.`}
          onPointerDown={(event) => onPointerDown(event, index)} onPointerMove={onPointerMove} onPointerUp={() => endDrag(true)} onPointerCancel={() => endDrag(false)} onKeyDown={(event) => onHandleKey(event, index)}><DotsSixVertical size={22} weight="bold" aria-hidden="true" /></button> : <span className={styles.dragSpace} aria-hidden="true" /> : null}
        <span className={styles.turnNumber}>{combatant.waiting ? "–" : index + 1}</span>
        <span className={styles.turnCopy}><strong>{nameOf(key)}</strong><small>{active ? <span className={styles.activeTurn}><Crown size={14} aria-hidden="true" /> Em turno</span> : null}<span>{(canManage ? [option?.label, hitPoints, bonus] : [key.startsWith("npc:") ? option?.label : undefined]).filter(Boolean).join(" · ")}</span></small></span>
        {canManage ? <InitiativeField combatant={combatant} name={nameOf(key)} onCommit={(score) => setScore(key, score)} />
          : <span className={styles.initiativeValue}><span className={styles.visuallyHidden}>Iniciativa </span>{combatant.waiting ? "–" : combatant.initiative}</span>}
        {canManage ? <Button size="sm" variant="ghost" className={styles.removeCombatant} aria-label={"Tirar " + nameOf(key) + " da luta"} onClick={() => remove(key)}><X size={16} aria-hidden="true" /></Button> : null}
      </li>;
    })}</ol> : <p className={styles.empty}>Ninguém na luta ainda.</p>}
    {canManage ? <div className={styles.encounterActions}><Button size="sm" disabled={ready === 0} onClick={nextTurn}><SkipForward size={17} aria-hidden="true" /> {encounter.activeCombatantKey ? "Próximo turno" : "Começar turnos"}</Button><Button size="sm" variant="secondary" onClick={onFinish}><FlagCheckered size={16} aria-hidden="true" /> Encerrar combate</Button></div> : null}
  </div>;
}
