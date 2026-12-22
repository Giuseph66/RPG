import { useMemo, useState, type ReactNode, type RefObject } from "react";
import { CheckCircle, Crown, Eye, Lock, PencilSimple, Plus, Tag, Trash, UsersThree, X } from "@phosphor-icons/react";

import { GlassSheet, InlineStatus, SkeletonLines } from "@components/ui";
import {
  MARKER_COLORS, MARKER_COLOR_LABELS, MARKER_NAME_MAX, MARKER_SCHEMA_VERSION, MARKER_VIEWERS_ALL, groupMarkers, visibleMembers,
  type CreatureMarker, type MarkerColor, type MarkerContent, type MarkerScope,
} from "@domain/campaign/creatures/markers";
import type { AccountId, IsoTimestamp, Uuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import type { CreatureMarkerTag, CreatureSighting } from "@domain/campaign/creatures";
import type { CastMarkers } from "./types";
import styles from "./markers.module.css";

const SCOPE_ICON: Readonly<Record<MarkerScope, ReactNode>> = {
  self: <Lock size={12} weight="bold" aria-hidden="true" />,
  master: <Eye size={12} weight="bold" aria-hidden="true" />,
  table: <UsersThree size={12} weight="bold" aria-hidden="true" />,
};

/** Bolinha de cor do marcador. */
function Dot({ color }: { readonly color: MarkerColor }) {
  return <span className={styles.dot} data-color={color} aria-hidden="true" />;
}

/** Todos os marcadores que esta pessoa pode ver, já filtrados pela regra de alcance. */
export function visibleMarkerList(cast: CastMarkers): readonly CreatureMarker[] {
  const groups = groupMarkers(cast.markers, cast.accountId, cast.isMaster, cast.campaignId);
  return [...groups.mine, ...groups.table, ...[...groups.players.values()].flat()];
}

/** Texto de quem vê o marcador, para a dica do ícone. */
function markerAudience(marker: CreatureMarker): string {
  if (marker.scope === "master") return "Você e o mestre veem";
  if (marker.scope === "table") return "Do mestre, revelado a você";
  return "Só você vê; jogadores só pelo olho de Marcadores em cada criatura";
}

/**
 * Marcadores do mestre que o jogador recebeu nas criaturas reveladas (olho de "Marcadores"): viram
 * marcadores "da mesa" só com as criaturas em que foram revelados.
 */
export function markersFromSightings(sightings: readonly CreatureSighting[], campaignId: Uuid): readonly CreatureMarker[] {
  const byId = new Map<string, { tag: CreatureMarkerTag; creatureIds: Uuid[] }>();
  for (const sighting of sightings) for (const tag of sighting.revealed.markers ?? []) {
    const entry = byId.get(tag.id) ?? { tag, creatureIds: [] };
    entry.creatureIds.push(sighting.creatureId);
    byId.set(tag.id, entry);
  }
  return [...byId.values()].map(({ tag, creatureIds }) => ({
    id: tag.id as Uuid, campaignId, accountId: "" as AccountId, scope: "table", name: tag.name, color: tag.color,
    creatureIds, visibleTo: [MARKER_VIEWERS_ALL], schemaVersion: MARKER_SCHEMA_VERSION, revision: asRevision(0),
    createdAt: "" as IsoTimestamp, updatedAt: "" as IsoTimestamp,
  }));
}

/** Estado do filtro de marcadores do Elenco: quais estão escolhidos e o painel aberto. */
export function useMarkerFilter(markers: CastMarkers | undefined) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [open, setOpen] = useState(false);
  // Marcador apagado (ou que deixou de ser visível) sai da seleção sozinho.
  const live = useMemo(() => {
    if (!markers) return new Set<string>();
    const ids = new Set(markers.markers.map((marker) => marker.id));
    return new Set([...selected].filter((id) => ids.has(id as Uuid)));
  }, [markers, selected]);
  const toggle = (id: string) => setSelected((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return { selected: live, toggle, clear: () => setSelected(new Set()), open, setOpen };
}

/** Botão da barra do Elenco: abre o painel em qualquer tamanho de tela (o mestre usa desktop). */
export function MarkerFilterButton({ count, onOpen, buttonRef }: { readonly count: number; readonly onOpen: () => void; readonly buttonRef: RefObject<HTMLButtonElement | null> }) {
  return <button ref={buttonRef} type="button" className={styles.filterButton} aria-haspopup="dialog" data-active={count > 0 || undefined} onClick={onOpen}>
    <Tag size={16} weight={count > 0 ? "fill" : "regular"} aria-hidden="true" /> Marcadores{count > 0 ? <small>{count}</small> : null}
  </button>;
}

/** Filtros ativos acima da lista: etiquetas; tocar no X tira um. Limpar tudo fica na barra. */
export function ActiveFilters({ markers, selected, onToggle, onClear, favorites }: { readonly markers: readonly CreatureMarker[]; readonly selected: ReadonlySet<string>; readonly onToggle: (id: string) => void; readonly onClear: () => void; readonly favorites?: { readonly on: boolean; readonly onOff: () => void } }) {
  const active = markers.filter((marker) => selected.has(marker.id));
  const favoriteOn = Boolean(favorites?.on);
  if (active.length === 0 && !favoriteOn) return null;
  return <div className={styles.activeRow} role="group" aria-label="Filtros ativos">
    {favoriteOn && favorites ? <button type="button" className={styles.activeChip} data-color="gold" onClick={favorites.onOff} aria-label="Tirar o filtro Favoritos">
      <span className={styles.star} aria-hidden="true">★</span>Favoritos<X size={12} weight="bold" aria-hidden="true" />
    </button> : null}
    {active.map((marker) => <button key={marker.id} type="button" className={styles.activeChip} data-color={marker.color} onClick={() => onToggle(marker.id)} aria-label={`Tirar o filtro ${marker.name}`}>
      <Dot color={marker.color} />{marker.name}<X size={12} weight="bold" aria-hidden="true" />
    </button>)}
  </div>;
}

/** "Limpar filtros" na barra do Elenco, à esquerda de Favoritos e Marcadores. Sempre ativo: zera o que estiver marcado. */
export function ClearFiltersButton({ onClear }: { readonly onClear: () => void }) {
  return <button type="button" className={styles.filterButton} onClick={onClear} aria-label="Limpar filtros">
    <X size={16} weight="bold" aria-hidden="true" /><span>Limpar<span className={styles.longLabel}> filtros</span></span>
  </button>;
}

/** Etiquetas pequenas no cartão: até duas, o resto vira "+N". */
export function CardMarkers({ markers }: { readonly markers: readonly (Pick<CreatureMarker, "name" | "color"> & { readonly id: string })[] }) {
  if (markers.length === 0) return null;
  const shown = markers.slice(0, 2);
  return <span className={styles.cardMarkers}>
    {shown.map((marker) => <span key={marker.id} className={styles.cardMarker} data-color={marker.color} title={marker.name}><Dot color={marker.color} /><span className={styles.cardMarkerName}>{marker.name}</span></span>)}
    {markers.length > shown.length ? <span className={styles.cardMarker}>+{markers.length - shown.length}</span> : null}
  </span>;
}

interface EditorProps {
  readonly isMaster: boolean;
  readonly initial?: CreatureMarker;
  readonly onSave: (content: MarkerContent) => Promise<string | undefined>;
  readonly onRemove?: () => Promise<string | undefined>;
  readonly onCancel: () => void;
}

/**
 * Criar ou editar um marcador: nome e cor. Quem vê não se escolhe aqui: o do jogador o mestre sempre vê;
 * o do mestre só chega a um jogador pelo olho de "Marcadores" em cada criatura.
 */
function MarkerEditor({ isMaster, initial, onSave, onRemove, onCancel }: EditorProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [color, setColor] = useState<MarkerColor>(initial?.color ?? "gold");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const content = (): MarkerContent => ({ name, color, scope: isMaster ? "self" : "master" });
  const run = async (action: () => Promise<string | undefined>) => {
    setBusy(true);
    const message = await action();
    setBusy(false);
    setError(message);
  };
  return <form className={styles.editor} onSubmit={(event) => { event.preventDefault(); void run(() => onSave(content())); }}>
    <label className={styles.editorName}>
      <span>{initial ? "Editar marcador" : "Novo marcador"}</span>
      <input autoFocus maxLength={MARKER_NAME_MAX} value={name} placeholder={isMaster ? "Ex.: Culto do Dragão" : "Ex.: Mobs que eu odeio"} onChange={(event) => setName(event.currentTarget.value)} />
    </label>
    <div className={styles.swatches} role="radiogroup" aria-label="Cor">
      {MARKER_COLORS.map((value) => <button key={value} type="button" role="radio" aria-checked={color === value} aria-label={MARKER_COLOR_LABELS[value]} data-color={value} className={styles.swatch} onClick={() => setColor(value)} />)}
    </div>
    <p className={styles.scopeHint}>{isMaster ? "Os jogadores só veem este marcador numa criatura quando você abre o olho de \"Marcadores\" nela." : "Você e o mestre veem este marcador. Os outros jogadores não."}</p>
    {error ? <InlineStatus tone="error">{error}</InlineStatus> : null}
    <div className={styles.editorActions}>
      {onRemove ? confirming
        ? <button type="button" className={styles.danger} disabled={busy} onClick={() => void run(onRemove)}><Trash size={14} aria-hidden="true" /> Apagar mesmo</button>
        : <button type="button" className={styles.ghost} aria-label="Apagar marcador" onClick={() => setConfirming(true)}><Trash size={16} aria-hidden="true" /></button> : null}
      <button type="button" className={styles.ghost} onClick={onCancel}>Cancelar</button>
      <button type="submit" className={styles.primary} disabled={busy || !name.trim()}>{initial ? "Salvar" : "Criar"}</button>
    </div>
  </form>;
}

interface RowProps {
  readonly marker: CreatureMarker;
  readonly count: number;
  readonly selected: boolean;
  readonly onToggle: () => void;
  readonly onEdit?: () => void;
  readonly badge?: ReactNode;
}

function MarkerRow({ marker, count, selected, onToggle, onEdit, badge }: RowProps) {
  return <li className={styles.row}>
    <button type="button" className={styles.rowMain} aria-pressed={selected} onClick={onToggle}>
      <Dot color={marker.color} />
      <span className={styles.rowName}>{marker.name}</span>
      {badge}
      <small className={styles.rowCount}>{count}</small>
      <CheckCircle className={styles.rowCheck} size={16} weight="fill" aria-hidden="true" />
    </button>
    {onEdit ? <button type="button" className={styles.rowEdit} aria-label={`Editar ${marker.name}`} onClick={onEdit}><PencilSimple size={14} aria-hidden="true" /></button> : null}
  </li>;
}

interface SheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly returnFocusRef: RefObject<HTMLElement | null>;
  readonly cast: CastMarkers;
  /** Criaturas que esta pessoa vê (jogador: as avistadas); as contagens só usam essas. */
  readonly visibleIds: ReadonlySet<string>;
  readonly selected: ReadonlySet<string>;
  readonly onToggle: (id: string) => void;
  readonly onClear: () => void;
  /** Filtro de favoritos (jogador), opcional. */
  readonly favorites?: { readonly on: boolean; readonly count: number; readonly onToggle: () => void };
}

/** "Filtrar elenco": painel de vidro com os marcadores que esta pessoa vê, agrupados por origem. */
export function MarkerFilterSheet({ open, onClose, returnFocusRef, cast, visibleIds, selected, onToggle, onClear, favorites }: SheetProps) {
  const [editing, setEditing] = useState<CreatureMarker | "new">();
  const groups = useMemo(() => groupMarkers(cast.markers, cast.accountId, cast.isMaster, cast.campaignId), [cast.markers, cast.accountId, cast.isMaster, cast.campaignId]);
  const count = (marker: CreatureMarker) => visibleMembers(marker, visibleIds).length;
  // Os próprios aparecem já ao criar (mesmo vazios); os do mestre chegam ao jogador só com criatura revelada.
  const mine = groups.mine;
  const table = groups.table.filter((marker) => count(marker) > 0);
  const players = [...groups.players];
  const nameOf = (accountId: AccountId) => cast.playerNames?.get(accountId) ?? "Jogador";
  const close = () => { setEditing(undefined); onClose(); };
  const save = async (content: MarkerContent) => {
    const result = editing && editing !== "new" ? await cast.onUpdate(editing.id, content) : await cast.onCreate(content);
    if (!result.ok) return result.error.message;
    setEditing(undefined);
    return undefined;
  };
  const remove = async () => {
    if (!editing || editing === "new") return undefined;
    const result = await cast.onRemove(editing.id);
    if (!result.ok) return result.error.message;
    setEditing(undefined);
    return undefined;
  };
  const total = selected.size + (favorites?.on ? 1 : 0);
  return <GlassSheet
    open={open}
    onClose={close}
    eyebrow="Filtrar elenco"
    title={total ? `${total} ${total === 1 ? "filtro ativo" : "filtros ativos"}` : "Marcadores"}
    closeLabel="Fechar filtros"
    returnFocusRef={returnFocusRef}
    width="21rem"
    initialFocusSelector={editing ? "input" : undefined}
    footer={editing ? undefined : <>
      {total ? <button type="button" className={styles.ghost} onClick={() => { onClear(); if (favorites?.on) favorites.onToggle(); }}>Limpar</button> : null}
      <button type="button" className={styles.newButton} onClick={() => setEditing("new")}><Plus size={14} weight="bold" aria-hidden="true" /> Novo marcador</button>
    </>}
  >
    {editing ? <MarkerEditor key={editing === "new" ? "new" : editing.id} isMaster={cast.isMaster} initial={editing === "new" ? undefined : editing} onSave={save} onRemove={editing === "new" ? undefined : remove} onCancel={() => setEditing(undefined)} />
      : cast.loading && cast.markers.length === 0 ? <SkeletonLines label="Carregando marcadores" />
      : <div className={styles.groups}>
        {favorites ? <section>
          <ul className={styles.list}><li className={styles.row}>
            <button type="button" className={styles.rowMain} aria-pressed={favorites.on} onClick={favorites.onToggle}>
              <span className={styles.star} aria-hidden="true">★</span><span className={styles.rowName}>Favoritos</span><small className={styles.rowCount}>{favorites.count}</small>
              <CheckCircle className={styles.rowCheck} size={16} weight="fill" aria-hidden="true" />
            </button>
          </li></ul>
        </section> : null}
        <section aria-label="Meus marcadores">
          <h3>Meus marcadores</h3>
          {mine.length ? <ul className={styles.list}>{mine.map((marker) => <MarkerRow key={marker.id} marker={marker} count={count(marker)} selected={selected.has(marker.id)} onToggle={() => onToggle(marker.id)} onEdit={() => setEditing(marker)} badge={<span className={styles.scopeBadge} title={markerAudience(marker)}>{SCOPE_ICON[marker.scope]}</span>} />)}</ul>
            : <p className={styles.emptyHint}>{cast.isMaster ? "Agrupe o elenco do seu jeito: facções, lugares, quem já morreu. Para um jogador ver, abra o olho de \"Marcadores\" na criatura." : "Crie grupos seus, como \"Mobs que eu odeio\" ou \"Suspeitos\". O mestre também vê."}</p>}
        </section>
        {table.length ? <section aria-label="Da mesa">
          <h3><Crown size={12} weight="fill" aria-hidden="true" /> Da mesa</h3>
          <ul className={styles.list}>{table.map((marker) => <MarkerRow key={marker.id} marker={marker} count={count(marker)} selected={selected.has(marker.id)} onToggle={() => onToggle(marker.id)} />)}</ul>
        </section> : null}
        {cast.isMaster ? <section aria-label="Como os jogadores veem">
          <h3><UsersThree size={12} weight="bold" aria-hidden="true" /> Como os jogadores veem</h3>
          {players.length ? players.map(([accountId, list]) => <div key={accountId} className={styles.player}>
            <span className={styles.playerName}>{nameOf(accountId)}</span>
            <ul className={styles.list}>{list.map((marker) => <MarkerRow key={marker.id} marker={marker} count={count(marker)} selected={selected.has(marker.id)} onToggle={() => onToggle(marker.id)} />)}</ul>
          </div>) : <p className={styles.emptyHint}>Quando um jogador mostrar um marcador a você, ele aparece aqui, separado por jogador.</p>}
        </section> : null}
      </div>}
  </GlassSheet>;
}

/** Na ficha da criatura: marcar ou desmarcar nos meus marcadores; os dos outros aparecem só para leitura. */
export function MarkerAssign({ creatureId, cast }: { readonly creatureId: Uuid; readonly cast: CastMarkers }) {
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState<string>();
  const groups = useMemo(() => groupMarkers(cast.markers, cast.accountId, cast.isMaster, cast.campaignId), [cast.markers, cast.accountId, cast.isMaster, cast.campaignId]);
  const others = [...groups.table, ...[...groups.players.values()].flat()].filter((marker) => marker.creatureIds.includes(creatureId));
  const toggle = async (marker: CreatureMarker) => {
    setPending(marker.id);
    const result = await cast.onToggleCreature(marker.id, creatureId);
    setPending(undefined);
    setError(result.ok ? undefined : result.error.message);
  };
  // Uma linha só: os meus marcadores são botões (aceso = aplicado, opaco = não); os dos outros só aparecem se aplicados.
  return <section className={styles.assign} aria-label="Marcadores">
    <div className={styles.assignChips}>
      <Tag size={16} className={styles.assignIcon} aria-hidden="true" />
      {groups.mine.map((marker) => <button key={marker.id} type="button" className={styles.assignChip} data-color={marker.color} aria-pressed={marker.creatureIds.includes(creatureId)} disabled={pending === marker.id} onClick={() => void toggle(marker)}>
        <Dot color={marker.color} />{marker.name}
      </button>)}
      {others.map((marker) => <span key={marker.id} className={styles.assignChip} data-color={marker.color} data-readonly="true" title={marker.scope === "table" ? "Marcador do mestre" : `Marcador de ${cast.playerNames?.get(marker.accountId) ?? "jogador"}`}>
        <Dot color={marker.color} />{marker.name}
      </span>)}
      {groups.mine.length === 0 && others.length === 0 ? <span className={styles.assignEmpty}>Crie um marcador em <strong>Marcadores</strong>, na barra do elenco.</span> : null}
    </div>
    {error ? <InlineStatus tone="error">{error}</InlineStatus> : null}
  </section>;
}
