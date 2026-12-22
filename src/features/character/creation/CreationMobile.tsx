import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CaretLeft, Check, CircleDashed, ListChecks, Warning, X } from "@phosphor-icons/react";

import { GlassSheet } from "@components/ui/Glass/GlassSheet";
import glassStyles from "@components/ui/Glass/Glass.module.css";
import handleStyles from "@components/layout/section-drawer.module.css";
import { useEdgeSwipe } from "@components/layout/useEdgeSwipe";

import type { GuideStep, StepNote, StepTone } from "./step-status";
import { signed, type SkillValue } from "./skills";
import { ABILITY_LABELS, SKILL_LABELS } from "./mapping";
import styles from "./creation-mobile.module.css";

const MOBILE = "(max-width: 767px)";
const TIP_KEY = "rpg.creation-guide-tip";
const TONE_LABELS: Readonly<Record<StepTone, string>> = { conflict: "com conflito", missing: "falta escolher", done: "ok", idle: "" };

/** Mesma largura em que a navegação vira barra inferior. */
export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.(MOBILE).matches));
  useEffect(() => {
    const list = window.matchMedia?.(MOBILE);
    if (!list) return undefined;
    const update = () => setMobile(list.matches);
    list.addEventListener?.("change", update);
    return () => list.removeEventListener?.("change", update);
  }, []);
  return mobile;
}

function ToneIcon({ tone, size = 14 }: { readonly tone: StepTone; readonly size?: number }) {
  if (tone === "conflict") return <Warning className={styles.toneConflict} size={size} weight="fill" aria-hidden="true" />;
  if (tone === "missing") return <CircleDashed className={styles.toneMissing} size={size} weight="bold" aria-hidden="true" />;
  if (tone === "done") return <Check className={styles.toneDone} size={size} weight="bold" aria-hidden="true" />;
  return null;
}

export interface GuideStepInfo {
  readonly step: GuideStep;
  readonly label: string;
  readonly tone: StepTone;
  readonly notes: readonly StepNote[];
}

/** Barra fixa no topo: onde estou, o que está errado em cada etapa e o atalho para o guia. */
export function MobileStepBar({ steps, current, attention, onStep, onOpenGuide }: {
  readonly steps: readonly GuideStepInfo[];
  readonly current: GuideStep;
  readonly attention: number;
  readonly onStep: (step: GuideStep) => void;
  readonly onOpenGuide: () => void;
}) {
  const index = Math.max(0, steps.findIndex((entry) => entry.step === current));
  const list = useRef<HTMLOListElement>(null);
  // A etapa atual fica centralizada na faixa, sem mexer na rolagem da página.
  useEffect(() => {
    const scroller = list.current;
    const chip = scroller?.querySelector<HTMLElement>("[aria-current='step']");
    if (scroller && chip) scroller.scrollLeft = chip.offsetLeft - (scroller.clientWidth - chip.offsetWidth) / 2;
  }, [current]);
  return <nav className={styles.bar} aria-label="Etapas da criação">
    <div className={styles.barTop}>
      <button type="button" className={styles.round} aria-label="Etapa anterior" disabled={index === 0} onClick={() => onStep(steps[index - 1]!.step)}><CaretLeft size={20} weight="bold" aria-hidden="true" /></button>
      <p className={styles.barTitle}><strong>{steps[index]?.label}</strong><small>Etapa {index + 1} de {steps.length}</small></p>
      <button type="button" className={styles.round} aria-haspopup="dialog" aria-label={attention ? `Guia da criação: ${attention} ${attention === 1 ? "etapa para revisar" : "etapas para revisar"}` : "Guia da criação"} onClick={onOpenGuide}>
        <ListChecks size={20} weight="bold" aria-hidden="true" />{attention ? <span className={styles.badge} aria-hidden="true">{attention}</span> : null}
      </button>
    </div>
    <div className={styles.track} aria-hidden="true"><span style={{ inlineSize: `${((index + 1) / steps.length) * 100}%` }} /></div>
    <ol ref={list} className={styles.chips} data-swipe-ignore="">
      {steps.map((entry, position) => <li key={entry.step}>
        <button type="button" data-tone={entry.tone} aria-current={entry.step === current ? "step" : undefined} aria-label={`${position + 1}. ${entry.label}${TONE_LABELS[entry.tone] ? `, ${TONE_LABELS[entry.tone]}` : ""}`} onClick={() => onStep(entry.step)}>
          {entry.tone === "idle" ? <span className={styles.number} aria-hidden="true">{position + 1}</span> : <ToneIcon tone={entry.tone} />}
          {entry.label}
        </button>
      </li>)}
    </ol>
  </nav>;
}

function NoteList({ notes }: { readonly notes: readonly StepNote[] }) {
  return <ul className={styles.noteList}>{notes.map((note) => <li key={note.id} data-tone={note.tone}><ToneIcon tone={note.tone === "conflict" ? "conflict" : "missing"} /><span>{note.message}</span></li>)}</ul>;
}

/** O que falta ou conflita na etapa aberta, logo acima dos campos. */
export function StepNotes({ notes }: { readonly notes: readonly StepNote[] }) {
  if (notes.length === 0) return null;
  const conflicts = notes.some((note) => note.tone === "conflict");
  return <aside className={styles.notes} data-tone={conflicts ? "conflict" : "missing"} aria-label="Avisos desta etapa">
    <strong>{conflicts ? "Atenção nesta etapa" : "Nesta etapa"}</strong>
    <NoteList notes={notes} />
  </aside>;
}

