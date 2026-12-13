import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { CaretRight, MagnifyingGlass, X } from "@phosphor-icons/react";
import { AppModal, InlineStatus } from "@components/ui";
import { COMPENDIUM_CATEGORIES, type CompendiumIndexEntry, type CompendiumService } from "@application/compendium";
import type { CreatureIndexEntry, ExpandedCreatureCatalog } from "@application/creatures";
import { CreatureThumb, ExpandedCreatureDetailModal, expandedCreatureMeta, useRuleDetails } from "@features/compendium";
import { creatureSourceLabel } from "@features/compendium/creature-labels";
import { pickEntry, type MentionedCreature } from "./oracle-lookup";
import styles from "./OracleLookupModal.module.css";

/** What the chat can look up without leaving the conversation. */
export interface OracleLookupSources {
  readonly rules?: CompendiumService;
  /** Lazy: the imported catalog is large, so nothing is loaded before the first lookup. */
  readonly creatures?: () => ExpandedCreatureCatalog;
}
export type OracleLookupRequest = { readonly kind: "creature"; readonly creature: MentionedCreature } | { readonly kind: "search"; readonly query: string };

const categoryLabel = (id: string) => COMPENDIUM_CATEGORIES.find((item) => item.id === id)?.label ?? id;

/**
 * Opens the creature an answer mentions, or searches the rules for a selected text, in a window over the chat.
 * The book's own entries open in the rules window; the imported catalog opens in the creature window.
 */
export function OracleLookupModal({ request, sources, onClose }: { readonly request: OracleLookupRequest; readonly sources: OracleLookupSources; readonly onClose: () => void }) {
  const openRule = useRuleDetails();
  const [opened, setOpened] = useState<CreatureIndexEntry>();
  const catalog = useRef<ExpandedCreatureCatalog>(undefined);
  const expanded = () => (catalog.current ??= sources.creatures?.());
  // A creature: the book first (instant), then the imported catalog. A hit closes this window and opens the sheet.
  const [state, setState] = useState<"loading" | "missing" | "failed">("loading");
  useEffect(() => {
    if (request.kind !== "creature") return;
    let active = true;
    setState("loading");
    const { creature } = request;
    if (openRule({ category: "creature", title: creature.name })) { onClose(); return; }
    const imported = expanded();
    if (!imported) { setState("missing"); return; }
    void imported.search({ query: creature.name, source: "expanded", limit: 40 }).then((result) => {
      if (!active) return;
      if (!result.ok) { setState("failed"); return; }
      const entry = pickEntry(result.value.entries, creature);
      if (entry) setOpened(entry); else setState("missing");
    }, () => { if (active) setState("failed"); });
    return () => { active = false; };
  }, [request]);

  if (opened) return <ExpandedCreatureDetailModal catalog={expanded()!} entry={opened} onClose={onClose} />;
  if (request.kind === "search") return <SearchWindow query={request.query} sources={sources} expanded={expanded} onClose={onClose} />;
  return <AppModal open title={request.creature.name} onClose={onClose}>
    {state === "loading" ? <p role="status">Procurando {request.creature.name}…</p> : null}
    {state === "missing" ? <InlineStatus tone="info">Não achei a ficha de {request.creature.name}. Selecione o nome e use “Pesquisar nas regras” para procurar de outro jeito.</InlineStatus> : null}
    {state === "failed" ? <InlineStatus tone="error" assertive>Não foi possível consultar o catálogo agora.</InlineStatus> : null}
  </AppModal>;
}

const RULES_STEP = 8, CREATURES_STEP = 12;

