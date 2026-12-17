import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowClockwise, MagnifyingGlassPlus, PawPrint, X } from "@phosphor-icons/react";
import { useModalBehavior } from "@components/ui/feedback/internal/useModalBehavior";
import type { Ability, DamageType, Skill } from "@domain/contracts/primitives";
import { isSafeCreatureImageSource, type CreatureAction, type CreatureStatBlock, type CreatureTrait } from "@domain/creatures";
import { abilityModifier, SKILL_ABILITY } from "@domain/rules/core/modifiers";
import styles from "./stat-block.module.css";

const ABILITY_LABELS: Readonly<Record<Ability, string>> = { str: "FOR", dex: "DES", con: "CON", int: "INT", wis: "SAB", cha: "CAR" };
const ABILITIES: readonly Ability[] = ["str", "dex", "con", "int", "wis", "cha"];
export const SIZE_LABELS = { tiny: "Miúda", small: "Pequena", medium: "Média", large: "Grande", huge: "Enorme", gargantuan: "Imensa" } as const;
const DAMAGE_LABELS: Readonly<Record<DamageType, string>> = {
  acid: "ácido", bludgeoning: "concussão", cold: "frio", fire: "fogo", force: "força", lightning: "elétrico", necrotic: "necrótico",
  piercing: "perfurante", poison: "veneno", psychic: "psíquico", radiant: "radiante", slashing: "cortante", thunder: "trovejante",
};
export const SKILL_LABELS: Readonly<Record<Skill, string>> = {
  acrobatics: "Acrobacia", "animal-handling": "Adestrar Animais", arcana: "Arcanismo", athletics: "Atletismo", deception: "Enganação",
  history: "História", insight: "Intuição", intimidation: "Intimidação", investigation: "Investigação", medicine: "Medicina", nature: "Natureza",
  perception: "Percepção", performance: "Atuação", persuasion: "Persuasão", religion: "Religião", "sleight-of-hand": "Prestidigitação", stealth: "Furtividade", survival: "Sobrevivência",
};
export const TYPE_LABELS: Readonly<Record<string, string>> = { aberration: "Aberração", beast: "Besta", celestial: "Celestial", construct: "Constructo", dragon: "Dragão", elemental: "Elemental", fey: "Fada", fiend: "Ínfero", giant: "Gigante", humanoid: "Humanoide", monstrosity: "Monstruosidade", ooze: "Limo", plant: "Planta", undead: "Morto-vivo" };

function signed(value: number): string { return `${value >= 0 ? "+" : ""}${value}`; }
function fraction(challenge: CreatureStatBlock["challengeRating"]): string {
  if (!challenge) return "—";
  const { numerator, denominator } = challenge;
  if (denominator === 1) return String(numerator);
  const gcd = (left: number, right: number): number => right === 0 ? Math.abs(left) : gcd(right, left % right);
  const divisor = gcd(numerator, denominator) || 1;
  return `${numerator / divisor}/${denominator / divisor}`;
}
function meters(cm: number): string { return `${(cm / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} m`; }
function dice(formula: { readonly quantity: number; readonly faces: number }): string { return `${formula.quantity}d${formula.faces}`; }
function speedText(block: CreatureStatBlock, hiddenSpeeds: readonly ("flyCm" | "swimCm")[]): string[] {
  const values = [
    ["walkCm", "Deslocamento"], ["climbCm", "Escalada"], ["swimCm", "Natação"], ["flyCm", "Voo"], ["burrowCm", "Escavação"],
  ] as const;
  return values.flatMap(([field, label]) => {
    const value = block.speeds[field];
    return value === undefined ? [] : [`${label}: ${meters(value)}${field === "flyCm" && block.speeds.hover ? " (paira)" : ""}`];
  }).concat(hiddenSpeeds.length === 0 && block.speeds.sourceText ? [block.speeds.sourceText] : []);
}
/** Valor informado acima do modificador = proficiente (ou bônus extra); abaixo = penalidade; ausente = só o modificador. */
type RollTone = "proficient" | "penalty" | undefined;
function rollTone(listed: number | undefined, modifier: number): RollTone {
  if (listed === undefined || listed === modifier) return undefined;
  return listed > modifier ? "proficient" : "penalty";
}
const TONE_TEXT: Readonly<Record<NonNullable<RollTone>, string>> = { proficient: " (proficiente)", penalty: " (penalidade)" };

