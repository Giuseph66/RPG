import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";

import { AppModal, Badge, Button, IconButton, InlineStatus, Input } from "@components/ui";
import { BookOpen, BookmarkSimple, Books, Brain, CaretDown, CircleNotch, Eye, EyeSlash, X, Crosshair, FirstAidKit, FunnelSimple, MagnifyingGlass, PawPrint, Shield, Sparkle, Sword, UsersThree } from "@phosphor-icons/react";
import type { CompendiumCategory, CompendiumFilters, CompendiumBookCreatureDefinition, CompendiumBookRuleDefinition, CompendiumBookSpellDefinition, CompendiumDetail, CompendiumIndexEntry } from "@application/compendium";
import type { CreatureIndexEntry } from "@application/creatures";
import { CREATURE_TYPES, type CreatureType } from "@domain/creatures";
import type { Ability } from "@domain/contracts/primitives";
import { StatBlock } from "@components/creatures/StatBlock";
import type { EquipmentDefinition } from "@domain/contracts/definitions/equipment";
import type { SpellDefinition } from "@domain/contracts/definitions/spell";

import type { CompendiumDetailProps, CompendiumProps } from "./types";
import { CREATURE_TYPE_LABELS } from "./creature-labels";
import { CreatureThumb, ExpandedCreatureDetailModal, ExpandedCreatureGroup } from "./ExpandedCreatureResults";
import { ResultGroup } from "./ResultGroup";
import { XanatharNameGenerator } from "./XanatharNameGenerator";
import { XanatharTools } from "./XanatharTools";
import { XanatharEncounters } from "./XanatharEncounters";
import { FilterSelect } from "./FilterSelect";
import styles from "./compendium.module.css";

const DEFAULT_FILTERS = { query: "" } as const;
const MIN_QUERY_LENGTH = 3;

function categoryIcon(id: string): ReactNode {
  if (id === "combat") return <Sword size={19} weight="duotone" aria-hidden="true" />;
  if (id === "condition" || id === "conditions") return <Shield size={19} weight="duotone" aria-hidden="true" />;
  if (id === "attributes") return <Brain size={19} weight="duotone" aria-hidden="true" />;
  if (id === "skills") return <Crosshair size={19} weight="duotone" aria-hidden="true" />;
  if (id === "race" || id === "races" || id === "class" || id === "classes") return <UsersThree size={19} weight="duotone" aria-hidden="true" />;
  if (id === "spell" || id === "spells" || id === "magia" || id === "magias") return <Sparkle size={19} weight="duotone" aria-hidden="true" />;
  if (id === "creature") return <PawPrint size={19} weight="duotone" aria-hidden="true" />;
  if (id === "rest") return <FirstAidKit size={19} weight="duotone" aria-hidden="true" />;
  return <BookOpen size={19} weight="duotone" aria-hidden="true" />;
}

function formatSource(source: CompendiumDetail["sourceRefs"][number]): string {
  const page = source.printedPage === undefined ? "" : `, p. ${source.printedPage}`;
  const book = String(source.sourceId) === "xanathar-guide-to-everything" ? "Guia de Xanathar · " : "";
  return `${book}${source.chapter}${page}`;
}

const CATEGORY_NAMES: Readonly<Record<string, string>> = { adventure: "Aventura", attributes: "Atributo", background: "Antecedente", class: "Classe", combat: "Combate", condition: "Condição", creature: "Criatura", "dm-tools": "Ferramentas do Mestre", equipment: "Equipamento", feat: "Talento", feature: "Característica", language: "Linguagem", movement: "Movimentação", progression: "Progressão", race: "Raça", resource: "Recurso", rest: "Descanso", rules: "Regras", skills: "Perícia", spell: "Magia", subclass: "Subclasse", subrace: "Sub-raça", "character-template": "Modelo de personagem" };

// Nomes do livro em caixa-alta ("ARANHA GIGANTE") são exibidos em estilo de frase só via CSS; o texto continua o original.
function isShouted(title: string): boolean {
  return /\p{L}{2}/u.test(title) && title === title.toLocaleUpperCase("pt-BR");
}

function categoryName(category: string): string {
  return CATEGORY_NAMES[category] ?? category;
}

function formatHumanReference(detail: CompendiumDetail): string {
  return `${categoryName(detail.category)} · ${detail.title}`;
}

function tagLabel(tag: string): string {
  if (tag === "revisao-assistida") return "Revisão assistida · OCR";
  if (tag === "xanathar") return "Guia de Xanathar";
  return tag;
}

function isSpellDefinition(definition: CompendiumDetail["definition"]): definition is SpellDefinition {
  if (!definition || typeof definition !== "object") return false;
  const candidate = definition as Partial<SpellDefinition>;
  return typeof candidate.level === "number" && typeof candidate.school === "string" && candidate.castingTime !== null && typeof candidate.castingTime === "object" && candidate.range !== null && typeof candidate.range === "object" && candidate.components !== null && typeof candidate.components === "object" && candidate.duration !== null && typeof candidate.duration === "object" && typeof candidate.concentration === "boolean" && typeof candidate.ritual === "boolean";
}

function isBookSpellDefinition(definition: CompendiumDetail["definition"]): definition is CompendiumBookSpellDefinition {
  return Boolean(definition && typeof definition === "object" && "kind" in definition && definition.kind === "book-spell");
}

function isBookRuleDefinition(definition: CompendiumDetail["definition"]): definition is CompendiumBookRuleDefinition {
  return Boolean(definition && typeof definition === "object" && "kind" in definition && definition.kind === "book-rule");
}

function isBookCreatureDefinition(definition: CompendiumDetail["definition"]): definition is CompendiumBookCreatureDefinition {
  return Boolean(definition && typeof definition === "object" && "kind" in definition && definition.kind === "book-creature");
}

