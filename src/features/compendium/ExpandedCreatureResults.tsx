import { memo, useEffect, useRef, useState } from "react";
import { AppModal, InlineStatus } from "@components/ui";
import { PawPrint } from "@phosphor-icons/react";
import { isSafeCreatureImageSource, type CreatureStatBlock, type CreatureType } from "@domain/creatures";
import type { CreatureCatalogError, CreatureIndexEntry, CreatureReferenceDetail, ExpandedCreatureCatalog } from "@application/creatures";
import { TranslatedStatBlock } from "./TranslatedStatBlock";
import { challengeLabel, CREATURE_SIZE_LABELS, CREATURE_TYPE_LABELS, creatureSourceLabel } from "./creature-labels";
import { ResultGroup } from "./ResultGroup";
import styles from "./compendium.module.css";

const PAGE_SIZE = 24;

/** Miniatura com tamanho fixo (sem salto de layout); sem arte, ou se ela falhar, mostra o selo de criatura. */
export function CreatureThumb({ src }: { readonly src?: string }) {
  // Estado por endereço (não resetado num efeito): arte em cache dispara `load` antes de qualquer efeito rodar.
  const [loadedSrc, setLoadedSrc] = useState<string>();
  const [failedSrc, setFailedSrc] = useState<string>();
  if (!src || failedSrc === src || !isSafeCreatureImageSource(src)) return <span className={[styles.resultThumb, styles.thumbFallback].join(" ")} aria-hidden="true"><PawPrint size={19} weight="duotone" /></span>;
  const ready = loadedSrc === src;
  const checkCached = (node: HTMLImageElement | null) => { if (node?.complete && node.naturalWidth > 0 && !ready) setLoadedSrc(src); };
  // O selo fica por baixo até a arte chegar (as remotas pesam até ~2 MB).
  return <span className={[styles.resultThumb, styles.thumbFallback].join(" ")} data-loading={!ready || undefined} aria-hidden="true"><PawPrint size={19} weight="duotone" /><img ref={checkCached} key={src} src={src} alt="" width={44} height={44} loading="lazy" decoding="async" referrerPolicy="no-referrer" onLoad={() => setLoadedSrc(src)} onError={() => setFailedSrc(src)} /></span>;
}

export function expandedCreatureMeta(entry: CreatureIndexEntry): string {
  return [
    entry.creatureType ? CREATURE_TYPE_LABELS[entry.creatureType] : "Tipo não informado",
    entry.size ? CREATURE_SIZE_LABELS[entry.size] : undefined,
    `ND ${challengeLabel(entry.challengeRating)}`,
    entry.armorClass === undefined ? undefined : `CA ${entry.armorClass}`,
    entry.hitPoints === undefined ? undefined : `PV ${entry.hitPoints}`,
  ].filter(Boolean).join(" · ");
}

const isReference = (entry: CreatureIndexEntry) => (entry.status ?? "ready") !== "ready";

/**
 * Criaturas importadas de outras fontes, na mesma grade dos resultados do livro. Só as entradas
 * "expanded" entram aqui: as do livro já aparecem no grupo acima e não se repetem.
 */
