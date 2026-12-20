import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { BookOpen, Info, Sparkle } from "@phosphor-icons/react";
import { AppModal, Button, IconButton, Input } from "@components/ui";
import type { Character } from "@domain/contracts/character";

import { SPELL_SCHOOL_LABELS, formatSpellLevel } from "./mapping";
import type { CharacterSheetPatch, SheetPortrait, SheetSpellOption } from "./types";
import { SpellInfoDetails, spellBrief } from "../spell-info";
import type { SpellInfoLookup } from "../spell-info";
import styles from "./character-sheet.module.css";

const ALIGNMENTS: Readonly<Record<NonNullable<Character["alignment"]>, string>> = {
  "lawful-good": "Leal e bom",
  "neutral-good": "Neutro e bom",
  "chaotic-good": "Caótico e bom",
  "lawful-neutral": "Leal e neutro",
  "true-neutral": "Neutro",
  "chaotic-neutral": "Caótico e neutro",
  "lawful-evil": "Leal e mau",
  "neutral-evil": "Neutro e mau",
  "chaotic-evil": "Caótico e mau",
  unaligned: "Sem alinhamento",
};

function NarrativeField({ label, value, onChange, wide = false }: { readonly label: string; readonly value: string; readonly onChange: (value: string) => void; readonly wide?: boolean }) {
  return <label className={[styles.textareaField, wide ? styles.wide : ""].join(" ")}><span>{label}</span><textarea value={value} onChange={(event) => onChange(event.target.value)} rows={wide ? 5 : 3} /></label>;
}

export interface EditCharacterModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly value: <K extends keyof CharacterSheetPatch>(key: K, fallback: NonNullable<CharacterSheetPatch[K]>) => NonNullable<CharacterSheetPatch[K]>;
  readonly character: Character;
  readonly onPatch: (patch: CharacterSheetPatch) => void;
  readonly portrait?: SheetPortrait;
  readonly portraitUrl?: string;
  readonly fallbackSrc: string;
  readonly hasCustomPortrait: boolean;
  readonly canSave: boolean;
  readonly onSave: () => void;
  readonly children?: ReactNode;
}

