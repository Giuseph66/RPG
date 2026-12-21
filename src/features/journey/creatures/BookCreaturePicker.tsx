import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, MagnifyingGlass, PawPrint } from "@phosphor-icons/react";
import { AppModal, Button } from "@components/ui";
import { StatBlock } from "@components/creatures/StatBlock";
import { CREATURE_TYPES, type CreatureStatBlock, type CreatureType } from "@domain/creatures";
import { localizeCreature } from "@application/creatures";
import type { CreatureIndexEntry, ExpandedCreatureCatalog } from "@application/creatures";
import { creatureSourceLabel } from "@features/compendium/creature-labels";
import { challengeText } from "./book-base";
import styles from "./book-creature-picker.module.css";

const TYPE_LABELS: Readonly<Record<CreatureType, string>> = { aberration: "Aberração", beast: "Besta", celestial: "Celestial", construct: "Constructo", dragon: "Dragão", elemental: "Elemental", fey: "Fada", fiend: "Ínfero", giant: "Gigante", humanoid: "Humanoide", monstrosity: "Monstruosidade", ooze: "Limo", plant: "Planta", undead: "Morto-vivo" };
const SIZE_LABELS = { tiny: "Miúda", small: "Pequena", medium: "Média", large: "Grande", huge: "Enorme", gargantuan: "Imensa" } as const;
type SizeFilter = "all" | keyof typeof SIZE_LABELS;
type TypeFilter = "all" | CreatureType;
type Sort = "name" | "challenge";
type Origin = "book" | "expanded";

/** Rótulos dos tamanhos, do menor para o maior. */
const SIZES = Object.keys(SIZE_LABELS) as (keyof typeof SIZE_LABELS)[];
/** Evita montar centenas de linhas de uma vez; a busca e os filtros levam ao restante. */
const PAGE = 60;
/** Páginas do catálogo ampliado: ele tem milhares de fichas, então nunca vem de uma vez. */
const EXPANDED_PAGE = 40;

function normalize(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
}

function challengeValue(creature: CreatureStatBlock): number {
  // ND “—” vai para o fim da lista ao ordenar por dificuldade.
  return creature.challengeRating ? creature.challengeRating.numerator / creature.challengeRating.denominator : Number.POSITIVE_INFINITY;
}

export interface BookCreaturePickerProps {
  readonly creatures: readonly CreatureStatBlock[];
  /** Importadas de outras fontes (SRD, 5etools, homebrew). Só entram as fichas completas, como no Compêndio. */
  readonly expandedCatalog?: ExpandedCreatureCatalog;
  /** O rascunho já tem um bloco estatístico que a escolha vai substituir. */
  readonly replacing?: boolean;
  readonly onClose: () => void;
  readonly onPick: (creature: CreatureStatBlock) => void;
}