export function ExpandedCreatureGroup({ catalog, query, creatureTypes, challenges, armorClass, hitPoints, includeReferences = false, onOpen, collapsed = false, onToggle = () => {} }: {
  readonly catalog: ExpandedCreatureCatalog;
  readonly query: string;
  readonly creatureTypes?: readonly CreatureType[];
  /** NDs exatos (1/4 = 0.25). */
  readonly challenges?: readonly number[];
  readonly armorClass?: { readonly minimum?: number; readonly maximum?: number };
  readonly hitPoints?: { readonly minimum?: number; readonly maximum?: number };
  /** Referências (só nome e descrição, sem ficha de combate) ficam de fora, a menos que peçam. */
  readonly includeReferences?: boolean;
  readonly onOpen: (entry: CreatureIndexEntry) => void;
  readonly collapsed?: boolean;
  readonly onToggle?: () => void;
}) {
  const [state, setState] = useState<{ readonly status: "loading" | "ready" | "error"; readonly entries: readonly CreatureIndexEntry[]; readonly total: number; readonly hasMore: boolean; readonly error?: string }>({ status: "loading", entries: [], total: 0, hasMore: false });
  const request = useRef(0);
  // Recolhida de saída: nenhuma linha (nem miniatura) é desenhada antes de alguém abrir o grupo.
  const [opened, setOpened] = useState(!collapsed);
  if (!collapsed && !opened) setOpened(true);

  const load = (offset: number) => {
    const id = ++request.current;
    setState((current) => ({ ...current, status: "loading", ...(offset === 0 ? { entries: [], total: 0, hasMore: false } : {}) }));
    void Promise.resolve().then(() => catalog.search({ query, ...(creatureTypes?.length ? { creatureTypes } : {}), ...(challenges?.length ? { challenges } : {}), minArmorClass: armorClass?.minimum, maxArmorClass: armorClass?.maximum, minHitPoints: hitPoints?.minimum, maxHitPoints: hitPoints?.maximum, source: "expanded", order: "name", includeReferences, offset, limit: PAGE_SIZE })).then((result) => {
      if (id !== request.current) return;
      if (!result.ok) { setState((current) => ({ ...current, status: "error", error: result.error.message })); return; }
      setState((current) => ({ status: "ready", entries: offset === 0 ? result.value.entries : [...current.entries, ...result.value.entries], total: result.value.total, hasMore: result.value.hasMore }));
    }).catch((cause: unknown) => {
      if (id === request.current) setState((current) => ({ ...current, status: "error", error: cause instanceof Error ? cause.message : "Não foi possível buscar as criaturas ampliadas." }));
    });
  };

  // Chave em texto: o pai recria os arrays a cada render, e a busca só deve repetir quando o conteúdo muda.
  const filterKey = `${(creatureTypes ?? []).join(",")}|${(challenges ?? []).join(",")}|${armorClass?.minimum ?? ""}|${armorClass?.maximum ?? ""}|${hitPoints?.minimum ?? ""}|${hitPoints?.maximum ?? ""}`;
  useEffect(() => { load(0); }, [catalog, query, filterKey, includeReferences]);

  const firstLoad = state.status === "loading" && state.entries.length === 0;
  return <ResultGroup titleId="compendium-expanded-title" title="Ampliadas" count={<span aria-live="polite">{firstLoad ? "Buscando…" : state.total.toLocaleString("pt-BR")}</span>} collapsed={collapsed} onToggle={onToggle}
    note={<p className={styles.groupNote}>Importadas de outras fontes (SRD, 5etools, homebrew); {includeReferences ? "referências, sem ficha de combate, no fim da lista" : "só fichas completas"}. Confira com o mestre antes de usar na mesa.</p>}>
    {state.status === "error" ? <InlineStatus tone="error" assertive>{state.error ?? "Não foi possível buscar as criaturas ampliadas."}</InlineStatus> : null}
    {firstLoad ? <p className={styles.muted} role="status">Carregando criaturas ampliadas…</p> : null}
    {state.status !== "loading" && state.status !== "error" && state.entries.length === 0 ? <p className={styles.groupEmpty}>Nenhuma criatura ampliada para estes filtros.</p> : null}
    {opened && state.entries.length ? <ul aria-label="Criaturas ampliadas">{state.entries.map((entry) => <ExpandedRow key={entry.id} entry={entry} onOpen={onOpen} />)}</ul> : null}
    {state.hasMore ? <button type="button" className={styles.loadMore} disabled={state.status === "loading"} onClick={() => load(state.entries.length)}>
      {state.status === "loading" ? "Carregando…" : `Carregar mais (${(state.total - state.entries.length).toLocaleString("pt-BR")} restantes)`}
    </button> : null}
  </ResultGroup>;
}

/** Memorizada: "Carregar mais" só desenha as linhas novas, não a lista inteira de novo. */
const ExpandedRow = memo(function ExpandedRow({ entry, onOpen }: { readonly entry: CreatureIndexEntry; readonly onOpen: (entry: CreatureIndexEntry) => void }) {
  return <li>
    <button type="button" aria-haspopup="dialog" onClick={() => onOpen(entry)}>
      <CreatureThumb src={entry.image?.src} />
      <span className={styles.resultText}>
        <strong>{entry.name}</strong>
        <small>{expandedCreatureMeta(entry)}</small>
        <small className={styles.resultSource}>{creatureSourceLabel(entry.sourceId)}</small>
      </span>
      {isReference(entry) ? <span className={styles.referenceBadge}>Referência</span> : null}
    </button>
  </li>;
});