/** Edição de identidade, narrativa, retrato e exibição — em modal para não se perder na ficha. */
export function EditCharacterModal({ open, onClose, value, character, onPatch, portrait, portraitUrl, fallbackSrc, hasCustomPortrait, canSave, onSave, children }: EditCharacterModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadMessage, setUploadMessage] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const display = value("sheetDisplay", character.sheetDisplay ?? {});

  const handleFile = async (file: File | undefined) => {
    if (!file || !portrait?.upload) return;
    setUploading(true);
    setUploadMessage(undefined);
    const result = await portrait.upload(file);
    setUploading(false);
    if (!result.ok) { setUploadMessage(result.message); return; }
    onPatch({ portraitAssetId: result.assetId, portraitSha256: result.sha256 });
    setUploadMessage("Retrato atualizado.");
  };

  return (
    <AppModal
      open={open}
      title="Editar personagem"
      onClose={onClose}
      className={styles.editModal}
      footer={<div className={styles.modalFooter}><Button variant="ghost" onClick={onClose}>Fechar</Button>{canSave ? <Button variant="primary" onClick={onSave}>Salvar ficha</Button> : null}</div>}
    >
      <div className={styles.editBody}>
        {portrait?.upload ? (
          <section className={styles.editSection} aria-labelledby="edit-portrait-title">
            <h3 id="edit-portrait-title">Retrato de fundo</h3>
            <div className={styles.portraitRow}>
              <div className={styles.portraitPreview}><img src={hasCustomPortrait && portraitUrl ? portraitUrl : fallbackSrc} alt={hasCustomPortrait ? "Retrato atual" : "Arte da classe (padrão)"} /></div>
              <div className={styles.portraitActions}>
                <input ref={fileRef} className={styles.fileInput} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Escolher imagem do retrato" onChange={(event) => { void handleFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
                <Button size="sm" variant="secondary" disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? "Enviando…" : "Escolher foto"}</Button>
                {hasCustomPortrait ? <Button size="sm" variant="ghost" onClick={() => onPatch({ portraitAssetId: undefined, portraitSha256: undefined })}>Usar arte da classe</Button> : null}
                {uploadMessage ? <p className={styles.muted} role="status">{uploadMessage}</p> : <p className={styles.muted}>PNG, JPEG ou WebP. A imagem é reduzida e salva na ficha (e na nuvem quando você está conectado).</p>}
              </div>
            </div>
          </section>
        ) : null}

        <section className={styles.editSection} aria-labelledby="edit-display-title">
          <h3 id="edit-display-title">Exibição</h3>
          <label className={styles.checkRow}><input type="checkbox" checked={Boolean(display.hideRace)} onChange={(event) => onPatch({ sheetDisplay: { ...display, hideRace: event.target.checked } })} /> <span>Ocultar raça no cabeçalho</span></label>
          <label className={styles.checkRow}><input type="checkbox" checked={Boolean(display.hideClass)} onChange={(event) => onPatch({ sheetDisplay: { ...display, hideClass: event.target.checked } })} /> <span>Ocultar classe no cabeçalho</span></label>
          <label className={styles.checkRow}><input type="checkbox" checked={Boolean(display.hideBackground)} onChange={(event) => onPatch({ sheetDisplay: { ...display, hideBackground: event.target.checked } })} /> <span>Ocultar antecedente no cabeçalho</span></label>
        </section>

        <section className={styles.editSection} aria-labelledby="edit-identity-title">
          <h3 id="edit-identity-title">Identidade</h3>
          <div className={styles.formGrid}>
            <Input label="Nome" value={value("name", character.name)} onChange={(event) => onPatch({ name: event.target.value })} />
            <Input label="Jogador" value={value("playerName", character.playerName ?? "")} onChange={(event) => onPatch({ playerName: event.target.value })} />
            <div className={styles.field}><label htmlFor="sheet-alignment">Tendência</label><select id="sheet-alignment" value={value("alignment", character.alignment ?? "unaligned")} onChange={(event) => onPatch({ alignment: event.target.value as Character["alignment"] })}>{Object.entries(ALIGNMENTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
          </div>
        </section>

        <section className={styles.editSection} aria-labelledby="edit-narrative-title">
          <h3 id="edit-narrative-title">Narrativa</h3>
          <div className={styles.narrativeGrid}>
            <NarrativeField label="Aparência" value={value("appearance", character.appearance)} onChange={(next) => onPatch({ appearance: next })} />
            <NarrativeField label="Traços de personalidade" value={value("personalityTraits", character.personalityTraits).join("\n")} onChange={(next) => onPatch({ personalityTraits: next.split("\n") })} />
            <NarrativeField label="Ideais" value={value("ideals", character.ideals).join("\n")} onChange={(next) => onPatch({ ideals: next.split("\n") })} />
            <NarrativeField label="Ligações" value={value("bonds", character.bonds).join("\n")} onChange={(next) => onPatch({ bonds: next.split("\n") })} />
            <NarrativeField label="Defeitos" value={value("flaws", character.flaws).join("\n")} onChange={(next) => onPatch({ flaws: next.split("\n") })} />
            <NarrativeField wide label="História" value={value("history", character.history)} onChange={(next) => onPatch({ history: next })} />
          </div>
        </section>
        {children}
      </div>
    </AppModal>
  );
}

export function PortraitModal({ open, onClose, src, alt, name }: { readonly open: boolean; readonly onClose: () => void; readonly src: string; readonly alt: string; readonly name: string }) {
  return (
    <AppModal open={open} title={name} onClose={onClose} className={styles.portraitModal}>
      <img className={styles.portraitFull} src={src} alt={alt} />
    </AppModal>
  );
}

export interface SpellManagerModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly options: readonly SheetSpellOption[];
  readonly spellInfo?: SpellInfoLookup;
  readonly selected: ReadonlySet<string>;
  readonly onChange: (next: ReadonlySet<string>) => void;
  readonly statusMessage?: string;
  readonly cantripLimit?: number;
  readonly leveledLimit?: number;
  /** Limite diário das magias não fixas; a capacidade inclui as extras sempre preparadas. */
  readonly leveledSelectableLimit?: number;
  /** IDs concedidos como sempre preparados, que não podem ser removidos. */
  readonly alwaysPreparedIds?: ReadonlySet<string>;
  readonly bonusKnownIds?: ReadonlySet<string>;
  /** Dono da lista quando a opção só cabe em uma classe. */
  readonly exclusiveOwners?: ReadonlyMap<string, string>;
  /** Classes que compartilham a lista da opção. */
  readonly sharedParticipants?: ReadonlyMap<string, readonly string[]>;
  /** Uma classe só não precisa repetir um cabeçalho de exclusividade. */
  readonly showExclusiveOwnerHeaders?: boolean;
  /** Círculos realmente presentes nos espaços e círculos desbloqueados pelas classes. */
  readonly slotLevels?: ReadonlySet<number>;
  readonly accessibleLevels?: ReadonlySet<number>;
  readonly leveledLabel: string;
}

