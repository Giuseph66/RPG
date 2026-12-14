import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Info } from "@phosphor-icons/react";

import { AppModal, Button, IconButton, InlineStatus, ProgressBar, SectionCard, Select } from "@components/ui";
import type { Ability, ChoiceDefinition, ChoiceSelection } from "@domain/contracts/primitives";
import { asEntityId, asIsoTimestamp, type DefinitionRef, type Uuid } from "@domain/contracts/ids";
import { buildLevelUpPreview, type LevelUpRequest } from "@domain/character/progression";
import { composeOptionalRuleContent, optionalRuleOptionsForLevel } from "@domain/character/creation";
import { allotmentsOf, castingSourcesOf, CLASS_CASTING, preparedLimitFor, projectClasses, choiceFlavor, choiceTitle, evolveCharacter, explicitOptionsFor, chosenOptionIds, featOptionsFor, prerequisiteContextFor, prerequisiteMet, spellOptionsForChoice, type ChoiceOptionView, type EvolutionViewContext } from "@domain/character/evolution";

import { ABILITY_LABELS, formatRef, LANGUAGE_LABELS, PROFICIENCY_LABELS, SKILL_LABELS, TOOL_PROFICIENCY_OPTIONS } from "../creation/mapping";
import { OptionList, SpellPicker } from "./ChoiceViews";
import { guideFor, supplementChoiceTitle } from "./guides";
import { DRUIDIC_SWAP_PATTERN, hitPointGainFor, missingChoiceMessage, missingChoices, projectHitPoints, pruneObsoleteSelections, reviewIssues, type HpMode } from "./review";
import { SubclassPicker } from "./SubclassPicker";
import { spellBrief } from "../spell-info";
import type { LevelUpWizardProps } from "./types";
import styles from "./level-up.module.css";

type StepId = "class" | "level" | "ability" | "choices" | "spells" | "review";
const STEP_LABELS: Readonly<Record<StepId, string>> = { class: "Classe", level: "Nível", ability: "Atributos ou talento", choices: "Escolhas da classe", spells: "Magias", review: "Revisão" };
const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const satisfies readonly Ability[];