function definitionDescription(definition: CompendiumDetail["definition"]): string | undefined {
  if (!definition || typeof definition !== "object" || !("description" in definition) || typeof definition.description !== "string") return undefined;
  return definition.description;
}

function formatCastingTime(spell: SpellDefinition): string {
  const names = { action: "Ação", "bonus-action": "Ação bônus", reaction: "Reação", minutes: "Minutos", hours: "Horas" } as const;
  if (spell.castingTime.kind === "reaction" && spell.castingTime.reactionTrigger) return `Reação: ${spell.castingTime.reactionTrigger}`;
  return spell.castingTime.amount ? `${spell.castingTime.amount} ${names[spell.castingTime.kind].toLocaleLowerCase("pt-BR")}` : names[spell.castingTime.kind];
}

function formatRange(spell: SpellDefinition): string {
  if (spell.range.kind === "self") return "Você";
  if (spell.range.kind === "touch") return "Toque";
  if (spell.range.kind === "special") return "Especial";
  return spell.range.distanceCm === undefined ? "À distância" : `${Number(spell.range.distanceCm) / 100} m`;
}

function formatDuration(spell: SpellDefinition): string {
  if (spell.duration.kind === "instantaneous") return "Instantânea";
  if (spell.duration.kind === "until-dispelled") return "Até ser dissipada";
  if (spell.duration.kind === "special") return "Especial";
  return spell.duration.amount === undefined ? spell.duration.kind : `${spell.duration.amount} ${spell.duration.unit === "round" ? "rodada(s)" : spell.duration.unit === "minute" ? "minuto(s)" : "hora(s)"}`;
}

function SpellDetails({ spell }: { spell: SpellDefinition }) {
  const schools: Record<SpellDefinition["school"], string> = { abjuration: "Abjuração", conjuration: "Conjuração", divination: "Adivinhação", enchantment: "Encantamento", evocation: "Evocação", illusion: "Ilusão", necromancy: "Necromancia", transmutation: "Transmutação" };
  const components = [spell.components.verbal ? "V" : "", spell.components.somatic ? "S" : "", spell.components.material ? `M (${spell.components.material.descriptionSummary})` : ""].filter(Boolean).join(", ");
  return <section className={styles.spellDetails} aria-labelledby="spell-details-title"><h3 id="spell-details-title">Detalhes da magia</h3><dl><div><dt>Círculo</dt><dd>{spell.level === 0 ? "Truque" : `${spell.level}º`}</dd></div><div><dt>Escola</dt><dd>{schools[spell.school]}</dd></div><div><dt>Conjuração</dt><dd>{formatCastingTime(spell)}</dd></div><div><dt>Alcance</dt><dd>{formatRange(spell)}</dd></div><div><dt>Componentes</dt><dd>{components || "Não informado"}</dd></div><div><dt>Duração</dt><dd>{formatDuration(spell)}</dd></div><div><dt>Concentração</dt><dd>{spell.concentration ? "Sim" : "Não"}</dd></div><div><dt>Ritual</dt><dd>{spell.ritual ? "Sim" : "Não"}</dd></div></dl></section>;
}

function BookSpellDetails({ spell }: { spell: CompendiumBookSpellDefinition }) {
  const classNames: Readonly<Record<string, string>> = { bard: "Bardo", warlock: "Bruxo", cleric: "Clérigo", druid: "Druida", sorcerer: "Feiticeiro", wizard: "Mago", paladin: "Paladino", ranger: "Patrulheiro" };
  return <section className={styles.spellDetails} aria-labelledby="spell-details-title"><h3 id="spell-details-title">Detalhes da magia</h3><dl><div><dt>Círculo</dt><dd>{spell.level === 0 ? "Truque" : `${spell.level}º`}</dd></div><div><dt>Escola</dt><dd>{spell.school}</dd></div><div><dt>Conjuração</dt><dd>{spell.castingTime}</dd></div><div><dt>Alcance</dt><dd>{spell.range}</dd></div><div><dt>Componentes</dt><dd>{spell.components}</dd></div><div><dt>Duração</dt><dd>{spell.duration}</dd></div><div><dt>Concentração</dt><dd>{spell.concentration ? "Sim" : "Não"}</dd></div><div><dt>Ritual</dt><dd>{spell.ritual ? "Sim" : "Não"}</dd></div><div className={styles.spellWide}><dt>Classes</dt><dd>{spell.classes.map((classId) => classNames[classId] ?? classId).join(", ")}</dd></div></dl></section>;
}

/** Subtítulo em caixa alta preservado pela normalização do texto do livro. */
const BOOK_SUBHEADING = /^(?=.*[A-ZÀ-Ú]{3})[^a-zà-ú]{3,60}$/;

function isEquipmentDefinition(definition: CompendiumDetail["definition"]): definition is EquipmentDefinition {
  if (!definition || typeof definition !== "object") return false;
  const candidate = definition as Partial<EquipmentDefinition>;
  return typeof candidate.valueCp === "number" && typeof candidate.weightGrams === "number" && typeof candidate.category === "string";
}

/** Custo na maior moeda que o representa sem fração, como o livro imprime: 1.000 po, 5 pp, 2 pc. */
function formatCost(copperPieces: number): string {
  if (copperPieces <= 0) return "—";
  if (copperPieces % 100 === 0) return `${(copperPieces / 100).toLocaleString("pt-BR")} po`;
  if (copperPieces % 10 === 0) return `${copperPieces / 10} pp`;
  return `${copperPieces} pc`;
}

/** Peso em kg; "–" quando o livro não informa peso. */
function formatWeight(grams: number): string {
  return grams <= 0 ? "–" : `${(grams / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} kg`;
}

const hasNumericRange = (range?: { readonly minimum?: number; readonly maximum?: number }) => range?.minimum !== undefined || range?.maximum !== undefined;

