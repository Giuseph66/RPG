import { useEffect, useState } from "react";

import { StatBlock } from "@components/creatures/StatBlock";
import type { Character } from "@domain/contracts/character";
import type { CreatureStatBlock } from "@domain/creatures";
import { OPTION_GROUPS, optionFeatureId } from "@data/evolution/options";

import styles from "./RangerCompanion.module.css";

export const BEAST_COMPANION_CHOICE_ID = "beast-conclave.companion.3";
export const PRIMAL_COMPANION_OPTION_ID = "ranger.optional-primal-companion";
const BEAST_CONCLAVE_ID = "beast-conclave";

export interface RangerCompanionProps {
  readonly character: Character;
  /** Bônus de proficiência derivado da ficha; sem ele, calcula pelo nível total. */
  readonly proficiencyBonus?: number;
}

const signed = (value: number) => (value >= 0 ? "+" : "") + String(value);
const bonusForLevel = (level: number) => Math.ceil(Math.max(1, level) / 4) + 1;

/** Formas do Companheiro Primitivo (Tasha, p. 55–56): fórmulas da fonte, sem inventar números. */
const PRIMAL_FORMS = [
  { id: "tasha-primal-companion-land", name: "Fera da Terra", speed: "12 m, escalada 12 m", trait: "Carga: após mover 6 m em linha reta e acertar Pancada no mesmo turno, +1d6 cortante; se for criatura, salvaguarda de Força (CD de magia) ou fica caída.", attack: "Pancada: alcance 1,5 m, 1d8 + 2 + BP, cortante." },
  { id: "tasha-primal-companion-sea", name: "Fera do Mar", speed: "12 m, natação 18 m", trait: "Anfíbio: respira ar e água.", attack: "Golpe aprisionador: alcance 1,5 m, 1d6 + 2 + BP, perfurante ou contundente à escolha; agarra (CD de escapar = CD de magia) e, enquanto agarra, não o usa contra outro alvo." },
  { id: "tasha-primal-companion-sky", name: "Fera do Céu", speed: "12 m, voo 18 m", trait: "Sobrevoo: não provoca ataque de oportunidade ao voar para longe.", attack: "Rasgar: alcance 1,5 m, 1d4 + 3 + BP, cortante." },
] as const;

type Loaded =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly creatures: readonly CreatureStatBlock[] };

/** Carrega o catálogo pesado só quando o bloco é aberto; não entra no bundle da ficha. */
function useCreatures(source: "appendix" | "tasha"): Loaded {
  const [state, setState] = useState<Loaded>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    const load: Promise<readonly CreatureStatBlock[]> = source === "appendix"
      ? import("@data/creatures/catalog").then((module) => module.appendixACreatures)
      : import("@data/creatures/supplement-creatures").then((module) => module.tashaPrimalCompanions);
    load.then(
      (creatures) => { if (!cancelled) setState({ status: "ready", creatures }); },
      () => { if (!cancelled) setState({ status: "error" }); },
    );
    return () => { cancelled = true; };
  }, [source]);
  return state;
}

function BlockViewer({ source, creatureId }: { readonly source: "appendix" | "tasha"; readonly creatureId: string }) {
  const loaded = useCreatures(source);
  if (loaded.status === "loading") return <p className={styles.status} role="status">Carregando bloco de estatísticas…</p>;
  const creature = loaded.status === "ready" ? loaded.creatures.find((item) => String(item.id) === creatureId) : undefined;
  if (!creature) return <p className={styles.status} role="alert">Bloco de estatísticas indisponível. Consulte o Apêndice A no compêndio.</p>;
  return <StatBlock creature={creature} headingLevel={3} embedded />;
}