function spellPartitions(
  group: readonly SheetSpellOption[],
  exclusiveOwners: ReadonlyMap<string, string>,
  sharedParticipants: ReadonlyMap<string, readonly string[]>,
  showExclusiveOwnerHeaders: boolean,
): readonly { readonly label?: string; readonly entries: readonly SheetSpellOption[] }[] {
  const exclusiveGroups = new Map<string, SheetSpellOption[]>();
  const exclusiveWithoutHeader: SheetSpellOption[] = [];
  const shared: SheetSpellOption[] = [];
  const other: SheetSpellOption[] = [];
  for (const option of group) {
    const id = String(option.ref.entityId);
    const owner = exclusiveOwners.get(id);
    if (owner && showExclusiveOwnerHeaders) exclusiveGroups.set(owner, [...(exclusiveGroups.get(owner) ?? []), option]);
    else if (owner) exclusiveWithoutHeader.push(option);
    else if (sharedParticipants.has(id)) shared.push(option);
    else other.push(option);
  }
  return [
    ...[...exclusiveGroups.entries()].map(([owner, entries]) => ({ label: `Exclusivas de ${owner}`, entries })),
    ...(exclusiveWithoutHeader.length > 0 ? [{ entries: exclusiveWithoutHeader }] : []),
    ...(shared.length > 0 ? [{ label: "Compartilhadas", entries: shared }] : []),
    ...(other.length > 0 ? [{ label: "Outras", entries: other }] : []),
  ];
}