/** Linha crua da tabela "Equipamento" anexada como descrição; o bloco Custo e peso a substitui. */
const EQUIPMENT_TABLE_ROW = /^EQUIPAMENTO\s+Item\s+Custo\s+Peso\b/;

function EquipmentDetails({ item }: { item: EquipmentDefinition }) {
  return <section className={styles.spellDetails} aria-labelledby="equipment-details-title"><h3 id="equipment-details-title">Custo e peso</h3><dl><div><dt>Custo</dt><dd>{item.valueKnown === false ? "Não informado" : formatCost(Number(item.valueCp))}</dd></div><div><dt>Peso</dt><dd>{item.weightKnown === false ? "Não informado" : formatWeight(Number(item.weightGrams))}</dd></div></dl></section>;
}

export function CompendiumDetailPanel({ detail }: CompendiumDetailProps) {
  const bookSpell = isBookSpellDefinition(detail.definition) ? detail.definition : undefined;
  const bookRule = isBookRuleDefinition(detail.definition) ? detail.definition : undefined;
  const bookCreature = isBookCreatureDefinition(detail.definition) ? detail.definition : undefined;
  if (bookCreature) return <article className={styles.detail}><StatBlock creature={bookCreature.statBlock} headingLevel={2} embedded /></article>;
  const equipment = isEquipmentDefinition(detail.definition) ? detail.definition : undefined;
  const description = definitionDescription(detail.definition);
  const body = description !== undefined && EQUIPMENT_TABLE_ROW.test(description) ? undefined : description ?? detail.summary;
  const showPrice = equipment !== undefined && (equipment.valueKnown === false || equipment.weightKnown === false || Number(equipment.valueCp) > 0 || Number(equipment.weightGrams) > 0);
  return <article className={styles.detail} aria-labelledby="compendium-detail-title"><div className={styles.detailHeading}><h2 id="compendium-detail-title">{detail.title}</h2><span className={styles.technicalId}>{detail.origin === "campaign" ? "Item da jornada · aprovado pelo mestre" : formatHumanReference(detail)}</span></div>{detail.origin === "campaign" && detail.summary ? <p className={styles.summary}>{detail.summary}</p> : null}{bookSpell ? <p className={styles.summary}>{bookSpell.description}</p> : !bookRule && body ? <p className={styles.summary}>{body}</p> : null}{equipment && showPrice ? <EquipmentDetails item={equipment} /> : null}{isSpellDefinition(detail.definition) ? <SpellDetails spell={detail.definition} /> : bookSpell ? <BookSpellDetails spell={bookSpell} /> : null}{bookRule ? <section className={styles.bookRuleText} aria-label="Texto da regra"><h3>{bookRule.sourceHeading}</h3>{bookRule.text.split(/\n{2,}/).map((block, index) => BOOK_SUBHEADING.test(block) ? <h4 key={index} className={styles.bookSubheading}>{block}</h4> : <p key={index} className={block.startsWith("•") ? styles.bookListItem : undefined}>{block}</p>)}</section> : null}{detail.ref.kind === "static" && detail.ref.entityId === "xan-name-tables" ? <XanatharNameGenerator /> : null}{detail.ref.kind === "static" ? <XanatharTools key={detail.ref.entityId} id={detail.ref.entityId} /> : null}{detail.ref.kind === "static" && detail.ref.entityId === "xan-random-encounters" ? <XanatharEncounters /> : null}{bookSpell?.higherLevels ? <section className={styles.higherLevels}><h3>Em níveis superiores</h3><p>{bookSpell.higherLevels}</p></section> : null}{detail.sourceRefs.length > 0 ? <div className={styles.detailMeta}><span>Fonte · {detail.sourceRefs.map(formatSource).join(" · ")}</span></div> : null}{detail.tags.length > 0 ? <div className={styles.tagList}>{detail.tags.map((tag) => <Badge key={tag}>{tagLabel(tag)}</Badge>)}</div> : null}</article>;
}

/**
 * Mostra quais filtros estão valendo. As categorias podem estar recolhidas quando o
 * resultado é lido, então a seleção e a busca precisam aparecer junto aos resultados.
 * Cada chip também limpa o próprio filtro.
 */
