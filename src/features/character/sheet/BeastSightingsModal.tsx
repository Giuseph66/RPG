import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, CaretDown, Funnel, MagnifyingGlass } from "@phosphor-icons/react";
import { AppModal, Button, InlineStatus } from "@components/ui";
import { SIZE_LABELS, StatBlock } from "@components/creatures/StatBlock";
import { CreatureThumb } from "@features/compendium";
import type { CreatureStatBlock } from "@domain/creatures";
import type { AppError, Result } from "@domain/contracts/errors";
import styles from "./wild-shape-panel.module.css";
import type { BeastSearchInput, CreatureSize, ExpandedBeastPage, SightingBeast } from "./types";

export interface BeastSightingsModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** Bestas do livro (catálogo base). */
  readonly bookBeasts: readonly SightingBeast[];
  /** Bestas dos suplementos ativos e das criaturas da campanha: entram em "Ampliadas" sem consultar o índice. */
  readonly extraBeasts: readonly SightingBeast[];
  /** Ids já marcados como vistos na ficha. */
  readonly seenIds: readonly string[];
  /** ND máximo que a forma consegue assumir; bestas acima dele ficam ocultas. */
  readonly maxChallenge?: number;
  /** Busca paginada no catálogo ampliado; ausente quando o catálogo não carrega neste aparelho. */
  readonly searchExpanded?: (input: BeastSearchInput) => Promise<Result<ExpandedBeastPage, AppError>>;
  /** Ficha completa de uma besta, para a visão de detalhes. */
  readonly loadBeast?: (id: string) => Promise<Result<CreatureStatBlock, AppError>>;
  /** Salva a lista completa escolhida (uma única alteração na ficha). */
  readonly onSave: (ids: readonly string[]) => Promise<Result<unknown, AppError>>;
}

type Tab = "book" | "expanded";
type SizeFilter = "all" | CreatureSize;

const SIZE_ORDER: readonly CreatureSize[] = ["tiny", "small", "medium", "large", "huge", "gargantuan"];

function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

function crValue(challenge: SightingBeast["challenge"]): number | null {
  return challenge ? challenge.numerator / challenge.denominator : null;
}

/** ND como fração de livro: 0, 1/8, 1/4, 1/2, 1, 2… */
function crText(challenge: SightingBeast["challenge"]): string {
  if (!challenge) return "—";
  return challenge.denominator === 1 ? String(challenge.numerator) : `${challenge.numerator}/${challenge.denominator}`;
}

function withinLimit(beast: SightingBeast, maxChallenge: number | undefined): boolean {
  if (maxChallenge === undefined) return true;
  const value = crValue(beast.challenge);
  return value !== null && value <= maxChallenge + 1e-9;
}

/** Agrupa por ND, do menor para o maior; cada grupo fica em ordem alfabética. */
function groupByChallenge(beasts: readonly SightingBeast[]): { readonly key: string; readonly label: string; readonly beasts: readonly SightingBeast[] }[] {
  const sorted = [...beasts].sort((left, right) => (crValue(left.challenge) ?? 0) - (crValue(right.challenge) ?? 0) || left.name.localeCompare(right.name, "pt-BR"));
  const groups: { key: string; label: string; beasts: SightingBeast[] }[] = [];
  for (const beast of sorted) {
    const value = crValue(beast.challenge);
    const key = value === null ? "sem-nd" : String(value);
    const last = groups.at(-1);
    if (last && last.key === key) last.beasts.push(beast);
    else groups.push({ key, label: value === null ? "Sem ND" : `ND ${crText(beast.challenge)}`, beasts: [beast] });
  }
  return groups;
}

/**
 * Escolha das bestas que o personagem já viu: lista por ND, busca, filtro de tamanho e ficha de cada criatura.
 * Só aparecem bestas que a forma consegue assumir; as marcadas acima do limite continuam salvas.
 */