export function LevelUpWizard({ character, derived, pack: characterPack, spellInfo, featureInfo, subclassInfo, racialTraits = [], advancementMethod, newId, onConfirm, onCancel }: LevelUpWizardProps) {
  const totalLevel = character.classes.reduce((sum, entry) => sum + entry.level, 0);
  const [classId, setClassId] = useState<string>(String(character.classes[0]?.classId ?? ""));
  const [subclassId, setSubclassId] = useState<string>();
  const [hpMode, setHpMode] = useState<HpMode>("average");
  const [hpAmount, setHpAmount] = useState<number>();
  const [rollId, setRollId] = useState<Uuid>();
  const [historyId] = useState<Uuid>(() => newId());
  const [swapDraft, setSwapDraft] = useState<Readonly<Record<string, readonly [string, string]>>>({});
  const [selections, setSelections] = useState<Readonly<Record<string, readonly string[]>>>({});
  const [step, setStep] = useState<StepId>("class");
  const [infoId, setInfoId] = useState<string>();
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  const [message, setMessage] = useState<string>();
  const [optionalPicks, setOptionalPicks] = useState<readonly string[]>([]);

  const existing = character.classes.find((entry) => String(entry.classId) === classId);
  const currentLevel = existing?.level ?? 0;
  const targetLevel = currentLevel + 1;
  // Opções de suplemento (ex.: Tasha) que o jogador alcança neste nível. Ligadas, recompõem as regras antes da
  // prévia: assim a característica trocada, a lista de estilos ampliada e as magias aparecem já neste nível.
  const projectedSubclassId = subclassId ?? (existing?.subclassId ? String(existing.subclassId) : undefined);
  const optionalOptions = useMemo(() => (classId ? optionalRuleOptionsForLevel(characterPack, character, asEntityId(classId), targetLevel, projectedSubclassId ? asEntityId(projectedSubclassId) : undefined) : []), [characterPack, character, classId, targetLevel, projectedSubclassId]);
  const optionalKey = (option: { readonly supplementId: string; readonly optionId: string }) => `${option.supplementId}:${option.optionId}`;
  const pickedSelections = useMemo(() => optionalOptions.filter((option) => optionalPicks.includes(optionalKey(option))).map((option) => option.selection), [optionalOptions, optionalPicks]);
  const composedForPicks = useMemo(() => (pickedSelections.length === 0
    ? { ok: true as const, value: characterPack }
    : composeOptionalRuleContent(characterPack, character.selectedSupplementIds ?? [], [...(character.optionalRuleSelections ?? []), ...pickedSelections])), [characterPack, character, pickedSelections]);
  const optionalError = composedForPicks.ok ? undefined : composedForPicks.error.message;
  const pack = composedForPicks.ok ? composedForPicks.value : characterPack;
  // O domínio recompõe as regras pelas seleções gravadas na ficha: as opções ligadas agora entram na ficha de trabalho
  // (prévia, escolhas e evolução) e ficam salvas junto com o nível.
  const working = useMemo(() => (pickedSelections.length && !optionalError ? { ...character, optionalRuleSelections: [...(character.optionalRuleSelections ?? []), ...pickedSelections] } : character), [character, pickedSelections, optionalError]);
  const definition = classId ? pack.classes.get(asEntityId(classId)) : undefined;
  const hitDie = definition?.hitDie ?? 8;
  const averageGain = Math.floor(hitDie / 2) + 1;
  // Valor fixo grava média; rolado no app grava "rolled" com rollId; informado à mão grava "manual" (sem rollId).
  const { amount: hpGain, gain: hitPointGain } = hitPointGainFor(hpMode, hitDie, hpAmount ?? averageGain, rollId);
  const scores = useMemo(() => Object.fromEntries((derived?.abilityScores ?? []).map((entry) => [entry.ability, entry.score.value])) as Partial<Record<Ability, number>>, [derived]);
  const conModifier = derived?.abilityScores.find((entry) => entry.ability === "con")?.modifier.value ?? 0;

  const owner: DefinitionRef = { rulesetId: pack.manifest.id, entityId: asEntityId(classId || "unknown") };
  const rawChoiceArray: readonly ChoiceSelection[] = useMemo(() => Object.entries(selections).filter(([, ids]) => ids.length > 0).map(([choiceId, ids]) => ({
    choiceId, selectedIds: ids.map((id) => ({ rulesetId: pack.manifest.id, entityId: asEntityId(id) })), grantedAtLevel: targetLevel, grantingRef: owner,
  })), [selections, pack.manifest.id, targetLevel, classId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ao trocar a Dádiva do Pacto ou limpar uma troca de invocação, truques do Tomo, invocações e rituais que dependiam
  // deles saem do envio (continuam marcados na tela se a pessoa voltar; o histórico da ficha não é tocado).
  const choiceArray: readonly ChoiceSelection[] = useMemo(() => pruneObsoleteSelections(rawChoiceArray, (invocationId, current) => {
    const feature = pack.features.get(asEntityId(invocationId));
    const context = prerequisiteContextFor({ character: working, pack, classId, targetLevel, ...(subclassId ? { subclassId } : {}), selections: current, abilityScores: scores });
    return !(feature?.eligibility ?? []).some((prerequisite) => prerequisiteMet(prerequisite, context) === false);
  }, chosenOptionIds(character.choices)), [rawChoiceArray, pack, working, character.choices, classId, targetLevel, subclassId, scores]);

  const request: LevelUpRequest = useMemo(() => ({
    classId: asEntityId(classId || "unknown"), targetClassLevel: targetLevel, ...(subclassId ? { subclassId: asEntityId(subclassId) } : {}),
    hitPointGain, choices: choiceArray, mode: advancementMethod ?? "milestone", abilityScores: scores,
  }), [classId, targetLevel, subclassId, hitPointGain.kind, hitPointGain.amount, rollId, choiceArray, scores, advancementMethod]); // eslint-disable-line react-hooks/exhaustive-deps
  const preview = useMemo(() => (definition ? buildLevelUpPreview(working, request, pack) : undefined), [working, request, pack, definition]);

  const view: EvolutionViewContext = { character: working, pack, classId, targetLevel, ...(subclassId ? { subclassId } : {}), selections: choiceArray, abilityScores: scores };
  // O domínio só propõe truques e rituais do Tomo quando o pacto (e a invocação) existem; aqui só exibimos o que ele propõe.
  const choices: readonly ChoiceDefinition[] = preview?.ok ? preview.value.choices : [];
  // PV reais: diferença do máximo derivado antes/depois, já com as escolhas deste nível (ex.: talento Robusto).
  const projection = useMemo(() => (definition ? projectHitPoints(working, pack, { classId, targetLevel, ...(subclassId ? { subclassId } : {}), gain: hitPointGain, historyId, choices: choiceArray }) : undefined), [working, pack, definition, classId, targetLevel, subclassId, hitPointGain.kind, hitPointGain.amount, historyId, choiceArray]); // eslint-disable-line react-hooks/exhaustive-deps
  const hpTotalGain = projection ? projection.gained : Math.max(1, hpGain + conModifier);
  const xpMode = advancementMethod === "xp";
  const abilityChoices = choices.filter((entry) => ["asi", "feat"].includes(choiceFlavor(entry)));
  const spellChoices = choices.filter((entry) => ["spells", "swap"].includes(choiceFlavor(entry)));
  const otherChoices = choices.filter((entry) => !["asi", "feat", "spells", "swap"].includes(choiceFlavor(entry)));
  const steps: readonly StepId[] = ["class", "level", ...(abilityChoices.length ? ["ability" as const] : []), ...(otherChoices.length ? ["choices" as const] : []), ...(spellChoices.length ? ["spells" as const] : []), "review"];
  const stepIndex = Math.max(0, steps.indexOf(step));
  const issues = preview ? (preview.ok ? preview.value.pending : preview.error) : [];
  const blocking = issues.filter((entry) => entry.blocking);
  const needsSubclass = Boolean(definition) && !existing?.subclassId && targetLevel >= (definition?.subclassSelectionLevel ?? 99);

  const labelFor = (id: string): string => (SKILL_LABELS as Record<string, string>)[id] ?? (ABILITY_LABELS as Record<string, string>)[id] ?? LANGUAGE_LABELS[id] ?? PROFICIENCY_LABELS[id] ?? pack.features.get(asEntityId(id))?.name ?? pack.equipment.get(asEntityId(id))?.name ?? formatRef(id);
  const nameOf = (id: string): string => pack.features.get(asEntityId(id))?.name ?? labelFor(id);
  const setChoice = (choiceId: string, ids: readonly string[]) => setSelections((current) => ({ ...current, [choiceId]: ids }));
  const chooseClass = (id: string) => { setClassId(id); setSubclassId(undefined); setSelections({}); setSwapDraft({}); setOptionalPicks([]); setHpMode("average"); setHpAmount(undefined); setRollId(undefined); setMessage(undefined); };
  const rollHitDie = () => { setRollId(newId()); setHpAmount(Math.floor(Math.random() * hitDie) + 1); };
  const chooseHpMode = (mode: HpMode) => {
    setHpMode(mode);
    if (mode === "rolled") rollHitDie();
    // Informado: começa na média e é gravado como "manual", sem rollId.
    if (mode === "manual") { setRollId(undefined); setHpAmount((current) => current ?? averageGain); }
  };
  const toggleOptional = (key: string, on: boolean) => { setOptionalPicks((current) => (on ? [...current.filter((entry) => entry !== key), key] : current.filter((entry) => entry !== key))); setSelections({}); setSwapDraft({}); };

  const skillOptions = (choice: ChoiceDefinition): readonly ChoiceOptionView[] => {
    const derivedSkills = new Map((derived?.skills ?? []).map((entry) => [entry.skill, entry]));
    return (Object.keys(SKILL_LABELS) as (keyof typeof SKILL_LABELS)[]).flatMap((skill) => {
      const entry = derivedSkills.get(skill);
      if (choice.kind === "expertise") return entry?.proficient && !entry.expertise ? [{ id: skill, label: SKILL_LABELS[skill] }] : [];
      return [{ id: skill, label: SKILL_LABELS[skill], ...(entry?.proficient ? { disabledReason: "Você já é proficiente." } : {}) }];
    });
  };

  const renderChoice = (choice: ChoiceDefinition) => {
    const flavor = choiceFlavor(choice);
    const selected = selections[choice.id] ?? [];
    const max = choice.count.max;
    const title = supplementChoiceTitle(choice.id) ?? choiceTitle(choice.id);
    const guide = guideFor(choice.id);
    const heading = <><h3>{title}</h3>{guide ? <details className={styles.guide} open><summary>O que é e como escolher</summary><p>{guide.what}</p><ul>{guide.how.map((line) => <li key={line}>{line}</li>)}</ul></details> : null}</>;
    if (flavor === "asi") {
      const options = ABILITIES.map((ability) => ({ id: ability, label: `${ABILITY_LABELS[ability]} (${scores[ability] ?? "?"})`, ...((scores[ability] ?? 0) >= 20 ? { disabledReason: "Já está em 20." } : {}) }));
      return <div key={choice.id} className={styles.choice}>{heading}<p className={styles.hint}>Um atributo recebe +2; dois atributos recebem +1 cada. Ou escolha um talento abaixo, no lugar do aumento.</p><OptionList options={options} selected={selected} max={2} onChange={(ids) => setChoice(choice.id, ids)} /></div>;
    }
    if (flavor === "feat") return <div key={choice.id} className={styles.choice}>{heading}<OptionList options={featOptionsFor(view)} selected={selected} max={1} onChange={(ids) => setChoice(choice.id, ids)} /></div>;
    if (DRUIDIC_SWAP_PATTERN.test(choice.id)) {
      // Guerreiro Druídico: troca opcional de um dos dois truques. Em branco = manter os dois; senão, manter 1 e aprender 1.
      const current = (character.choices.find((entry) => entry.choiceId === "ranger.cantrips.2")?.selectedIds ?? []).map((ref) => String(ref.entityId));
      const candidates = choice.optionSet.kind === "explicit" ? choice.optionSet.options.map((ref) => String(ref.entityId)).filter((id) => !current.includes(id)) : [];
      const spellName = (id: string) => pack.spells.get(asEntityId(id))?.name ?? formatRef(id);
      const [kept, incoming] = selected.length === 2 ? [selected[0], selected[1]] : swapDraft[choice.id] ?? ["", ""];
      // O rascunho guarda o lado já escolhido; só a troca completa (manter 1 + aprender 1) segue para o domínio.
      const update = (nextKept: string, nextIncoming: string) => { setSwapDraft((draft) => ({ ...draft, [choice.id]: [nextKept, nextIncoming] })); setChoice(choice.id, nextKept && nextIncoming ? [nextKept, nextIncoming] : []); };
      const half = Boolean(kept) !== Boolean(incoming);
      return <div key={choice.id} className={styles.choice}>{heading}<p className={styles.hint}>Opcional · deixe em branco para manter os dois truques, ou escolha qual manter e qual aprender no lugar do outro.</p>
        <div className={styles.swap}>
          <Select label="Manter" value={kept} onChange={(event) => update(event.currentTarget.value, incoming)}><option value="">Manter os dois</option>{current.map((id) => <option key={id} value={id}>{spellName(id)}</option>)}</Select>
          <Select label="Aprender no lugar do outro" value={incoming} onChange={(event) => update(kept, event.currentTarget.value)}><option value="">Nenhum</option>{candidates.map((id) => <option key={id} value={id}>{spellName(id)}</option>)}</Select>
        </div>
        {half ? <InlineStatus tone="info">Escolha também o outro lado da troca, ou deixe os dois em branco.</InlineStatus> : null}
      </div>;
    }
    if (flavor === "spells") {
      const options = spellOptionsForChoice(choice, view);
      if (options.length === 0 && choice.optionSet.kind === "explicit") {
        // Escolha de magia com lista fixa publicada (não parametrizada pela tabela da classe).
        const explicit = choice.optionSet.options.map((ref) => ({ id: String(ref.entityId), label: pack.spells.get(asEntityId(String(ref.entityId)))?.name ?? labelFor(String(ref.entityId)) }));
        return <div key={choice.id} className={styles.choice}>{heading}<p className={styles.hint}>Opcional · até {max} {max === 1 ? "magia" : "magias"}.</p><OptionList options={explicit} selected={selected} max={max} onChange={(ids) => setChoice(choice.id, ids)} /></div>;
      }
      return <div key={choice.id} className={styles.choice}>{heading}<p className={styles.hint}>Opcional · até {max} {max === 1 ? "magia" : "magias"}.</p><SpellPicker options={options} selected={selected} max={max} onChange={(ids) => setChoice(choice.id, ids)} {...(spellInfo ? { spellInfo } : {})} /></div>;
    }
    if (flavor === "swap") {
      const forget = spellOptionsForChoice(choice, view, "forget");
      const learn = spellOptionsForChoice(choice, view).filter((option) => !option.disabledReason);
      const [out = "", incoming = ""] = selected;
      const update = (nextOut: string, nextIn: string) => setChoice(choice.id, nextOut && nextIn ? [nextOut, nextIn] : [nextOut, nextIn].filter(Boolean));
      return <div key={choice.id} className={styles.choice}>{heading}<p className={styles.hint}>Opcional · troque uma magia conhecida por outra da mesma lista.</p>
        <div className={styles.swap}>
          <Select label="Esquecer" value={out} onChange={(event) => update(event.currentTarget.value, incoming)}><option value="">Nenhuma</option>{forget.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</Select>
          <Select label="Aprender" value={incoming} onChange={(event) => update(out, event.currentTarget.value)}><option value="">Nenhuma</option>{learn.map((option) => <option key={option.id} value={option.id}>{option.level === 0 ? "Truque" : `${option.level}º`} · {option.name}</option>)}</Select>
        </div></div>;
    }
    let options: readonly ChoiceOptionView[] = [];
    if (choice.optionSet.kind === "explicit") {
      options = /invocation-swap/.test(choice.id) ? [] : explicitOptionsFor(choice, view, labelFor);
      if (/invocation-swap/.test(choice.id)) {
        const owned = new Set(character.choices.filter((entry) => /\.invocations\.\d+$/.test(entry.choiceId)).flatMap((entry) => entry.selectedIds.map((ref) => String(ref.entityId))));
        const forget = explicitOptionsFor(choice, view, labelFor).filter((option) => owned.has(option.id));
        const learn = explicitOptionsFor(choice, view, labelFor).filter((option) => !option.disabledReason && !owned.has(option.id));
        const [out = "", incoming = ""] = selected;
        const update = (nextOut: string, nextIn: string) => setChoice(choice.id, nextOut && nextIn ? [nextOut, nextIn] : [nextOut, nextIn].filter(Boolean));
        return <div key={choice.id} className={styles.choice}>{heading}<p className={styles.hint}>Opcional · troque uma invocação conhecida por outra que você possa aprender.</p>
          <div className={styles.swap}>
            <Select label="Esquecer" value={out} onChange={(event) => update(event.currentTarget.value, incoming)}><option value="">Nenhuma</option>{forget.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</Select>
            <Select label="Aprender" value={incoming} onChange={(event) => update(out, event.currentTarget.value)}><option value="">Nenhuma</option>{learn.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</Select>
          </div></div>;
      }
    } else if (flavor === "skills" || flavor === "expertise") options = skillOptions(choice);
    else if (flavor === "languages") options = Object.entries(LANGUAGE_LABELS).map(([id, label]) => ({ id, label }));
    else if (flavor === "tools") options = TOOL_PROFICIENCY_OPTIONS.map((id) => ({ id, label: PROFICIENCY_LABELS[id] ?? formatRef(id) }));
    if (options.length === 0) return <div key={choice.id} className={styles.choice}>{heading}<p className={styles.muted}>Nenhuma opção disponível agora.</p></div>;
    return <div key={choice.id} className={styles.choice}>{heading}<p className={styles.hint}>Opcional · até {max} {max === 1 ? "opção" : "opções"}.</p><OptionList options={options} selected={selected} max={max} onChange={(ids) => setChoice(choice.id, ids)} {...(featureInfo ? { onInfo: (id: string) => { if (featureInfo(id)) setInfoId(id); }, brief: (id: string) => { const detail = featureInfo(id); return detail ? spellBrief(detail.paragraphs.join(" "), 200) : undefined; } } : {})} /></div>;
  };

  const confirm = async () => {
    if (!preview?.ok || status === "saving") return;
    if (optionalError) { setStatus("error"); setMessage(optionalError); return; }
    const result = evolveCharacter(working, request, pack, { idGenerator: () => newId(), now: asIsoTimestamp(new Date().toISOString()) });
    if (!result.ok) { setStatus("error"); setMessage(result.error.map((entry) => entry.message).join(" ")); return; }
    setStatus("saving");
    const saved = await onConfirm(result.value);
    if (!saved.ok) { setStatus("error"); setMessage(saved.message ?? "Não foi possível salvar a evolução."); }
  };

  const featureRefs = preview?.ok ? preview.value.featureRefs : [];
  const resources = preview?.ok ? preview.value.resources : [];
  const unlocks = racialTraits.filter((trait) => trait.level === totalLevel + 1);
  // Espaços de magia e magias preparadas antes e depois deste nível.
  const slotsBefore = allotmentsOf(castingSourcesOf(character.classes));
  const slotsAfter = allotmentsOf(castingSourcesOf(projectClasses(character, classId, targetLevel, subclassId)));
  const slotChanges = slotsAfter.flatMap((entry) => {
    const was = slotsBefore.find((old) => old.kind === entry.kind && old.slotLevel === entry.slotLevel)?.count ?? 0;
    return was === entry.count ? [] : [`${entry.kind === "pact" ? "Espaços de pacto" : "Espaços de magia"} do ${entry.slotLevel}º círculo: ${was} → ${entry.count}`];
  });
  const casting = CLASS_CASTING[classId];
  const castingModifier = casting ? derived?.abilityScores.find((entry) => entry.ability === casting.ability)?.modifier.value ?? 0 : 0;
  const preparedNow = casting && currentLevel >= casting.startLevel ? preparedLimitFor(classId, currentLevel, castingModifier) : undefined;
  const preparedNext = casting && targetLevel >= casting.startLevel ? preparedLimitFor(classId, targetLevel, castingModifier) : undefined;
  const preparedChange = preparedNext !== undefined && preparedNext !== preparedNow ? `Magias preparadas: até ${preparedNext}${preparedNow !== undefined ? ` (antes ${preparedNow})` : ""}. Ajuste a lista em Gerenciar magias na ficha.` : undefined;
  const info = infoId ? featureInfo?.(infoId) : undefined;
  const subclassOptions = definition ? definition.subclassIds.map((id) => pack.subclasses.get(id)).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry)) : [];
  const newClassOptions = [...pack.classes.values()].filter((entry) => !character.classes.some((owned) => owned.classId === entry.id));

  const body = (): ReactNode => {
    if (step === "class") return (
      <SectionCard heading="Qual classe sobe de nível?" headingLevel={2}>
        <div className={styles.classGrid}>
          {character.classes.map((entry) => {
            const def = pack.classes.get(entry.classId);
            const active = String(entry.classId) === classId;
            return <button key={String(entry.classId)} type="button" aria-pressed={active} className={[styles.classCard, active ? styles.classCardOn : ""].filter(Boolean).join(" ")} onClick={() => chooseClass(String(entry.classId))}><strong>{def?.name ?? formatRef(String(entry.classId))}</strong><span>Nível {entry.level} → {entry.level + 1}</span></button>;
          })}
        </div>
        <Select label="Ou aprender uma nova classe (multiclasse)" hint="A nova classe tem requisitos de atributo." value={existing ? "" : classId} onChange={(event) => chooseClass(event.currentTarget.value || String(character.classes[0]?.classId ?? ""))}>
          <option value="">Nenhuma</option>
          {newClassOptions.map((entry) => <option key={String(entry.id)} value={String(entry.id)}>{entry.name}</option>)}
        </Select>
        {totalLevel >= 20 ? <InlineStatus tone="warning">O personagem já está no nível 20.</InlineStatus> : null}
        {!existing && classId && preview && !preview.ok ? <ul className={styles.issues}>{preview.error.filter((entry) => entry.code === "multiclass-prerequisite").map((entry, index) => <li key={index}>{entry.message}</li>)}</ul> : null}
      </SectionCard>
    );
    if (step === "level") return (
      <SectionCard heading={`${definition?.name ?? "Classe"} ${currentLevel} → ${targetLevel}`} headingLevel={2}>
        <p className={styles.summary}>Nível total {totalLevel} → {totalLevel + 1}{preview?.ok ? ` · Bônus de proficiência +${preview.value.proficiencyBonus}` : ""}</p>
        {xpMode && preview?.ok ? <InlineStatus tone={character.xp >= preview.value.xpRequired ? "success" : "warning"}>Esta campanha usa XP: {character.xp} de {preview.value.xpRequired} XP para o nível {totalLevel + 1}.{character.xp >= preview.value.xpRequired ? "" : " Sem o XP o avanço fica bloqueado: peça ao mestre para registrar o XP na ficha."}</InlineStatus> : null}
        <fieldset className={styles.hp}>
          <legend>Pontos de vida (d{hitDie} + CON {conModifier >= 0 ? `+${conModifier}` : conModifier})</legend>
          <label><input type="radio" name="hp" checked={hpMode === "average"} onChange={() => chooseHpMode("average")} /> Valor fixo ({averageGain})</label>
          <label><input type="radio" name="hp" checked={hpMode === "rolled"} onChange={() => chooseHpMode("rolled")} /> Rolar d{hitDie} aqui</label>
          <label><input type="radio" name="hp" checked={hpMode === "manual"} onChange={() => chooseHpMode("manual")} /> Informar o resultado (rolei na mesa)</label>
          {hpMode === "rolled" ? <p className={styles.summary}>Resultado do d{hitDie}: <strong>{hpGain}</strong> <Button variant="ghost" onClick={rollHitDie}>Rolar de novo</Button></p> : null}
          {hpMode === "manual" ? <input className={styles.number} type="number" inputMode="numeric" min={1} max={hitDie} aria-label="Resultado do dado de vida" value={hpAmount ?? averageGain} onChange={(event) => setHpAmount(Number(event.currentTarget.value))} /> : null}
          <p className={styles.hint}>
            {projection
              ? `Você ganha +${hpTotalGain} PV neste nível (máximo ${projection.before} → ${projection.after}): dado ${hpGain} ${conModifier >= 0 ? "+" : "−"} CON ${Math.abs(conModifier)}${projection.gained - (hpGain + conModifier) !== 0 ? `, mais ${projection.gained - (hpGain + conModifier) > 0 ? "+" : ""}${projection.gained - (hpGain + conModifier)} de bônus da ficha` : ""}.`
              : `Estimativa: +${hpTotalGain} PV (dado ${hpGain} + CON ${conModifier}). Não foi possível derivar o máximo desta ficha; bônus extras não entram na conta.`}
            {projection && projection.gained < 1 ? " O livro garante ao menos 1 PV por nível: confirme o valor com o mestre." : ""}
          </p>
          <p className={styles.hint}>{hpMode === "average" ? "Fica registrado como valor fixo." : hpMode === "rolled" ? "Fica registrado como resultado rolado no app." : "Fica registrado como resultado informado por você."}</p>
        </fieldset>
        {needsSubclass ? (
          <SubclassPicker label={`Subclasse de ${definition?.name ?? "classe"}: ${currentLevel + 1 > (definition?.subclassSelectionLevel ?? 99) ? "escolha pendente de um nível anterior" : "escolha o caminho do seu personagem"}`} options={subclassOptions.map((entry) => ({ id: String(entry.id), name: entry.name }))} value={subclassId} onChange={(id) => { setSubclassId(id); setSelections({}); setOptionalPicks([]); }} {...(subclassInfo ? { info: subclassInfo } : {})} />
        ) : null}
        {optionalOptions.length ? (
          <fieldset className={styles.optionalRules}>
            <legend>Opções do suplemento neste nível</legend>
            <p className={styles.hint}>Opcional. Estas opções só podem ser escolhidas neste nível: marque agora as que quiser usar. O que ficar desmarcado segue o livro base, e a escolha não se troca depois.</p>
            {optionalOptions.map((option) => {
              const key = optionalKey(option);
              const featureNames = option.featureIds.map((id) => nameOf(String(id)));
              const replacedNames = option.replacesFeatureIds.map((id) => characterPack.features.get(id)?.name ?? formatRef(String(id)));
              const label = option.extendsChoiceId
                ? `Adicionar à lista de ${option.title}: ${option.extendsChoiceFeatureIds.map((id) => nameOf(String(id))).join(", ")}`
                : replacedNames.length ? `Usar ${option.title} no lugar de ${replacedNames.join(" e ")}` : `Usar ${option.title}`;
              const unlocks = featureNames.length > 1 ? `Você ganha todas, conforme sobe de nível: ${featureNames.join(" · ")}.` : undefined;
              return <label key={key} className={styles.optionalRule}><input type="checkbox" checked={optionalPicks.includes(key)} onChange={(event) => toggleOptional(key, event.currentTarget.checked)} /><span><strong>{label}</strong>{unlocks ? <small>{unlocks}</small> : null}<small>{characterPack.optionalRulePacks?.get(option.supplementId)?.name ?? "Suplemento"} · {option.choiceLevel}º nível</small></span></label>;
            })}
            {optionalError ? <InlineStatus tone="error">{optionalError}</InlineStatus> : null}
          </fieldset>
        ) : null}
        <h3>O que você ganha</h3>
        {featureRefs.length === 0 && resources.length === 0 && unlocks.length === 0 && slotChanges.length === 0 && !preparedChange ? <p className={styles.muted}>Este nível não traz características novas além das escolhas.</p> : (
          <ul className={styles.gains}>
            {featureRefs.map((ref) => {
              const id = String(ref.entityId);
              return <li key={id}><span>{nameOf(id)}</span>{featureInfo?.(id) ? <IconButton variant="ghost" className={styles.infoButton} label={`Descrição de ${nameOf(id)}`} icon={<Info size={20} />} onClick={() => setInfoId(id)} /> : null}</li>;
            })}
            {resources.map((resource) => <li key={String(resource.definitionRef.entityId)}><span>{resource.definition?.name ?? formatRef(String(resource.definitionRef.entityId))} (recurso)</span></li>)}
            {unlocks.map((trait) => <li key={trait.name}><span>{trait.name} (raça)</span><small>{trait.description}</small></li>)}
            {slotChanges.map((line) => <li key={line}><span>{line}</span></li>)}
            {preparedChange ? <li key="prepared"><span>{preparedChange}</span></li> : null}
          </ul>
        )}
      </SectionCard>
    );
    if (step === "ability") return <SectionCard heading="Aumento de atributo ou talento" headingLevel={2}>{abilityChoices.map(renderChoice)}</SectionCard>;
    if (step === "choices") return <SectionCard heading="Escolhas da classe" headingLevel={2}>{otherChoices.map(renderChoice)}</SectionCard>;
    if (step === "spells") return <SectionCard heading="Magias" headingLevel={2}>{spellChoices.map(renderChoice)}</SectionCard>;
    const spellNameOr = (id: string): string => pack.spells.get(asEntityId(id))?.name ?? nameOf(id);
    const summaryLines = choiceArray.map((entry) => ({ title: supplementChoiceTitle(entry.choiceId) ?? choiceTitle(entry.choiceId), names: entry.selectedIds.map((ref) => spellNameOr(String(ref.entityId))) }));
    // Avisos de escolhas faltantes: informam, nunca bloqueiam. A mesa decide o que completar depois.
    const reviewView: EvolutionViewContext = { ...view, selections: choiceArray };
    const isSwapId = (choiceId: string) => /swap/.test(choiceId);
    const missing = missingChoices(choices, choiceArray, {
      titleOf: (id: string) => supplementChoiceTitle(id) ?? choiceTitle(id),
      isSwap: (choice) => choiceFlavor(choice) === "swap" || isSwapId(choice.id),
      isAlternative: (choice) => ["asi", "feat"].includes(choiceFlavor(choice)),
      hasOptions: (choice) => {
        const flavor = choiceFlavor(choice);
        if (flavor === "spells") return choice.optionSet.kind === "explicit" ? choice.optionSet.options.length > 0 : spellOptionsForChoice(choice, reviewView).some((option) => !option.disabledReason);
        if (flavor === "options") return explicitOptionsFor(choice, reviewView, labelFor).some((option) => !option.disabledReason);
        if (flavor === "skills" || flavor === "expertise") return skillOptions(choice).some((option) => !option.disabledReason);
        return true;
      },
    });
    // Avisos do domínio ficam como estão (exceto troca omitida, que nunca avisa); os nossos não repetem uma escolha que ele já apontou.
    const shownIssues = reviewIssues(issues, [], isSwapId);
    const flaggedByDomain = new Set(shownIssues.map((entry) => entry.field));
    const warnings = [
      ...missing.filter((entry) => !flaggedByDomain.has(`choices.${entry.choiceId}`)).map(missingChoiceMessage),
      ...(projection && projection.gained < 1 ? ["O ganho de PV derivado ficou abaixo de 1; o livro garante ao menos 1 por nível."] : []),
    ];
    return (
      <SectionCard heading="Revise antes de confirmar" headingLevel={2}>
        <p className={styles.summary}><strong>{definition?.name}</strong> nível {targetLevel} · nível total {totalLevel + 1} · +{hpTotalGain} PV{projection ? ` (máximo ${projection.before} → ${projection.after})` : ""} · {hitPointGain.kind === "fixed-average" ? "PV: valor fixo" : hitPointGain.kind === "rolled" ? "PV: rolado" : "PV: informado"}</p>
        {xpMode && preview?.ok ? <p className={styles.summary}>XP: {character.xp} de {preview.value.xpRequired}</p> : null}
        {subclassId ? <p className={styles.summary}>Subclasse: {pack.subclasses.get(asEntityId(subclassId))?.name}</p> : null}
        {summaryLines.length ? <ul className={styles.gains}>{summaryLines.map((line) => <li key={line.title}><span>{line.title}</span><small>{line.names.join(", ")}</small></li>)}</ul> : <p className={styles.muted}>Nenhuma escolha feita. Dá para voltar e escolher.</p>}
        {shownIssues.length ? <ul className={styles.issues} role={blocking.length ? "alert" : undefined}>{shownIssues.map((entry, index) => <li key={`${entry.field}-${index}`} className={entry.blocking ? undefined : styles.warning}>{entry.message}</li>)}</ul> : null}
        {warnings.length ? <><h3>Avisos (não bloqueiam)</h3><ul className={styles.issues}>{warnings.map((line) => <li key={line} className={styles.warning}>{line}</li>)}</ul><p className={styles.hint}>Dá para confirmar assim e ajustar com o mestre depois, ou voltar e completar agora.</p></> : null}
        {!shownIssues.length && !warnings.length ? <InlineStatus tone="success">Tudo pronto para subir de nível.</InlineStatus> : null}
      </SectionCard>
    );
  };

  const next = steps[stepIndex + 1];
  const previous = steps[stepIndex - 1];
  return (
    <section className={styles.wizard} aria-labelledby="levelup-title">
      <header className={styles.header}>
        <div><p className={styles.eyebrow}>EVOLUÇÃO</p><h1 id="levelup-title">Subir de nível</h1><p className={styles.subtitle}>{character.name} · {STEP_LABELS[step]}</p></div>
        <Button variant="ghost" onClick={onCancel}>Cancelar</Button>
      </header>
      <ProgressBar value={stepIndex + 1} max={steps.length} label={`Etapa ${stepIndex + 1} de ${steps.length}`} />
      {message ? <InlineStatus tone="error" assertive>{message}</InlineStatus> : null}
      <div className={styles.content}>{body()}</div>
      <footer className={styles.footer}>
        {previous ? <Button variant="ghost" onClick={() => setStep(previous)}>Voltar</Button> : <span />}
        {next ? <Button disabled={!definition || totalLevel >= 20 || (step === "class" && !preview?.ok) || Boolean(optionalError)} onClick={() => setStep(next)}>Continuar</Button> : <Button busy={status === "saving"} disabled={!preview?.ok || blocking.length > 0 || status === "saving"} disabledReason={blocking[0]?.message} onClick={() => void confirm()}>Confirmar nível</Button>}
      </footer>
      {info ? <AppModal open title={info.name} onClose={() => setInfoId(undefined)} dismissOnBackdrop footer={<Button onClick={() => setInfoId(undefined)}>Fechar</Button>}><div className={styles.info}>{info.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}{info.source ? <p className={styles.muted}>{info.source}</p> : null}</div></AppModal> : null}
    </section>
  );
}
