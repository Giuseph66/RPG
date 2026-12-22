import { useEffect, useId, useState } from "react";
import type { CharacterPdfData } from "./export-character-pdf";
import type { ExportGroup } from "./export-groups";
import { ExportSheetModal } from "./ExportSheetModal";
import type { ElementType, ReactNode } from "react";
import { createPortal } from "react-dom";

import { Badge, Button, InlineStatus, VisuallyHidden } from "@components/ui";
import { CaretRight, DownloadSimple, PencilSimple } from "@phosphor-icons/react";
import {
  GiAngryEyes,
  GiBackpack,
  GiBoots,
  GiBreastplate,
  GiBroadsword,
  GiCartwheel,
  GiChest,
  GiConversation,
  GiCrossedSwords,
  GiCrystalBall,
  GiCrystalWand,
  GiDramaMasks,
  GiFirstAidKit,
  GiHammerNails,
  GiHandOk,
  GiHearts,
  GiHolySymbol,
  GiHorseHead,
  GiHunterEyes,
  GiMagnifyingGlass,
  GiOpenBook,
  GiPaw,
  GiPawHeart,
  GiPotionBall,
  GiScrollUnfurled,
  GiShield,
  GiSocks,
  GiSparkles,
  GiTalk,
  GiThirdEye,
  GiWingfoot,
} from "react-icons/gi";
import { artworkForClass } from "../../../assets/art/fantasy";
import { applyDamage, applyHealing } from "@domain/rules/combat";
import { SORCERY_POINTS_RESOURCE_ID, type SorceryResult } from "@domain/spells/sorcery";
import { SorceryPanel } from "./SorceryPanel";
import { ClassResourceControls } from "./ClassResourceControls";
import { RangerCompanion } from "./RangerCompanion";
import type { Ability, Skill } from "@domain/contracts/primitives";
import type { Character, ConditionInstance } from "@domain/contracts/character";
import type { Explanation } from "@domain/contracts/derived";
import { asEntityId, asUuid, type EntityType } from "@domain/contracts/ids";
import type { AppError, Result } from "@domain/contracts/errors";
import { ArcaneRecoveryControl } from "./ArcaneRecoveryControl";
import { WizardBookManagerModal, WizardGrimoire } from "./WizardBook";
import { CantripFormulaControl } from "./CantripFormulaControl";
import { hasWizardlyQuill, restoreArcaneRecovery, specialistSchool, swapWizardCantrip, summarizeWizardBook, updateWizardBook, wizardSourceOf, type ArcaneRecoveryRequest, type WizardBookOperationKind } from "./wizard-book-adapter";

import {
  ABILITY_LABELS,
  DAMAGE_LABELS,
  EQUIPMENT_CATEGORY_LABELS,
  SKILL_ABILITY,
  SKILL_LABELS,
  SPELL_SCHOOL_LABELS,
  cantripsKnown,
  formatGrams,
  formatModifier,
  formatRef,
  formatSource,
  formatSpellLevel,
  preparedSpellCount,
} from "./mapping";
import { bonusCantripCount } from "@domain/character/evolution/spell-rules";
import { CLASS_CASTING, SUBCLASS_CASTING, cantripsKnownAt, ownSlots, spellsKnownAt } from "@domain/character/evolution/spell-tables";
import { EditCharacterModal, PortraitModal, SpellManagerModal } from "./SheetEditors";
import { SpellIcon } from "./SpellIcon";
import { useRuleHint, type RuleHintProps, type RuleQuery } from "@features/compendium";
import type { CharacterRollIntent, CharacterSheetPatch, CharacterSheetProps, CharacterSheetView, SheetSpellOption } from "./types";
import { WildShapePanel } from "./WildShapePanel";
import styles from "./character-sheet.module.css";
import { Panel } from "./SheetPanel";
import { ConditionList } from "./ConditionList";

const ABILITIES: readonly Ability[] = ["str", "dex", "con", "int", "wis", "cha"];
const CLASS_ALIASES: Readonly<Record<string, string>> = {
  guerreiro: "fighter",
  paladino: "paladin",
  ladino: "rogue",
  mago: "wizard",
  feiticeiro: "sorcerer",
  clerigo: "cleric",
  clérigo: "cleric",
  druida: "druid",
  barbaro: "barbarian",
  bárbaro: "barbarian",
  patrulheiro: "ranger",
  bardo: "bard",
  bruxo: "warlock",
  monge: "monk",
};
const ALIGNMENT_LABELS: Readonly<Record<string, string>> = {
  "lawful-good": "Leal e bom", "neutral-good": "Neutro e bom", "chaotic-good": "Caótico e bom",
  "lawful-neutral": "Leal e neutro", "true-neutral": "Neutro", "chaotic-neutral": "Caótico e neutro",
  "lawful-evil": "Leal e mau", "neutral-evil": "Neutro e mau", "chaotic-evil": "Caótico e mau", unaligned: "Sem alinhamento",
};
const SKILL_ICONS: Readonly<Record<Skill, ReactNode>> = {
  athletics: <GiCrossedSwords />,
  acrobatics: <GiCartwheel />,
  "sleight-of-hand": <GiHandOk />,
  stealth: <GiSocks />,
  arcana: <GiCrystalBall />,
  history: <GiScrollUnfurled />,
  investigation: <GiMagnifyingGlass />,
  nature: <GiOpenBook />,
  religion: <GiHolySymbol />,
  "animal-handling": <GiPawHeart />,
  insight: <GiThirdEye />,
  medicine: <GiFirstAidKit />,
  perception: <GiHunterEyes />,
  survival: <GiPaw />,
  performance: <GiDramaMasks />,
  deception: <GiConversation />,
  intimidation: <GiAngryEyes />,
  persuasion: <GiTalk />,
};
const CATEGORY_ICONS: Readonly<Record<string, ReactNode>> = {
  weapon: <GiBroadsword />,
  armor: <GiBreastplate />,
  tool: <GiHammerNails />,
  consumable: <GiPotionBall />,
  focus: <GiCrystalWand />,
  container: <GiChest />,
  mount: <GiHorseHead />,
};
const EQUIPPED_STATE_LABELS: Readonly<Record<Character["inventory"][number]["equippedState"], string>> = {
  equipped: "Equipado",
  carried: "Carregado",
  stored: "Guardado",
};
const SKILLS_COMPACT_COUNT = 6;
const ITEMS_COMPACT_COUNT = 3;
const TABLE_ORIGIN = { kind: "table-decision" as const, description: "Marcada na ficha." };

function valueOr<T>(draft: CharacterSheetPatch, key: keyof CharacterSheetPatch, value: T): T {
  return (key in draft ? draft[key] : value) as T;
}

function Provenance({ explanation, label }: { readonly explanation?: Explanation<number>; readonly label: string }) {
  if (!explanation) return null;
  return (
    <details className={styles.provenance}>
      <summary aria-label={`Ver origem de ${label}`}>origem</summary>
      <ul>
        {explanation.contributions.length === 0 ? <li>Fonte não registrada.</li> : explanation.contributions.map((item, index) => <li key={`${item.description}-${index}`}>{formatSource(item)}</li>)}
      </ul>
    </details>
  );
}

function RollButton({ label, accessibleLabel = label, intent, onRoll }: { readonly label: string; readonly accessibleLabel?: string; readonly intent: CharacterRollIntent; readonly onRoll?: (intent: CharacterRollIntent) => void }) {
  if (!onRoll) return <span className={styles.value}>{label}</span>;
  return <Button className={styles.roll} variant="ghost" size="sm" aria-label={`Rolar ${accessibleLabel}`} onClick={() => onRoll(intent)}>{label}</Button>;
}

function PanelLink({ label, expanded, onClick }: { readonly label: string; readonly expanded?: boolean; readonly onClick: () => void }) {
  return (
    <button type="button" className={styles.panelLink} aria-expanded={expanded} onClick={onClick}>
      {label}<CaretRight aria-hidden="true" />
    </button>
  );
}

function SkillRow({ skill, modifier, proficient, expertise, onRoll, intent, hint }: { readonly skill: Skill; readonly modifier: number; readonly proficient: boolean; readonly expertise: boolean; readonly onRoll?: (intent: CharacterRollIntent) => void; readonly intent: CharacterRollIntent; readonly hint?: RuleHintProps }) {
  const modText = formatModifier(modifier);
  const content = (
    <>
      <span className={[styles.skillIcon, proficient ? styles.skillIconActive : ""].join(" ")} aria-hidden="true">{SKILL_ICONS[skill]}</span>
      <span className={styles.skillInfo}>
        <span className={styles.skillName}>{SKILL_LABELS[skill]}{expertise ? <small> expertise</small> : null}</span>
        <span className={styles.skillAbility}>({ABILITY_LABELS[SKILL_ABILITY[skill]].short})</span>
      </span>
      <span className={styles.skillMod}>{modText}</span>
    </>
  );
  if (!onRoll) return <div {...hint} className={styles.skillRow}>{content}</div>;
  return <button {...hint} type="button" className={styles.skillRow} aria-label={`Rolar ${SKILL_LABELS[skill]} (${modText})`} onClick={() => onRoll(intent)}>{content}</button>;
}