/** Todas as perícias em ordem alfabética, com o bônus informado ou, sem ele, o modificador do atributo. */
function allSkills(creature: CreatureStatBlock): readonly { readonly skill: Skill; readonly bonus: number; readonly tone: RollTone }[] {
  return (Object.keys(SKILL_LABELS) as Skill[])
    .map((skill) => {
      const listed = creature.skills?.[skill];
      const modifier = abilityModifier(creature.abilityScores[SKILL_ABILITY[skill]]);
      return { skill, bonus: listed ?? modifier, tone: rollTone(listed, modifier) };
    })
    .sort((left, right) => SKILL_LABELS[left.skill].localeCompare(SKILL_LABELS[right.skill], "pt-BR"));
}
function hasPenalty(creature: CreatureStatBlock): boolean {
  return ABILITIES.some((ability) => rollTone(creature.savingThrows?.[ability], abilityModifier(creature.abilityScores[ability])) === "penalty")
    || allSkills(creature).some((entry) => entry.tone === "penalty");
}

/** Visão do mestre: valor e modificador de cada atributo, mais os seis testes de resistência já somados. */
function RollAbilities({ creature }: { readonly creature: CreatureStatBlock }) {
  return <div className={[styles.abilities, styles.rollAbilities].join(" ")} aria-label="Atributos e testes de resistência"><table>
    <thead><tr><td className={styles.rowLabel} />{ABILITIES.map((ability) => <th key={ability} scope="col">{ABILITY_LABELS[ability]}</th>)}</tr></thead>
    <tbody>
      <tr><th scope="row" className={styles.rowLabel}>Valor</th>{ABILITIES.map((ability) => <td key={ability}><span className={styles.score}>{creature.abilityScores[ability]}</span><span className={styles.mod} aria-label={`modificador ${signed(abilityModifier(creature.abilityScores[ability]))}`}>{signed(abilityModifier(creature.abilityScores[ability]))}</span></td>)}</tr>
      <tr><th scope="row" className={styles.rowLabel}>Resist.</th>{ABILITIES.map((ability) => {
        const listed = creature.savingThrows?.[ability];
        const modifier = abilityModifier(creature.abilityScores[ability]);
        const tone = rollTone(listed, modifier);
        return <td key={ability} data-tone={tone}>{signed(listed ?? modifier)}{tone ? <span className={styles.srOnly}>{TONE_TEXT[tone]}</span> : null}</td>;
      })}</tr>
    </tbody>
  </table></div>;
}

/** Visão do mestre: as 18 perícias com o bônus final, para pedir qualquer teste sem fazer conta. */
function RollSkills({ creature }: { readonly creature: CreatureStatBlock }) {
  return <section className={styles.rollSkills} aria-label="Perícias">
    <p className={styles.rollHeading}><strong>Perícias</strong><span className={styles.rollLegends}>
      <span className={styles.rollLegend}><span className={styles.swatch} aria-hidden="true" />proficiente</span>
      {hasPenalty(creature) ? <span className={styles.rollLegend}><span className={[styles.swatch, styles.swatchPenalty].join(" ")} aria-hidden="true" />penalidade</span> : null}
    </span></p>
    <ul>{allSkills(creature).map(({ skill, bonus, tone }) => <li key={skill} data-tone={tone}>
      <span className={styles.skillName}>{SKILL_LABELS[skill]}<small>{ABILITY_LABELS[SKILL_ABILITY[skill]]}</small></span>
      <strong>{signed(bonus)}</strong>{tone ? <span className={styles.srOnly}>{TONE_TEXT[tone]}</span> : null}
    </li>)}</ul>
  </section>;
}

function scoreList(values: Partial<Readonly<Record<Ability, number>>> | Partial<Readonly<Record<Skill, number>>>, labels: Readonly<Record<string, string>>): string {
  return Object.entries(values).map(([key, value]) => `${labels[key] ?? key} ${signed(value!)}`).join(", ");
}

