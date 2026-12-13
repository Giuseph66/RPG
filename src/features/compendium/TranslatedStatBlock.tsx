import { useEffect, useMemo, useState } from "react";
import { Translate } from "@phosphor-icons/react";
import { StatBlock } from "@components/creatures/StatBlock";
import type { CreatureStatBlock } from "@domain/creatures";
import { loadCreatureTranslations, type CreatureTranslations } from "@application/creatures/translation-store";
import { localizeCreature } from "@application/creatures/localize-creature";
import styles from "./compendium.module.css";

/** Traduções à parte, baixadas uma vez; `undefined` enquanto carregam (a ficha aparece já, com a tradução local). */
export function useCreatureTranslations(chunk: string | undefined, enabled = true): CreatureTranslations | undefined {
  const [store, setStore] = useState<CreatureTranslations>();
  useEffect(() => {
    setStore(undefined);
    if (!enabled) return undefined;
    let alive = true;
    void loadCreatureTranslations(chunk).then((value) => { if (alive) setStore(value); });
    return () => { alive = false; };
  }, [chunk, enabled]);
  return store;
}

/**
 * Ficha de criatura importada em português, com o botão de voltar ao texto original em inglês.
 * A tradução nunca altera a ficha: o original continua intacto e é só trocar de visão.
 */
export function TranslatedStatBlock({ creature, chunk, translate = true, headingLevel = 2 }: { readonly creature: CreatureStatBlock; /** Bloco do catálogo onde a ficha mora: é dele a parte das traduções. */ readonly chunk?: string; readonly translate?: boolean; readonly headingLevel?: 2 | 3 }) {
  const store = useCreatureTranslations(chunk, translate);
  const [showOriginal, setShowOriginal] = useState(false);
  useEffect(() => { setShowOriginal(false); }, [creature.id]);
  const view = useMemo(() => {
    if (!translate) return undefined;
    const local = localizeCreature(creature);
    const full = store ? localizeCreature(creature, store) : local;
    const changed = JSON.stringify(local) !== JSON.stringify(creature) || JSON.stringify(full) !== JSON.stringify(local);
    return { translated: full, changed, byAssistant: JSON.stringify(full) !== JSON.stringify(local) };
  }, [creature, store, translate]);

  if (!view?.changed) return <StatBlock creature={creature} headingLevel={headingLevel} embedded />;
  // No fim da ficha, à direita e bem discreto: é um recurso de conferência, não parte do conteúdo.
  return <>
    <StatBlock creature={showOriginal ? creature : view.translated} headingLevel={headingLevel} embedded />
    <div className={styles.translationFooter}>
      <span>{showOriginal ? "Texto original em inglês" : view.byAssistant ? "Traduzido por IA · pode ter erros" : "Traduzido no aparelho"}</span>
      <button type="button" className={styles.translationToggle} aria-pressed={showOriginal} onClick={() => setShowOriginal((value) => !value)}>
        <Translate size={12} weight="bold" aria-hidden="true" />{showOriginal ? "Mostrar tradução" : "Mostrar texto em inglês"}
      </button>
    </div>
  </>;
}
