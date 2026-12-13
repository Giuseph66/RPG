import { useEffect, useMemo, useRef, useState } from "react";
import { InlineStatus } from "@components/ui";
import { CREATURE_TYPES, type CreatureStatBlock } from "@domain/creatures";
import type { CreatureCatalogEntryStatus, CreatureCatalogError, CreatureCatalogSearchResult, CreatureIndexEntry, CreatureReferenceDetail, CreatureSearchFilters, ExpandedCreatureCatalog } from "@application/creatures";
import { PawPrint } from "@phosphor-icons/react";
import { creatureSourceLabel } from "./creature-labels";
import { localizeCreature } from "@application/creatures/localize-creature";
import { loadCreatureTranslations } from "@application/creatures/translation-store";
import { TranslatedStatBlock } from "./TranslatedStatBlock";
import styles from "./expanded-creature-catalog.module.css";

const TYPE_LABELS: Readonly<Record<string, string>> = {
  aberration: "Aberração", beast: "Besta", celestial: "Celestial", construct: "Constructo", dragon: "Dragão", elemental: "Elemental", fey: "Fada",
  fiend: "Ínfero", giant: "Gigante", humanoid: "Humanoide", monstrosity: "Monstruosidade", ooze: "Limo", plant: "Planta", undead: "Morto-vivo",
};
const PAGE_SIZE = 48;

export interface ExpandedCreatureCatalogProps {
  readonly catalog: ExpandedCreatureCatalog;
  readonly title?: string;
  readonly initialFilters?: CreatureSearchFilters;
  readonly onSelect?: (entry: CreatureIndexEntry, detail: CreatureStatBlock) => void;
  /** A campanha pode autorizar adoção; sem callback nenhum botão de adoção é exibido. */
  readonly onAdopt?: (creature: CreatureStatBlock) => void | Promise<void>;
}
function challengeText(entry: CreatureIndexEntry): string {
  if (!entry.challengeRating) return "—";
  return entry.challengeRating.denominator === 1 ? String(entry.challengeRating.numerator) : `${entry.challengeRating.numerator}/${entry.challengeRating.denominator}`;
}
function errorText(error: CreatureCatalogError): string {
  return error.message;
}

function rejectedError(cause: unknown, fallback: string): CreatureCatalogError {
  return { code: "network", message: cause instanceof Error && cause.message ? cause.message : fallback };
}

function sourceText(entry: CreatureIndexEntry): string {
  return `Fonte: ${creatureSourceLabel(entry.sourceId)}${entry.sourceEntryId && entry.sourceEntryId !== entry.name ? ` · ${entry.sourceEntryId}` : ""}`;
}

function entryStatus(entry: CreatureIndexEntry): CreatureCatalogEntryStatus {
  return entry.status ?? "ready";
}

function statusText(status: CreatureCatalogEntryStatus): string {
  if (status === "dynamic") return "Ficha dinâmica";
  if (status === "metadata") return "Somente referência";
  return "Ficha pronta";
}

function SearchResultImage({ entry }: { readonly entry: CreatureIndexEntry }) {
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    setFailed(false);
    setRetryKey(0);
  }, [entry.id, entry.image?.src]);
  useEffect(() => {
    if (!failed || typeof window === "undefined") return undefined;
    const retryWhenOnline = () => { setFailed(false); setRetryKey((value) => value + 1); };
    window.addEventListener("online", retryWhenOnline);
    return () => window.removeEventListener("online", retryWhenOnline);
  }, [failed]);
  if (!entry.image) return <span className={[styles.thumb, styles.thumbFallback].join(" ")} aria-hidden="true"><PawPrint size={19} weight="duotone" /></span>;
  if (failed) return <button type="button" className={styles.thumbRetry} data-action="retry-creature-image" aria-label={`Tentar carregar imagem de ${entry.name}`} title="Tentar carregar imagem" onClick={() => { setFailed(false); setRetryKey((value) => value + 1); }}>Tentar carregar imagem</button>;
  return <span className={styles.thumb}><img key={`${entry.image.src}-${retryKey}`} src={entry.image.src} alt={entry.image.alt ?? `Ilustração de ${entry.name}`} width={44} height={44} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} onLoad={() => setFailed(false)} /></span>;
}

/**
 * UI independente para o catálogo expandido. O índice é carregado na primeira busca;
 * o bloco completo só é requisitado quando uma linha é aberta.
 */