export function RangerCompanion({ character, proficiencyBonus }: RangerCompanionProps) {
  const [open, setOpen] = useState<string>();
  const ranger = character.classes.find((entry) => String(entry.classId) === "ranger");
  if (!ranger || ranger.level < 3 || String(ranger.subclassId ?? "") !== BEAST_CONCLAVE_ID) return null;

  const totalLevel = character.classes.reduce((sum, entry) => sum + entry.level, 0);
  const bonus = proficiencyBonus ?? bonusForLevel(totalLevel);
  const primal = (character.optionalRuleSelections ?? []).some((entry) => String(entry.optionId) === PRIMAL_COMPANION_OPTION_ID);

  if (primal) {
    const hp = 5 + 5 * ranger.level;
    return (
      <section className={styles.section} aria-labelledby="ranger-companion-heading" data-testid="ranger-companion-primal">
        <h2 id="ranger-companion-heading" className={styles.heading}>Companheiro Primitivo</h2>
        <p className={styles.lead}>Substitui o Companheiro Animal: você tem uma única fera, escolhida entre as três formas. Não há segundo companheiro.</p>
        <ul className={styles.forms}>
          {PRIMAL_FORMS.map((form) => (
            <li key={form.id} className={styles.form}>
              <h3>{form.name}</h3>
              <dl className={styles.summary}>
                <div><dt>CA</dt><dd>{13 + bonus}</dd></div>
                <div><dt>PV</dt><dd>{hp} ({ranger.level}d8)</dd></div>
              </dl>
              <p>{form.speed}</p>
              <p>{form.trait}</p>
              <p>{form.attack} Ataque: seu modificador de ataque com magia.</p>
              <button type="button" className={styles.toggle} aria-expanded={open === form.id} onClick={() => setOpen(open === form.id ? undefined : form.id)}>
                {open === form.id ? "Ocultar bloco" : "Ver bloco base"}
              </button>
            </li>
          ))}
        </ul>
        <p className={styles.note}>CA = 13 + BP ({signed(bonus)}); PV = 5 + 5 × nível de Patrulheiro ({ranger.level}). O Laço primitivo soma o BP aos testes e salvaguardas da fera. Os valores acompanham seu nível e proficiência.</p>
        <ul className={styles.tips}>
          <li>A fera age no seu turno; sem comando, só faz Esquiva. Use sua ação bônus para ordenar outra ação.</li>
          <li>Se morrer na última hora, toque nela com sua ação e gaste um espaço de magia de 1º círculo ou maior para revivê-la em 1 minuto com todos os PV.</li>
        </ul>
        {open ? <BlockViewer key={open} source="tasha" creatureId={open} /> : null}
      </section>
    );
  }

  const group = OPTION_GROUPS.find((entry) => entry.id === "beast-companion");
  const selected = character.choices.find((entry) => entry.choiceId === BEAST_COMPANION_CHOICE_ID)?.selectedIds ?? [];
  const option = group?.options.find((entry) => selected.some((ref) => String(ref.entityId) === optionFeatureId("beast-companion", entry.id)));
  const creatureRef = option?.creatureRef;

  return (
    <section className={styles.section} aria-labelledby="ranger-companion-heading" data-testid="ranger-companion-beast">
      <h2 id="ranger-companion-heading" className={styles.heading}>Companheiro Animal</h2>
      {!option ? (
        <p className={styles.lead}>Nenhum companheiro escolhido ainda. A escolha é feita no Conclave da Besta ao subir de nível.</p>
      ) : (
        <>
          <dl className={styles.summary}>
            <div><dt>Companheiro</dt><dd>{option.name}</dd></div>
            <div><dt>Bônus de proficiência</dt><dd>{signed(bonus)}</dd></div>
          </dl>
          <p className={styles.warning}>O bloco abaixo é o base do Apêndice A. Ajuste por nível: aos PV do bloco, some +1 Dado de Vida a cada nível de Patrulheiro posterior ao 3º; use seu BP ({signed(bonus)}) no lugar do dele, somando-o também à CA e ao dano.</p>
          <ul className={styles.tips}>
            <li>Tem iniciativa própria e perde Ataques Múltiplos; obedece aos seus comandos.</li>
            <li>Escolha duas perícias para ele e some o BP a elas; ele é proficiente em todos os testes de resistência.</li>
          </ul>
          {creatureRef ? (
            <>
              <button type="button" className={styles.toggle} aria-expanded={open === creatureRef} onClick={() => setOpen(open === creatureRef ? undefined : creatureRef)}>
                {open === creatureRef ? "Ocultar bloco base" : "Ver bloco base"}
              </button>
              {open === creatureRef ? <BlockViewer key={creatureRef} source="appendix" creatureId={creatureRef} /> : null}
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