function Section({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return <section className={styles.section}><h3>{title}</h3>{children}</section>;
}

function TraitList({ items }: { readonly items: readonly CreatureTrait[] }) {
  return <ul className={styles.traits}>{items.map((item) => <li key={item.id}><strong>{item.name}.</strong> {item.description}</li>)}</ul>;
}

function ActionList({ title, items }: { readonly title: string; readonly items: readonly CreatureAction[] }) {
  if (items.length === 0) return null;
  return <Section title={title}><ul className={styles.traits}>{items.map((action) => {
    const reach = action.reachCm === undefined ? undefined : `alcance ${meters(action.reachCm)}`;
    const range = action.rangeCm === undefined ? undefined : `distância ${meters(action.rangeCm)}`;
    const damage = action.damage?.map((entry) => `${entry.formula ? dice(entry.formula) : ""}${entry.flatBonus === undefined ? "" : signed(entry.flatBonus)} ${DAMAGE_LABELS[entry.damageType]}${entry.note ? ` (${entry.note})` : ""}`.trim()).join(" + ");
    const meta = [action.attackBonus === undefined ? undefined : `ataque ${signed(action.attackBonus)}`, reach, range, damage, action.recharge, action.usage].filter(Boolean).join(" · ");
    return <li key={action.id}><strong>{action.name}.</strong> {action.description}{meta ? <small className={styles.actionMeta}>{meta}</small> : null}</li>;
  })}</ul></Section>;
}

function Spellcasting({ title, value }: { readonly title: string; readonly value: NonNullable<CreatureStatBlock["spellcasting"]> }) {
  return <Section title={title}><p>{value.description}</p>{value.spells?.length ? <ul className={styles.spells}>{value.spells.map((spell, index) => <li key={`${spell}-${index}`}>{spell}</li>)}</ul> : null}
    {value.saveDc !== undefined || value.attackBonus !== undefined || value.slots ? <p className={styles.meta}>{[
      value.saveDc === undefined ? undefined : `CD ${value.saveDc}`,
      value.attackBonus === undefined ? undefined : `ataque mágico ${signed(value.attackBonus)}`,
      value.ability ? `atributo ${ABILITY_LABELS[value.ability]}` : undefined,
      value.slots ? Object.entries(value.slots).map(([level, count]) => `${level}: ${count}`).join(", ") : undefined,
    ].filter(Boolean).join(" · ")}</p> : null}
  </Section>;
}

export interface StatBlockProps {
  readonly creature: CreatureStatBlock;
  readonly headingLevel?: 2 | 3;
  readonly className?: string;
  /** A ficha da Forma Selvagem pode passar valores de PV sem alterar o bloco publicado. */
  readonly hitPointsOverride?: { readonly current: number; readonly maximum: number };
  readonly hiddenSpeeds?: readonly ("flyCm" | "swimCm")[];
  /** Sem cartão próprio: usado dentro de um modal que já tem superfície, como os detalhes de Regras. */
  readonly embedded?: boolean;
  /** Visão do mestre: modificadores, os seis testes de resistência e todas as perícias, já somados. */
  readonly rollBonuses?: boolean;
}

export interface CreatureImageProps {
  readonly creature: CreatureStatBlock;
  readonly className?: string;
  readonly loading?: "eager" | "lazy";
  /** Permite nova tentativa somente em detalhes, onde não há botão interativo pai. */
  readonly allowRetry?: boolean;
}

function safeImageSource(creature: CreatureStatBlock): string | undefined {
  return creature.image && isSafeCreatureImageSource(creature.image.src) ? creature.image.src : undefined;
}
function imageAlt(creature: CreatureStatBlock): string {
  return creature.image?.alt?.trim() || `Ilustração de ${creature.name}`;
}

/** Nova tentativa quando a conexão volta; `retry` também serve ao botão manual. */
function useImageRetry(enabled: boolean) {
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    if (!enabled || !failed || typeof window === "undefined") return undefined;
    const retryWhenOnline = () => { setFailed(false); setRetryKey((value) => value + 1); };
    window.addEventListener("online", retryWhenOnline);
    return () => window.removeEventListener("online", retryWhenOnline);
  }, [enabled, failed]);
  return { failed, retryKey, fail: () => setFailed(true), loaded: () => setFailed(false), retry: () => { setFailed(false); setRetryKey((value) => value + 1); } };
}