/** Três marcas clicáveis: clicar na n-ésima define o total em n (ou n-1 se já marcada). */
function SaveMarks({ label, count, tone, onChange }: { readonly label: string; readonly count: number; readonly tone: "success" | "failure"; readonly onChange?: (next: number) => void }) {
  return (
    <fieldset className={styles.saveMarkGroup}>
      <legend>{label} <strong>{count}/3</strong></legend>
      <div className={styles.saveMarkRow}>
        {[1, 2, 3].map((index) => (
          <label key={index} className={[styles.saveMark, tone === "success" ? styles.saveMarkSuccess : styles.saveMarkFailure].join(" ")}>
            <input type="checkbox" aria-label={`${label} ${index}`} checked={count >= index} disabled={!onChange} onChange={() => onChange?.(count >= index ? index - 1 : index)} />
            <span aria-hidden="true" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Na ficha editável estes textos ficam no modal de edição; na leitura, aparecem aqui. */
function NarrativePanel({ character, backgroundName }: { readonly character: Character; readonly backgroundName?: string }) {
  const lines = (values: readonly string[]) => values.map((value) => value.trim()).filter(Boolean).join("\n");
  const entries = [
    ["Jogador", character.playerName?.trim()],
    ["Antecedente", backgroundName],
    ["Aparência", character.appearance.trim()],
    ["Traços de personalidade", lines(character.personalityTraits)],
    ["Ideais", lines(character.ideals)],
    ["Ligações", lines(character.bonds)],
    ["Defeitos", lines(character.flaws)],
    ["História", character.history.trim()],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));
  return <Panel heading="Identidade e história" headingLevel={2}>
    {entries.length === 0 ? <p className={styles.muted}>Nada escrito ainda.</p> : <dl className={styles.narrativeView}>{entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
  </Panel>;
}

function LoadingState() {
  return <section className={styles.state} aria-live="polite"><span className={styles.stateMark} aria-hidden="true">◌</span><h1>Carregando ficha</h1><p>Buscando o último estado salvo do personagem.</p></section>;
}

function EmptyState() {
  return <section className={styles.state} aria-labelledby="sheet-empty-title"><img className={styles.stateArt} src={artworkForClass(undefined).src} alt={artworkForClass(undefined).alt} /><span className={styles.stateMark} aria-hidden="true">✦</span><h1 id="sheet-empty-title">Nenhum personagem selecionado</h1><p>Selecione uma ficha para consultar atributos, recursos e narrativa. A ficha permanece vazia até que um personagem real seja escolhido.</p></section>;
}

function ErrorState({ error }: { readonly error?: unknown }) {
  const message = error instanceof Error ? error.message : "Não foi possível carregar a ficha.";
  return <section className={styles.state} aria-labelledby="sheet-error-title"><span className={styles.stateMark} aria-hidden="true">!</span><h1 id="sheet-error-title">A ficha não pôde ser carregada</h1><p>{message}</p></section>;
}

const RULESET_LABELS: Readonly<Record<string, string>> = { "phb-ptbr-local-2017": "Livro do Jogador (PT-BR, 2017)" };

function newConditionId(): ConditionInstance["id"] {
  return asUuid(typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, "0").slice(-12)}`);
}

const WIZARD_OPERATION_DONE: Readonly<Record<WizardBookOperationKind, string>> = {
  learn: "Magia aprendida e registrada no grimório.",
  copy: "Magia copiada para o grimório. Tempo e ouro da cópia ficam com o mestre; nada foi debitado.",
  prepare: "Magia preparada.",
  unprepare: "Preparação removida; a magia segue no grimório.",
};

export function CharacterSheet({ readOnly = false, exportJson, character: storedCharacter, effectiveCharacter, wildShape, derived, service: editService, status = "clean", error, initialView = "quick", onViewChange, onRoll, onDraftChange, pdfExportTarget, pdfProficiencies, pdfCastingLabel, resolveName, equipmentInfo, spellOptions, spellInfo, onLevelUp, conditionOptions, traitRows, portrait }: CharacterSheetProps) {
  // O serviço grava na ficha ativa; numa leitura ela pode ser outra, então ele nem entra.
  const service = readOnly ? undefined : editService;
  const character = effectiveCharacter ?? storedCharacter;
  const rule = useRuleHint();
  const [view, setView] = useState<CharacterSheetView>(initialView);
  const [draft, setDraft] = useState<CharacterSheetPatch>({});
  const [message, setMessage] = useState<string>();
  const [skillsExpanded, setSkillsExpanded] = useState(false);
  const [inventoryExpanded, setInventoryExpanded] = useState(false);
  const [managingSpells, setManagingSpells] = useState(false);
  const [managingWizardBook, setManagingWizardBook] = useState(false);
  const [viewingPortrait, setViewingPortrait] = useState(false);
  const [hpAmount, setHpAmount] = useState("");
  const [conditionToAdd, setConditionToAdd] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [portraitUrl, setPortraitUrl] = useState<string>();
  const draftPortraitId = "portraitAssetId" in draft ? draft.portraitAssetId : character?.portraitAssetId;
  const portraitCampaignId = character?.campaignId ? String(character.campaignId) : undefined;
  const portraitOwnerUid = character?.ownerUid;
  const draftPortraitSha = "portraitSha256" in draft ? draft.portraitSha256 : character?.portraitSha256;
  const transformation = storedCharacter?.transformation ?? character?.transformation;

  useEffect(() => {
    if (!draftPortraitId || !portrait) { setPortraitUrl(undefined); return; }
    let active = true;
    let loaded: string | undefined;
    void portrait.load(draftPortraitId, draftPortraitSha, { ...(portraitCampaignId ? { campaignId: portraitCampaignId } : {}), ...(portraitOwnerUid ? { ownerUid: portraitOwnerUid } : {}) }).then((url) => {
      loaded = url;
      if (active) setPortraitUrl(url);
      else if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
    });
    return () => {
      active = false;
      if (loaded?.startsWith("blob:")) URL.revokeObjectURL(loaded);
    };
  }, [draftPortraitId, draftPortraitSha, portrait, portraitCampaignId, portraitOwnerUid]);

  useEffect(() => {
    setDraft({});
    setMessage(undefined);
  }, [character?.id]);

  // Nova revisão = ficha gravada ou atualizada por outra pessoa (ex.: mestre ajustou o PV).
  // O store já tem os valores; manter o rascunho esconderia a atualização em tempo real.
  useEffect(() => {
    setDraft({});
  }, [character?.revision]);

  // Vindo de Ações → Condições (`#condicoes`): leva direto ao painel.
  useEffect(() => {
    if (!character || typeof window === "undefined" || window.location.hash !== "#condicoes") return;
    const timer = setTimeout(() => document.getElementById("condicoes")?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    return () => clearTimeout(timer);
  }, [character?.id]);

  const updatePatch = (patch: CharacterSheetPatch) => {
    if (readOnly) return;
    if (transformation && "hp" in patch) { setMessage("PV da forma só podem ser alterados pelos comandos de dano, cura ou PV temporários."); return; }
    setDraft((current) => ({ ...current, ...patch }));
    onDraftChange?.(patch);
    if (!service || !character) return;
    const result = service.update((current) => ({ ...current, ...patch }));
    if (!result.ok) setMessage(result.error.message);
    else setMessage(undefined);
  };

  // Conversão/gasto de Pontos de Feitiçaria: transformação pura aplicada sobre a ficha gravada mais recente.
  const applySorcery = (transform: (current: Character) => SorceryResult): string => {
    if (!service) return "Ficha sem serviço de gravação.";
    let outcome: SorceryResult | undefined;
    const result = service.update((current) => {
      outcome = transform(current);
      return outcome.ok ? outcome.character : current;
    }, true);
    if (!result.ok) return result.error.message;
    return outcome?.message ?? "Nada foi alterado.";
  };

  // Grimório e Recuperação Arcana: sempre sobre a ficha gravada mais recente (como a Feitiçaria), nunca sobre o rascunho.
  // A regra recusa se o estado mudou desde a renderização; nada é sobrescrito.
  const applyCharacterTransform = (transform: (current: Character) => Result<Character, AppError>, success: string): string => {
    if (!service) return "Ficha sem serviço de gravação.";
    let failure: string | undefined;
    const result = service.update((current) => {
      const outcome = transform(current);
      if (!outcome.ok) { failure = outcome.error.message; return current; }
      return outcome.value;
    }, true);
    if (!result.ok) return result.error.message;
    return failure ?? success;
  };

  const setSheetView = (next: CharacterSheetView) => {
    setView(next);
    onViewChange?.(next);
  };

  const saveDraft = async () => {
    if (!service) return;
    const result = await service.save();
    setMessage(result.ok ? "Ficha salva." : "Não foi possível salvar; o rascunho foi preservado.");
  };

  // Autosave passa por "saving" e o sync por "hydrating"; com a ficha em mãos, mantê-la montada evita fechar editores.
  if ((status === "hydrating" || status === "saving") && !character) return <LoadingState />;
  if (status === "error" || error) return <ErrorState error={error} />;
  if (!character) return <EmptyState />;

  const hp = transformation?.formHp ?? valueOr(draft, "hp", character.hp);
  const deathSaves = valueOr(draft, "deathSaves", character.deathSaves);
  const conditions = valueOr(draft, "conditions", character.conditions);
  const unconscious = conditions.some((condition) => String(condition.definitionRef.entityId) === "unconscious");
  /** Texto e tom do estado de morte: a cor sempre vem junto do texto. */
  const deathStatus = deathSaves.failures >= 3 ? { text: "Morto.", tone: "neutral" as const }
    : deathSaves.stable || deathSaves.successes >= 3 ? (unconscious ? { text: "Estável e inconsciente.", tone: "magic" as const } : { text: "Estável.", tone: "magic" as const })
    : hp.current === 0 ? { text: "Morrendo — role um salvamento a cada turno.", tone: "danger" as const }
    : unconscious ? { text: "Inconsciente.", tone: "warning" as const } : { text: "Consciente.", tone: "xp" as const };
  const castingSources = valueOr(draft, "castingSources", character.castingSources);
  const preparedSelections = valueOr(draft, "preparedSelections", character.preparedSelections);
  const sheetDisplay = valueOr(draft, "sheetDisplay", character.sheetDisplay ?? {});
  const portraitAssetId = valueOr(draft, "portraitAssetId", character.portraitAssetId);
  const editing = !readOnly && view === "expanded";
  const staleDerived = derived && derived.characterId !== character.id;
  const name = (entityType: EntityType, ref: { readonly entityId: string } | string): string => {
    const entityId = typeof ref === "string" ? ref : ref.entityId;
    return resolveName?.(entityType, entityId) ?? formatRef(entityId);
  };
  const className = character.classes.length === 0 ? "Classe pendente" : character.classes.map((entry) => name("class", entry.classId)).join(" / ");
  const totalLevel = character.classes.reduce((sum, entry) => sum + entry.level, 0);
  const primaryClass = character.classes[0]?.classId;
  const classArtwork = artworkForClass(CLASS_ALIASES[String(primaryClass ?? "").toLowerCase()] ?? String(primaryClass ?? ""));
  const heroImage = portraitAssetId && portraitUrl ? { src: portraitUrl, alt: `Retrato de ${character.name}` } : classArtwork;
  const primarySpeed = derived?.speedsCm.find((speed) => speed.kind === "walk")?.value.value;
  const abilityMap = new Map(derived?.abilityScores.map((item) => [item.ability, item]) ?? []);
  const displayName = valueOr(draft, "name", character.name) || "Personagem sem nome";
  const quoteText = character.ideals[0]?.trim() || character.personalityTraits[0]?.trim() || undefined;
  const maxHp = transformation?.formMaximumHitPoints ?? derived?.hitPointsMax.value;
  // Mesma preferência do cabeçalho (rascunho incluso): ocultar a raça tira também as linhas dela no painel.
  const visibleTraitRows = (traitRows ?? []).filter((row) => !(sheetDisplay.hideRace && row.race));
  const identityParts: readonly { readonly label: string; readonly query: RuleQuery }[] = [
    ...(sheetDisplay.hideRace ? [] : [{ label: name("race", character.raceRef), query: { category: "race" as const, title: name("race", character.raceRef) } }]),
    ...(sheetDisplay.hideClass || character.classes.length === 0 ? [] : character.classes.map((entry) => ({ label: name("class", entry.classId), query: { category: "class" as const, title: name("class", entry.classId) } }))),
  ];

  const alignment = valueOr(draft, "alignment", character.alignment);
  const alignmentLabel = alignment ? ALIGNMENT_LABELS[alignment] ?? alignment : undefined;

  const intentFor = (kind: CharacterRollIntent["kind"], id: Ability | Skill, modifier: number): CharacterRollIntent => {
    if (kind === "ability") return { kind, characterId: character.id, ability: id as Ability, modifier };
    if (kind === "skill") return { kind, characterId: character.id, skill: id as Skill, modifier };
    if (kind === "saving-throw") return { kind, characterId: character.id, ability: id as Ability, modifier };
    return { kind: "initiative", characterId: character.id, modifier };
  };

  const hasDraft = Object.keys(draft).length > 0;
  const current: Character = { ...character, hp, deathSaves };

  // Dano consome primeiro os PV temporários; cura nunca os repõe (Livro do Jogador, cap. 9).
  const applyHp = async (kind: "damage" | "heal" | "temp") => {
    const amount = Number(hpAmount);
    if (!Number.isInteger(amount) || amount <= 0) { setMessage("Informe um valor inteiro maior que zero."); return; }
    if (transformation) {
      if (!wildShape?.onHitPoints) { setMessage("O comando de PV da forma ainda não está conectado."); return; }
      setMessage(undefined);
      try {
        const dispatched = await wildShape.onHitPoints(kind, amount);
        if (!dispatched.ok) { setMessage(dispatched.error.message); return; }
        const outcome = dispatched.value.result;
        if (outcome.status === "rejected") { setMessage(outcome.errors[0]?.message ?? "A alteração de PV foi recusada."); return; }
        if (outcome.status === "needsInput") { setMessage(outcome.requests[0]?.reason ?? "A alteração de PV exige outra decisão."); return; }
        setMessage("PV da forma atualizados."); setHpAmount("");
      } catch { setMessage("Não foi possível atualizar os PV da forma. Tente novamente."); }
      return;
    }
    if (kind === "temp") {
      updatePatch({ hp: { ...hp, temp: amount } });
      setHpAmount("");
      return;
    }
    if (maxHp === undefined) { setMessage("O máximo de PV ainda não foi calculado."); return; }
    const result = kind === "damage"
      ? applyDamage(current, { amount, damageType: "bludgeoning", maximumHitPoints: maxHp })
      : applyHealing(current, { amount, maximumHitPoints: maxHp });
    if (result.status !== "success") { setMessage(result.status === "rejected" ? result.errors[0]?.message ?? "Operação recusada." : "A operação exige uma decisão adicional."); return; }
    updatePatch({ hp: result.nextState.hp, deathSaves: result.nextState.deathSaves, ...(result.nextState.pendingResolutions !== character.pendingResolutions ? { pendingResolutions: result.nextState.pendingResolutions } : {}) });
    setHpAmount("");
  };

  const sortedSkills = derived ? [...derived.skills].sort((a, b) => Number(b.proficient) - Number(a.proficient)) : [];
  const visibleSkills = skillsExpanded ? sortedSkills : sortedSkills.slice(0, SKILLS_COMPACT_COUNT);
  // Resumo prioriza o que importa em jogo: equipados, armas, armaduras, focos e ferramentas.
  const categoryRank = (category: string | undefined) => ["weapon", "armor", "focus", "tool", "consumable"].indexOf(category ?? "") + 1 || 9;
  const sortedInventory = [...character.inventory].sort((a, b) =>
    Number(b.equippedState === "equipped") - Number(a.equippedState === "equipped")
    || categoryRank(equipmentInfo?.(String(a.equipmentRef.entityId))?.category) - categoryRank(equipmentInfo?.(String(b.equipmentRef.entityId))?.category));
  const visibleInventory = inventoryExpanded ? sortedInventory : sortedInventory.slice(0, ITEMS_COMPACT_COUNT);

  // Magias: conhecidas + preparadas + grimório, com uma única linha por ID.
  const spellById = new Map((spellOptions ?? []).map((option) => [String(option.ref.entityId), option]));
  // A gestão de magias é só das fontes de classe (ou de subclasse de terço); fontes raciais são fixas.
  const isClassSource = (entry: (typeof castingSources)[number]): boolean => character.classes.some((owned) => String(owned.classId) === String(entry.grantingRef.entityId) || (owned.subclassId !== undefined && String(owned.subclassId) === String(entry.grantingRef.entityId)));
  const classSources = castingSources.filter(isClassSource);
  const source = classSources[0];
  const sourceClassId = source ? String(source.grantingRef.entityId) : undefined;
  const sourceProfile = (entry: (typeof castingSources)[number]) => {
    const key = String(entry.grantingRef.entityId);
    return CLASS_CASTING[key] ?? SUBCLASS_CASTING[key];
  };
  const sourceListId = (entry: (typeof castingSources)[number]): string => sourceProfile(entry)?.spellListClassId ?? String(entry.grantingRef.entityId);
  const sourceParentClassId = (entry: (typeof castingSources)[number]): string => {
    const profile = sourceProfile(entry);
    return profile && "classId" in profile ? String(profile.classId) : String(entry.grantingRef.entityId);
  };
  const sourceLevelOf = (entry: (typeof castingSources)[number]): number => {
    const profile = sourceProfile(entry);
    const classId = profile && "classId" in profile ? profile.classId : String(entry.grantingRef.entityId);
    return character.classes.find((owned) => String(owned.classId) === classId)?.level ?? 0;
  };
  const sourceMaxCircleOf = (entry: (typeof castingSources)[number]): number => {
    const profile = sourceProfile(entry);
    return profile ? ownSlots(profile.profile, sourceLevelOf(entry)).length : Number.POSITIVE_INFINITY;
  };
  const sourceIsKnown = (entry: (typeof castingSources)[number]): boolean => sourceProfile(entry)?.kind === "known";
  const refsForSource = (entry: (typeof castingSources)[number]) => [
    ...entry.knownSpellRefs,
    ...entry.preparedSpellRefs,
    ...(String(entry.grantingRef.entityId) === "wizard" && isClassSource(entry) ? [] : entry.spellbookRefs),
    ...preparedSelections.filter((selection) => selection.castingSourceId === entry.id).map((selection) => selection.spellRef),
  ];
  const spellEntries = (() => {
    const grouped = new Map<string, { castingSourceIds: string[]; ref: (typeof castingSources)[number]["knownSpellRefs"][number]; abilities: string[]; option?: SheetSpellOption; prepared: boolean; alwaysPrepared: boolean }>();
    for (const entry of castingSources) {
      for (const ref of new Map(refsForSource(entry).map((item) => [String(item.entityId), item])).values()) {
        const id = String(ref.entityId);
        const selections = preparedSelections.filter((item) => item.castingSourceId === entry.id && String(item.spellRef.entityId) === id);
        const current = grouped.get(id) ?? { castingSourceIds: [], ref, abilities: [], option: spellById.get(id), prepared: false, alwaysPrepared: false };
        if (!current.castingSourceIds.includes(entry.id)) current.castingSourceIds.push(entry.id);
        if (!current.abilities.includes(entry.ability)) current.abilities.push(entry.ability);
        current.prepared ||= entry.preparedSpellRefs.some((item) => String(item.entityId) === id) || selections.length > 0;
        current.alwaysPrepared ||= selections.some((item) => item.alwaysPrepared);
        grouped.set(id, current);
      }
    }
    return [...grouped.values()].sort((a, b) => (a.option?.level ?? 0) - (b.option?.level ?? 0));
  })();
  const cantripEntries = spellEntries.filter((entry) => (entry.option?.level ?? 1) === 0);
  const leveledEntries = spellEntries.filter((entry) => (entry.option?.level ?? 1) > 0);
  const managedEntries = spellEntries.filter((entry) => entry.castingSourceIds.some((id) => classSources.some((sourceEntry) => sourceEntry.id === id)));
  const selectedSpellIds = new Set(spellEntries.map((entry) => String(entry.ref.entityId)));
  const alwaysPreparedIds = new Set(managedEntries.filter((entry) => entry.alwaysPrepared).map((entry) => String(entry.ref.entityId)));
  const bonusKnownForSource = (entry: (typeof castingSources)[number], id: string): boolean =>
    spellById.get(id)?.bonusKnownClassIds?.includes(String(entry.grantingRef.entityId)) === true;
  const bonusKnownIds = new Set(spellEntries.filter((entry) =>
    !entry.castingSourceIds.some((id) => classSources.some((sourceEntry) => sourceEntry.id === id)) ||
    classSources.some((sourceEntry) => entry.castingSourceIds.includes(sourceEntry.id) && bonusKnownForSource(sourceEntry, String(entry.ref.entityId)))
  ).map((entry) => String(entry.ref.entityId)));
  const fixedSpellIds = new Set([...alwaysPreparedIds, ...bonusKnownIds]);
  const optionEligibleForSource = (entry: (typeof castingSources)[number], option: SheetSpellOption): boolean => {
    const id = String(option.ref.entityId);
    const list = sourceListId(entry);
    const listEligible = option.classes === undefined || option.classes.includes(list) || option.classes.includes(String(entry.grantingRef.entityId));
    if (!listEligible || (option.level > 0 && option.level > sourceMaxCircleOf(entry))) return false;
    // No seletor conjunto, o Mago só pode preparar o que já está no próprio grimório.
    if (String(entry.grantingRef.entityId) === "wizard" && option.level > 0 && !entry.spellbookRefs.some((ref) => String(ref.entityId) === id) && !entry.preparedSpellRefs.some((ref) => String(ref.entityId) === id)) return false;
    return true;
  };
  const manageableSpellOptions = (spellOptions ?? []).filter((option) => (fixedSpellIds.has(String(option.ref.entityId)) || classSources.some((entry) => optionEligibleForSource(entry, option) || refsForSource(entry).some((ref) => String(ref.entityId) === String(option.ref.entityId)))));
  const exclusiveSpellOwners = new Map<string, string>();
  const sharedSpellParticipants = new Map<string, readonly string[]>();
  for (const option of manageableSpellOptions) {
    const owners = [...new Map(classSources.filter((entry) => optionEligibleForSource(entry, option)).map((entry) => {
      const classId = sourceParentClassId(entry);
      return [classId, name("class", classId)] as const;
    })).entries()];
    const id = String(option.ref.entityId);
    if (owners.length === 1) exclusiveSpellOwners.set(id, owners[0]![1]);
    else if (owners.length > 1) sharedSpellParticipants.set(id, owners.map(([, label]) => label));
  }
  const showExclusiveOwnerHeaders = new Set(classSources.map(sourceParentClassId)).size > 1;
  const bonusLeveledIds = new Set(leveledEntries.filter((entry) => fixedSpellIds.has(String(entry.ref.entityId))).map((entry) => String(entry.ref.entityId)));
  // Truques que a subclasse concede além da tabela da classe (Domínio da Natureza, Círculo da Terra).
  // Truques raciais (ex.: Alto Elfo) não contam no limite de truques da classe.
  const bonusCantrips = bonusCantripCount(character.classes);
  const cantripLimits = classSources.map((entry) => {
    const key = String(entry.grantingRef.entityId);
    return cantripsKnown(key, sourceLevelOf(entry)) ?? cantripsKnownAt(key, sourceLevelOf(entry));
  }).filter((limit): limit is number => limit > 0);
  const cantripSelectableLimit = classSources.length > 0 ? cantripLimits.reduce((sum, limit) => sum + limit, 0) + bonusCantrips : undefined;
  const nonManagedCantripIds = new Set(cantripEntries.filter((entry) => bonusKnownIds.has(String(entry.ref.entityId))).map((entry) => String(entry.ref.entityId)));
  const cantripTotalLimit = cantripSelectableLimit === undefined ? undefined : cantripSelectableLimit + nonManagedCantripIds.size;
  const leveledLimits = classSources.map((entry) => {
    const key = String(entry.grantingRef.entityId);
    const level = sourceLevelOf(entry);
    const modifier = abilityMap.get(entry.ability)?.modifier.value ?? 0;
    return preparedSpellCount(key, level, modifier) ?? (sourceIsKnown(entry) ? spellsKnownAt(key, level) : undefined);
  }).filter((limit): limit is number => limit !== undefined);
  const leveledDailyLimit = classSources.length > 0 ? leveledLimits.reduce((sum, limit) => sum + limit, 0) : undefined;
  const leveledTotalLimit = leveledDailyLimit === undefined ? undefined : leveledDailyLimit + bonusLeveledIds.size;
  const knownCaster = classSources.length > 0 && classSources.every(sourceIsKnown);
  const spellSelectionLabel = knownCaster ? "Magias conhecidas" : classSources.every((entry) => !sourceIsKnown(entry)) ? "Magias preparadas" : "Magias conhecidas/preparadas";
  const slotGroups = [...character.spellSlots.reduce((groups, slot) => {
    const key = `${slot.kind}:${slot.slotLevel}`;
    const group = groups.get(key) ?? { kind: slot.kind, level: slot.slotLevel, total: 0, spent: 0 };
    groups.set(key, { ...group, total: group.total + 1, spent: group.spent + (slot.spent > 0 ? 1 : 0) });
    return groups;
  }, new Map<string, { kind: string; level: number; total: number; spent: number }>()).values()].sort((a, b) => a.level - b.level);
  const spellSlotLevels = new Set(slotGroups.map((group) => group.level));
  const classAccessibleSpellLevels = new Set<number>(classSources.length > 0 ? [0] : []);
  for (const level of new Set([...spellSlotLevels, ...manageableSpellOptions.map((option) => option.level)])) {
    if (level > 0 && classSources.some((entry) => level <= sourceMaxCircleOf(entry))) classAccessibleSpellLevels.add(level);
  }

  const updateSpells = (ids: ReadonlySet<string>) => {
    if (classSources.length === 0) return;
    const fixedIds = fixedSpellIds;
    const sourcePlans = classSources.map((entry) => {
      const fixed = new Set(preparedSelections.filter((selection) => selection.castingSourceId === entry.id && selection.alwaysPrepared).map((selection) => String(selection.spellRef.entityId)));
      const existing = new Set(refsForSource(entry).map((ref) => String(ref.entityId)));
      for (const id of existing) if (fixedIds.has(id)) fixed.add(id);
      const assigned = new Set<string>(fixed);
      return { entry, fixed, existing, assigned };
    });
    const canUse = (plan: (typeof sourcePlans)[number], id: string, option: SheetSpellOption): boolean => {
      if (plan.fixed.has(id)) return true;
      return optionEligibleForSource(plan.entry, option);
    };
    const selectable = [...ids].map((id) => ({ id, option: spellById.get(id) })).filter((item): item is { id: string; option: SheetSpellOption } => item.option !== undefined);
    const originalOwners = new Map<string, (typeof sourcePlans)[number][]>();
    for (const plan of sourcePlans) for (const id of plan.existing) originalOwners.set(id, [...(originalOwners.get(id) ?? []), plan]);
    // Legados selecionados não têm opção para alocação, mas ainda ocupam sua categoria.
    for (const id of ids) if (!spellById.has(id)) originalOwners.get(id)?.[0]?.assigned.add(id);
    const assign = (id: string): boolean => {
      const option = spellById.get(id);
      if (!option || fixedIds.has(id)) return fixedIds.has(id);
      const eligible = sourcePlans.filter((plan) => canUse(plan, id, option));
      const owner = eligible.find((plan) => plan.existing.has(id)) ?? eligible[0];
      if (!owner) return false;
      owner.assigned.add(id);
      return true;
    };
    const rejectionMessage = (id: string): string => {
      const option = spellById.get(id);
      if (!option) return `A magia ${id} não está disponível para esta ficha; a seleção não foi gravada.`;
      return `${option.name} não está disponível na lista, no círculo ou no grimório de nenhuma classe conjuradora desta ficha.`;
    };
    for (const { id } of selectable) {
      if (fixedIds.has(id) || assign(id)) continue;
      const owners = originalOwners.get(id) ?? [];
      if (owners.length > 0) owners[0]!.assigned.add(id);
      else { setMessage(rejectionMessage(id)); return; }
    }
    for (const id of ids) {
      if (fixedIds.has(id) || spellById.has(id)) continue;
      const owners = originalOwners.get(id) ?? [];
      if (owners.length > 0) owners[0]!.assigned.add(id);
      else { setMessage(`A magia ${id} não está disponível para esta ficha; a seleção não foi gravada.`); return; }
    }
    const legacyCategory = (id: string): 0 | 1 => {
      const owners = originalOwners.get(id) ?? [];
      if (owners.some((plan) => plan.entry.preparedSpellRefs.some((ref) => String(ref.entityId) === id) || preparedSelections.some((selection) => selection.castingSourceId === plan.entry.id && String(selection.spellRef.entityId) === id))) return 1;
      if (owners.some((plan) => !sourceIsKnown(plan.entry) && plan.entry.knownSpellRefs.some((ref) => String(ref.entityId) === id))) return 0;
      return 1;
    };
    const categoryCount = (level: number): number => selectable.filter(({ id, option }) => !fixedIds.has(id) && (level === 0 ? option.level === 0 : option.level > 0)).length
      + [...ids].filter((id) => !fixedIds.has(id) && !spellById.has(id) && legacyCategory(id) === level).length;
    const categoryNewCount = (level: number): number => selectable.filter(({ id, option }) => !fixedIds.has(id) && !originalOwners.has(id) && (level === 0 ? option.level === 0 : option.level > 0)).length;
    const cantripCount = categoryCount(0);
    const leveledCount = categoryCount(1);
    const cantripAdded = categoryNewCount(0);
    const leveledAdded = categoryNewCount(1);
    if ((cantripSelectableLimit !== undefined && cantripAdded > 0 && cantripCount > cantripSelectableLimit)
      || (leveledDailyLimit !== undefined && leveledAdded > 0 && leveledCount > leveledDailyLimit)) {
      const level = cantripAdded > 0 && cantripSelectableLimit !== undefined && cantripCount > cantripSelectableLimit ? 0 : 1;
      setMessage(level === 0
        ? `Você chegou ao limite de ${cantripSelectableLimit} truques. Desmarque um truque escolhido para trocar.`
        : bonusLeveledIds.size > 0
          ? `Você chegou ao limite de ${leveledDailyLimit! + bonusLeveledIds.size} magias (${leveledDailyLimit} escolhas e ${bonusLeveledIds.size} extras). Desmarque uma magia escolhida para trocar.`
          : `Você chegou ao limite de ${leveledDailyLimit} magias. Desmarque uma magia escolhida para trocar.`);
      return;
    }
    const nextSources = castingSources.map((entry) => {
      const plan = sourcePlans.find((candidate) => candidate.entry.id === entry.id);
      if (!plan) return entry;
      const unknown = (refs: ReadonlyArray<(typeof entry.knownSpellRefs)[number]>) => refs.filter((ref) => !spellById.has(String(ref.entityId)));
      const unknownKnown = unknown(entry.knownSpellRefs);
      const unknownPrepared = unknown(entry.preparedSpellRefs);
      const assignedRefs = [...plan.assigned].map((id) => spellById.get(id)?.ref).filter((ref): ref is SheetSpellOption["ref"] => ref !== undefined);
      const knownRefs = assignedRefs.filter((ref) => (spellById.get(String(ref.entityId))?.level ?? 1) === 0);
      const leveledRefs = assignedRefs.filter((ref) => (spellById.get(String(ref.entityId))?.level ?? 1) > 0);
      if (sourceIsKnown(entry)) {
        const fixedPrepared = entry.preparedSpellRefs.filter((ref) => plan.fixed.has(String(ref.entityId)));
        return { ...entry, knownSpellRefs: [...new Map([...unknownKnown, ...assignedRefs].map((ref) => [String(ref.entityId), ref])).values()], preparedSpellRefs: [...new Map([...unknownPrepared, ...fixedPrepared].map((ref) => [String(ref.entityId), ref])).values()] };
      }
      return { ...entry, knownSpellRefs: [...new Map([...unknownKnown, ...knownRefs].map((ref) => [String(ref.entityId), ref])).values()], preparedSpellRefs: [...new Map([...unknownPrepared, ...leveledRefs].map((ref) => [String(ref.entityId), ref])).values()] };
    });
    const fixedSelections = preparedSelections.filter((selection) => {
      const owner = classSources.find((entry) => entry.id === selection.castingSourceId);
      return !owner || !spellById.has(String(selection.spellRef.entityId)) || (selection.alwaysPrepared && sourceIsKnown(owner));
    });
    const nextPrepared = [...fixedSelections];
    for (const plan of sourcePlans) {
      if (sourceIsKnown(plan.entry)) continue;
      for (const id of plan.assigned) {
        if ((spellById.get(id)?.level ?? 1) === 0) continue;
        nextPrepared.push({ castingSourceId: plan.entry.id, spellRef: spellById.get(id)?.ref ?? refsForSource(plan.entry).find((ref) => String(ref.entityId) === id)!, alwaysPrepared: preparedSelections.some((selection) => selection.castingSourceId === plan.entry.id && selection.alwaysPrepared && String(selection.spellRef.entityId) === id) });
      }
    }
    updatePatch({
      castingSources: nextSources,
      preparedSelections: [...new Map(nextPrepared.map((selection) => [`${selection.castingSourceId}:${selection.spellRef.rulesetId}:${selection.spellRef.entityId}`, selection])).values()],
    });
  };

  // Grimório do Mago: visão sobre a ficha exibida (com rascunho), operações sobre a gravada.
  const wizardSource = wizardSourceOf({ castingSources });
  const wizardOptions = (spellOptions ?? []).filter((option) => option.classes?.includes("wizard"));
  const wizardIntModifier = wizardSource ? abilityMap.get(wizardSource.ability)?.modifier.value : undefined;
  const wizardSummary = wizardSource ? summarizeWizardBook({ ...character, castingSources, preparedSelections }, (id) => { const option = spellById.get(id); return option ? { level: option.level, ritual: option.ritual } : undefined; }, wizardIntModifier) : undefined;
  const newUuid = () => newConditionId();
  const operateWizardBook = (spellId: string, kind: WizardBookOperationKind): string => {
    const option = spellById.get(spellId);
    const spell = { id: asEntityId(spellId), classes: (option?.classes ?? []).map((id) => asEntityId(id)), level: option?.level ?? 1 };
    return applyCharacterTransform((current) => updateWizardBook(current, spell, kind, newUuid, wizardIntModifier, (id) => spellById.get(String(id))?.level), WIZARD_OPERATION_DONE[kind]);
  };
  const swapCantrip = (request: { readonly longRestConfirmed: boolean; readonly oldSpellId: string; readonly newSpellId: string }): string => applyCharacterTransform((current) => swapWizardCantrip(current, { ...request, lookup: (id) => { const option = spellById.get(id); return option ? { level: option.level, classes: option.classes ?? [] } : undefined; } }), "Truque trocado (Formulação de Truques).");
  const restoreArcane = (request: ArcaneRecoveryRequest): string => applyCharacterTransform((current) => restoreArcaneRecovery(current, request), "Recuperação Arcana usada: espaços restaurados.");

  const addCondition = () => {
    const option = conditionOptions?.find((entry) => String(entry.ref.entityId) === conditionToAdd);
    if (!option) return;
    updatePatch({ conditions: [...conditions, { id: newConditionId(), definitionRef: option.ref, origin: TABLE_ORIGIN }] });
    setConditionToAdd("");
  };

  /** Os dados do PDF (mesmos da prévia do modal de exportação). */
  const buildPdfData = (): CharacterPdfData => {
      const original = storedCharacter ?? character;
      const fields: Record<string, string | number | boolean | undefined> = {
        "Classe e Nível": sheetDisplay.hideClass ? undefined : original.classes.map((entry) => `${name("class", entry.classId)} ${entry.level}`).join(" / "),
        Antecedente: sheetDisplay.hideBackground ? undefined : original.backgroundRef ? name("background", original.backgroundRef) : undefined,
        "Nome do Jogador": original.playerName,
        Raça: sheetDisplay.hideRace ? undefined : name("race", original.raceRef),
        Tendência: original.alignment ? ALIGNMENT_LABELS[original.alignment] ?? original.alignment : undefined,
        "Pontos de Experiência": valueOr(draft, "xp", original.xp),
        Inspiration: valueOr(draft, "inspiration", original.inspiration) ? "Sim" : undefined,
        ProfBonus: derived ? formatModifier(derived.proficiencyBonus.value) : undefined,
        Passive: derived?.passivePerception.value,
        AC: derived?.armorClass.value,
        Iniciativa: derived ? formatModifier(derived.initiative.value) : undefined,
        Deslocamento: primarySpeed === undefined ? undefined : `${Number(primarySpeed) / 100} m`,
        PV: maxHp,
        "PV TOTAL": hp.current,
        "PV Temporários": hp.temp,
        PC: original.currency.cp,
        PP: original.currency.sp,
        PE: original.currency.ep,
        PO: original.currency.gp,
        PL: original.currency.pp,
        "Traços de Personalidade": original.personalityTraits.join("\n"),
        Ideais: original.ideals.join("\n"),
        Ligações: original.bonds.join("\n"),
        Defeitos: original.flaws.join("\n"),
        "História do Personagem": original.history,
        "Idiomas e outras Proficiências": pdfProficiencies?.join("\n"),
        Equipamento: original.inventory.map((item) =>
          `${item.customName || name("equipment", item.equipmentRef)} ×${item.quantity}`,
        ).join("\n"),
        "Dados de Vida": totalLevel,
        "Dados de Vida0": original.hitDiceSpent.map((entry) => {
          const level = original.classes.find((item) => item.classId === entry.classId)?.level ?? 0;
          return `${level - entry.spent}d${entry.hitDie}`;
        }).join(" + "),
      };
      for (const item of derived?.abilityScores ?? []) {
        const key = item.ability.toUpperCase();
        fields[key] = item.score.value;
        fields[`${key}mod`] = formatModifier(item.modifier.value);
      }
      for (const save of derived?.savingThrows ?? []) {
        const key = save.ability.toUpperCase();
        fields[`Res-${key}`] = formatModifier(save.modifier.value);
        fields[`RB-${key}-R`] = save.proficient;
      }
      const formSkills: Partial<Record<Skill, string>> = {
        "animal-handling": "Lidar-com-Animais",
        deception: "Blefar",
      };
      for (const skill of derived?.skills ?? []) {
        const label = formSkills[skill.skill] ?? SKILL_LABELS[skill.skill];
        fields[skill.skill === "acrobatics" ? "Acrobatics" : label] = formatModifier(skill.modifier.value);
        fields[`RB-${label}`] = skill.proficient || skill.expertise;
      }
      for (let index = 0; index < 3; index++) {
        fields[`Check Box ${index + 1}`] = index < deathSaves.successes;
        fields[`Check Box ${index + 4}`] = index < deathSaves.failures;
      }
      const attacks = derived?.attacks.map((attack) => ({
        name: attack.label || formatRef(String(attack.sourceRef.entityId)),
        bonus: formatModifier(attack.attackModifier.value),
        damage: attack.damageParts.map((part) =>
          `${part.expression.quantity}d${part.expression.faces}${part.modifierBonus.value ? formatModifier(part.modifierBonus.value) : ""} ${DAMAGE_LABELS[part.damageType]}`,
        ).join(" + "),
      })) ?? [];
      attacks.slice(0, 3).forEach((attack, index) => {
        fields[`Arma ${index + 1}`] = attack.name;
        fields[`Bônus ${index + 1}`] = attack.bonus;
        fields[`Dano / Tipo ${index + 1}`] = attack.damage;
      });
      fields["Ataques e Magias"] = attacks.slice(3).map(({ name, bonus, damage }) => `${name} ${bonus} · ${damage}`).join("\n");

      const magic = castingSources.map((state) => {
        const stats = derived?.spellcastingSources.find((entry) => entry.castingSourceId === state.id);
        return {
          label: pdfCastingLabel?.(state.grantingRef.entityId)
            ?? name(isClassSource(state) ? "class" : "feature", state.grantingRef),
          ability: ABILITY_LABELS[state.ability].name,
          dc: stats?.spellSaveDc.value,
          bonus: stats ? formatModifier(stats.spellAttackModifier.value) : undefined,
        };
      });
      if (magic.length) {
        fields["Classe de Conjurador"] = [...new Set(magic.map(({ label }) => label))].join(" / ");
        fields.SpellcastingAbility = [...new Set(magic.map(({ ability }) => ability))].join(" / ");
        fields.SpellSaveDC = [...new Set(magic.flatMap(({ dc }) => dc ?? []))].join(" / ");
        fields.SpellAtkBonus = [...new Set(magic.flatMap(({ bonus }) => bonus ?? []))].join(" / ");
      }

      const spells = new Map(spellEntries.map((entry) => [String(entry.ref.entityId), {
        name: entry.option?.name ?? name("spell", entry.ref),
        level: entry.option?.level,
        prepared: entry.prepared,
      }]));
      if (wizardSummary) {
        for (const entry of [...wizardSummary.learned, ...wizardSummary.copied, ...wizardSummary.legacy]) {
          if (spells.has(entry.spellId)) continue;
          spells.set(entry.spellId, { name: name("spell", entry.spellId), level: entry.level, prepared: entry.prepared });
        }
      }

      const classResources = original.resources.map((resource) => {
        const capacity = derived?.resourceCapacities.find((entry) => entry.definitionRef.entityId === resource.definitionRef.entityId)?.capacity.value;
        const label = name("resource", resource.definitionRef);
        return capacity === undefined
          ? `${label}: ${resource.spent} gastos`
          : `${label}: ${Math.max(0, capacity - resource.spent)}/${capacity} disponíveis`;
      });
      const formState = transformation
        ? `Forma Selvagem: ${formatRef(String(transformation.formRef.entityId))} · PV da forma ${hp.current}/${maxHp ?? "—"} · PV originais ${original.hp.current}`
        : wildShape ? "Forma Selvagem: forma normal" : "";
      fields["Caracteristicas e Habilidades"] = (traitRows ?? []).map((row) => `${row.label}: ${row.value}`).join("\n");
      fields["Outras Características e Habilidades"] = [
        original.appearance ? `Aparência: ${original.appearance}` : "",
        ...classResources,
        formState,
        ...conditions.map((condition) => `Condição: ${name("condition", condition.definitionRef)}`),
      ].filter(Boolean).join("\n");

      return {
        name: displayName,
        fields,
        spells: [...spells.values()],
        slots: slotGroups,
        portraitUrl,
        supplements: magic.length > 1 ? [{
          title: "Fontes de conjuração",
          lines: magic.map(({ label, ability, dc, bonus }) =>
            [label, ability, dc === undefined ? "" : `CD ${dc}`, bonus ? `Ataque ${bonus}` : ""].filter(Boolean).join(" · "),
          ),
        }] : [],
      };
  };
  const exportPdf = async (groups: ReadonlySet<ExportGroup>): Promise<boolean> => {
    setExportingPdf(true);
    try {
      const [{ downloadCharacterPdf }, { filterPdfData }] = await Promise.all([import("./export-character-pdf"), import("./export-groups")]);
      await downloadCharacterPdf(filterPdfData(buildPdfData(), groups));
      return true;
    } catch {
      return false;
    } finally {
      setExportingPdf(false);
    }
  };

  const canEdit = Boolean(service);

  return (
    <section className={styles.sheet} aria-labelledby="character-sheet-title">
      <header className={styles.hero}>
        <span className={styles.heroCornerTr} aria-hidden="true" />
        <span className={styles.heroCornerBl} aria-hidden="true" />
        <div className={styles.heroMain}>
          <button type="button" className={styles.heroArt} aria-label={`Ver ${portraitUrl ? "retrato" : "arte"} de ${displayName}`} onClick={() => setViewingPortrait(true)}><img src={heroImage.src} alt="" /></button>
          <div className={styles.heroFade} aria-hidden="true" />
          <div className={styles.heroText}>
            {quoteText ? <p className={styles.heroQuote}>&ldquo;{quoteText}&rdquo;</p> : null}
            <div className={styles.heroNameRow}>
              <h1 id="character-sheet-title">{displayName}</h1>
              {readOnly ? null : <button type="button" className={styles.heroEdit} aria-label="Editar personagem" aria-pressed={editing} onClick={() => setSheetView(editing ? "quick" : "expanded")}>
                <span className={styles.heroEditIcon} aria-hidden="true"><PencilSimple weight="bold" /></span>
              </button>}
            </div>
            {identityParts.length > 0 ? <p className={styles.heroLine}>{identityParts.map((part, index) => <span key={part.label}>{index > 0 ? <span aria-hidden="true"> • </span> : null}<span {...rule(part.query)} className={styles.ruleText}>{part.label}</span></span>)}</p> : null}
            <p className={styles.heroLine}>Nível {totalLevel}</p>
            {alignmentLabel ? <p className={styles.heroLine}>{alignmentLabel}</p>
              : canEdit ? <button type="button" className={styles.heroAlignmentEmpty} onClick={() => setSheetView("expanded")}>Definir tendência</button> : null}
            {onLevelUp && canEdit ? <button type="button" className={styles.levelUp} onClick={onLevelUp}>Subir de nível</button> : null}
            <div className={styles.heroDivider} aria-hidden="true"><span className={styles.heroDividerRule} /><span className={styles.heroDividerMark}><GiSparkles /></span><span className={styles.heroDividerRule} /></div>
          </div>
        </div>
        <div className={styles.heroStats}>
          <details className={styles.statTile}>
            <summary {...rule({ category: "combat", title: "Dano e cura" })} className={styles.statTileSummary} aria-label={`Pontos de vida: ${hp.current}${hp.temp > 0 ? ` mais ${hp.temp} temporários` : ""} de ${maxHp ?? "—"}. Abrir controle de PV.`}>
              <span className={styles.statTileHead}><span className={styles.statIcon} aria-hidden="true"><GiHearts /></span><span className={styles.statLabel}>PV</span></span>
              <strong className={[styles.statValue, hp.temp > 0 ? styles.statValueTemp : ""].join(" ")}>{hp.current + hp.temp}<span className={styles.statValueSub}>/{maxHp ?? "—"}</span></strong>
            </summary>
            <div className={styles.hpEditor}>
              <div className={styles.hpBreakdown}>
                <span>Vida <strong>{hp.current}/{maxHp ?? "—"}</strong></span>
                <span className={styles.hpTempChip}>Temporários <strong>{hp.temp}</strong></span>
              </div>
              {canEdit ? (
                <>
                  <label className={styles.hpAmount}><span>Valor</span><input aria-label="Quantidade de PV" type="number" min={1} inputMode="numeric" value={hpAmount} onChange={(event) => setHpAmount(event.target.value)} /></label>
                  <div className={styles.hpButtons}>
                    <button type="button" className={styles.hpDamage} onClick={() => applyHp("damage")}>Dano</button>
                    <button type="button" className={styles.hpHeal} onClick={() => applyHp("heal")}>Cura</button>
                    <button type="button" className={styles.hpTempButton} onClick={() => applyHp("temp")}>Temp.</button>
                  </div>
                  <p className={styles.hpHint}>Dano gasta os temporários primeiro. Cura não repõe temporários, e temporários não acumulam.</p>
                </>
              ) : null}
              {readOnly ? null : transformation ? <p className={styles.hpHint}>Ajuste manual indisponível durante a forma; use os comandos de PV para preservar o snapshot original.</p> : <details className={styles.hpManual}>
                <summary>Ajuste manual</summary>
                <label className={styles.hpField}><span>Atuais</span><input aria-label="Pontos de vida atuais" type="number" min={0} value={hp.current} onChange={(event) => updatePatch({ hp: { ...hp, current: Number(event.target.value) } })} /></label>
                <label className={styles.hpField}><span>Temporários</span><input aria-label="Pontos de vida temporários" type="number" min={0} value={hp.temp} onChange={(event) => updatePatch({ hp: { ...hp, temp: Number(event.target.value) } })} /></label>
              </details>}
              {derived ? <Provenance explanation={derived.hitPointsMax} label="pontos de vida máximos" /> : null}
            </div>
          </details>
          <div className={styles.statTile}>
            <span className={styles.statTileHead}><span className={styles.statIcon} aria-hidden="true"><GiShield /></span><span className={styles.statLabel}>CA</span></span>
            <strong className={styles.statValue}>{derived ? String(derived.armorClass.value) : "—"}</strong>
          </div>
          <div {...rule({ category: "combat", title: "Ordem de combate" })} className={styles.statTile}>
            <span className={styles.statTileHead}><span className={styles.statIcon} aria-hidden="true"><GiWingfoot /></span><span className={styles.statLabel}>Iniciativa</span></span>
            <strong className={styles.statValue}>{derived ? <RollButton label={formatModifier(derived.initiative.value)} accessibleLabel="iniciativa" intent={intentFor("initiative", "dex", derived.initiative.value)} onRoll={onRoll} /> : "—"}</strong>
          </div>
          <div {...rule({ category: "movement", title: "Movimento e posição" })} className={styles.statTile}>
            <span className={styles.statTileHead}><span className={styles.statIcon} aria-hidden="true"><GiBoots /></span><span className={styles.statLabel}>Deslocamento</span></span>
            <strong className={styles.statValue}>{primarySpeed === undefined ? "—" : `${(Number(primarySpeed) / 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} m`}</strong>
          </div>
        </div>
      </header>
      {wildShape ? <div id="forma-selvagem"><WildShapePanel readOnly={readOnly} character={storedCharacter ?? character} eligibleBeasts={wildShape.eligibleBeasts} catalogError={wildShape.catalogError} bookBeasts={wildShape.bookBeasts} supplementBeasts={wildShape.supplementBeasts} searchExpandedBeasts={wildShape.searchExpandedBeasts} maxChallenge={wildShape.maxChallenge} loadBeast={wildShape.loadBeast} onSaveSightings={wildShape.onSaveSightings} actionBudget={wildShape.actionBudget} onEnter={wildShape.onEnter} onExit={wildShape.onExit} onAdvanceTime={wildShape.onAdvanceTime} /></div> : null}
      {message ? <InlineStatus tone={message.includes("não") || message.includes("Não") ? "error" : "info"}>{message}</InlineStatus> : null}
      {staleDerived ? <InlineStatus tone="warning">Os valores derivados pertencem a outra revisão; atualize a ficha antes de rolar.</InlineStatus> : null}
      {hp.current === 0 ? <InlineStatus tone="error" assertive>PV zerados: resolva o estado de morte antes da próxima ação.</InlineStatus> : null}

      <Panel heading="Atributos" headingLevel={2} hint={rule({ category: "rules", title: "Valores E Modificadores De Habilidade" })}>
        <div className={styles.abilityGrid}>{ABILITIES.map((ability) => { const item = abilityMap.get(ability); return (
          <div {...rule({ category: "attributes", title: ABILITY_LABELS[ability].name, entityId: ability })} className={styles.ability} key={ability}>
            <span className={styles.abilityShort}>{ABILITY_LABELS[ability].short}</span>
            <VisuallyHidden>{ABILITY_LABELS[ability].name}</VisuallyHidden>
            <strong>{item ? <RollButton label={String(item.score.value)} accessibleLabel={ABILITY_LABELS[ability].name} intent={intentFor("ability", ability, item.modifier.value)} onRoll={onRoll} /> : "—"}</strong>
            <span className={styles.modifier}>{item ? formatModifier(item.modifier.value) : "—"}</span>
            {item ? <Provenance explanation={item.modifier} label={ABILITY_LABELS[ability].name} /> : null}
          </div>
        ); })}</div>
      </Panel>

      <Panel heading="Perícias" headingLevel={2} hint={rule({ category: "rules", title: "Testes De Habilidade" })} action={sortedSkills.length > SKILLS_COMPACT_COUNT ? <PanelLink label={skillsExpanded ? "Ver menos" : "Ver todas"} expanded={skillsExpanded} onClick={() => setSkillsExpanded((value) => !value)} /> : undefined}>
        {sortedSkills.length === 0 ? <p className={styles.muted}>Perícias derivadas ainda não estão disponíveis.</p> : (
          <div className={styles.skillGrid}>{visibleSkills.map((skill) => <SkillRow key={skill.skill} hint={rule({ category: "skills", title: SKILL_LABELS[skill.skill], entityId: skill.skill })} skill={skill.skill} modifier={skill.modifier.value} proficient={skill.proficient} expertise={skill.expertise} onRoll={onRoll} intent={intentFor("skill", skill.skill, skill.modifier.value)} />)}</div>
        )}
      </Panel>

      <section className={styles.splitGrid}>
        <Panel heading="Equipamento" headingLevel={2} action={character.inventory.length > ITEMS_COMPACT_COUNT ? <PanelLink label={inventoryExpanded ? "Ver menos" : "Ver todos"} expanded={inventoryExpanded} onClick={() => setInventoryExpanded((value) => !value)} /> : undefined}>
          {character.inventory.length === 0 ? <p className={styles.muted}>Nenhum item registrado.</p> : (
            <div className={styles.itemList}>{visibleInventory.map((item) => {
              const info = equipmentInfo?.(String(item.equipmentRef.entityId));
              const weight = info && info.weightGrams > 0 ? formatGrams(info.weightGrams * item.quantity) : undefined;
              const meta = [item.quantity > 1 ? `${item.quantity}×` : undefined, info ? EQUIPMENT_CATEGORY_LABELS[info.category] ?? info.category : undefined, weight].filter(Boolean).join(" · ");
              return (
                <button {...rule({ category: "equipment", title: item.customName || name("equipment", item.equipmentRef), entityId: String(item.equipmentRef.entityId) })} type="button" className={[styles.itemRow, item.equippedState === "equipped" ? styles.itemEquipped : ""].join(" ")} key={item.id} onClick={() => document.querySelector(`[data-item-id="${item.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" })}>
                  <span className={styles.itemIcon} aria-hidden="true">{(info && CATEGORY_ICONS[info.category]) ?? <GiBackpack />}</span>
                  <span className={styles.itemInfo}>
                    <span className={styles.itemName}>{item.customName || name("equipment", item.equipmentRef)}</span>
                    <span className={styles.itemSub}>{meta || EQUIPPED_STATE_LABELS[item.equippedState]}</span>
                  </span>
                  {item.equippedState === "equipped" ? <span className={styles.itemBadge}>Equipado</span> : <CaretRight className={styles.itemChevron} aria-hidden="true" />}
                </button>
              );
            })}</div>
          )}
        </Panel>
        {character.progressionHistory.length > 0 ? (
          <Panel heading="Evolução" headingLevel={2} className={styles.evolutionPanel}>
            <ol className={styles.evolutionList}>
              {[...character.progressionHistory].reverse().map((entry) => (
                <li key={entry.id}>
                  <strong>{name("class", String(entry.classId))} {entry.level}</strong>
                  <span>+{entry.hitPointGain.amount} PV{entry.choices.length ? ` · ${entry.choices.map((choice) => choice.selectedIds.map((ref) => spellById.get(String(ref.entityId))?.name ?? resolveName?.("feature", String(ref.entityId)) ?? formatRef(String(ref.entityId))).join(", ")).filter(Boolean).join(" · ")}` : ""}</span>
                </li>
              ))}
            </ol>
          </Panel>
        ) : null}
        <Panel heading="Magias" headingLevel={2} className={styles.spellPanel} hint={rule({ category: "rules", title: "Conjurando Uma Magia" })} action={spellOptions && source && canEdit ? <PanelLink label="Gerenciar" onClick={() => setManagingSpells(true)} /> : undefined}>
          {source && slotGroups.length > 0 ? (
            <ul className={styles.slotList} aria-label="Espaços de magia">
              {slotGroups.map((group) => (
                <li key={`${group.kind}-${group.level}`} aria-label={`${group.kind === "pact" ? "Pacto, " : ""}${group.level}º círculo: ${group.total - group.spent} de ${group.total} disponíveis`}>
                  <span className={styles.slotLabel}>{group.kind === "pact" ? `Pacto ${group.level}º` : `${group.level}º círculo`}</span>
                  <span className={styles.slotPips} aria-hidden="true">{Array.from({ length: group.total }, (_, index) => <span key={index} className={index < group.total - group.spent ? styles.pipFull : styles.pipSpent} />)}</span>
                  <small>{group.total - group.spent}/{group.total}</small>
                </li>
              ))}
            </ul>
          ) : null}
          {!source && spellEntries.length === 0 ? <p className={styles.muted}>Esta classe não conjura magias neste nível.</p> : spellEntries.length === 0 ? (
            <div className={styles.emptySpells}>
              <p className={styles.muted}>Nenhuma magia selecionada.</p>
              {spellOptions && canEdit ? <Button size="sm" variant="secondary" onClick={() => setManagingSpells(true)}>Escolher magias</Button> : null}
            </div>
          ) : (
            <div className={styles.spellColumns}>
              {([["Truques", cantripEntries, "Truques"], ["Magias", leveledEntries, "Magias Conhecidas E Preparadas"]] as const).map(([label, entries, ruleTitle]) => (
                <section key={label} className={styles.spellColumn} aria-label={label}>
                  <h3 {...rule({ category: "rules", title: ruleTitle })} className={styles.spellColumnTitle}>{label}<span>{entries.length}{(label === "Truques" ? cantripTotalLimit : leveledTotalLimit) !== undefined ? `/${label === "Truques" ? cantripTotalLimit : leveledTotalLimit}` : ""}</span></h3>
                  {entries.length === 0 ? <p className={styles.muted}>{label === "Truques" ? "Nenhum truque." : "Nenhuma magia."}</p> : (
                    <ul className={styles.spellList}>{entries.map((entry) => {
                      const spellName = entry.option?.name ?? name("spell", entry.ref);
                      return (
                        <li {...rule({ category: "spell", title: spellName, entityId: String(entry.ref.entityId) })} className={styles.spellRow} key={String(entry.ref.entityId)}>
                          <span className={[styles.spellIcon, styles[`school_${entry.option?.school ?? "none"}`] ?? ""].join(" ")} aria-hidden="true"><SpellIcon spellId={String(entry.ref.entityId)} fallback={<GiSparkles />} /></span>
                          <span className={styles.spellRowInfo}>
                            <span className={styles.spellRowName}>{spellName}</span>
                            <span className={styles.spellRowMeta}>{entry.option ? `${entry.option.level > 0 ? `${entry.option.level}º · ` : ""}${SPELL_SCHOOL_LABELS[entry.option.school] ?? entry.option.school}` : entry.abilities.map((ability) => ABILITY_LABELS[ability as keyof typeof ABILITY_LABELS]?.short ?? ability).join(" / ")}</span>
                          </span>
                        </li>
                      );
                    })}</ul>
                  )}
                </section>
              ))}
            </div>
          )}
          {wizardSummary ? <WizardGrimoire summary={wizardSummary} options={spellById} spellInfo={spellInfo} onManage={classSources.length > 1 && !readOnly ? () => setManagingWizardBook(true) : undefined} /> : null}
          {wizardSummary ? <div id="recuperacao-arcana"><ArcaneRecoveryControl character={character} capacity={derived?.resourceCapacities.find((item) => String(item.definitionRef.entityId) === "wizard.arcane-recovery")?.capacity.value} canEdit={canEdit && !transformation} onRestore={restoreArcane} /></div> : null}
          {wizardSummary ? <CantripFormulaControl character={{ ...character, castingSources }} options={spellById} canEdit={canEdit && !transformation} onSwap={swapCantrip} /> : null}
        </Panel>

        {character.resources.length === 0 && !character.classes.some((entry) => String(entry.classId) === "cleric" && entry.level >= 10) ? null : <Panel heading="Recursos" headingLevel={2}>
          {wildShape || wizardSummary ? <nav aria-label="Painéis de recursos" className={styles.moreLink}>
            {wildShape ? <a href="#forma-selvagem">Forma Selvagem</a> : null}
            {wildShape && wizardSummary ? " · " : null}
            {wizardSummary ? <a href="#recuperacao-arcana">Recuperação Arcana</a> : null}
          </nav> : null}
          {character.resources.filter((resource) => String(resource.definitionRef.entityId) === SORCERY_POINTS_RESOURCE_ID).map((resource) => (
            <SorceryPanel key={resource.id} character={character} resourceStateId={resource.id} capacity={derived?.resourceCapacities.find((item) => item.definitionRef.entityId === resource.definitionRef.entityId)?.capacity.value} canEdit={canEdit && !transformation} onApply={applySorcery} />
          ))}
          <ClassResourceControls character={character} capacities={derived?.resourceCapacities} canEdit={canEdit && !transformation} service={service} renderLabel={(resource, capacity) => <><strong>{name("resource", resource.definitionRef)}</strong><Provenance explanation={capacity?.capacity} label={name("resource", resource.definitionRef)} /></>} />
        </Panel>}
      </section>

      <Panel heading="Resistências" headingLevel={2} hint={rule({ category: "rules", title: "Testes De Resistência" })}>
        <div className={styles.actionList}>{derived?.savingThrows.map((save) => <div {...rule({ category: "attributes", title: ABILITY_LABELS[save.ability].name, entityId: save.ability })} className={styles.actionRow} key={save.ability}><span className={[styles.dot, save.proficient ? styles.dotActive : ""].join(" ")} aria-label={save.proficient ? "proficiente" : "não proficiente"} /><span className={styles.actionName}>{ABILITY_LABELS[save.ability].name}</span><RollButton label={formatModifier(save.modifier.value)} accessibleLabel={`resistência de ${ABILITY_LABELS[save.ability].name} (${formatModifier(save.modifier.value)})`} intent={intentFor("saving-throw", save.ability, save.modifier.value)} onRoll={onRoll} /></div>) ?? <p className={styles.muted}>Resistências derivadas ainda não estão disponíveis.</p>}</div>
      </Panel>

      <Panel heading="Condições e morte" headingLevel={2} anchorId="condicoes">
        <div className={styles.conditionLayout}>
          <ConditionList
            conditions={conditions}
            {...(conditionOptions ? { options: conditionOptions } : {})}
            canEdit={canEdit}
            nameOf={(ref) => name("condition", ref)}
            originOf={(condition) => formatConditionOrigin(condition.origin, name)}
            hintFor={(title) => rule({ category: "condition", title })}
            onChange={(next) => updatePatch({ conditions: next })}
            createCondition={(ref) => ({ id: newConditionId(), definitionRef: ref, origin: TABLE_ORIGIN })}
          />
          <div className={styles.deathSaves}>
            <h3 {...rule({ category: "combat", title: "Teste contra a morte" })}>Salvamentos contra morte</h3>
            <SaveMarks label="Sucessos" tone="success" count={deathSaves.successes} onChange={canEdit ? (next) => updatePatch({ deathSaves: { ...deathSaves, successes: next, stable: next >= 3 ? true : deathSaves.stable && next >= 3 } }) : undefined} />
            <SaveMarks label="Falhas" tone="failure" count={deathSaves.failures} onChange={canEdit ? (next) => updatePatch({ deathSaves: { ...deathSaves, failures: next, stable: false } }) : undefined} />
            <p className={styles.deathStatus}><Badge tone={deathStatus.tone}>{deathStatus.text}</Badge></p>
            {canEdit && (deathSaves.successes > 0 || deathSaves.failures > 0) ? <button type="button" className={styles.moreLink} onClick={() => updatePatch({ deathSaves: { successes: 0, failures: 0, stable: false } })}>Zerar marcas</button> : null}
          </div>
        </div>
      </Panel>

      <Panel heading="Sessão" headingLevel={2} action={character.inspiration ? <Badge tone="xp">Inspiração</Badge> : undefined}>
        <div className={styles.sessionList}><p {...rule({ category: "rules", title: "Bônus de proficiência" })}><span>Proficiência</span><strong>{derived ? formatModifier(derived.proficiencyBonus.value) : "—"}</strong></p><p {...rule({ category: "rules", title: "Teste passivo" })}><span>Percepção passiva</span><strong>{derived?.passivePerception.value ?? "—"}</strong></p><p><span>Experiência</span><strong>{valueOr(draft, "xp", character.xp).toLocaleString("pt-BR")} XP</strong></p></div>
        <label {...rule({ category: "background", title: "Inspiração" })} className={styles.checkRow}><input type="checkbox" disabled={readOnly} checked={valueOr(draft, "inspiration", character.inspiration)} onChange={(event) => updatePatch({ inspiration: event.target.checked })} /> <span>Inspiração disponível</span></label>
      </Panel>

      {visibleTraitRows.length ? <Panel heading="Raça e talentos" headingLevel={2}>
        <div className={styles.traitList}>{visibleTraitRows.map((row, index) => <p {...rule(row.rule)} className={styles.traitRow} key={`${row.label}-${index}`}><span>{row.label}</span><strong>{row.value}</strong></p>)}</div>
        {visibleTraitRows.some((row) => row.rule) ? <p className={styles.traitHint}>Segure sobre a raça ou o talento para ler a regra.</p> : null}
      </Panel> : null}

      {readOnly ? <NarrativePanel character={character} backgroundName={character.backgroundRef && !sheetDisplay.hideBackground ? name("background", character.backgroundRef) : undefined} /> : null}

      <RangerCompanion character={character} proficiencyBonus={derived?.proficiencyBonus.value} />

      {pdfExportTarget ? createPortal(
        <div className={styles.exportAction}>
          <Button type="button" variant="secondary" disabled={exportingPdf} onClick={() => setExportOpen(true)}>
            <DownloadSimple size={16} aria-hidden="true" /> {exportingPdf ? "Gerando PDF…" : "Exportar ficha"}
          </Button>
          <ExportSheetModal open={exportOpen} onClose={() => setExportOpen(false)} buildData={buildPdfData} onExportPdf={exportPdf} {...(exportJson ? { onExportJson: exportJson } : {})} />
        </div>,
        pdfExportTarget,
      ) : null}

      <EditCharacterModal
        open={editing}
        onClose={() => setSheetView("quick")}
        value={(key, fallback) => valueOr(draft, key, fallback)}
        character={character}
        onPatch={updatePatch}
        portrait={portrait}
        portraitUrl={portraitUrl}
        fallbackSrc={classArtwork.src}
        hasCustomPortrait={Boolean(portraitAssetId)}
        canSave={Boolean(service && hasDraft)}
        onSave={() => void saveDraft()}
      >
        <section className={styles.editSection} aria-labelledby="edit-sources-title">
          <h3 id="edit-sources-title">Fontes e pendências</h3>
          <p className={styles.detailLine}><span>Livro de regras</span><strong>{RULESET_LABELS[character.rulesetRef.id] ?? formatRef(character.rulesetRef.id)}</strong></p>
          {character.pendingResolutions.length === 0 ? <p className={styles.muted}>Nenhuma resolução pendente.</p> : <ul className={styles.pendingList}>{character.pendingResolutions.map((pending, index) => <li key={`${pending.kind}-${index}`}>{pending.kind === "unresolved-rule" ? pending.description : pending.kind === "input-request" ? pending.reason : "Conjuração pendente"}</li>)}</ul>}
        </section>
      </EditCharacterModal>
      <PortraitModal open={viewingPortrait} onClose={() => setViewingPortrait(false)} src={heroImage.src} alt={portraitUrl ? `Retrato de ${displayName}` : heroImage.alt} name={displayName} />
      {spellOptions && source && sourceClassId === "wizard" && wizardSummary && classSources.length === 1 ? (
        <WizardBookManagerModal
          open={managingSpells}
          onClose={() => setManagingSpells(false)}
          summary={wizardSummary}
          wizardOptions={wizardOptions}
          spellInfo={spellInfo}
          specialistSchool={specialistSchool(character)}
          wizardlyQuill={hasWizardlyQuill(character)}
          canEdit={canEdit}
          onOperate={operateWizardBook}
        />
      ) : spellOptions && source ? (
        <SpellManagerModal
          open={managingSpells}
          onClose={() => setManagingSpells(false)}
          options={manageableSpellOptions}
          spellInfo={spellInfo}
          selected={selectedSpellIds}
          onChange={updateSpells}
          statusMessage={message}
          cantripLimit={cantripTotalLimit}
          leveledLimit={leveledTotalLimit}
          leveledSelectableLimit={leveledDailyLimit}
          alwaysPreparedIds={alwaysPreparedIds}
          bonusKnownIds={bonusKnownIds}
          exclusiveOwners={exclusiveSpellOwners}
          sharedParticipants={sharedSpellParticipants}
          showExclusiveOwnerHeaders={showExclusiveOwnerHeaders}
          slotLevels={spellSlotLevels}
          accessibleLevels={classAccessibleSpellLevels}
          leveledLabel={spellSelectionLabel}
        />
      ) : null}
      {spellOptions && wizardSummary && classSources.length > 1 ? (
        <WizardBookManagerModal
          open={managingWizardBook}
          onClose={() => setManagingWizardBook(false)}
          summary={wizardSummary}
          wizardOptions={wizardOptions}
          spellInfo={spellInfo}
          specialistSchool={specialistSchool(character)}
          wizardlyQuill={hasWizardlyQuill(character)}
          canEdit={canEdit}
          onOperate={operateWizardBook}
        />
      ) : null}
    </section>
  );
}

function formatConditionOrigin(origin: Character["conditions"][number]["origin"], name: (entityType: EntityType, ref: { readonly entityId: string }) => string): string {
  switch (origin.kind) {
    case "environment":
    case "table-decision":
      return origin.description;
    case "spell":
      return `Aplicada por ${name("spell", origin.spellRef)}`;
    case "feature":
      return `Aplicada por ${name("feature", origin.featureRef)}`;
    case "item":
      return `Aplicada por ${name("equipment", origin.equipmentRef)}`;
  }
}
