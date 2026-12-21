import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppModal, Button, InlineStatus } from "@components/ui";
import { ChatCircleDots, Check, Equals, Eye, Scales, Sparkle, Star, X } from "@phosphor-icons/react";
import {
  CREATURE_FIELD_LABELS,
  CREATURE_FIELDS,
  CREATURE_GUESS_FIELDS,
  CREATURE_KINDS,
  compareGuess,
  type ComparisonVerdict,
  guessCount,
  leadingInteger,
  playerView,
  type CreatureField,
  type CreatureGuessField,
  type CreatureGuess,
  type CreatureKind,
  type CreatureTextField,
  type CreatureSighting,
} from "@domain/campaign/creatures";
import { FAVORITE_NOTE_MAX } from "@domain/campaign/creatures/favorites";
import { mergeNotices, type RevealNotice } from "@domain/campaign/creatures/reveal-notices";
import { formatRevealedAt } from "../notices/format";

import { digitsOnly } from "@components/ui/numberKeys";
import { CreatureImageThumb, CreatureKindIcon, CreatureToolbar, countByKind, kindLabel, matchesQuery } from "./shared";
import type { CreatureFilter, GuessDraft, PlayerCreatureBoardProps } from "./types";
import styles from "./creatures.module.css";
import { StatBlock } from "@components/creatures/StatBlock";
import { CreatureProposalBoard } from "./CreatureProposalBoard";

const NUMERIC_GUESS_FIELDS: readonly CreatureGuessField[] = ["hitPoints", "armorClass"];

function numericGuessFields(fields: CreatureGuess["fields"]): CreatureGuess["fields"] {
  if (!fields) return {};
  const next = { ...fields };
  for (const field of NUMERIC_GUESS_FIELDS) if (next[field] !== undefined) next[field] = leadingInteger(next[field]);
  return next;
}

function GuessForm({ sighting, guess, onSave }: { readonly sighting: CreatureSighting; readonly guess?: CreatureGuess; readonly onSave: PlayerCreatureBoardProps["onSaveGuess"] }) {
  // Palpites antigos podem ter texto ("uns 30") nos campos numéricos: ficam só com o número.
  const [draft, setDraft] = useState<GuessDraft>(() => ({ kind: guess?.kind, name: guess?.name ?? "", note: guess?.note ?? "", fields: numericGuessFields(guess?.fields) }));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ readonly tone: "success" | "error"; readonly text: string }>();
  if (!onSave) return null;
  // Só se supõe o que ainda não foi revelado; o que o mestre mostrou é fato.
  const openFields = CREATURE_GUESS_FIELDS.filter((field) => !sighting.revealed[field]);
  const setField = (field: CreatureGuessField, value: string) => setDraft((current) => ({ ...current, fields: { ...current.fields, [field]: value } }));
  const submit = async () => {
    setBusy(true); setStatus(undefined);
    const result = await onSave(sighting.creatureId, draft);
    setBusy(false);
    setStatus(result.ok ? { tone: "success", text: "Palpite guardado. O mestre vai ver." } : { tone: "error", text: result.error.message });
  };
  const wide = (field: CreatureGuessField) => field === "appearance" || field === "abilities";
  return <form className={styles.guessForm} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
    <h3><ChatCircleDots size={18} aria-hidden="true" /> Seu palpite</h3>
    <p className={styles.hint}>Supõe o que ainda não sabe. Só você e o mestre veem; deixe em branco o que não quiser arriscar.</p>
    {sighting.kind !== undefined ? null : <fieldset className={[styles.field, styles.kindPicker].join(" ")}><legend>Parece ser</legend><div>
      <button type="button" aria-pressed={draft.kind === undefined} onClick={() => setDraft((current) => ({ ...current, kind: undefined }))}>Não sei</button>
      {CREATURE_KINDS.filter((kind) => kind !== "unknown").map((kind) => <button key={kind} type="button" aria-pressed={draft.kind === kind} onClick={() => setDraft((current) => ({ ...current, kind }))}><CreatureKindIcon kind={kind} size={16} />{kindLabel(kind)}</button>)}
    </div></fieldset>}
    <div className={styles.formGrid}>
      {sighting.revealed.name !== undefined ? null : <label className={[styles.field, styles.wide].join(" ")}><span>Como você a chama</span><input maxLength={80} value={draft.name} placeholder="Ex.: o vulto do pântano" onChange={(event) => { const value = event.currentTarget.value; setDraft((current) => ({ ...current, name: value })); }} /></label>}
      {openFields.map((field) => <label key={field} className={[styles.field, wide(field) ? styles.wide : ""].join(" ")}>
        <span>{GUESS_LABELS[field]}</span>
        {wide(field)
          ? <textarea rows={2} maxLength={field === "abilities" ? 1200 : 600} placeholder={GUESS_PLACEHOLDERS[field]} value={draft.fields?.[field] ?? ""} onChange={(event) => setField(field, event.currentTarget.value)} />
          : NUMERIC_GUESS_FIELDS.includes(field)
            ? <input inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={4} placeholder={GUESS_PLACEHOLDERS[field]} value={draft.fields?.[field] ?? ""} onChange={(event) => setField(field, digitsOnly(event.currentTarget.value))} />
            : <input maxLength={field === "race" ? 80 : 40} placeholder={GUESS_PLACEHOLDERS[field]} value={draft.fields?.[field] ?? ""} onChange={(event) => setField(field, event.currentTarget.value)} />}
      </label>)}
      <label className={[styles.field, styles.wide].join(" ")}><span>O que você acha</span><textarea rows={3} maxLength={800} value={draft.note} placeholder="Intenções, pistas, o que você notou…" onChange={(event) => { const value = event.currentTarget.value; setDraft((current) => ({ ...current, note: value })); }} /></label>
    </div>
    {status ? <InlineStatus tone={status.tone}>{status.text}</InlineStatus> : null}
    <div className={styles.formActions}><Button type="submit" size="sm" disabled={busy}>{busy ? "Guardando…" : guess ? "Atualizar palpite" : "Guardar palpite"}</Button></div>
  </form>;
}

