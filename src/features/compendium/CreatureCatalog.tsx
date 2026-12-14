import { useEffect, useMemo, useState } from "react";
import { isBeastDefinition, type CreatureStatBlock } from "@domain/creatures";
import type { BeastSightingState } from "@domain/contracts/character";
import type { AppError, Result } from "@domain/contracts/errors";
import { AppModal, Button, InlineStatus, Input } from "@components/ui";
import { FunnelSimple } from "@phosphor-icons/react";
import { CreatureImage, StatBlock } from "@components/creatures/StatBlock";
import styles from "./creature-catalog.module.css";

type Filter = "all" | "beasts" | "seen";
type CreatureTypeFilter = "all" | CreatureStatBlock["creatureType"];
type CreatureSizeFilter = "all" | CreatureStatBlock["size"];
type AbilityKey = keyof CreatureStatBlock["abilityScores"];
type AbilityRange = Readonly<{ minimum: string; maximum: string }>;
const TYPE_LABELS: Readonly<Record<string, string>> = { aberration: "Aberração", beast: "Besta", celestial: "Celestial", construct: "Constructo", dragon: "Dragão", elemental: "Elemental", fey: "Fada", fiend: "Ínfero", giant: "Gigante", humanoid: "Humanoide", monstrosity: "Monstruosidade", ooze: "Limo", plant: "Planta", undead: "Morto-vivo" };
const SIZE_LABELS = { tiny: "Miúda", small: "Pequena", medium: "Média", large: "Grande", huge: "Enorme", gargantuan: "Imensa" } as const;
const PAGE_SIZE = 48;
const ABILITIES: readonly { readonly key: AbilityKey; readonly label: string }[] = [
  { key: "str", label: "Força" }, { key: "dex", label: "Destreza" }, { key: "con", label: "Constituição" },
  { key: "int", label: "Inteligência" }, { key: "wis", label: "Sabedoria" }, { key: "cha", label: "Carisma" },
];

function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
}

function challengeLabel(creature: CreatureStatBlock): string {
  const challenge = creature.challengeRating;
  if (!challenge) return "ND —";
  return `ND ${challenge.denominator === 1 ? challenge.numerator : `${challenge.numerator}/${challenge.denominator}`}`;
}

function matchesRange(value: number, minimum: string, maximum: string): boolean {
  return (minimum === "" || value >= Number(minimum)) && (maximum === "" || value <= Number(maximum));
}

export interface CreatureCatalogProps {
  readonly creatures: readonly CreatureStatBlock[];
  readonly beastsOnly?: boolean;
  readonly showSightings?: boolean;
  readonly sightings?: readonly BeastSightingState[];
  readonly characterName?: string;
  readonly loading?: boolean;
  readonly error?: string;
  readonly onMarkSeen?: (creature: CreatureStatBlock) => Promise<Result<unknown, AppError>>;
}