function ActiveFilters({ filters, categories, onClear }: { readonly filters: CompendiumFilters; readonly categories: readonly CompendiumCategory[]; readonly onClear: (patch: Partial<CompendiumFilters>) => void }) {
  const categoryLabel = filters.category ? categories.find((candidate) => candidate.id === filters.category)?.label ?? categoryName(filters.category) : undefined;
  const query = filters.query.trim();
  const chips: readonly { readonly key: string; readonly label: string; readonly value: string; readonly clear: () => void }[] = [
    ...(categoryLabel ? [{ key: "category", label: "Categoria", value: categoryLabel, clear: () => onClear({ category: undefined }) }] : []),
    // Um chip por valor: dá para tirar um tipo ou um ND sem desfazer os outros.
    ...(filters.creatureTypes ?? []).map((type) => ({ key: `type-${type}`, label: "Tipo", value: CREATURE_TYPE_LABELS[type], clear: () => onClear({ creatureTypes: filters.creatureTypes?.filter((item) => item !== type) }) })),
    ...(filters.challenges ?? []).map((challenge) => ({ key: `nd-${challenge}`, label: "ND", value: challengeLabel(challenge), clear: () => onClear({ challenges: filters.challenges?.filter((item) => item !== challenge) }) })),
    ...(hasNumericRange(filters.creatureArmorClass) ? [{ key: "creature-ac", label: "CA", value: `${filters.creatureArmorClass?.minimum ?? "—"}–${filters.creatureArmorClass?.maximum ?? "—"}`, clear: () => onClear({ creatureArmorClass: undefined }) }] : []),
    ...(hasNumericRange(filters.creatureHitPoints) ? [{ key: "creature-hp", label: "PV", value: `${filters.creatureHitPoints?.minimum ?? "—"}–${filters.creatureHitPoints?.maximum ?? "—"}`, clear: () => onClear({ creatureHitPoints: undefined }) }] : []),
    ...ABILITIES.filter(({ key }) => hasNumericRange(filters.creatureAbilities?.[key])).map(({ key, label }) => { const range = filters.creatureAbilities?.[key]; return { key: `creature-${key}`, label, value: `${range?.minimum ?? "—"}–${range?.maximum ?? "—"}`, clear: () => onClear({ creatureAbilities: { ...filters.creatureAbilities, [key]: undefined } }) }; }),
    ...(filters.spellLevels ?? []).map((level) => ({ key: `spell-level-${level}`, label: "Círculo", value: level === 0 ? "Truque" : `${level}º`, clear: () => onClear({ spellLevels: filters.spellLevels?.filter((item) => item !== level) }) })),
    ...(filters.spellSchools ?? []).map((school) => ({ key: `spell-school-${school}`, label: "Escola", value: SPELL_SCHOOLS.find((item) => item.value === school)?.label ?? school, clear: () => onClear({ spellSchools: filters.spellSchools?.filter((item) => item !== school) }) })),
    ...(filters.spellClasses ?? []).map((classId) => ({ key: `spell-class-${classId}`, label: "Classe", value: SPELL_CLASSES.find((item) => item.value === classId)?.label ?? classId, clear: () => onClear({ spellClasses: filters.spellClasses?.filter((item) => item !== classId) }) })),
    ...(filters.spellRitualOnly ? [{ key: "spell-ritual", label: "Magia", value: "Ritual", clear: () => onClear({ spellRitualOnly: false }) }] : []),
    ...(filters.spellConcentrationOnly ? [{ key: "spell-concentration", label: "Magia", value: "Concentração", clear: () => onClear({ spellConcentrationOnly: false }) }] : []),
    ...(query ? [{ key: "query", label: "Busca", value: `“${query}”`, clear: () => onClear({ query: "" }) }] : []),
    ...(filters.favoriteOnly ? [{ key: "favorites", label: "Filtro", value: "Somente favoritos", clear: () => onClear({ favoriteOnly: false }) }] : []),
  ];
  if (chips.length === 0) return null;
  return <div className={styles.activeFilters} aria-label="Filtros ativos">{chips.map((chip) => <span className={styles.filterChip} key={chip.key}><small>{chip.label}</small><strong>{chip.value}</strong><button type="button" aria-label={`Limpar ${chip.label.toLocaleLowerCase("pt-BR")}`} onClick={chip.clear}><X size={13} weight="bold" aria-hidden="true" /></button></span>)}</div>;
}

const TYPE_OPTIONS = CREATURE_TYPES.map((type) => ({ value: type, label: CREATURE_TYPE_LABELS[type] }));
const ABILITIES: readonly { readonly key: Ability; readonly label: string }[] = [{ key: "str", label: "Força" }, { key: "dex", label: "Destreza" }, { key: "con", label: "Constituição" }, { key: "int", label: "Inteligência" }, { key: "wis", label: "Sabedoria" }, { key: "cha", label: "Carisma" }];
const SPELL_SCHOOLS = [{ value: "abjuration", label: "Abjuração" }, { value: "conjuration", label: "Conjuração" }, { value: "divination", label: "Adivinhação" }, { value: "enchantment", label: "Encantamento" }, { value: "evocation", label: "Evocação" }, { value: "illusion", label: "Ilusão" }, { value: "necromancy", label: "Necromancia" }, { value: "transmutation", label: "Transmutação" }] as const;
const SPELL_CLASSES = [{ value: "bard", label: "Bardo" }, { value: "cleric", label: "Clérigo" }, { value: "druid", label: "Druida" }, { value: "paladin", label: "Paladino" }, { value: "ranger", label: "Patrulheiro" }, { value: "sorcerer", label: "Feiticeiro" }, { value: "warlock", label: "Bruxo" }, { value: "wizard", label: "Mago" }] as const;
const SPELL_LEVELS = Array.from({ length: 10 }, (_, level) => ({ value: level, label: level === 0 ? "Truque" : `${level}º círculo` }));
/** ND como impresso no livro; o valor é o número (1/4 = 0.25). */
const CHALLENGE_VALUES: readonly (readonly [number, string])[] = [[0, "0"], [0.125, "1/8"], [0.25, "1/4"], [0.5, "1/2"], ...Array.from({ length: 30 }, (_, index) => [index + 1, String(index + 1)] as const)];
const CHALLENGE_OPTIONS = CHALLENGE_VALUES.map(([value, label]) => ({ value: String(value), label: `ND ${label}` }));
const challengeLabel = (value: number) => CHALLENGE_VALUES.find(([candidate]) => candidate === value)?.[1] ?? String(value);
const numberOrUndefined = (value: string) => value === "" ? undefined : Number(value);
const byTitle = (left: CompendiumIndexEntry, right: CompendiumIndexEntry) => left.title.localeCompare(right.title, "pt-BR", { sensitivity: "base" });

/** Uma linha de resultado do índice; criaturas do livro mostram a arte como miniatura. */
function ResultRow({ entry, active, favorite, onOpen }: { readonly entry: CompendiumIndexEntry; readonly active: boolean; readonly favorite: boolean; readonly onOpen: () => void }) {
  return <li><button type="button" className={active ? styles.activeResult : undefined} aria-current={active ? "true" : undefined} aria-haspopup="dialog" onClick={onOpen}>{entry.category === "creature" ? <CreatureThumb src={entry.imageSrc} /> : <span className={styles.resultGlyph} aria-hidden="true">{categoryIcon(entry.category)}</span>}<span className={styles.resultText}><strong data-shout={isShouted(entry.title) ? "" : undefined}>{entry.title}</strong><small>{entry.category === "creature" ? entry.summary ?? categoryName(entry.category) : `${categoryName(entry.category)}${entry.summary ? ` · ${entry.summary}` : ""}`}</small></span>{favorite ? <BookmarkSimple size={17} weight="fill" aria-label="Favorito" /> : null}</button></li>;
}

