import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowsDownUp, MagnifyingGlass, PawPrint, QuestionMark, Skull, UserCircle } from "@phosphor-icons/react";
import { CREATURE_KIND_LABELS, CREATURE_KINDS, type CreatureImage, type CreatureKind } from "@domain/campaign/creatures";

import { SortMenu } from "./SortMenu";
import type { CreatureSort } from "./sorting";
import type { CreatureFilter, CreatureImageStore } from "./types";
import styles from "./creatures.module.css";

export function CreatureKindIcon({ kind, size = 20 }: { readonly kind: CreatureKind; readonly size?: number }) {
  if (kind === "enemy") return <Skull size={size} weight="duotone" aria-hidden="true" />;
  if (kind === "animal") return <PawPrint size={size} weight="duotone" aria-hidden="true" />;
  if (kind === "npc") return <UserCircle size={size} weight="duotone" aria-hidden="true" />;
  // Só o símbolo, sem círculo: junto do crânio e da pata, o círculo do ícone antigo ficava dentro do círculo do avatar.
  return <QuestionMark size={size} weight="regular" aria-hidden="true" />;
}

export const FILTER_LABELS: Readonly<Record<CreatureFilter, string>> = {
  all: "Todos",
  npc: "NPCs",
  enemy: "Ameaças",
  animal: "Animais",
  unknown: "Não categorizados",
};

type FinderPane = "search" | "sort";

export function CreatureToolbar({ counts, filter, onFilter, query, onQuery, sort, onSort, actions }: {
  readonly counts: Readonly<Record<CreatureFilter, number>>;
  readonly filter: readonly CreatureKind[];
  readonly onFilter: (filter: readonly CreatureKind[]) => void;
  readonly query: string;
  readonly onQuery: (query: string) => void;
  /** Ordenação escolhida (cartão ao lado da busca). Sem isto, só a busca aparece. */
  readonly sort?: CreatureSort;
  readonly onSort?: (sort: CreatureSort) => void;
  readonly actions?: ReactNode;
}) {
  // Busca e ordenação dividem uma linha: só um fica aberto; o outro vira um botão com o ícone.
  const [pane, setPane] = useState<FinderPane>("search");
  const [expandedFilter, setExpandedFilter] = useState<CreatureKind | null>(null);
  const filtersRef = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const sortTrigger = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const moved = useRef(false);
  const hasSort = sort !== undefined && onSort !== undefined;
  // Abrir o cartão de ordenar já mostra a lista; voltar para a busca fecha o menu.
  const choose = (next: FinderPane) => { moved.current = true; setPane(next); setMenuOpen(next === "sort"); };
  useEffect(() => {
    // Só depois de a pessoa escolher um cartão: abrir a tela não rouba o foco nem abre a lista sozinho.
    if (!moved.current) return;
    if (pane === "search") searchInput.current?.focus();
    else sortTrigger.current?.focus();
  }, [pane]);
  useEffect(() => {
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !filtersRef.current?.contains(event.target)) setExpandedFilter(null);
    };
    const dismissOnScroll = () => setExpandedFilter(null);
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("scroll", dismissOnScroll, true);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("scroll", dismissOnScroll, true);
    };
  }, []);
  const searching = pane === "search" || !hasSort;
  return <div className={styles.toolbar}>
    <div ref={filtersRef} className={styles.filters} role="group" aria-label="Filtrar por categoria">
      <button className={styles.allFilter} type="button" data-kind="all" aria-label={`${FILTER_LABELS.all} (${counts.all})`} aria-pressed={filter.length === 0} onClick={() => { setExpandedFilter(null); onFilter([]); }}>
        <span>{FILTER_LABELS.all}</span><small>{counts.all}</small>
      </button>
      <div className={styles.categoryFilters}>
        {CREATURE_KINDS.map((kind, index) => {
          const selected = filter.includes(kind);
          const previous = CREATURE_KINDS[index - 1];
          const next = CREATURE_KINDS[index + 1];
          const adjacentColors = {
            "--filter-previous": selected && previous && filter.includes(previous) ? `var(--filter-${previous})` : undefined,
            "--filter-next": selected && next && filter.includes(next) ? `var(--filter-${next})` : undefined,
          } as CSSProperties;
          return <button key={kind} type="button" data-kind={kind} data-last={selected && expandedFilter === kind || undefined} aria-label={`${FILTER_LABELS[kind]} (${counts[kind]})`} aria-pressed={selected} style={adjacentColors} onClick={() => { setExpandedFilter(selected ? null : kind); onFilter(selected ? filter.filter((item) => item !== kind) : [...filter, kind]); }}>
            <CreatureKindIcon kind={kind} size={15} /><span>{FILTER_LABELS[kind]}</span><small>{counts[kind]}</small>
          </button>;
        })}
      </div>
    </div>
    <div className={styles.toolbarEnd}>
      <div className={styles.finder} data-pane={searching ? "search" : "sort"}>
        <div className={styles.pane} data-expanded={searching || undefined}>
          {searching
            ? <label className={styles.paneField}><MagnifyingGlass size={16} aria-hidden="true" /><span className={styles.visuallyHidden}>Buscar criatura</span><input ref={searchInput} type="search" placeholder="Buscar" value={query} onChange={(event) => onQuery(event.currentTarget.value)} /></label>
            : <button type="button" className={styles.paneButton} aria-label="Buscar criatura" aria-expanded="false" onClick={() => choose("search")}>
              <MagnifyingGlass size={18} aria-hidden="true" />{query.trim() ? <i className={styles.paneDot} aria-hidden="true" /> : null}
            </button>}
        </div>
        {hasSort ? <div className={styles.pane} data-expanded={!searching || undefined}>
          {!searching
            ? <div className={styles.paneField} data-kind="sort"><SortMenu value={sort} onChange={onSort} open={menuOpen} onOpenChange={setMenuOpen} triggerRef={sortTrigger} /></div>
            : <button type="button" className={styles.paneButton} aria-label="Ordenar por" aria-expanded="false" onClick={() => choose("sort")}>
              <ArrowsDownUp size={18} aria-hidden="true" />{sort !== "default" ? <i className={styles.paneDot} aria-hidden="true" /> : null}
            </button>}
        </div> : null}
      </div>
      {actions}
    </div>
  </div>;
}