/** Seleção de truques e magias da lista da classe; os limites do livro são guia, não trava. */
export function SpellManagerModal({ open, onClose, options, spellInfo, selected, onChange, statusMessage, cantripLimit, leveledLimit, leveledSelectableLimit, alwaysPreparedIds = new Set(), bonusKnownIds = new Set(), exclusiveOwners = new Map(), sharedParticipants = new Map(), showExclusiveOwnerHeaders = true, slotLevels = new Set(), accessibleLevels = new Set(), leveledLabel }: SpellManagerModalProps) {
  const [query, setQuery] = useState("");
  // Detalhe abre na própria lista: um segundo modal sobre este perderia o contexto da escolha.
  const [expanded, setExpanded] = useState<string>();
  const [levelOverrides, setLevelOverrides] = useState<ReadonlyMap<number, boolean>>(new Map());
  const [partitionOverrides, setPartitionOverrides] = useState<ReadonlyMap<string, boolean>>(new Map());
  const uniqueOptions = useMemo(() => [...new Map(options.map((option) => [String(option.ref.entityId), option])).values()], [options]);
  const levels = useMemo(() => [...new Set([...slotLevels, ...uniqueOptions.map((option) => option.level)])].sort((a, b) => a - b), [slotLevels, uniqueOptions]);
  const byLevel = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return levels.map((level) => [level, uniqueOptions.filter((option) => option.level === level && (!needle || option.name.toLowerCase().includes(needle)))] as const).filter(([, group]) => !needle || group.length > 0);
  }, [levels, query, uniqueOptions]);
  const searchActive = query.trim().length > 0;
  const firstLevel = levels[0];
  const isLevelOpen = (level: number) => searchActive || (levelOverrides.get(level) ?? level === firstLevel);
  const toggleLevel = (level: number, open: boolean) => { if (searchActive) return; setLevelOverrides((current) => new Map(current).set(level, open)); };
  const isPartitionOpen = (key: string, multiple: boolean) => searchActive || (partitionOverrides.get(key) ?? !multiple);
  const togglePartition = (key: string, open: boolean) => { if (searchActive) return; setPartitionOverrides((current) => new Map(current).set(key, open)); };
  const cantripCount = uniqueOptions.filter((option) => option.level === 0 && selected.has(String(option.ref.entityId))).length;
  const leveledCount = uniqueOptions.filter((option) => option.level > 0 && selected.has(String(option.ref.entityId))).length;
  const fixedIds = new Set([...alwaysPreparedIds, ...bonusKnownIds]);
  const toggle = (id: string) => {
    if (fixedIds.has(id)) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange(next);
  };

  return (
    <AppModal open={open} title="Gerenciar magias" onClose={onClose} className={styles.spellModal} backdropClassName={styles.spellModalBackdrop} footer={<div className={styles.modalFooter}><Button variant="primary" onClick={onClose}>Concluir</Button></div>}>
      <div className={styles.spellCounters}>
        <span className={[styles.spellCounter, cantripLimit !== undefined && cantripCount > cantripLimit ? styles.counterOver : ""].join(" ")}>
          <span className={styles.spellCounterIcon} role="img" title="Truques" aria-label="Truques"><Sparkle size={17} weight="duotone" aria-hidden="true" /></span>
          <strong>{cantripCount}{cantripLimit !== undefined ? `/${cantripLimit}` : ""}</strong>
        </span>
        <span className={[styles.spellCounter, leveledSelectableLimit !== undefined && leveledCount - uniqueOptions.filter((option) => option.level > 0 && fixedIds.has(String(option.ref.entityId)) && selected.has(String(option.ref.entityId))).length > leveledSelectableLimit ? styles.counterOver : ""].join(" ")}>
          <span className={styles.spellCounterIcon} role="img" title={leveledLabel} aria-label={leveledLabel}><BookOpen size={17} weight="duotone" aria-hidden="true" /></span>
          <strong>{leveledCount}{leveledLimit !== undefined ? `/${leveledLimit}` : ""}</strong>
        </span>
      </div>
      {statusMessage ? <p className={styles.muted} role="status">{statusMessage}</p> : null}
      <label className={styles.spellSearch}><input type="search" aria-label="Buscar magia" value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder="Buscar magia" /></label>
      <div className={styles.spellGroups}>
        {byLevel.length === 0 ? <p className={styles.muted}>Nenhuma magia encontrada na lista da classe.</p> : byLevel.map(([level, group]) => {
          const partitions = spellPartitions(group, exclusiveOwners, sharedParticipants, showExclusiveOwnerHeaders);
          const levelOpen = isLevelOpen(level);
          const renderOption = (option: SheetSpellOption) => {
            const id = String(option.ref.entityId);
            const info = spellInfo?.(id);
            const open = expanded === id;
            const detailId = `spell-detail-${id}`;
            const spellMeta = [
              sharedParticipants.has(id) ? `Compartilhada (${sharedParticipants.get(id)!.join(" / ")})` : undefined,
              alwaysPreparedIds.has(id) ? "Sempre preparada" : bonusKnownIds.has(id) ? "Magia extra concedida" : undefined,
              SPELL_SCHOOL_LABELS[option.school] ?? option.school,
              info ? `${info.castingTime} · ${info.range}` : undefined,
              option.concentration ? "concentração" : undefined,
              option.ritual ? "ritual" : undefined,
            ].filter(Boolean).join(" · ");
            return (
              <div key={id} className={[styles.spellOption, selected.has(id) ? styles.spellOptionOn : ""].join(" ")}>
                <label className={styles.spellOptionMain}>
                  <input type="checkbox" checked={selected.has(id)} disabled={fixedIds.has(id)} onChange={() => toggle(id)} />
                  <span className={styles.spellOptionName}>{option.name}</span>
                  <span className={styles.spellOptionMeta}>{spellMeta}</span>
                  {info && !open ? <span className={styles.spellOptionBrief}>{spellBrief(info.description.join(" "))}</span> : null}
                  {info?.higherLevels && !open ? <span className={styles.spellOptionScaling}>Evolui: {spellBrief(info.higherLevels)}</span> : null}
                </label>
                {info ? <IconButton className={styles.spellInfoButton} variant="ghost" label={open ? `Ocultar descrição de ${option.name}` : `Descrição de ${option.name}`} icon={<Info size={20} weight={open ? "fill" : "regular"} />} aria-expanded={open} aria-controls={detailId} onClick={() => setExpanded(open ? undefined : id)} /> : null}
                {info && open ? <div id={detailId} className={styles.spellOptionDetail}><SpellInfoDetails info={info} showMeta={false} /></div> : null}
              </div>
            );
          };
          return (
            <details key={level} className={styles.spellGroup} open={levelOpen} onToggle={(event) => toggleLevel(level, event.currentTarget.open)}>
              <summary className={styles.spellGroupSummary}><span>{level === 0 ? "Truques" : formatSpellLevel(level)}</span>{slotLevels.has(level) ? <small>{accessibleLevels.has(level) ? "Espaços para conjurar" : "Círculo ainda bloqueado"}</small> : null}</summary>
              <div className={styles.spellGroupBody}>
                {slotLevels.has(level) && !accessibleLevels.has(level) ? <p className={styles.spellLevelHint}>Este espaço pode elevar magias de círculos inferiores. Para preparar magias deste círculo, uma das suas classes precisa desbloqueá-lo.</p> : null}
                {group.length === 0 ? (slotLevels.has(level) && !accessibleLevels.has(level) ? null : <p className={styles.muted}>Nenhuma magia deste círculo disponível na lista atual.</p>) : partitions.map((partition, partitionIndex) => {
                  if (!partition.label) return <div key={`other-${partitionIndex}`}>{partition.entries.map(renderOption)}</div>;
                  const partitionKey = `${level}:${partition.label}`;
                  const partitionOpen = isPartitionOpen(partitionKey, partitions.length > 1);
                  return <details key={partitionKey} className={styles.spellPartition} open={partitionOpen} onToggle={(event) => togglePartition(partitionKey, event.currentTarget.open)}>
                    <summary className={styles.spellPartitionSummary}>{partition.label}<small>{partition.entries.length}</small></summary>
                    <div className={styles.spellPartitionBody}>{partition.entries.map(renderOption)}</div>
                  </details>;
                })}
              </div>
            </details>
          );
        })}
      </div>
    </AppModal>
  );
}