export function BeastSightingsModal({ open, onClose, bookBeasts, extraBeasts, seenIds, maxChallenge, searchExpanded, loadBeast, onSave }: BeastSightingsModalProps) {
  const [tab, setTab] = useState<Tab>("book");
  const [query, setQuery] = useState("");
  const [sizeFilter, setSizeFilter] = useState<SizeFilter>("all");
  const [onlyChecked, setOnlyChecked] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(() => new Set());
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(seenIds));
  const [detailId, setDetailId] = useState<string>();
  const [detailBlock, setDetailBlock] = useState<CreatureStatBlock>();
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string>();
  const [entries, setEntries] = useState<readonly SightingBeast[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();

  // Cada abertura parte da ficha atual; fechar sem salvar descarta a seleção.
  useEffect(() => {
    if (!open) return;
    setSelected(new Set(seenIds));
    setTab("book");
    setQuery("");
    setSizeFilter("all");
    setOnlyChecked(false);
    setFiltersOpen(false);
    setDetailId(undefined);
    setSaveError(undefined);
    // seenIds muda de identidade a cada render do pai; só a abertura define o ponto de partida.
  }, [open]);

  // Catálogo ampliado: busca com pequena espera para não disparar uma consulta por tecla.
  useEffect(() => {
    if (!open || tab !== "expanded" || !searchExpanded) return undefined;
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setLoadError(undefined);
      void searchExpanded({ query: query.trim(), offset: 0, ...(sizeFilter === "all" ? {} : { size: sizeFilter }), ...(maxChallenge === undefined ? {} : { maxChallenge }) }).then((result) => {
        if (!active) return;
        setLoading(false);
        if (!result.ok) { setEntries([]); setHasMore(false); setOffset(0); setLoadError(result.error.message); return; }
        setEntries(result.value.entries);
        setOffset(result.value.entries.length);
        setHasMore(result.value.hasMore);
      });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [open, tab, query, sizeFilter, maxChallenge, searchExpanded]);

  // Ficha da besta aberta: carrega o bloco completo sob demanda.
  useEffect(() => {
    if (!open || !detailId || !loadBeast) return undefined;
    let active = true;
    setDetailBlock(undefined);
    setDetailError(undefined);
    setDetailLoading(true);
    void loadBeast(detailId).then((result) => {
      if (!active) return;
      setDetailLoading(false);
      if (result.ok) setDetailBlock(result.value);
      else setDetailError(result.error.message);
    });
    return () => { active = false; };
  }, [open, detailId, loadBeast]);

  const normalizedQuery = normalize(query);
  const passesFilters = (beast: SightingBeast): boolean => {
    if (!withinLimit(beast, maxChallenge)) return false;
    if (normalizedQuery && !normalize(beast.name).includes(normalizedQuery)) return false;
    if (sizeFilter !== "all" && beast.size !== sizeFilter) return false;
    if (onlyChecked && !selected.has(beast.id)) return false;
    return true;
  };

  const bookVisible = useMemo(() => bookBeasts.filter(passesFilters), [bookBeasts, normalizedQuery, sizeFilter, onlyChecked, selected, maxChallenge]);
  const expandedVisible = useMemo(() => {
    const bookIds = new Set(bookBeasts.map((beast) => beast.id));
    const seen = new Set<string>();
    const merged: SightingBeast[] = [];
    // Locais (suplementos e campanha) são filtrados aqui; os do índice já vêm filtrados do servidor.
    for (const beast of [...extraBeasts.filter(passesFilters), ...entries]) {
      if (bookIds.has(beast.id) || seen.has(beast.id) || !withinLimit(beast, maxChallenge)) continue;
      seen.add(beast.id);
      merged.push(beast);
    }
    return merged;
  }, [extraBeasts, entries, bookBeasts, normalizedQuery, sizeFilter, onlyChecked, selected, maxChallenge]);

  const visible = tab === "book" ? bookVisible : expandedVisible;
  const groups = useMemo(() => groupByChallenge(visible), [visible]);
  const dirty = selected.size !== seenIds.length || seenIds.some((id) => !selected.has(id));
  const filtering = sizeFilter !== "all" || onlyChecked;

  const toggle = (id: string) => setSelected((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const loadMore = async () => {
    if (!searchExpanded || loading) return;
    setLoading(true);
    const result = await searchExpanded({ query: query.trim(), offset, ...(sizeFilter === "all" ? {} : { size: sizeFilter }), ...(maxChallenge === undefined ? {} : { maxChallenge }) });
    setLoading(false);
    if (!result.ok) { setLoadError(result.error.message); return; }
    setEntries((current) => [...current, ...result.value.entries]);
    setOffset((current) => current + result.value.entries.length);
    setHasMore(result.value.hasMore);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError(undefined);
    const result = await onSave([...selected]);
    setSaving(false);
    if (result.ok) onClose();
    else setSaveError(result.error.message);
  };

  const renderRow = (beast: SightingBeast) => {
    const checked = selected.has(beast.id);
    const stats = [beast.armorClass !== undefined ? `CA ${beast.armorClass}` : undefined, beast.hitPoints !== undefined ? `PV ${beast.hitPoints}` : undefined].filter(Boolean).join(" · ");
    return (
      <li key={beast.id} className={styles.beastRow} data-checked={checked}>
        <button type="button" className={styles.beastMain} onClick={() => setDetailId(beast.id)} aria-label={`Ver ficha de ${beast.name}`}>
          <CreatureThumb src={beast.image?.src} />
          <span className={styles.beastInfo}>
            <strong>{beast.name}</strong>
            {stats ? <small>{stats}</small> : null}
          </span>
        </button>
        <label className={styles.beastCheck}>
          <input type="checkbox" checked={checked} onChange={() => toggle(beast.id)} disabled={saving} aria-label={`Marcar ${beast.name} como vista`} />
          <span className={styles.beastCheckBox} aria-hidden="true"><Check size={16} weight="bold" /></span>
        </label>
      </li>
    );
  };

  const list = (
    <>
      <div className={styles.beastToolbar}>
        <div className={styles.beastTabs} role="group" aria-label="Origem das bestas">
          <button type="button" className={styles.beastTab} aria-pressed={tab === "book"} onClick={() => setTab("book")}>Livro</button>
          <button type="button" className={styles.beastTab} aria-pressed={tab === "expanded"} onClick={() => setTab("expanded")} disabled={!searchExpanded && extraBeasts.length === 0}>Ampliadas</button>
        </div>
        <div className={styles.beastSearchRow}>
          <label className={styles.beastSearch}>
            <MagnifyingGlass size={18} aria-hidden="true" />
            <input type="search" placeholder="Buscar" aria-label="Buscar besta pelo nome" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
          </label>
          <button type="button" className={styles.filterButton} data-active={filtering} aria-label="Filtros" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((value) => !value)}>
            <Funnel size={20} weight={filtering ? "fill" : "regular"} aria-hidden="true" />
          </button>
        </div>
        {filtersOpen ? (
          <div className={styles.beastChips} role="group" aria-label="Filtros">
            <button type="button" className={styles.beastChip} aria-pressed={onlyChecked} onClick={() => setOnlyChecked((value) => !value)}>Só marcadas</button>
            {SIZE_ORDER.map((size) => <button key={size} type="button" className={styles.beastChip} aria-pressed={sizeFilter === size} onClick={() => setSizeFilter((current) => current === size ? "all" : size)}>{SIZE_LABELS[size]}</button>)}
          </div>
        ) : null}
      </div>
      {tab === "expanded" && !searchExpanded && extraBeasts.length === 0 ? <InlineStatus tone="warning">O catálogo ampliado não está disponível neste aparelho.</InlineStatus> : null}
      {tab === "expanded" && loadError ? <InlineStatus tone="error">{loadError}</InlineStatus> : null}
      {saveError ? <InlineStatus tone="error" assertive>{saveError}</InlineStatus> : null}
      {tab === "expanded" && loading && visible.length === 0 ? <p className={styles.beastIntro} aria-live="polite">Carregando bestas ampliadas…</p> : null}
      {!loading && visible.length === 0 ? <p className={styles.beastIntro}>Nenhuma besta encontrada{query || filtering ? " com esses filtros" : ""}.</p> : null}
      <div className={styles.beastList} aria-label={tab === "book" ? "Bestas do livro" : "Bestas ampliadas"}>
        {groups.map((group) => {
          const open = !collapsedGroups.has(group.key);
          const bodyId = `beast-group-${group.key}`;
          return (
            <section key={group.key} className={styles.beastGroup} aria-label={group.label}>
              <h3 className={styles.beastGroupTitle}>
                <button type="button" className={styles.beastGroupToggle} aria-expanded={open} aria-controls={bodyId} onClick={() => setCollapsedGroups((current) => {
                  const next = new Set(current);
                  if (next.has(group.key)) next.delete(group.key); else next.add(group.key);
                  return next;
                })}>
                  <CaretDown size={14} weight="bold" aria-hidden="true" className={open ? styles.groupCaretOpen : styles.groupCaret} />
                  <span>{group.label}</span>
                  <small>{group.beasts.length}</small>
                </button>
              </h3>
              {open ? <ul id={bodyId} className={styles.beastGroupList}>{group.beasts.map(renderRow)}</ul> : null}
            </section>
          );
        })}
      </div>
      {tab === "expanded" && hasMore && !loading ? <Button variant="secondary" size="sm" onClick={() => void loadMore()}>Carregar mais bestas</Button> : null}
    </>
  );

  const detail = detailId ? (
    <div className={styles.beastDetail}>
      <button type="button" className={styles.backButton} onClick={() => setDetailId(undefined)}>
        <ArrowLeft size={18} aria-hidden="true" /> Voltar à lista
      </button>
      {detailLoading ? <p className={styles.beastIntro} aria-live="polite">Carregando a ficha da besta…</p> : null}
      {detailError ? <InlineStatus tone="error">{detailError}</InlineStatus> : null}
      {detailBlock ? <StatBlock creature={detailBlock} headingLevel={3} /> : null}
    </div>
  ) : null;

  return (
    <AppModal open={open} title="Bestas vistas" onClose={onClose} fullScreen footer={
      <div className={styles.modalFooter}>
        {detailId ? <Button variant="secondary" disabled={saving} onClick={() => toggle(detailId)}>{selected.has(detailId) ? "Desmarcar" : "Marcar como vista"}</Button> : null}
        <Button variant="primary" busy={saving} disabled={!dirty || saving} onClick={() => void save()}>Salvar ({selected.size})</Button>
      </div>
    }>
      {detail ?? list}
    </AppModal>
  );
}