const NO_NOTICES: readonly RevealNotice[] = [];

const VERDICT_LABELS: Readonly<Record<ComparisonVerdict, string>> = { match: "Acertou", close: "Chegou perto", differs: "Era diferente" };

const GUESS_LABELS: Readonly<Record<CreatureGuessField, string>> = {
  appearance: "Aparência que você imagina",
  race: "Raça ou espécie que parece",
  hitPoints: "Pontos de vida estimados",
  armorClass: "Classe de armadura estimada",
  abilities: "Habilidades e magias que suspeita",
};

const GUESS_PLACEHOLDERS: Readonly<Record<CreatureGuessField, string>> = {
  appearance: "Como ela parece para você",
  race: "Ex.: lobo, orc, algo morto-vivo",
  hitPoints: "Ex.: 30",
  armorClass: "Ex.: 15",
  abilities: "Ataques, magias, resistências que notou",
};

/** Nome e categoria ficam no topo da ficha; os demais campos têm lugar próprio para onde rolar. */
const inBody = (field: CreatureField) => field !== "name" && field !== "kind";

function NewTag({ updated }: { readonly updated: boolean }) {
  return <span className={styles.newTag}>{updated ? "Atualizado" : "Novo"}</span>;
}

/** Estrela e mensagem pessoal: "por que esta criatura é sua favorita". */
function FavoriteBox({ title, favorite, onToggle, onNote }: { readonly title: string; readonly favorite?: { readonly note: string }; readonly onToggle: () => void; readonly onNote?: (note: string) => void }) {
  const noteId = useId();
  return <section className={styles.favoriteBox} aria-label="Favorito" data-on={Boolean(favorite) || undefined}>
    <button type="button" className={styles.favoriteToggle} aria-pressed={Boolean(favorite)} aria-label={favorite ? `Tirar ${title} dos favoritos` : `Favoritar ${title}`} onClick={onToggle}>
      <Star size={22} weight={favorite ? "fill" : "regular"} aria-hidden="true" />
    </button>
    {favorite && onNote ? <label className={styles.favoriteNote} htmlFor={noteId}>
      <input id={noteId} aria-label={`Sua mensagem sobre ${title}`} maxLength={FAVORITE_NOTE_MAX} value={favorite.note} placeholder="Uma nota sua… (fica só neste aparelho)" onChange={(event) => onNote(event.currentTarget.value)} />
      <small>{favorite.note.length}/{FAVORITE_NOTE_MAX}</small>
    </label> : <span className={styles.favoriteHint}>Favoritar</span>}
  </section>;
}