export function countByKind<T>(items: readonly T[], kindOf: (item: T) => CreatureKind): Record<CreatureFilter, number> {
  const counts: Record<CreatureFilter, number> = { all: items.length, npc: 0, enemy: 0, animal: 0, unknown: 0 };
  for (const item of items) counts[kindOf(item)] += 1;
  return counts;
}

export function kindLabel(kind: CreatureKind): string {
  return CREATURE_KIND_LABELS[kind];
}

export function matchesQuery(query: string, ...values: readonly (string | undefined)[]): boolean {
  const normalized = query.trim().toLocaleLowerCase("pt-BR");
  return !normalized || values.some((value) => value?.toLocaleLowerCase("pt-BR").includes(normalized));
}

/** URL exibível da imagem: a do livro é o próprio link; a enviada vem da cópia local ou da campanha. */
export function useCreatureImageUrl(image: CreatureImage | undefined, store: CreatureImageStore | undefined, campaignId: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  const key = image ? (image.kind === "upload" ? `${image.assetId}:${image.sha256}` : image.src) : "";
  useEffect(() => {
    if (!image) { setUrl(undefined); return undefined; }
    if (image.kind === "stat-block") { setUrl(image.src); return undefined; }
    if (!store) { setUrl(undefined); return undefined; }
    let active = true;
    let loaded: string | undefined;
    setUrl(undefined);
    void store.load(image.assetId, image.sha256, { ...(campaignId ? { campaignId } : {}), ownerUid: image.ownerUid }).then((next) => {
      loaded = next;
      if (active) setUrl(next); else if (next?.startsWith("blob:")) URL.revokeObjectURL(next);
    }, () => undefined);
    return () => { active = false; if (loaded?.startsWith("blob:")) URL.revokeObjectURL(loaded); };
  }, [key, store, campaignId]);
  return url;
}

/** Retrato da criatura; sem imagem (ou enquanto carrega) mostra o ícone da categoria. */
export function CreatureImageThumb({ image, store, campaignId, kind, alt, className }: {
  readonly image: CreatureImage | undefined;
  readonly store: CreatureImageStore | undefined;
  readonly campaignId: string | undefined;
  readonly kind: CreatureKind;
  readonly alt: string;
  readonly className?: string;
}) {
  const url = useCreatureImageUrl(image, store, campaignId);
  const [failed, setFailed] = useState<string>();
  const classes = [styles.creatureImage, className ?? ""].filter(Boolean).join(" ");
  if (!url || failed === url) return <span className={classes} data-empty="true" aria-hidden="true"><CreatureKindIcon kind={kind} size={18} /></span>;
  return <span className={classes}><img src={url} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(url)} /></span>;
}