/** Catálogo pessoal: consultar é livre, registrar avistamento é sempre uma ação deliberada. */
export function CreatureCatalog({ creatures, sightings = [], characterName, loading, error, onMarkSeen, beastsOnly = false, showSightings = true }: CreatureCatalogProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [type, setType] = useState<CreatureTypeFilter>("all");
  const [size, setSize] = useState<CreatureSizeFilter>("all");
  const [minHitPoints, setMinHitPoints] = useState("");
  const [maxHitPoints, setMaxHitPoints] = useState("");
  const [minArmorClass, setMinArmorClass] = useState("");
  const [maxArmorClass, setMaxArmorClass] = useState("");
  const [abilityRanges, setAbilityRanges] = useState<Partial<Record<AbilityKey, AbilityRange>>>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [message, setMessage] = useState<{ readonly tone: "success" | "error"; readonly text: string }>();
  const seen = useMemo(() => new Set(sightings.map((sighting) => String(sighting.beastRef.entityId))), [sightings]);
  const catalogCreatures = useMemo(() => beastsOnly ? creatures.filter((creature) => creature.creatureType === "beast") : creatures, [beastsOnly, creatures]);
  const searchIndex = useMemo(() => catalogCreatures.map((creature) => ({ creature, text: normalizeSearch(`${creature.name} ${TYPE_LABELS[creature.creatureType] ?? creature.creatureType} ${SIZE_LABELS[creature.size]} ${(creature.tags ?? []).join(" ")} ${JSON.stringify(creature)}`) })), [catalogCreatures]);
  const visible = useMemo(() => searchIndex.filter(({ creature, text }) => {
    if (!beastsOnly && filter === "beasts" && creature.creatureType !== "beast") return false;
    if (filter === "seen" && !seen.has(String(creature.id))) return false;
    if (type !== "all" && creature.creatureType !== type) return false;
    if (size !== "all" && creature.size !== size) return false;
    if (!matchesRange(creature.hitPoints.average, minHitPoints, maxHitPoints) || !matchesRange(creature.armorClass, minArmorClass, maxArmorClass)) return false;
    if (ABILITIES.some(({ key }) => {
      const range = abilityRanges[key];
      return range && !matchesRange(creature.abilityScores[key], range.minimum, range.maximum);
    })) return false;
    const normalized = normalizeSearch(query.trim());
    return !normalized || text.includes(normalized);
  }).map(({ creature }) => creature), [abilityRanges, beastsOnly, filter, maxArmorClass, maxHitPoints, minArmorClass, minHitPoints, query, searchIndex, seen, size, type]);
  const pagedVisible = useMemo(() => visible.slice(0, pageSize), [pageSize, visible]);
  const filterSignature = `${beastsOnly}|${filter}|${type}|${size}|${minHitPoints}|${maxHitPoints}|${minArmorClass}|${maxArmorClass}|${JSON.stringify(abilityRanges)}|${query}`;
  useEffect(() => { setPageSize(PAGE_SIZE); }, [filterSignature]);
  const selected = catalogCreatures.find((creature) => String(creature.id) === selectedId);
  const selectedSeen = selected ? seen.has(String(selected.id)) : false;
  const selectedIsBeast = selected ? isBeastDefinition(selected) : false;
  const clearFilters = () => { setFilter("all"); setType("all"); setSize("all"); setMinHitPoints(""); setMaxHitPoints(""); setMinArmorClass(""); setMaxArmorClass(""); setAbilityRanges({}); };
  const activeFilterCount = Number(filter !== "all") + Number(!beastsOnly && type !== "all") + Number(size !== "all") + Number(Boolean(minHitPoints || maxHitPoints)) + Number(Boolean(minArmorClass || maxArmorClass)) + Object.values(abilityRanges).filter((range) => Boolean(range?.minimum || range?.maximum)).length;
  const markSeen = async () => {
    if (!selected || !onMarkSeen || busy || selectedSeen) return;
    setBusy(true); setMessage(undefined);
    const result = await onMarkSeen(selected);
    setBusy(false);
    setMessage(result.ok ? { tone: "success", text: `${selected.name} registrada como vista por ${characterName ?? "este personagem"}.` } : { tone: "error", text: result.error.message });
  };

  return <section className={styles.catalog} aria-labelledby="creature-catalog-title">
    <header className={styles.heading}><div><p className={styles.eyebrow}>Compêndio · Criaturas</p><h2 id="creature-catalog-title">{beastsOnly ? "Catálogo de bestas" : "Catálogo de criaturas"}</h2><p>{showSightings ? "Consulte os blocos completos. Uma criatura só fica marcada como vista quando você escolhe registrá-la." : "Consulte os blocos completos disponíveis para esta mesa."}</p></div><span className={styles.count}>{catalogCreatures.length} no catálogo{showSightings ? ` · ${seen.size} vistas` : ""}</span></header>
    {showSightings && !characterName ? <InlineStatus tone="info">Selecione uma ficha para salvar avistamentos pessoais.</InlineStatus> : null}
    {error ? <InlineStatus tone="error" assertive>{error}</InlineStatus> : null}
    {message ? <InlineStatus tone={message.tone} assertive={message.tone === "error"}>{message.text}</InlineStatus> : null}
    <div className={styles.controls}>
      <Input className={styles.search} label="Buscar criatura" placeholder="Nome, tipo, habilidade ou marcador" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
      <Button className={styles.filterTrigger} type="button" variant="secondary" aria-label={activeFilterCount ? `Abrir filtros, ${activeFilterCount} ativos` : "Abrir filtros"} title="Filtros" aria-haspopup="dialog" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(true)}><FunnelSimple size={20} aria-hidden="true" /></Button>
    </div>
    <AppModal open={filtersOpen} title={beastsOnly ? "Filtrar bestas" : "Filtrar criaturas"} onClose={() => setFiltersOpen(false)} dismissOnBackdrop className={styles.filterModal} backdropClassName={styles.filterBackdrop} footer={<><Button type="button" size="sm" variant="secondary" onClick={clearFilters}>Limpar</Button><Button type="button" size="sm" onClick={() => setFiltersOpen(false)}>Ver {visible.length.toLocaleString("pt-BR")} resultados</Button></>}>
      <div className={styles.filterPanel}>
        {!beastsOnly ? <label className={styles.filter}><span>Tipo de criatura</span><select aria-label="Tipo de criatura" value={type} onChange={(event) => setType(event.currentTarget.value as CreatureTypeFilter)}><option value="all">Todos os tipos</option>{Object.entries(TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label> : null}
        <label className={styles.filter}><span>Tamanho</span><select aria-label="Tamanho" value={size} onChange={(event) => setSize(event.currentTarget.value as CreatureSizeFilter)}><option value="all">Todos os tamanhos</option>{Object.entries(SIZE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {showSightings ? <label className={styles.filter}><span>Avistamento</span><select aria-label="Mostrar criaturas" value={filter} onChange={(event) => setFilter(event.currentTarget.value as Filter)}><option value="all">{beastsOnly ? "Todas as bestas" : "Todas"}</option>{!beastsOnly ? <option value="beasts">Bestas</option> : null}<option value="seen">Já vistas</option></select></label> : null}
        <fieldset className={styles.rangeGroup}><legend>Pontos de vida</legend><div><Input type="number" min={0} step={1} label="PV mínimo" value={minHitPoints} onChange={(event) => setMinHitPoints(event.currentTarget.value)} /><Input type="number" min={0} step={1} label="PV máximo" value={maxHitPoints} onChange={(event) => setMaxHitPoints(event.currentTarget.value)} /></div></fieldset>
        <fieldset className={styles.rangeGroup}><legend>Classe de armadura</legend><div><Input type="number" min={0} step={1} label="CA mínima" value={minArmorClass} onChange={(event) => setMinArmorClass(event.currentTarget.value)} /><Input type="number" min={0} step={1} label="CA máxima" value={maxArmorClass} onChange={(event) => setMaxArmorClass(event.currentTarget.value)} /></div></fieldset>
        <fieldset className={styles.abilityGroup}><legend>Atributos</legend>{ABILITIES.map(({ key, label }) => { const range = abilityRanges[key] ?? { minimum: "", maximum: "" }; return <div className={styles.abilityRange} key={key}><strong>{label}</strong><Input className={styles.compactNumber} type="number" min={1} max={30} label={`${label} mínimo`} placeholder="Mín." value={range.minimum} onChange={(event) => setAbilityRanges((current) => ({ ...current, [key]: { ...range, minimum: event.currentTarget.value } }))} /><Input className={styles.compactNumber} type="number" min={1} max={30} label={`${label} máximo`} placeholder="Máx." value={range.maximum} onChange={(event) => setAbilityRanges((current) => ({ ...current, [key]: { ...range, maximum: event.currentTarget.value } }))} /></div>; })}</fieldset>
      </div>
    </AppModal>
    {loading && catalogCreatures.length === 0 ? <p className={styles.empty} role="status">Carregando catálogo…</p> : visible.length === 0
      ? <div className={styles.empty}><strong>{catalogCreatures.length === 0 ? (beastsOnly ? "Nenhuma besta disponível" : "Nenhuma criatura disponível") : "Nenhuma correspondência"}</strong><span>{catalogCreatures.length === 0 ? "As fontes opcionais aparecem depois que o mestre as habilitar." : "Ajuste a busca ou o filtro."}</span></div>
      : <><ul id="creature-results" className={styles.grid}>{pagedVisible.map((creature) => <li key={String(creature.id)}><button type="button" className={styles.card} aria-haspopup="dialog" onClick={() => { setSelectedId(String(creature.id)); setMessage(undefined); }}>
        <CreatureImage creature={creature} className={styles.cardImage} />
        <span className={styles.cardMeta}><span>{TYPE_LABELS[creature.creatureType] ?? creature.creatureType}</span><span>{SIZE_LABELS[creature.size]}</span>{creature.isSwarm || (creature.tags ?? []).includes("swarm") ? <span>Enxame</span> : null}</span>
        <strong>{creature.name}</strong><span className={styles.cardStats}>{challengeLabel(creature)} · CA {creature.armorClass} · PV {creature.hitPoints.average}</span>
        {showSightings ? seen.has(String(creature.id)) ? <span className={styles.seen}>Vista por {characterName ?? "esta ficha"}</span> : <span className={styles.notSeen}>Ainda não registrada como vista</span> : null}
      </button></li>)}</ul>{pagedVisible.length < visible.length ? <div className={styles.pagination} aria-live="polite"><span>Mostrando {pagedVisible.length.toLocaleString("pt-BR")} de {visible.length.toLocaleString("pt-BR")} resultados.</span><Button type="button" size="sm" variant="secondary" aria-controls="creature-results" onClick={() => setPageSize((current) => Math.min(current + PAGE_SIZE, visible.length))}>Mostrar mais ({(visible.length - pagedVisible.length).toLocaleString("pt-BR")})</Button></div> : null}</>}
    <AppModal open={selected !== undefined} title="Criatura" onClose={() => { if (!busy) setSelectedId(undefined); }} className={styles.dialog}>
      {selected ? <div className={styles.detail}><StatBlock creature={selected} embedded />
        {showSightings ? <div className={styles.actions}>{selectedIsBeast ? <Button type="button" variant={selectedSeen ? "secondary" : "primary"} disabled={!onMarkSeen || selectedSeen || busy} busy={busy} onClick={() => void markSeen()}>{selectedSeen ? "Já marcada como vista" : "Marcar como vista"}</Button> : <p>Somente bestas podem ser registradas para Forma Selvagem.</p>}</div> : null}
      </div> : null}
    </AppModal>
  </section>;
}