function SearchWindow({ query: initial, sources, expanded, onClose }: { readonly query: string; readonly sources: OracleLookupSources; readonly expanded: () => ExpandedCreatureCatalog | undefined; readonly onClose: () => void }) {
  const openRule = useRuleDetails();
  const [query, setQuery] = useState(initial);
  const [rules, setRules] = useState<readonly CompendiumIndexEntry[]>([]);
  const [ruleLimit, setRuleLimit] = useState(RULES_STEP);
  const [creatures, setCreatures] = useState<{ readonly entries: readonly CreatureIndexEntry[]; readonly total: number }>({ entries: [], total: 0 });
  const [pending, setPending] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState<CreatureIndexEntry>();
  const input = useRef<HTMLInputElement>(null);
  const request = useRef(0);

  const run = (text: string, offset = 0) => {
    const id = ++request.current, term = text.trim();
    setError("");
    if (offset === 0) setRuleLimit(RULES_STEP);
    if (term.length < 2) { setRules([]); setCreatures({ entries: [], total: 0 }); setPending(false); setMore(false); return; }
    if (offset === 0) setRules(sources.rules?.search({ query: term }).entries ?? []);
    const imported = expanded();
    if (!imported) { setCreatures({ entries: [], total: 0 }); setPending(false); return; }
    setPending(true); setMore(offset > 0);
    void imported.search({ query: term, source: "expanded", order: "relevance", offset, limit: CREATURES_STEP }).then((result) => {
      if (id !== request.current) return;
      if (result.ok) setCreatures((current) => ({ entries: offset ? [...current.entries, ...result.value.entries] : result.value.entries, total: result.value.total }));
      else { if (!offset) setCreatures({ entries: [], total: 0 }); setError(result.error.message); }
      setPending(false); setMore(false);
    }, () => { if (id === request.current) { setError("Não foi possível consultar o catálogo ampliado agora."); setPending(false); setMore(false); } });
  };
  // Searches while typing, after a short pause; Enter searches at once.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; run(initial); return; }
    setPending(true);
    const timer = window.setTimeout(() => run(query), 280);
    return () => window.clearTimeout(timer);
  }, [query]);
  const submit = (event: FormEvent) => { event.preventDefault(); run(query); };
  const term = query.trim();
  const visibleRules = rules.slice(0, ruleLimit);
  const idle = term.length < 2;

  return <>
    <AppModal open title="Pesquisar nas regras" onClose={onClose} className={styles.surface} titleClassName={styles.title} closeClassName={styles.close} initialFocusRef={input}>
      <div className={styles.body}>
        <form className={styles.search} onSubmit={submit} role="search">
          <MagnifyingGlass size={18} aria-hidden="true" className={styles.searchIcon} />
          <label><span className={styles.hidden}>Buscar nas regras</span><input ref={input} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" spellCheck={false} value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder="Regra, magia, criatura…" /></label>
          {query ? <button type="button" className={styles.clear} aria-label="Limpar busca" onClick={() => { setQuery(""); input.current?.focus(); }}><X size={16} weight="bold" aria-hidden="true" /></button> : null}
        </form>
        {error ? <InlineStatus tone="error" assertive>{error}</InlineStatus> : null}

        {visibleRules.length ? <section className={styles.group} aria-label="Livro">
          <h3><span>Livro</span><small>{rules.length}</small></h3>
          <ul className={styles.results}>{visibleRules.map((entry) => <li key={entry.key}><button type="button" onClick={() => openRule({ category: entry.category, title: entry.title, entityId: entry.ref.entityId })}>
            <span className={styles.text}><strong>{entry.title}</strong>{entry.summary ? <small>{entry.summary}</small> : null}</span>
            {categoryLabel(entry.category).toLocaleLowerCase("pt-BR") === entry.title.toLocaleLowerCase("pt-BR") ? null : <span className={styles.tag}>{categoryLabel(entry.category)}</span>}
            <CaretRight size={14} aria-hidden="true" className={styles.go} />
          </button></li>)}</ul>
          {rules.length > ruleLimit ? <button type="button" className={styles.more} onClick={() => setRuleLimit((current) => current + RULES_STEP)}>Mostrar mais ({rules.length - ruleLimit})</button> : null}
        </section> : null}

        {creatures.entries.length ? <section className={styles.group} aria-label="Criaturas ampliadas">
          <h3><span>Criaturas ampliadas</span><small>{creatures.total.toLocaleString("pt-BR")}</small></h3>
          <ul className={styles.results}>{creatures.entries.map((entry) => <li key={entry.id}><button type="button" aria-haspopup="dialog" onClick={() => setOpened(entry)}>
            <CreatureThumb src={entry.image?.src} />
            <span className={styles.text}><strong>{entry.name}</strong><small className={styles.meta}>{expandedCreatureMeta(entry)}</small><small className={styles.source}>{creatureSourceLabel(entry.sourceId)}</small></span>
            {(entry.status ?? "ready") !== "ready" ? <span className={styles.badge}>Referência</span> : null}
            <CaretRight size={14} aria-hidden="true" className={styles.go} />
          </button></li>)}</ul>
          {creatures.total > creatures.entries.length ? <button type="button" className={styles.more} disabled={pending} onClick={() => run(query, creatures.entries.length)}>{more ? "Carregando…" : `Mostrar mais (${(creatures.total - creatures.entries.length).toLocaleString("pt-BR")})`}</button> : null}
        </section> : null}

        {pending && !more ? <p role="status" className={styles.state}>Buscando…</p> : null}
        {!pending && !error && !idle && !visibleRules.length && !creatures.entries.length ? <p className={styles.state}>Nada encontrado para “{term}”. Tente só uma parte do nome.</p> : null}
        {!pending && idle ? <p className={styles.state}>Digite ao menos 2 letras. O resultado abre por cima, e a conversa continua aqui.</p> : null}
      </div>
    </AppModal>
    {opened ? <ExpandedCreatureDetailModal catalog={expanded()!} entry={opened} onClose={() => setOpened(undefined)} /> : null}
  </>;
}