type GroupKey = "rules" | "book" | "expanded" | "campaign";
const COLLAPSED_GROUPS_KEY = "rpg.compendium.collapsed-groups";

/**
 * Grupos recolhidos ficam lembrados neste aparelho, menos "Ampliadas": são dezenas de milhares de fichas,
 * então ela começa sempre recolhida e só é desenhada quando alguém abre.
 */
function useCollapsedGroups(): readonly [Readonly<Partial<Record<GroupKey, boolean>>>, (key: GroupKey) => void, () => void] {
  const [collapsed, setCollapsed] = useState<Readonly<Partial<Record<GroupKey, boolean>>>>(() => {
    try { const saved = JSON.parse(window.localStorage.getItem(COLLAPSED_GROUPS_KEY) ?? "{}") as unknown; return { ...(saved && typeof saved === "object" ? saved as Partial<Record<GroupKey, boolean>> : {}), expanded: true }; } catch { return { expanded: true }; }
  });
  const toggle = (key: GroupKey) => setCollapsed((current) => {
    const next = { ...current, [key]: !current[key] };
    try { window.localStorage.setItem(COLLAPSED_GROUPS_KEY, JSON.stringify({ rules: next.rules, book: next.book, campaign: next.campaign })); } catch { /* armazenamento indisponível: vale só nesta visita */ }
    return next;
  });
  const collapseExpanded = useCallback(() => setCollapsed((current) => (current.expanded ? current : { ...current, expanded: true })), []);
  return [collapsed, toggle, collapseExpanded];
}