/** Apresenta a novidade do mestre: o que mudou, quando, e um atalho para cada parte. */
function RevealIntro({ notice, onGo }: { readonly notice: RevealNotice; readonly onGo: (field: CreatureField) => void }) {
  const fields = [...notice.revealed, ...notice.updated];
  return <section className={styles.revealIntro} aria-label="Novidade do mestre">
    <p><Sparkle size={16} weight="duotone" aria-hidden="true" /><strong>{notice.isNew ? "O mestre revelou esta criatura" : notice.revealed.length ? "O mestre revelou algo novo" : "O mestre atualizou esta criatura"}</strong></p>
    <time dateTime={notice.at}>{formatRevealedAt(notice.at)}</time>
    {fields.length ? <ul>{fields.map((field) => <li key={field}>{inBody(field)
      ? <button type="button" onClick={() => onGo(field)}>{CREATURE_FIELD_LABELS[field]}</button>
      : <span>{CREATURE_FIELD_LABELS[field]}</span>}</li>)}</ul> : null}
  </section>;
}

export function PlayerCreatureBoard({ sightings, guesses = [], loading, error, onSaveGuess, proposals = [], proposalLoading, proposalError, onSubmitProposal, onSuggestStatBlock, imageStore, campaignId, notices = NO_NOTICES, focus, onFocusHandled, onSeen, favorites, onToggleFavorite, onFavoriteNote }: PlayerCreatureBoardProps) {
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [filter, setFilter] = useState<CreatureFilter>("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string>();
  const guessBy = useMemo(() => new Map(guesses.map((guess) => [guess.creatureId as string, guess])), [guesses]);
  const views = useMemo(() => sightings.map((sighting) => ({ sighting, view: playerView(sighting, guessBy.get(sighting.creatureId)) })), [guessBy, sightings]);
  const counts = useMemo(() => countByKind(views, (item) => item.view.kind as CreatureKind), [views]);
  const favoriteCount = favorites ? views.filter((item) => favorites[item.sighting.creatureId]).length : 0;
  // Favoritos primeiro; dentro de cada grupo a ordem original é mantida.
  const visible = views
    .filter((item) => (filter === "all" || item.view.kind === filter) && matchesQuery(query, item.view.title, item.sighting.revealed.race, item.sighting.revealed.appearance) && (!onlyFavorites || favorites?.[item.sighting.creatureId]))
    .sort((a, b) => Number(Boolean(favorites?.[b.sighting.creatureId])) - Number(Boolean(favorites?.[a.sighting.creatureId])));
  const open = views.find((item) => item.sighting.creatureId === openId);
  const revealedFields: readonly CreatureTextField[] = open ? CREATURE_FIELDS.filter((field): field is CreatureTextField => field !== "name" && field !== "kind" && field !== "statBlock" && field !== "image" && open.sighting.revealed[field] !== undefined) : [];
  const openGuess = open ? guessBy.get(open.sighting.creatureId) : undefined;
  const comparisons = open ? compareGuess(open.sighting, openGuess) : [];
  const hits = comparisons.filter((item) => item.verdict === "match").length;

  const detailRef = useRef<HTMLDivElement>(null);
  const guided = useRef<string>(undefined);
  const [highlight, setHighlight] = useState<RevealNotice>();
  const news = highlight && highlight.creatureId === openId ? highlight : undefined;
  const waiting = useMemo(() => new Set(notices.map((notice) => notice.creatureId)), [notices]);
  const isFresh = (field: CreatureField) => Boolean(news && (news.revealed.includes(field) || news.updated.includes(field)));
  const tag = (field: CreatureField) => isFresh(field) ? <NewTag updated={!news!.revealed.includes(field)} /> : null;
  const goTo = (field: CreatureField) => {
    const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    detailRef.current?.querySelector(`[data-field="${field}"]`)?.scrollIntoView?.({ block: "center", behavior: smooth ? "smooth" : "auto" });
  };

  // O aviso levou a pessoa até aqui. Se o mestre escondeu a criatura nesse meio-tempo, o pedido é descartado.
  useEffect(() => {
    if (!focus || loading) return;
    if (sightings.some((sighting) => sighting.creatureId === focus.creatureId)) {
      setOpenId(focus.creatureId);
      setHighlight(focus);
      guided.current = undefined;
    }
    onFocusHandled?.();
  }, [focus, loading, onFocusHandled, sightings]);
  // Com a ficha aberta, a novidade dela já está sendo vista: vira destaque aqui em vez de aviso.
  useLayoutEffect(() => {
    const notice = openId ? notices.find((item) => item.creatureId === openId) : undefined;
    if (!notice) return;
    setHighlight((current) => mergeNotices(current?.creatureId === notice.creatureId ? current : undefined, notice));
    onSeen?.(notice);
  }, [notices, onSeen, openId]);
  // Leva o olhar à primeira novidade ao abrir; mudanças seguintes não mexem na rolagem de quem está lendo.
  useEffect(() => {
    if (!openId) { guided.current = undefined; return; }
    if (!news || guided.current === openId) return;
    guided.current = openId;
    const first = [...news.revealed, ...news.updated].find(inBody);
    if (first) goTo(first);
  }, [news, openId]);
  const closeDetail = () => { setOpenId(undefined); setHighlight(undefined); };

  return <>
  <section className={styles.board} aria-labelledby="player-creatures-title">
    <header className={styles.boardHeading}>
      <div><p className={styles.eyebrow}>Jornada · Elenco</p><h2 id="player-creatures-title">Quem você encontrou</h2><p>Só aparece aqui o que o mestre revelou para você.</p></div>
    </header>
    <CreatureToolbar counts={counts} filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} actions={favorites ? <button type="button" className={styles.favoriteFilter} aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites((current) => !current)}><Star size={16} weight={onlyFavorites ? "fill" : "regular"} aria-hidden="true" /> Favoritos <small>{favoriteCount}</small></button> : undefined} />
    {error ? <InlineStatus tone="error">{error}</InlineStatus> : null}
    {loading && views.length === 0 ? <p className={styles.empty} role="status">Consultando suas anotações…</p>
      : visible.length === 0 ? <div className={styles.empty}><strong>{views.length === 0 ? "Ninguém cruzou seu caminho ainda" : onlyFavorites && favoriteCount === 0 ? "Nenhum favorito ainda" : "Nada neste filtro"}</strong><span>{views.length === 0 ? "Quando o mestre revelar NPCs, ameaças ou criaturas, eles aparecem aqui. Use Atualizar depois da cena." : onlyFavorites && favoriteCount === 0 ? "Toque na estrela de uma criatura para guardá-la aqui, com uma mensagem sua." : "Troque o filtro ou a busca."}</span></div>
      : <ul className={styles.grid}>{visible.map(({ sighting, view }) => {
        const guess = guessBy.get(sighting.creatureId);
        const favorite = favorites?.[sighting.creatureId];
        return <li key={sighting.id} className={styles.cardItem}>{onToggleFavorite ? <button type="button" className={styles.favoriteStar} aria-pressed={Boolean(favorite)} aria-label={favorite ? `Tirar ${view.title} dos favoritos` : `Favoritar ${view.title}`} onClick={() => onToggleFavorite(sighting.creatureId)}><Star size={20} weight={favorite ? "fill" : "regular"} aria-hidden="true" /></button> : null}<button type="button" className={styles.card} data-kind={view.kind} data-unknown={view.kind === "unknown"} data-fresh={waiting.has(sighting.creatureId) || undefined} onClick={() => setOpenId(sighting.creatureId)}>
          <span className={styles.cardTop}>{sighting.revealed.image ? <CreatureImageThumb image={sighting.revealed.image} store={imageStore} campaignId={campaignId} kind={view.kind} alt="" className={styles.cardAvatar} /> : <span className={styles.cardIcon}><CreatureKindIcon kind={view.kind} /></span>}<span className={styles.cardKind}>{kindLabel(view.kind)}{view.kindIsGuess ? " ?" : ""}</span>{waiting.has(sighting.creatureId) ? <NewTag updated={false} /> : null}</span>
          <strong className={styles.cardName}>{view.title}{view.titleIsGuess ? <small> (seu palpite)</small> : null}</strong>
          <span className={styles.cardText}>{sighting.revealed.appearance || sighting.revealed.description || (guess?.fields?.appearance ? `Você imagina: ${guess.fields.appearance}` : "Você ainda sabe muito pouco.")}</span>
          {favorite?.note ? <span className={styles.cardFavNote}>“{favorite.note}”</span> : null}<span className={styles.cardMeta}><span data-active="true"><Eye size={14} aria-hidden="true" />{Object.keys(sighting.revealed).length + (sighting.kind ? 1 : 0)} pistas</span>{sighting.revealed.statBlock ? <span>Bloco completo</span> : null}{guessCount(guess) > 0 ? <span><ChatCircleDots size={14} aria-hidden="true" />{guessCount(guess)} {guessCount(guess) === 1 ? "suposição" : "suposições"}</span> : null}</span>
        </button></li>;
      })}</ul>}

    <AppModal open={open !== undefined} title={open?.view.title ?? "Criatura"} onClose={closeDetail} className={styles.dialog}>
      {open ? <div ref={detailRef} className={styles.detail}>
        {news ? <RevealIntro notice={news} onGo={goTo} /> : null}
        {onToggleFavorite && favorites ? <FavoriteBox title={open.view.title} favorite={favorites[open.sighting.creatureId]} onToggle={() => onToggleFavorite(open.sighting.creatureId)} onNote={onFavoriteNote ? (note) => onFavoriteNote(open.sighting.creatureId, note) : undefined} /> : null}
        <div className={styles.detailKind} data-kind={open.view.kind}><CreatureKindIcon kind={open.view.kind} size={18} />{kindLabel(open.view.kind)}{open.view.kindIsGuess ? <small> · seu palpite</small> : open.sighting.kind === undefined ? <small> · categoria desconhecida</small> : null}</div>
        {open.sighting.revealed.image ? <div className={styles.detailPart} data-field="image" data-fresh={isFresh("image") || undefined}>{tag("image")}<CreatureImageThumb image={open.sighting.revealed.image} store={imageStore} campaignId={campaignId} kind={open.view.kind} alt={`Imagem de ${open.view.title}`} className={styles.detailImage} /></div> : null}
        {revealedFields.length === 0 && !open.sighting.revealed.statBlock && !open.sighting.revealed.image ? <p className={styles.hint}>O mestre ainda não revelou detalhes. Você só sabe que algo apareceu.</p>
          : revealedFields.length ? <ul className={styles.fieldList}>{revealedFields.map((field) => <li key={field} data-revealed="all" data-field={field} data-fresh={isFresh(field) || undefined}><div><span className={styles.fieldLabel}>{CREATURE_FIELD_LABELS[field]}</span>{tag(field)}<p>{open.sighting.revealed[field]}</p></div></li>)}</ul> : null}
        {open.sighting.revealed.statBlock ? <div className={styles.detailPart} data-field="statBlock" data-fresh={isFresh("statBlock") || undefined}>{tag("statBlock")}<StatBlock creature={open.sighting.revealed.statBlock} /></div> : null}
        {comparisons.length > 0 ? <section className={styles.compare} aria-labelledby="creature-compare-title">
          <h3 id="creature-compare-title"><Scales size={18} aria-hidden="true" /> Seu palpite <small>{hits} de {comparisons.length} {hits === 1 ? "certo" : "certos"}</small></h3>
          <ul>{comparisons.map((item) => <li key={item.field} data-verdict={item.verdict}>
            <span className={styles.verdictIcon} aria-hidden="true">{item.verdict === "match" ? <Check size={16} weight="bold" /> : item.verdict === "close" ? <Equals size={16} weight="bold" /> : <X size={16} weight="bold" />}</span>
            <div>
              <span className={styles.fieldLabel}>{item.label}<span className={styles.visuallyHidden}> — {VERDICT_LABELS[item.verdict]}</span></span>
              <p>{item.revealed}</p>
              {item.verdict === "match" ? null : <small>Você achou: {item.guessed}</small>}
            </div>
          </li>)}</ul>
        </section> : null}
        <GuessForm key={open.sighting.id} sighting={open.sighting} guess={guessBy.get(open.sighting.creatureId)} onSave={onSaveGuess} />
      </div> : null}
    </AppModal>
  </section>
  {onSubmitProposal ? <CreatureProposalBoard mode="player" proposals={proposals} loading={proposalLoading} error={proposalError} onSubmit={onSubmitProposal} onSuggestStatBlock={onSuggestStatBlock} /> : null}
  </>;
}