/** Busca no catálogo publicado (livros e suplementos) uma criatura para servir de base ao animal. */
export function BookCreaturePicker({ creatures, expandedCatalog, replacing = false, onClose, onPick }: BookCreaturePickerProps) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<TypeFilter>("beast");
  const [size, setSize] = useState<SizeFilter>("all");
  const [sort, setSort] = useState<Sort>("name");
  const [origin, setOrigin] = useState<Origin>("book");
  const [selectedId, setSelectedId] = useState<string>();
  const [limit, setLimit] = useState(PAGE);
  // Catálogo ampliado: uma página por vez, com busca depois de uma pausa na digitação.
  const [expanded, setExpanded] = useState<{ readonly status: "idle" | "loading" | "ready" | "error"; readonly entries: readonly CreatureIndexEntry[]; readonly total: number; readonly hasMore: boolean; readonly error?: string }>({ status: "idle", entries: [], total: 0, hasMore: false });
  const [expandedBlock, setExpandedBlock] = useState<{ readonly id: string; readonly status: "loading" | "ready" | "error"; readonly creature?: CreatureStatBlock; readonly error?: string }>();
  const searchToken = useRef(0);
  const previewRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const needle = normalize(query.trim());
    return creatures
      .filter((creature) => (type === "all" || creature.creatureType === type) && (size === "all" || creature.size === size))
      .filter((creature) => !needle || normalize(`${creature.name} ${(creature.tags ?? []).join(" ")}`).includes(needle))
      .sort((left, right) => sort === "challenge"
        ? challengeValue(left) - challengeValue(right) || left.name.localeCompare(right.name, "pt-BR")
        : left.name.localeCompare(right.name, "pt-BR"));
  }, [creatures, query, size, sort, type]);
  const shown = matches.slice(0, limit);
  const isExpanded = origin === "expanded";
  const selected = isExpanded
    ? (expandedBlock?.status === "ready" && expandedBlock.id === selectedId ? expandedBlock.creature : undefined)
    : creatures.find((creature) => String(creature.id) === selectedId);
  const selectedEntry = isExpanded ? expanded.entries.find((entry) => entry.id === selectedId) : undefined;

  // Nova busca ou filtro recomeça a lista do topo.
  useEffect(() => { setLimit(PAGE); }, [query, size, sort, type]);
  useEffect(() => { setSelectedId(undefined); }, [origin]);

  const searchExpanded = (offset: number) => {
    if (!expandedCatalog) return;
    const token = ++searchToken.current;
    setExpanded((current) => ({ ...current, status: "loading", error: undefined, ...(offset === 0 ? { entries: [], total: 0, hasMore: false } : {}) }));
    const text = query.trim();
    void expandedCatalog.search({
      source: "expanded", includeReferences: false, limit: EXPANDED_PAGE, offset,
      ...(text ? { query: text } : { order: "name" as const }),
      ...(type === "all" ? {} : { creatureType: type }),
      ...(size === "all" ? {} : { size }),
      ...(sort === "challenge" ? { sortBy: "challengeRating" as const } : {}),
    }).then((result) => {
      if (token !== searchToken.current) return;
      if (!result.ok) { setExpanded((current) => ({ ...current, status: "error", error: result.error.message })); return; }
      setExpanded((current) => ({ status: "ready", entries: offset === 0 ? result.value.entries : [...current.entries, ...result.value.entries], total: result.value.total, hasMore: result.value.hasMore }));
    }, (cause: unknown) => {
      if (token === searchToken.current) setExpanded((current) => ({ ...current, status: "error", error: cause instanceof Error ? cause.message : "Não foi possível buscar as criaturas ampliadas." }));
    });
  };
  useEffect(() => {
    if (!isExpanded || !expandedCatalog) return undefined;
    const timer = window.setTimeout(() => searchExpanded(0), query.trim() ? 220 : 0);
    return () => window.clearTimeout(timer);
  }, [isExpanded, expandedCatalog, query, type, size, sort]);
  // A ficha completa só é baixada quando alguém escolhe a criatura.
  useEffect(() => {
    if (!isExpanded || !expandedCatalog || !selectedId) { setExpandedBlock(undefined); return undefined; }
    let active = true;
    setExpandedBlock({ id: selectedId, status: "loading" });
    void expandedCatalog.getById(selectedId).then((result) => {
      if (!active) return;
      setExpandedBlock(result.ok ? { id: selectedId, status: "ready", creature: localizeCreature(result.value) } : { id: selectedId, status: "error", error: result.error.message });
    }, (cause: unknown) => { if (active) setExpandedBlock({ id: selectedId, status: "error", error: cause instanceof Error ? cause.message : "Não foi possível abrir a ficha." }); });
    return () => { active = false; };
  }, [isExpanded, expandedCatalog, selectedId]);
  // No celular a prévia fica abaixo da lista; leva o olhar até ela quando a escolha muda.
  useEffect(() => { if (selectedId) previewRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, [selectedId]);

  return <AppModal
    open
    title="Escolher criatura-base"
    onClose={onClose}
    className={styles.dialog}
    initialFocusRef={searchRef}
    footer={<div className={styles.footer}>
      <p className={styles.status} role="status">
        {selected ? <><strong>{selected.name}</strong> · ND {challengeText(selected.challengeRating)}{replacing ? " · substitui o bloco estatístico atual" : ""}</> : selectedEntry && expandedBlock?.status === "loading" ? <>Abrindo <strong>{selectedEntry.name}</strong>…</> : "Escolha uma criatura para ver o bloco completo."}
      </p>
      <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
      <Button type="button" disabled={!selected} onClick={() => selected && onPick(selected)}><PawPrint size={16} aria-hidden="true" /> Usar como base</Button>
    </div>}
  >
    {expandedCatalog ? <div className={styles.origins} role="group" aria-label="De onde vem a criatura">
      <button type="button" className={styles.origin} aria-pressed={origin === "book"} onClick={() => setOrigin("book")}>Do livro <small>{creatures.length.toLocaleString("pt-BR")}</small></button>
      <button type="button" className={styles.origin} aria-pressed={origin === "expanded"} onClick={() => setOrigin("expanded")}>Ampliadas{expanded.status === "ready" ? <small>{expanded.total.toLocaleString("pt-BR")}</small> : null}</button>
    </div> : null}
    <p className={styles.lead}><BookOpen size={18} weight="duotone" aria-hidden="true" /> {isExpanded ? "Fichas completas importadas de outras fontes (SRD, 5etools, homebrew). Referências sem ficha de combate ficam de fora; confira os valores antes de usar na mesa." : "Copia CA, PV, atributos e ações da criatura para a sua. Nada é ligado ao original: você edita a cópia à vontade."}</p>
    <div className={styles.controls}>
      <label className={[styles.control, styles.search].join(" ")}>
        <span>Buscar</span>
        <span className={styles.searchBox}><MagnifyingGlass size={16} aria-hidden="true" /><input ref={searchRef} type="search" placeholder="Nome ou marcador, ex.: lobo" value={query} onChange={(event) => setQuery(event.currentTarget.value)} /></span>
      </label>
      <label className={styles.control}><span>Tipo</span><select value={type} onChange={(event) => setType(event.currentTarget.value as TypeFilter)}><option value="all">Todos os tipos</option>{CREATURE_TYPES.map((item) => <option key={item} value={item}>{TYPE_LABELS[item]}</option>)}</select></label>
      <label className={styles.control}><span>Tamanho</span><select value={size} onChange={(event) => setSize(event.currentTarget.value as SizeFilter)}><option value="all">Todos</option>{SIZES.map((item) => <option key={item} value={item}>{SIZE_LABELS[item]}</option>)}</select></label>
      <label className={styles.control}><span>Ordem</span><select value={sort} onChange={(event) => setSort(event.currentTarget.value as Sort)}><option value="name">Nome</option><option value="challenge">ND, do menor ao maior</option></select></label>
    </div>
    <p className={styles.count} role="status">{isExpanded ? (expanded.status === "loading" && expanded.entries.length === 0 ? "Buscando…" : `${expanded.total.toLocaleString("pt-BR")} fichas completas`) : matches.length === creatures.length ? `${matches.length} criaturas` : `${matches.length} de ${creatures.length} criaturas`}</p>
    <div className={styles.layout}>
      {isExpanded ? (expanded.status === "error" ? <p className={styles.empty}><strong>Não foi possível buscar</strong><span>{expanded.error}</span><button type="button" className={styles.more} onClick={() => searchExpanded(0)}>Tentar de novo</button></p>
        : expanded.status !== "loading" && expanded.entries.length === 0 ? <p className={styles.empty}><strong>Nenhuma correspondência</strong><span>Tente outro nome ou volte o tipo para “Todos os tipos”.</span></p>
        : <ul className={styles.list} aria-label="Criaturas ampliadas encontradas">
          {expanded.entries.map((entry) => <li key={entry.id}>
            <button type="button" className={styles.row} aria-pressed={entry.id === selectedId} onClick={() => setSelectedId(entry.id)}>
              <strong>{entry.name}</strong>
              <span>{[entry.creatureType ? TYPE_LABELS[entry.creatureType] : undefined, entry.size ? SIZE_LABELS[entry.size] : undefined, `ND ${challengeText(entry.challengeRating ?? null)}`].filter(Boolean).join(" · ")}</span>
              <small>{[entry.armorClass === undefined ? undefined : `CA ${entry.armorClass}`, entry.hitPoints === undefined ? undefined : `PV ${entry.hitPoints}`, creatureSourceLabel(entry.sourceId)].filter(Boolean).join(" · ")}</small>
            </button>
          </li>)}
          {expanded.hasMore ? <li><button type="button" className={styles.more} disabled={expanded.status === "loading"} onClick={() => searchExpanded(expanded.entries.length)}>{expanded.status === "loading" ? "Carregando…" : `Mostrar mais (${(expanded.total - expanded.entries.length).toLocaleString("pt-BR")} restantes)`}</button></li> : null}
        </ul>)
      : creatures.length === 0 ? <p className={styles.empty}>O catálogo de criaturas não está disponível agora.</p>
        : matches.length === 0 ? <p className={styles.empty}><strong>Nenhuma correspondência</strong><span>Tente outro nome ou volte o tipo para “Todos os tipos”.</span></p>
        : <ul className={styles.list} aria-label="Criaturas encontradas">
          {shown.map((creature) => {
            const active = String(creature.id) === selectedId;
            return <li key={String(creature.id)}>
              <button type="button" className={styles.row} aria-pressed={active} onClick={() => setSelectedId(String(creature.id))}>
                <strong>{creature.name}</strong>
                <span>{TYPE_LABELS[creature.creatureType]} · {SIZE_LABELS[creature.size]} · ND {challengeText(creature.challengeRating)}</span>
                <small>CA {creature.armorClass} · PV {creature.hitPoints.average}</small>
              </button>
            </li>;
          })}
          {matches.length > shown.length ? <li><button type="button" className={styles.more} onClick={() => setLimit((current) => current + PAGE)}>Mostrar mais ({matches.length - shown.length} restantes)</button></li> : null}
        </ul>}
      <div className={styles.preview} ref={previewRef}>
        {selected ? <StatBlock creature={selected} headingLevel={3} rollBonuses /> : isExpanded && expandedBlock?.status === "loading" ? <p className={styles.previewEmpty} role="status">Abrindo a ficha…</p> : isExpanded && expandedBlock?.status === "error" ? <p className={styles.previewEmpty} role="alert">{expandedBlock.error}</p> : <div className={styles.previewEmpty}><BookOpen size={28} weight="duotone" aria-hidden="true" /><p>O bloco completo aparece aqui quando você escolhe uma criatura da lista.</p></div>}
      </div>
    </div>
  </AppModal>;
}