export function Compendium({ entries, filters = DEFAULT_FILTERS, categories = [], totalEntries, selected, favorites = [], status = "idle", error, offline = true, onFiltersChange, onSelect, onToggleFavorite, onLoadCategory, expandedCreatures, className }: CompendiumProps) {
  const [expandedEntry, setExpandedEntry] = useState<CreatureIndexEntry>();
  const [showReferences, setShowReferences] = useState(false);
  const [collapsedGroups, toggleGroup, collapseExpanded] = useCollapsedGroups();
  // Saiu de Criaturas: na próxima entrada, Ampliadas volta recolhida.
  useEffect(() => { if (filters.category !== "creature") collapseExpanded(); }, [filters.category, collapseExpanded]);
  const [selectedEntry, setSelectedEntry] = useState<CompendiumDetail | undefined>(undefined);
  const [detailOpen, setDetailOpen] = useState(Boolean(selected));
  const [categoriesExpanded, setCategoriesExpanded] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [queryInput, setQueryInput] = useState(filters.query);
  const [isSearching, setIsSearching] = useState(false);
  const favoriteKeys = new Set(favorites.filter((favorite) => favorite.exists).map((favorite) => favorite.key));
  const orphanFavorites = favorites.filter((favorite) => !favorite.exists);
  const activeDetail = selected ?? selectedEntry;
  const hasActiveFilter = Boolean(filters.query.trim() || filters.category || filters.favoriteOnly || filters.creatureTypes?.length || filters.challenges?.length || hasNumericRange(filters.creatureArmorClass) || hasNumericRange(filters.creatureHitPoints) || Object.values(filters.creatureAbilities ?? {}).some(hasNumericRange) || filters.spellLevels?.length || filters.spellSchools?.length || filters.spellClasses?.length || filters.spellRitualOnly || filters.spellConcentrationOnly);
  const creatureCategory = filters.category === "creature";
  const spellCategory = filters.category === "spell";
  const hasCreatureFacet = creatureCategory || Boolean(filters.creatureTypes?.length || filters.challenges?.length || hasNumericRange(filters.creatureArmorClass) || hasNumericRange(filters.creatureHitPoints) || Object.values(filters.creatureAbilities ?? {}).some(hasNumericRange)) || entries.some((entry) => entry.creatureType !== undefined || entry.challenge !== undefined);
  const hasCreatureStats = entries.some((entry) => entry.armorClass !== undefined || entry.hitPoints !== undefined || entry.abilityScores !== undefined) || hasNumericRange(filters.creatureArmorClass) || hasNumericRange(filters.creatureHitPoints) || Object.values(filters.creatureAbilities ?? {}).some(hasNumericRange);
  const hasSpellFacet = spellCategory || Boolean(filters.spellLevels?.length || filters.spellSchools?.length || filters.spellClasses?.length || filters.spellRitualOnly || filters.spellConcentrationOnly) || entries.some((entry) => entry.spellLevel !== undefined);
  const hasFacetFilters = hasCreatureFacet || hasSpellFacet;
  // Filtros de faceta valem na categoria própria ou em busca genérica; selecionar outra categoria limpa os incompatíveis.
  const updateFilter = (patch: Partial<typeof filters>) => {
    const merged = { ...filters, ...patch, query: patch.query ?? filters.query };
    const categoryWasSpecified = Object.prototype.hasOwnProperty.call(patch, "category");
    const category = categoryWasSpecified ? patch.category : filters.category;
    const inCreatureScope = category === undefined || category === "creature";
    const inSpellScope = category === undefined || category === "spell";
    onFiltersChange?.({
      ...merged,
      category,
      ...(!inCreatureScope ? { creatureTypes: undefined, challenges: undefined, creatureArmorClass: undefined, creatureHitPoints: undefined, creatureAbilities: undefined } : {}),
      ...(!inSpellScope ? { spellLevels: undefined, spellSchools: undefined, spellClasses: undefined, spellRitualOnly: undefined, spellConcentrationOnly: undefined } : {}),
    });
  };
  const openEntry = (entry: CompendiumIndexEntry) => { onSelect?.(entry); setSelectedEntry(entry as CompendiumDetail); setDetailOpen(true); };
  // Itens avulsos da jornada ativa ficam num grupo próprio, separado do livro (como criaturas do livro e ampliadas).
  const campaignItems = entries.filter((entry) => entry.origin === "campaign").sort(byTitle);
  const ruleEntries = entries.filter((entry) => entry.category !== "creature" && entry.origin !== "campaign");
  const equipmentScope = filters.category === "equipment" || filters.category === "weapons" || filters.category === "armor";
  // Criaturas sempre em ordem alfabética (a relevância da busca só decide a ordem dos grupos).
  const bookCreatures = entries.filter((entry) => entry.category === "creature").sort(byTitle);
  // Grupos só quando ajudam: Criaturas sempre separa livro e ampliadas; numa busca geral, regras e criaturas ficam em blocos próprios.
  const grouped = creatureCategory || (ruleEntries.length > 0 && bookCreatures.length > 0) || campaignItems.length > 0;
  const showExpanded = Boolean(expandedCreatures && creatureCategory && !filters.favoriteOnly);
  // A ordem dos grupos segue o melhor resultado: buscar "lobo" mostra primeiro a criatura, não "Globo de Luz".
  const creaturesFirst = entries[0]?.category === "creature";
  const renderRows = (list: readonly CompendiumIndexEntry[], label: string) => <ul aria-label={label}>{list.map((entry) => <ResultRow key={entry.key} entry={entry} active={activeDetail?.key === entry.key} favorite={favoriteKeys.has(entry.key)} onOpen={() => openEntry(entry)} />)}</ul>;
  const rulesGroup = <ResultGroup titleId="compendium-rules-group" title={equipmentScope && campaignItems.length > 0 ? "Do livro" : "Regras"} count={ruleEntries.length.toLocaleString("pt-BR")} collapsed={Boolean(collapsedGroups.rules)} onToggle={() => toggleGroup("rules")}>{renderRows(ruleEntries, "Regras encontradas")}</ResultGroup>;
  const campaignGroup = campaignItems.length > 0 ? <ResultGroup titleId="compendium-campaign-items" title={equipmentScope ? "Da jornada" : "Itens da jornada"} count={campaignItems.length.toLocaleString("pt-BR")} collapsed={Boolean(collapsedGroups.campaign)} onToggle={() => toggleGroup("campaign")} note={<p className={styles.groupNote}>Criados nesta jornada e aprovados pelo mestre. Só valem nesta mesa.</p>}>{renderRows(campaignItems, "Itens da jornada")}</ResultGroup> : null;
  useEffect(() => { setQueryInput(filters.query); }, [filters.query]);
  useEffect(() => {
    const trimmedQuery = queryInput.trim();
    const nextQuery = trimmedQuery.length === 0 || trimmedQuery.length >= MIN_QUERY_LENGTH ? queryInput : "";
    if (queryInput === filters.query || nextQuery === filters.query) {
      setIsSearching(false);
      return;
    }
    setIsSearching(trimmedQuery.length >= MIN_QUERY_LENGTH);
    const timeout = window.setTimeout(() => {
      updateFilter({ query: nextQuery });
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [filters, queryInput]);
  const handleSearch = () => {
    setIsSearching(true);
    updateFilter({ query: queryInput });
  };
  return <section className={[styles.page, className ?? ""].filter(Boolean).join(" ")} aria-label="Compêndio">
    <div id="compendium-rules-panel">
    <div className={styles.search}><div className={styles.searchField}><button type="button" className={styles.searchButton} aria-label={isSearching ? "Buscando" : "Buscar"} aria-busy={isSearching} onClick={handleSearch}>{isSearching ? <CircleNotch className={styles.searchSpinner} size={19} aria-hidden="true" /> : <MagnifyingGlass size={19} aria-hidden="true" />}</button><Input label="Buscar por nome, categoria ou tag" placeholder="Buscar por nome, categoria ou tag" value={queryInput} onChange={(event) => setQueryInput(event.currentTarget.value)} /></div><label className={styles.favoriteFilter}><input type="checkbox" checked={filters.favoriteOnly ?? false} onChange={(event) => updateFilter({ favoriteOnly: event.currentTarget.checked })} /> <BookmarkSimple size={17} aria-hidden="true" /><span>Somente favoritos</span></label></div>
    {status === "loading" ? <InlineStatus tone="info">Carregando índice local…</InlineStatus> : null}
    {status === "error" ? <InlineStatus tone="error" assertive>{error ?? "Não foi possível carregar o compêndio local."}</InlineStatus> : null}
    {!offline ? <InlineStatus tone="warning">Conhecimento offline indisponível.</InlineStatus> : null}
    <section className={styles.categories} aria-labelledby="compendium-categories-title"><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>Índice do grimório</p><h2 id="compendium-categories-title">Categorias</h2></div><button type="button" className={styles.categoryToggle} aria-expanded={categoriesExpanded} aria-controls="compendium-category-grid" aria-label={categoriesExpanded ? "Recolher categorias" : "Expandir categorias"} onClick={() => setCategoriesExpanded((expanded) => !expanded)}><span>{categories.length} seções{totalEntries ? ` · ${totalEntries.toLocaleString("pt-BR")} regras` : ""}</span><CaretDown size={17} aria-hidden="true" /></button></div>{categoriesExpanded ? (categories.length === 0 ? <p className={styles.muted}>Categorias indisponíveis.</p> : <ul id="compendium-category-grid">{categories.map((category) => { const isSelected = filters.category === category.id; return <li key={category.id}><button type="button" className={isSelected ? styles.activeCategory : undefined} aria-pressed={isSelected} disabled={category.status === "pending" && !onLoadCategory} onClick={() => category.status === "pending" ? onLoadCategory?.(category.id) : updateFilter({ category: isSelected ? undefined : category.id })}><span className={styles.categoryGlyph}>{categoryIcon(category.id)}</span><span className={styles.categoryLabel}><strong>{category.label}</strong>{category.status === "pending" ? <small className={styles.pendingHint}>Pendente</small> : <small className={styles.categoryHint}>{isSelected ? "Selecionada · toque para limpar" : "Explorar seção"}</small>}</span><span className={styles.categoryArrow} aria-hidden="true">›</span></button></li>; })}</ul>) : null}</section>
    {!hasActiveFilter && categoriesExpanded ? <section className={styles.instruction} aria-label="Como consultar"><BookOpen size={22} weight="duotone" aria-hidden="true" /><span>Escolha uma categoria ou busque por nome, categoria ou tag.</span></section> : hasActiveFilter ? <section className={styles.results} aria-labelledby="compendium-results-title"><div className={styles.resultsHeading}><div><p className={styles.eyebrow}>Correspondências locais</p><h2 id="compendium-results-title">Resultados</h2></div><div className={styles.resultsActions}><span aria-live="polite">{creatureCategory ? `${entries.length} no livro` : `${entries.length} encontrado(s)`}</span>{hasFacetFilters ? <Button className={styles.filterTrigger} type="button" variant="secondary" aria-label="Abrir filtros" title="Filtros" aria-haspopup="dialog" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(true)}><FunnelSimple size={20} aria-hidden="true" /></Button> : null}</div></div>
      {hasFacetFilters ? <AppModal open={filtersOpen} title={creatureCategory ? "Filtrar criaturas" : spellCategory ? "Filtrar magias" : "Filtrar resultados"} onClose={() => setFiltersOpen(false)} dismissOnBackdrop className={styles.filterModal} backdropClassName={styles.filterBackdrop} footer={<><Button type="button" size="sm" variant="secondary" onClick={() => updateFilter({ creatureTypes: [], challenges: [], creatureArmorClass: undefined, creatureHitPoints: undefined, creatureAbilities: undefined, spellLevels: [], spellSchools: [], spellClasses: [], spellRitualOnly: false, spellConcentrationOnly: false })}>Limpar</Button><Button type="button" size="sm" onClick={() => setFiltersOpen(false)}>Ver resultados</Button></>}>
        <div className={styles.filterPanel}>
          {hasCreatureFacet ? <section className={styles.modalFilterSection} aria-label="Filtros de criaturas"><h3>Criaturas</h3><FilterSelect label="Tipo de criatura" allLabel="Todos os tipos" countLabel={(count) => `${count} tipos`} values={filters.creatureTypes ?? []} options={TYPE_OPTIONS} onChange={(values) => updateFilter({ creatureTypes: values as readonly CreatureType[] })} /><FilterSelect label="Nível de desafio" allLabel="Qualquer ND" countLabel={(count) => `${count} níveis`} values={(filters.challenges ?? []).map(String)} options={CHALLENGE_OPTIONS} onChange={(values) => updateFilter({ challenges: values.map(Number) })} />{hasCreatureStats ? <div className={styles.rangeFilters}><fieldset><legend>Classe de armadura</legend><Input type="number" min={0} label="CA mínima" value={filters.creatureArmorClass?.minimum ?? ""} onChange={(event) => updateFilter({ creatureArmorClass: { ...filters.creatureArmorClass, minimum: numberOrUndefined(event.currentTarget.value) } })} /><Input type="number" min={0} label="CA máxima" value={filters.creatureArmorClass?.maximum ?? ""} onChange={(event) => updateFilter({ creatureArmorClass: { ...filters.creatureArmorClass, maximum: numberOrUndefined(event.currentTarget.value) } })} /></fieldset><fieldset><legend>Pontos de vida</legend><Input type="number" min={0} label="PV mínimo" value={filters.creatureHitPoints?.minimum ?? ""} onChange={(event) => updateFilter({ creatureHitPoints: { ...filters.creatureHitPoints, minimum: numberOrUndefined(event.currentTarget.value) } })} /><Input type="number" min={0} label="PV máximo" value={filters.creatureHitPoints?.maximum ?? ""} onChange={(event) => updateFilter({ creatureHitPoints: { ...filters.creatureHitPoints, maximum: numberOrUndefined(event.currentTarget.value) } })} /></fieldset><fieldset className={styles.abilityFilters}><legend>Atributos</legend>{ABILITIES.map(({ key, label }) => <div key={key}><strong>{label}</strong><Input type="number" min={1} max={30} label={`${label} mínimo`} placeholder="Mín." value={filters.creatureAbilities?.[key]?.minimum ?? ""} onChange={(event) => updateFilter({ creatureAbilities: { ...filters.creatureAbilities, [key]: { ...filters.creatureAbilities?.[key], minimum: numberOrUndefined(event.currentTarget.value) } } })} /><Input type="number" min={1} max={30} label={`${label} máximo`} placeholder="Máx." value={filters.creatureAbilities?.[key]?.maximum ?? ""} onChange={(event) => updateFilter({ creatureAbilities: { ...filters.creatureAbilities, [key]: { ...filters.creatureAbilities?.[key], maximum: numberOrUndefined(event.currentTarget.value) } } })} /></div>)}</fieldset></div> : null}</section> : null}
          {hasSpellFacet ? <section className={styles.modalFilterSection} aria-label="Filtros de magias"><h3>Magias</h3><fieldset className={styles.checkFilter}><legend>Círculo</legend>{SPELL_LEVELS.map(({ value, label }) => <label key={value}><input type="checkbox" checked={filters.spellLevels?.includes(value) ?? false} onChange={(event) => updateFilter({ spellLevels: event.currentTarget.checked ? [...(filters.spellLevels ?? []), value] : filters.spellLevels?.filter((level) => level !== value) })} />{label}</label>)}</fieldset><fieldset className={styles.checkFilter}><legend>Escola</legend>{SPELL_SCHOOLS.map(({ value, label }) => <label key={value}><input type="checkbox" checked={filters.spellSchools?.includes(value) ?? false} onChange={(event) => updateFilter({ spellSchools: event.currentTarget.checked ? [...(filters.spellSchools ?? []), value] : filters.spellSchools?.filter((school) => school !== value) })} />{label}</label>)}</fieldset><fieldset className={styles.checkFilter}><legend>Classe</legend>{SPELL_CLASSES.map(({ value, label }) => <label key={value}><input type="checkbox" checked={filters.spellClasses?.includes(value) ?? false} onChange={(event) => updateFilter({ spellClasses: event.currentTarget.checked ? [...(filters.spellClasses ?? []), value] : filters.spellClasses?.filter((classId) => classId !== value) })} />{label}</label>)}</fieldset><fieldset className={styles.checkFilter}><legend>Propriedades</legend><label><input type="checkbox" checked={filters.spellRitualOnly ?? false} onChange={(event) => updateFilter({ spellRitualOnly: event.currentTarget.checked })} />Ritual</label><label><input type="checkbox" checked={filters.spellConcentrationOnly ?? false} onChange={(event) => updateFilter({ spellConcentrationOnly: event.currentTarget.checked })} />Concentração</label></fieldset></section> : null}
        </div>
      </AppModal> : null}
      <ActiveFilters filters={filters} categories={categories} onClear={updateFilter} />
      {!grouped ? (entries.length === 0 ? <p className={styles.empty}><Books size={28} weight="duotone" aria-hidden="true" /><span>Nenhum resultado para estes filtros.</span></p> : renderRows(entries, "Resultados")) : <>
        {ruleEntries.length > 0 && !creaturesFirst ? rulesGroup : null}
        {creatureCategory || bookCreatures.length > 0 ? <ResultGroup titleId="compendium-book-creatures" title={creatureCategory ? "Do livro" : "Criaturas do livro"} count={bookCreatures.length.toLocaleString("pt-BR")} collapsed={Boolean(collapsedGroups.book)} onToggle={() => toggleGroup("book")}>{bookCreatures.length ? renderRows(bookCreatures, "Criaturas do livro") : <p className={styles.groupEmpty}>Nenhuma criatura do livro para estes filtros.</p>}</ResultGroup> : null}
        {ruleEntries.length > 0 && creaturesFirst ? rulesGroup : null}
        {campaignGroup}
        {showExpanded && expandedCreatures ? <ExpandedCreatureGroup catalog={expandedCreatures} query={filters.query.trim()} creatureTypes={filters.creatureTypes} challenges={filters.challenges} armorClass={filters.creatureArmorClass} hitPoints={filters.creatureHitPoints} includeReferences={showReferences} onOpen={setExpandedEntry} collapsed={collapsedGroups.expanded !== false} onToggle={() => toggleGroup("expanded")} /> : null}
      </>}
      {expandedCreatures && !filters.category && filters.query.trim() ? <button type="button" className={styles.loadMore} onClick={() => updateFilter({ category: "creature" })}>Procurar “{filters.query.trim()}” também nas criaturas ampliadas</button> : null}
    </section> : null}
    {orphanFavorites.length > 0 ? <section className={styles.orphansPanel} aria-labelledby="orphan-favorites-title"><h2 id="orphan-favorites-title">Favoritos órfãos</h2><p className={styles.muted}>Alguns favoritos não existem no pack atual.</p><ul className={styles.orphans}>{orphanFavorites.map((favorite) => <li key={favorite.key}>{favorite.ref.kind === "static" ? favorite.ref.category : favorite.ref.entityType} · {favorite.ref.entityId}</li>)}</ul></section> : null}
    {showExpanded ? <button type="button" className={styles.referencesToggle} aria-pressed={showReferences} aria-label={showReferences ? "Ocultar referências" : "Exibir referências"} title={showReferences ? "Ocultar referências (criaturas sem ficha completa)" : "Exibir referências (criaturas sem ficha completa)"} onClick={() => setShowReferences((value) => !value)}>{showReferences ? <Eye size={17} aria-hidden="true" /> : <EyeSlash size={17} aria-hidden="true" />}</button> : null}
    {expandedEntry && expandedCreatures ? <ExpandedCreatureDetailModal catalog={expandedCreatures} entry={expandedEntry} onClose={() => setExpandedEntry(undefined)} /> : null}
    {activeDetail ? <AppModal open={detailOpen} title={activeDetail.category === "creature" ? "Criatura" : activeDetail.origin === "campaign" ? "Item da jornada" : "Regra"} titleClassName={styles.modalTitle} onClose={() => setDetailOpen(false)} dismissOnBackdrop closeClassName={styles.detailClose} headerActions={onToggleFavorite ? <IconButton className={styles.favoriteIcon} label={favoriteKeys.has(activeDetail.key) ? "Remover favorito" : "Favoritar"} icon={<BookmarkSimple size={19} weight={favoriteKeys.has(activeDetail.key) ? "fill" : "regular"} />} variant="ghost" aria-pressed={favoriteKeys.has(activeDetail.key)} onClick={() => onToggleFavorite(activeDetail)} /> : undefined} className={styles.detailModal}><CompendiumDetailPanel detail={activeDetail} /></AppModal> : null}
    </div>
  </section>;
}

export const CompendiumPage = Compendium;
export const CompendiumBrowser = Compendium;