/** Renderiza arte local/HTTPS segura; ausência ou falha não reserva espaço. Usada nos cartões de catálogo. */
export function CreatureImage({ creature, className, loading = "lazy", allowRetry = false }: CreatureImageProps) {
  const source = safeImageSource(creature);
  const image = useImageRetry(allowRetry);
  if (!source) return null;
  const classes = [styles.creatureImage, className ?? ""].filter(Boolean).join(" ");
  if (image.failed) return allowRetry ? <button type="button" className={styles.creatureImageRetry} onClick={image.retry}>Tentar carregar imagem novamente</button> : null;
  return <figure className={classes}>
    <img key={`${source}-${image.retryKey}`} src={source} alt={imageAlt(creature)} loading={loading} decoding="async" referrerPolicy="no-referrer" onError={image.fail} onLoad={image.loaded} />
    {creature.image?.attribution ? <figcaption>{creature.image.attribution}</figcaption> : null}
  </figure>;
}

/**
 * Imagem em tela cheia, por cima de qualquer modal (portal no body). Fundo escuro, arte inteira (sem corte),
 * Esc, o X ou um toque fora da imagem fecham só ela; o foco volta ao avatar.
 */
function CreatureLightbox({ creature, source, onClose }: { readonly creature: CreatureStatBlock; readonly source: string; readonly onClose: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useModalBehavior(containerRef, { open: true, onClose, initialFocusRef: closeRef });
  return createPortal(<div ref={containerRef} className={styles.lightbox} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <button ref={closeRef} type="button" className={styles.lightboxClose} aria-label="Fechar" onClick={onClose}><X size={22} weight="bold" aria-hidden="true" /></button>
    <figure className={styles.lightboxFigure} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <img src={source} alt={imageAlt(creature)} decoding="async" referrerPolicy="no-referrer" />
      <figcaption><h2 id={titleId}>{creature.name}</h2>{creature.image?.attribution ? <span>{creature.image.attribution}</span> : null}</figcaption>
    </figure>
  </div>, document.body);
}

/** Retrato redondo ao lado do nome; o toque abre a imagem inteira. Sem arte, não ocupa espaço. */
function CreatureAvatar({ creature }: { readonly creature: CreatureStatBlock }) {
  const source = safeImageSource(creature);
  const image = useImageRetry(true);
  const [viewing, setViewing] = useState(false);
  // Guarda qual imagem terminou de carregar, em vez de "zerar" num efeito: com a arte em cache o `load`
  // dispara antes do efeito, e o reset deixava o retrato preso no selo de espera.
  const imageKey = `${source}-${image.retryKey}`;
  const [loadedKey, setLoadedKey] = useState<string>();
  const ready = loadedKey === imageKey;
  const avatarRef = useRef<HTMLButtonElement>(null);
  const checkCached = (node: HTMLImageElement | null) => { if (node?.complete && node.naturalWidth > 0 && loadedKey !== imageKey) setLoadedKey(imageKey); };
  // O lightbox desmonta ao fechar; o fundo só deixa de ser inerte depois, então o foco volta ao retrato na tarefa seguinte.
  const closeViewer = () => { setViewing(false); window.setTimeout(() => avatarRef.current?.focus(), 0); };
  if (!source) return null;
  if (image.failed) return <button type="button" className={[styles.avatar, styles.avatarRetry].join(" ")} onClick={image.retry} title="Tentar carregar imagem novamente">
    <ArrowClockwise size={18} weight="bold" aria-hidden="true" /><span className={styles.srOnly}>Tentar carregar imagem novamente</span>
  </button>;
  return <>
    <button ref={avatarRef} type="button" className={styles.avatar} data-loading={!ready || undefined} onClick={() => setViewing(true)} aria-label={`Ver imagem inteira de ${creature.name}`} title="Ver imagem">
      {/* Artes remotas chegam a ~2 MB: até carregar, o retrato mostra um selo em vez de um círculo vazio. */}
      <PawPrint className={styles.avatarPlaceholder} size={22} weight="duotone" aria-hidden="true" />
      <img ref={checkCached} key={imageKey} src={source} alt={imageAlt(creature)} width={64} height={64} loading="eager" decoding="async" referrerPolicy="no-referrer" onError={image.fail} onLoad={() => { image.loaded(); setLoadedKey(imageKey); }} />
      <span className={styles.avatarZoom} aria-hidden="true"><MagnifyingGlassPlus size={13} weight="bold" /></span>
    </button>
    {viewing && typeof document !== "undefined" ? <CreatureLightbox creature={creature} source={source} onClose={closeViewer} /> : null}
  </>;
}

/** Apresenta o bloco publicado por inteiro; não recalcula nem descarta campos da fonte. */
export function StatBlock({ creature, headingLevel = 2, className, hitPointsOverride, hiddenSpeeds = [], embedded = false, rollBonuses = false }: StatBlockProps) {
  const Heading = `h${headingLevel}` as "h2" | "h3";
  const shownSpeeds = speedText(creature, hiddenSpeeds).filter((line) =>
    !(hiddenSpeeds.includes("flyCm") && line.startsWith("Voo:")) &&
    !(hiddenSpeeds.includes("swimCm") && line.startsWith("Natação:"))
  );
  const vulnerabilities = creature.damageVulnerabilities?.map((value) => DAMAGE_LABELS[value]).join(", ");
  const resistances = creature.damageResistances?.map((value) => DAMAGE_LABELS[value]).join(", ");
  const immunities = creature.damageImmunities?.map((value) => DAMAGE_LABELS[value]).join(", ");
  const tags = (creature.tags ?? []).filter((tag) => tag !== "monster-manual-appendix-a" && !creature.sourceRefs.some((source) => source.sourceId === tag));
  const typeLine = [creature.alignment, SIZE_LABELS[creature.size], TYPE_LABELS[creature.creatureType], ...tags].filter(Boolean).join(" · ");

  return <article className={[styles.block, embedded ? styles.embedded : "", className ?? ""].filter(Boolean).join(" ")} aria-label={`Bloco estatístico: ${creature.name}`}>
    <header className={styles.header}><CreatureAvatar creature={creature} /><div className={styles.identity}><Heading className={styles.name}>{creature.name}</Heading><p className={styles.typeLine}>{typeLine}</p></div><div className={styles.badges}><span>ND {fraction(creature.challengeRating)}</span>{creature.proficiencyBonus !== undefined ? <span>PB {signed(creature.proficiencyBonus)}</span> : null}</div></header>
    <dl className={styles.summary}>
      <div><dt>CA</dt><dd>{creature.armorClass}{creature.armorClassNote ? ` (${creature.armorClassNote})` : ""}</dd></div>
      <div><dt>PV</dt><dd>{hitPointsOverride ? `${hitPointsOverride.current}/${hitPointsOverride.maximum}` : creature.hitPoints.average}{creature.hitPoints.hitDice ? ` (${creature.hitPoints.hitDice})` : ""}</dd></div>
      {creature.experiencePoints !== undefined ? <div><dt>XP</dt><dd>{creature.experiencePoints.toLocaleString("pt-BR")}</dd></div> : null}
    </dl>
    {shownSpeeds.length || hiddenSpeeds.length ? <p className={styles.speedLine}>{shownSpeeds.join(" · ")}{hiddenSpeeds.length ? <span className={styles.disabledSpeeds}>{shownSpeeds.length ? " · " : "Deslocamento: "}{hiddenSpeeds.map((speed) => speed === "flyCm" ? "voo" : "natação").join(" e ")} indisponíveis nesta forma</span> : null}</p> : null}
    {rollBonuses ? <><RollAbilities creature={creature} /><RollSkills creature={creature} /></> : <div className={styles.abilities} aria-label="Atributos"><table><thead><tr>{ABILITIES.map((ability) => <th key={ability} scope="col">{ABILITY_LABELS[ability]}</th>)}</tr></thead><tbody><tr>{ABILITIES.map((ability) => <td key={ability}>{creature.abilityScores[ability]}</td>)}</tr></tbody></table></div>}
    <div className={styles.sections}>
      {!rollBonuses && creature.savingThrows && Object.keys(creature.savingThrows).length ? <p><strong>Testes de resistência</strong> {scoreList(creature.savingThrows, ABILITY_LABELS)}</p> : null}
      {!rollBonuses && creature.skills && Object.keys(creature.skills).length ? <p><strong>Perícias</strong> {scoreList(creature.skills, SKILL_LABELS)}</p> : null}
      {vulnerabilities ? <p><strong>Vulnerabilidades</strong> {vulnerabilities}</p> : null}
      {resistances ? <p><strong>Resistências</strong> {resistances}</p> : null}
      {immunities ? <p><strong>Imunidades a dano</strong> {immunities}</p> : null}
      {creature.conditionImmunities?.length ? <p><strong>Imunidades a condições</strong> {creature.conditionImmunities.join(", ")}</p> : null}
      {creature.senses?.length || creature.passivePerception !== undefined ? <p><strong>Sentidos</strong> {[...(creature.senses ?? []).map((sense) => `${sense.kind}${sense.rangeCm === undefined ? "" : ` ${meters(sense.rangeCm)}`}${sense.description ? ` (${sense.description})` : ""}`), creature.passivePerception === undefined ? undefined : `Percepção passiva ${creature.passivePerception}`].filter(Boolean).join(", ")}</p> : null}
      {creature.languages?.length ? <p><strong>Idiomas</strong> {creature.languages.join(", ")}</p> : null}
    </div>
    {creature.traits?.length ? <Section title="Características"><TraitList items={creature.traits} /></Section> : null}
    {creature.spellcasting ? <Spellcasting title="Conjuração" value={creature.spellcasting} /> : null}
    {creature.innateSpellcasting ? <Spellcasting title="Conjuração inata" value={creature.innateSpellcasting} /> : null}
    <ActionList title="Ações" items={creature.actions ?? []} />
    <ActionList title="Ações bônus" items={creature.bonusActions ?? []} />
    <ActionList title="Reações" items={creature.reactions ?? []} />
    {creature.legendaryActions ? <Section title={`Ações lendárias${creature.legendaryActions.actionsPerTurn ? ` (${creature.legendaryActions.actionsPerTurn} por turno)` : ""}`}>
      {creature.legendaryActions.description ? <p>{creature.legendaryActions.description}</p> : null}<TraitList items={creature.legendaryActions.actions} />
    </Section> : null}
    {creature.lairActions?.length ? <Section title="Ações de covil"><TraitList items={creature.lairActions} /></Section> : null}
    {creature.regionalEffects?.length ? <Section title="Efeitos regionais"><TraitList items={creature.regionalEffects} /></Section> : null}
    {creature.additionalInfo && Object.values(creature.additionalInfo).some(Boolean) ? <Section title="Informações adicionais"><dl className={styles.info}>{(["habitat", "organization", "treasure", "equipment", "notes"] as const).flatMap((key) => creature.additionalInfo?.[key] ? [<div key={key}><dt>{{ habitat: "Habitat", organization: "Organização", treasure: "Tesouro", equipment: "Equipamento", notes: "Notas" }[key]}</dt><dd>{creature.additionalInfo[key]}</dd></div>] : [])}</dl></Section> : null}
    {creature.sourceText && Object.keys(creature.sourceText).length ? <Section title="Texto da fonte"><dl className={styles.info}>{Object.entries(creature.sourceText).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></Section> : null}
    {safeImageSource(creature) && creature.image?.attribution ? <p className={styles.imageCredit}>Imagem: {creature.image.attribution}</p> : null}
    {creature.sourceRefs.length ? <footer className={styles.source}><strong>Fonte</strong> {creature.sourceRefs.map((source, index) => <span key={`${source.sourceId}-${source.chapter}-${index}`}>{[source.chapter, source.section, source.printedPage ? `p. ${source.printedPage}` : undefined].filter(Boolean).join(" · ")}</span>)}</footer> : null}
  </article>;
}