export function ExpandedCreatureCatalog({ catalog, title = "Criaturas", initialFilters = {}, onSelect, onAdopt }: ExpandedCreatureCatalogProps) {
  const [query, setQuery] = useState(initialFilters.query ?? "");
  const [type, setType] = useState(initialFilters.creatureType ?? "");
  const [includeSwarms, setIncludeSwarms] = useState(initialFilters.includeSwarms !== false);
  const [searchState, setSearchState] = useState<{ status: "idle" | "loading" | "ready" | "error"; result?: CreatureCatalogSearchResult; error?: CreatureCatalogError }>({ status: "idle" });
  const [selected, setSelected] = useState<CreatureIndexEntry>();
  const [detailState, setDetailState] = useState<{ status: "idle" | "loading" | "ready" | "error"; detail?: CreatureStatBlock; error?: CreatureCatalogError }>({ status: "idle" });
  const [referenceState, setReferenceState] = useState<{ status: "idle" | "loading" | "ready" | "error"; reference?: CreatureReferenceDetail; error?: CreatureCatalogError }>({ status: "idle" });
  const [adoptionState, setAdoptionState] = useState<{ status: "idle" | "saving" | "success" | "error"; message?: string }>({ status: "idle" });
  const [page, setPage] = useState(Math.max(0, Math.floor((initialFilters.offset ?? 0) / PAGE_SIZE)));
  const initialFiltersRef = useRef(initialFilters);
  const detailRequest = useRef(0);
  const adoptionRequest = useRef(0);
  const clearSelectedDetail = () => {
    detailRequest.current += 1;
    adoptionRequest.current += 1;
    setSelected(undefined);
    setDetailState({ status: "idle" });
    setReferenceState({ status: "idle" });
    setAdoptionState({ status: "idle" });
  };
  const filters = useMemo(() => ({
    ...initialFiltersRef.current,
    query,
    creatureType: type ? type as CreatureSearchFilters["creatureType"] : undefined,
    includeSwarms,
    offset: page * PAGE_SIZE,
    limit: PAGE_SIZE,
  }), [includeSwarms, page, query, type]);

  useEffect(() => {
    let active = true;
    setSearchState({ status: "loading" });
    void Promise.resolve().then(() => catalog.search(filters)).then((result) => {
      if (!active) return;
      setSearchState(result.ok ? { status: "ready", result: result.value } : { status: "error", error: result.error });
    }).catch((cause: unknown) => {
      if (active) setSearchState({ status: "error", error: rejectedError(cause, "Não foi possível buscar criaturas.") });
    });
    return () => { active = false; };
  }, [catalog, filters]);

  const open = (entry: CreatureIndexEntry) => {
    const requestId = detailRequest.current + 1;
    detailRequest.current = requestId;
    adoptionRequest.current += 1;
    setSelected(entry);
    setDetailState({ status: "loading" });
    setReferenceState({ status: "idle" });
    setAdoptionState({ status: "idle" });
    if (entryStatus(entry) !== "ready") {
      setDetailState({ status: "idle" });
      setReferenceState({ status: "loading" });
      void Promise.resolve().then(() => catalog.getReferenceById(entry.id)).then((result) => {
        if (requestId !== detailRequest.current) return;
        if (result.ok) setReferenceState({ status: "ready", reference: result.value });
        else setReferenceState({ status: "error", error: result.error });
      }).catch((cause: unknown) => {
        if (requestId === detailRequest.current) setReferenceState({ status: "error", error: rejectedError(cause, "Não foi possível carregar a referência.") });
      });
      return;
    }
    void Promise.resolve().then(() => catalog.getById(entry.id)).then((result) => {
      if (requestId !== detailRequest.current) return;
      if (result.ok) {
        setDetailState({ status: "ready", detail: result.value });
        onSelect?.(entry, result.value);
      } else setDetailState({ status: "error", error: result.error });
    }).catch((cause: unknown) => {
      if (requestId === detailRequest.current) setDetailState({ status: "error", error: rejectedError(cause, "Não foi possível carregar o bloco completo.") });
    });
  };

  const adopt = () => {
    const detail = detailState.detail;
    if (!onAdopt || !detail || adoptionState.status === "saving") return;
    const requestId = adoptionRequest.current + 1;
    adoptionRequest.current = requestId;
    setAdoptionState({ status: "saving" });
    // Adota o que o mestre leu: com as traduções à parte, quando existirem.
    void (selected?.source === "existing" ? Promise.resolve(detail) : loadCreatureTranslations(selected?.chunk).then((store) => localizeCreature(detail, store))).then(onAdopt).then(
      () => {
        if (requestId === adoptionRequest.current) setAdoptionState({ status: "success", message: "Criatura adotada na campanha." });
      },
      (error: unknown) => {
        if (requestId === adoptionRequest.current) setAdoptionState({ status: "error", message: error instanceof Error ? error.message : "Não foi possível adotar a criatura." });
      },
    );
  };

  const result = searchState.result;
  const hasMore = result ? (result.hasMore ?? ((result.offset + result.entries.length) < result.total)) : false;
  return <section className={styles.catalog} aria-labelledby="expanded-creature-catalog-title">
    <header className={styles.heading}>
      <h2 id="expanded-creature-catalog-title">{title}</h2>
      {result ? <p>{result.total.toLocaleString("pt-BR")} correspondência(s)</p> : null}
    </header>
    <div className={styles.filters}>
      <label className={styles.field} htmlFor="expanded-creature-search"><span>Buscar criatura</span>
        <input id="expanded-creature-search" type="search" value={query} onChange={(event) => { clearSelectedDetail(); setQuery(event.currentTarget.value); setPage(0); }} placeholder="Nome, alias ou marcador" /></label>
      <label className={styles.field} htmlFor="expanded-creature-type"><span>Tipo</span>
        <select id="expanded-creature-type" value={type} onChange={(event) => { clearSelectedDetail(); setType(event.currentTarget.value as typeof type); setPage(0); }}>
          <option value="">Todos os tipos</option>
          {CREATURE_TYPES.map((item) => <option key={item} value={item}>{TYPE_LABELS[item] ?? item}</option>)}
        </select></label>
      <label className={styles.check}><input type="checkbox" checked={includeSwarms} onChange={(event) => { clearSelectedDetail(); setIncludeSwarms(event.currentTarget.checked); setPage(0); }} /> Incluir enxames</label>
    </div>
    {searchState.status === "loading" ? <p className={styles.muted} role="status">Carregando índice de criaturas…</p> : null}
    {searchState.status === "error" && searchState.error ? <InlineStatus tone="error" assertive>{errorText(searchState.error)}</InlineStatus> : null}
    {result?.warning ? <InlineStatus tone="warning">{result.warning}</InlineStatus> : null}
    <ul className={styles.list} aria-label="Resultados de criaturas">
      {(result?.entries ?? []).map((entry) => <li key={entry.id}>
        <div className={styles.row} data-selected={selected?.id === entry.id || undefined}>
          <SearchResultImage entry={entry} />
          <button type="button" className={styles.rowButton} onClick={() => open(entry)} aria-pressed={selected?.id === entry.id}>
            <strong>{entry.name}</strong>
            <span>{entry.creatureType ? TYPE_LABELS[entry.creatureType] ?? entry.creatureType : "Tipo não informado"} · ND {challengeText(entry)} · CA {entry.armorClass ?? "—"} · PV {entry.hitPoints ?? "—"} · {statusText(entryStatus(entry))}</span>
            <small>{sourceText(entry)}</small>
          </button>
        </div>
      </li>)}
    </ul>
    {result && result.entries.length === 0 ? <p className={styles.muted} role="status">Nenhuma criatura encontrada.</p> : null}
    {result ? <nav className={styles.pager} aria-label="Paginação de criaturas">
      <button type="button" data-page="previous" onClick={() => setPage((value) => Math.max(0, value - 1))} disabled={page === 0 || searchState.status === "loading"}>Anterior</button>
      <span aria-live="polite">Página {page + 1}</span>
      <button type="button" data-page="next" onClick={() => setPage((value) => value + 1)} disabled={!hasMore || searchState.status === "loading"}>Próxima</button>
    </nav> : null}
    {selected ? <aside className={styles.detail} aria-label={`Detalhes de ${selected.name}`}>
      {detailState.status === "loading" ? <p className={styles.muted} role="status">Carregando bloco completo…</p> : null}
      {detailState.status === "error" && detailState.error ? <InlineStatus tone="error" assertive>{errorText(detailState.error)}</InlineStatus> : null}
      {detailState.detail ? <TranslatedStatBlock creature={detailState.detail} {...(selected.chunk ? { chunk: selected.chunk } : {})} translate={selected.source !== "existing"} /> : null}
      {referenceState.status === "loading" ? <p className={styles.muted} role="status">Carregando referência…</p> : null}
      {referenceState.status === "error" && referenceState.error ? <InlineStatus tone="error" assertive>{errorText(referenceState.error)}</InlineStatus> : null}
      {referenceState.reference ? <ReferenceDetailView detail={referenceState.reference} /> : null}
      {onAdopt && detailState.detail ? <div className={styles.adopt}>
        <button type="button" data-action="adopt-creature" onClick={adopt} disabled={adoptionState.status === "saving" || adoptionState.status === "success"}>
          {adoptionState.status === "saving" ? "Adotando…" : adoptionState.status === "success" ? "Criatura adotada" : "Adotar criatura"}
        </button>
        {adoptionState.message ? <p role="status" aria-live="polite">{adoptionState.message}</p> : null}
      </div> : null}
    </aside> : null}
  </section>;
}

function ReferenceDetailView({ detail }: { readonly detail: CreatureReferenceDetail }) {
  const { reference } = detail;
  return <div className={styles.reference} data-reference-status={detail.status}>
    <p><strong>{statusText(detail.status)}</strong>: esta entrada não é uma ficha de combate validada.</p>
    {reference.description ? <p>{reference.description}</p> : null}
    {reference.scalingNotes ? <p><strong>Escala:</strong> {reference.scalingNotes}</p> : null}
    {reference.missingFields?.length ? <p><strong>Campos ausentes:</strong> {reference.missingFields.join(", ")}</p> : null}
    {reference.publisher || reference.book ? <p>{[reference.publisher, reference.book].filter(Boolean).join(" · ")}</p> : null}
    {reference.knownProperties && Object.keys(reference.knownProperties).length ? <dl>
      {Object.entries(reference.knownProperties).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}
    </dl> : null}
    {reference.sourceUrl && /^https:\/\//.test(reference.sourceUrl) ? <a href={reference.sourceUrl} target="_blank" rel="noopener noreferrer">Abrir fonte</a> : null}
  </div>;
}