function readTipSeen(): boolean {
  try { return window.localStorage.getItem(TIP_KEY) === "1"; } catch { return true; }
}

function SkillRow({ entry }: { readonly entry: SkillValue }) {
  return <li data-proficient={entry.proficient || undefined} data-repeated={entry.repeated || undefined}>
    <span><strong>{SKILL_LABELS[entry.id]}</strong><small>{ABILITY_LABELS[entry.ability]}{entry.expertise ? " · especialização" : ""}{entry.from ? ` · ${entry.from}` : ""}</small>{entry.repeated ? <em>Repetida: troque a escolha para ganhar outra perícia.</em> : null}</span>
    <b>{signed(entry.value)}</b>
  </li>;
}

/** As perícias com o valor que a ficha teria agora, as proficientes primeiro. */
function SkillsPanel({ skills, abilitiesPending, onSetAbilities }: { readonly skills: readonly SkillValue[]; readonly abilitiesPending: boolean; readonly onSetAbilities: () => void }) {
  const byName = (left: SkillValue, right: SkillValue) => SKILL_LABELS[left.id].localeCompare(SKILL_LABELS[right.id], "pt-BR");
  const mine = skills.filter((entry) => entry.proficient).sort(byName);
  const others = skills.filter((entry) => !entry.proficient).sort(byName);
  return <div className={styles.skills}>
    {abilitiesPending ? <p className={styles.skillsHint}>Atributos ainda não definidos: os valores contam 10 em todos. <button type="button" onClick={onSetAbilities}>Definir atributos</button></p> : null}
    <h3>Suas perícias <small>{mine.length}</small></h3>
    {mine.length ? <ul>{mine.map((entry) => <SkillRow key={entry.id} entry={entry} />)}</ul> : <p className={styles.skillsEmpty}>Escolha antecedente e classe para ganhar proficiências.</p>}
    <h3>Sem proficiência <small>{others.length}</small></h3>
    <ul>{others.map((entry) => <SkillRow key={entry.id} entry={entry} />)}</ul>
  </div>;
}

type GuideTab = "steps" | "skills" | "summary";
const GUIDE_TABS: ReadonlyArray<readonly [GuideTab, string]> = [["steps", "Etapas"], ["skills", "Perícias"], ["summary", "Resumo"]];

/** Guia na borda direita (e pelo botão da barra): situação de cada etapa, perícias com valor e tudo que a ficha já recebeu. */
export function CreationGuide({ open, onOpenChange, steps, current, attention, onStep, summary, skills, abilitiesPending }: {
  readonly skills: readonly SkillValue[];
  readonly abilitiesPending: boolean;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly steps: readonly GuideStepInfo[];
  readonly current: GuideStep;
  readonly attention: number;
  readonly onStep: (step: GuideStep) => void;
  readonly summary: ReactNode;
}) {
  const handle = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<GuideTab>("steps");
  const [tipSeen, setTipSeen] = useState(readTipSeen);
  const dismissTip = () => { setTipSeen(true); try { window.localStorage.setItem(TIP_KEY, "1"); } catch { /* sem armazenamento: a dica volta na próxima vez */ } };
  useEdgeSwipe(!open, () => onOpenChange(true));
  useEffect(() => { if (open && !tipSeen) dismissTip(); }, [open, tipSeen]);
  return <>
    {tipSeen ? null : <p className={styles.tip} role="note"><ListChecks size={18} aria-hidden="true" /><span>Ficou em dúvida? Toque no botão de lista (ou puxe a borda direita) para ver o que falta, onde há conflito e o que você já ganhou.</span><button type="button" aria-label="Fechar dica" onClick={dismissTip}><X size={16} aria-hidden="true" /></button></p>}
    {createPortal(<button ref={handle} type="button" data-section-handle="" className={`${glassStyles.glass} ${handleStyles.handle}`} aria-haspopup="dialog" aria-expanded={open}
      aria-label={`Abrir guia da criação, ${attention} para revisar`} tabIndex={open ? -1 : undefined} onClick={() => onOpenChange(true)}>
      <span className={handleStyles.handleCount} aria-hidden="true">{attention || <Check size={12} weight="bold" />}</span>
    </button>, document.body)}
    <GlassSheet open={open} onClose={() => onOpenChange(false)} eyebrow="Criação de personagem" title="Guia da criação" closeLabel="Fechar guia" returnFocusRef={handle}>
      <div className={styles.guide}>
        <div className={styles.tabs} role="tablist" aria-label="Partes do guia">
          {GUIDE_TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
        </div>
        {tab === "skills" ? <SkillsPanel skills={skills} abilitiesPending={abilitiesPending} onSetAbilities={() => { onOpenChange(false); onStep("ability-scores"); }} /> : null}
        {tab === "summary" ? summary : null}
        {tab === "steps" ? <ol className={styles.guideSteps}>
          {steps.map((entry) => <li key={entry.step} data-tone={entry.tone}>
            <button type="button" aria-current={entry.step === current ? "step" : undefined} onClick={() => { onOpenChange(false); onStep(entry.step); }}>
              <span className={styles.guideIcon}>{entry.tone === "idle" ? <span className={styles.dot} aria-hidden="true" /> : <ToneIcon tone={entry.tone} size={16} />}</span>
              <span>{entry.label}</span>
              {TONE_LABELS[entry.tone] ? <small>{TONE_LABELS[entry.tone]}</small> : null}
            </button>
            {entry.notes.length && (entry.tone === "conflict" || entry.tone === "missing") ? <NoteList notes={entry.notes} /> : null}
          </li>)}
        </ol> : null}
      </div>
    </GlassSheet>
  </>;
}