type DetailState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly creature: CreatureStatBlock }
  | { readonly status: "reference"; readonly reference: CreatureReferenceDetail }
  | { readonly status: "error"; readonly error: CreatureCatalogError | { readonly message: string } };

/** Mesmo modal dos resultados do livro; a ficha só é baixada quando a criatura é aberta. */
export function ExpandedCreatureDetailModal({ catalog, entry, onClose }: { readonly catalog: ExpandedCreatureCatalog; readonly entry: CreatureIndexEntry; readonly onClose: () => void }) {
  const [detail, setDetail] = useState<DetailState>({ status: "loading" });
  useEffect(() => {
    let active = true;
    setDetail({ status: "loading" });
    const reference = isReference(entry);
    void Promise.resolve().then(async () => {
      if (reference) {
        const result = await catalog.getReferenceById(entry.id);
        if (active) setDetail(result.ok ? { status: "reference", reference: result.value } : { status: "error", error: result.error });
        return;
      }
      const result = await catalog.getById(entry.id);
      if (active) setDetail(result.ok ? { status: "ready", creature: result.value } : { status: "error", error: result.error });
    }).catch((cause: unknown) => {
      if (active) setDetail({ status: "error", error: { message: cause instanceof Error ? cause.message : "Não foi possível abrir a criatura." } });
    });
    return () => { active = false; };
  }, [catalog, entry]);

  return <AppModal open title="Criatura ampliada" titleClassName={styles.modalTitle} closeClassName={styles.detailClose} className={styles.detailModal} onClose={onClose}>
    <article className={styles.detail}>
      {detail.status === "loading" ? <p className={styles.muted} role="status">Carregando {entry.name}…</p> : null}
      {detail.status === "error" ? <InlineStatus tone="error" assertive>{detail.error.message}</InlineStatus> : null}
      {detail.status === "ready" ? <TranslatedStatBlock creature={detail.creature} {...(entry.chunk ? { chunk: entry.chunk } : {})} translate={entry.source === "expanded"} headingLevel={2} /> : null}
      {detail.status === "reference" ? <ExpandedReference detail={detail.reference} entry={entry} /> : null}
      <p className={styles.detailMeta}>Fonte · {creatureSourceLabel(entry.sourceId)}{entry.sourceEntryId && entry.sourceEntryId !== entry.name ? ` · ${entry.sourceEntryId}` : ""}</p>
    </article>
  </AppModal>;
}

function ExpandedReference({ detail, entry }: { readonly detail: CreatureReferenceDetail; readonly entry: CreatureIndexEntry }) {
  const { reference } = detail;
  const properties = Object.entries(reference.knownProperties ?? {});
  return <div className={styles.reference}>
    <div className={styles.detailHeading}><h2>{detail.name}</h2><span className={styles.technicalId}>{expandedCreatureMeta(entry)}</span></div>
    <p className={styles.referenceNotice}>{detail.status === "dynamic" ? "Ficha dinâmica: os valores dependem de quem invoca ou do nível." : "Somente referência: esta fonte não traz a ficha de combate completa."}</p>
    {reference.description ? <p className={styles.summary}>{reference.description}</p> : null}
    {reference.scalingNotes ? <p className={styles.summary}><strong>Escala:</strong> {reference.scalingNotes}</p> : null}
    {properties.length ? <dl className={styles.referenceFacts}>{properties.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}</dl> : null}
    {reference.missingFields?.length ? <p className={styles.muted}>Campos ausentes: {reference.missingFields.join(", ")}</p> : null}
    {reference.publisher || reference.book ? <p className={styles.muted}>{[reference.publisher, reference.book].filter(Boolean).join(" · ")}</p> : null}
    {reference.sourceUrl && /^https:\/\//.test(reference.sourceUrl) ? <a className={styles.referenceLink} href={reference.sourceUrl} target="_blank" rel="noopener noreferrer">Abrir fonte original</a> : null}
  </div>;
}
