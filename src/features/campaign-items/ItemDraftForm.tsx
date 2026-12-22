import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Plus, Trash } from "@phosphor-icons/react";

import { Button, Input, Select } from "@components/ui";
import type { ArmorDefinition, ConsumableDefinition, EquipmentCategory, EquipmentProperty, ToolDefinition, WeaponDefinition } from "@domain/contracts/definitions/equipment";
import { asCentimeters, type DamageType, type Ability, type Skill } from "@domain/contracts/primitives";
import { EQUIPMENT_CATEGORIES, EQUIPMENT_PROPERTIES, ITEM_BONUS_KINDS, ITEM_BONUS_LIMITS, ITEM_LIMITS, type ItemBonus, type ItemBonusKind, type ItemDraft } from "@domain/campaign/items";

import {
  ABILITY_LABELS,
  ABILITY_ORDER,
  ARMOR_CATEGORY_LABELS,
  BONUS_KIND_LABELS,
  CATEGORY_LABELS,
  DAMAGE_TYPE_LABELS,
  PROPERTY_LABELS,
  SKILL_LABELS,
  TOOL_CATEGORY_LABELS,
  WEAPON_DICE_FACES,
} from "./labels";
import styles from "./campaign-items.module.css";

export interface ItemDraftFormProps {
  readonly value: ItemDraft;
  readonly onChange: (next: ItemDraft) => void;
  readonly idPrefix: string;
  /** Mensagem de validação ligada ao campo `name`. */
  readonly nameError?: string;
  readonly disabled?: boolean;
}

const SKILLS = Object.keys(SKILL_LABELS) as Skill[];
const DAMAGE_TYPES = Object.keys(DAMAGE_TYPE_LABELS) as DamageType[];

const ARMOR_PRESETS: Readonly<Record<ArmorDefinition["armorCategory"], Pick<ArmorDefinition, "baseArmorClass" | "dexModifierCap">>> = {
  light: { baseArmorClass: 11 },
  medium: { baseArmorClass: 12, dexModifierCap: 2 },
  heavy: { baseArmorClass: 14, dexModifierCap: 0 },
  shield: { baseArmorClass: 2 },
};

function defaultsFor(category: EquipmentCategory): Pick<ItemDraft, "armor" | "weapon" | "tool" | "consumable"> {
  switch (category) {
    case "armor": return { armor: { armorCategory: "light", baseArmorClass: 11, stealthDisadvantage: false } };
    case "weapon": return { weapon: { damageParts: [{ expression: { quantity: 1, faces: 6 }, damageType: "slashing" }], reachCm: asCentimeters(150), abilityPolicy: { kind: "fixed", ability: "str" }, proficiencyCategory: "simple", properties: [] } };
    case "tool": return { tool: { toolCategory: "other" } };
    case "consumable": return { consumable: { consumeOnUse: true, effectDescription: "" } };
    default: return {};
  }
}

function defaultBonus(kind: ItemBonusKind): ItemBonus {
  switch (kind) {
    case "armor-class": return { kind, amount: 1 };
    case "ability-score": return { kind, ability: "str", amount: 1 };
    case "saving-throw": return { kind, ability: "str", amount: 1 };
    case "skill": return { kind, skill: "athletics", amount: 1 };
    case "attack-roll": case "damage-roll": case "initiative": return { kind, amount: 1 };
    case "speed": return { kind, meters: 1.5 };
    case "hit-points-max": return { kind, amount: 5 };
    case "skill-proficiency": return { kind, skill: "athletics" };
    case "saving-throw-proficiency": return { kind, ability: "str" };
    case "resistance": return { kind, damageType: "fire" };
  }
}

/**
 * Campo numérico que aceita apagar tudo e digitar de novo. O texto fica num rascunho; qualquer número dentro da
 * faixa já vale enquanto se digita. Fora da faixa, o campo mostra a faixa permitida (nada some em silêncio) e, ao
 * sair, o valor é ajustado ao limite mais próximo. `step` só arredonda (ex.: 0,001 kg), nunca recusa o que foi digitado.
 */
function NumberField({ label, value, onValue, min, max, step = 1, decimals = false, hint, disabled, id, className }: {
  readonly label: string;
  readonly value: number;
  readonly onValue: (next: number) => void;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly decimals?: boolean;
  readonly hint?: string;
  readonly disabled?: boolean;
  readonly id: string;
  readonly className?: string;
}) {
  const show = (number: number) => String(number).replace(".", ",");
  const [draft, setDraft] = useState(show(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setDraft(show(value));
  }, [value, editing]);
  const parse = (text: string): number | undefined => {
    if (text.trim() === "") return undefined;
    const parsed = Number(text.trim().replace(",", "."));
    return Number.isFinite(parsed) ? parsed : undefined;
  };
  const normalize = (parsed: number): number => {
    const whole = decimals ? parsed : Math.trunc(parsed);
    const snapped = step > 0 ? Math.round(whole / step) * step : whole;
    return Number(snapped.toFixed(6));
  };
  const parsedDraft = parse(draft);
  const outOfRange = parsedDraft !== undefined && (parsedDraft < min || parsedDraft > max);
  const rangeText = `${show(min)} a ${show(max)}`;
  return (
    <Input
      id={id}
      label={label}
      {...(outOfRange ? { error: `Use um valor de ${rangeText}.` } : hint ? { hint } : {})}
      {...(className ? { className } : {})}
      type="text"
      inputMode={decimals ? "decimal" : "numeric"}
      autoComplete="off"
      value={draft}
      disabled={disabled}
      onFocus={() => setEditing(true)}
      onChange={(event) => {
        const text = event.currentTarget.value;
        setDraft(text);
        const parsed = parse(text);
        if (parsed === undefined || parsed < min || parsed > max) return;
        onValue(normalize(parsed));
      }}
      onBlur={() => {
        setEditing(false);
        const parsed = parse(draft);
        // Campo vazio ou texto que não é número: volta ao valor atual. Fora da faixa: vai para o limite.
        if (parsed !== undefined) onValue(normalize(Math.min(max, Math.max(min, parsed))));
      }}
    />
  );
}

function Check({ checked, onChange, children, disabled }: { readonly checked: boolean; readonly onChange: (next: boolean) => void; readonly children: ReactNode; readonly disabled?: boolean }) {
  return (
    <label className={styles.check}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.currentTarget.checked)} />
      <span>{children}</span>
    </label>
  );
}

const VALUE_UNITS = [{ value: "100", label: "po (ouro)" }, { value: "10", label: "pp (prata)" }, { value: "1", label: "pc (cobre)" }] as const;

export function ItemDraftForm({ value, onChange, idPrefix, nameError, disabled = false }: ItemDraftFormProps) {
  const [unit, setUnit] = useState<string>(value.valueCp > 0 && value.valueCp % 100 !== 0 ? (value.valueCp % 10 === 0 ? "10" : "1") : "100");
  const set = (patch: Partial<ItemDraft>) => onChange({ ...value, ...patch });
  const id = (name: string) => `${idPrefix}-${name}`;
  const unitFactor = Number(unit);

  const changeCategory = (category: EquipmentCategory) => {
    const { armor: _armor, weapon: _weapon, tool: _tool, consumable: _consumable, ...rest } = value;
    onChange({ ...rest, category, ...defaultsFor(category), ...(category === "weapon" ? {} : { properties: [] }) });
  };
  const setArmor = (patch: Partial<ArmorDefinition>) => value.armor && set({ armor: { ...value.armor, ...patch } });
  const setWeapon = (patch: Partial<WeaponDefinition>) => value.weapon && set({ weapon: { ...value.weapon, ...patch } });
  const setTool = (patch: Partial<ToolDefinition>) => value.tool && set({ tool: { ...value.tool, ...patch } });
  const setConsumable = (patch: Partial<ConsumableDefinition>) => value.consumable && set({ consumable: { ...value.consumable, ...patch } });
  const setBonus = (index: number, next: ItemBonus) => set({ bonuses: value.bonuses.map((bonus, position) => position === index ? next : bonus) });

  const weapon = value.weapon;
  const armor = value.armor;

  return (
    <div className={styles.form}>
      <fieldset className={styles.group} disabled={disabled}>
        <legend>Identificação</legend>
        <Input id={id("name")} label="Nome do item" required maxLength={ITEM_LIMITS.name} value={value.name} {...(nameError ? { error: nameError } : {})} onChange={(event) => set({ name: event.currentTarget.value })} />
        <Select id={id("category")} label="Categoria" value={value.category} onChange={(event) => changeCategory(event.currentTarget.value as EquipmentCategory)}>
          {EQUIPMENT_CATEGORIES.map((category) => <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>)}
        </Select>
        <div className={styles.field}>
          <label htmlFor={id("description")} className={styles.label}>Descrição</label>
          <textarea id={id("description")} className={styles.textarea} rows={3} maxLength={ITEM_LIMITS.description} value={value.description} placeholder="Aparência, história, o que o item faz…" onChange={(event) => set({ description: event.currentTarget.value })} />
        </div>
      </fieldset>

      <fieldset className={styles.group} disabled={disabled}>
        <legend>Peso e preço</legend>
        <div className={styles.row}>
          <NumberField id={id("weight")} label="Peso (kg)" decimals min={0} max={ITEM_LIMITS.maxWeightGrams / 1000} step={0.001} value={value.weightGrams / 1000} onValue={(kg) => set({ weightGrams: Math.round(kg * 1000) })} />
          <NumberField id={id("value")} label="Preço" decimals min={0} max={ITEM_LIMITS.maxValueCp / unitFactor} step={unitFactor === 1 ? 1 : 0.01} value={value.valueCp / unitFactor} onValue={(amount) => set({ valueCp: Math.round(amount * unitFactor) })} />
          <Select id={id("value-unit")} label="Moeda" value={unit} onChange={(event) => setUnit(event.currentTarget.value)} options={VALUE_UNITS.map((option) => ({ ...option }))} />
        </div>
        <Check checked={value.stackable} onChange={(stackable) => set({ stackable })}>Empilha: várias unidades iguais ocupam uma linha do inventário</Check>
      </fieldset>

      {armor ? (
        <fieldset className={styles.group} disabled={disabled}>
          <legend>Armadura</legend>
          <div className={styles.row}>
            <Select id={id("armor-category")} label="Tipo" value={armor.armorCategory} onChange={(event) => { const armorCategory = event.currentTarget.value as ArmorDefinition["armorCategory"]; const { dexModifierCap: _cap, ...kept } = armor; set({ armor: { ...kept, armorCategory, ...ARMOR_PRESETS[armorCategory] } }); }}>
              {(Object.keys(ARMOR_CATEGORY_LABELS) as (keyof typeof ARMOR_CATEGORY_LABELS)[]).map((category) => <option key={category} value={category}>{ARMOR_CATEGORY_LABELS[category]}</option>)}
            </Select>
            <NumberField id={id("armor-ac")} label={armor.armorCategory === "shield" ? "Bônus de CA" : "CA base"} min={0} max={30} value={armor.baseArmorClass} onValue={(baseArmorClass) => setArmor({ baseArmorClass })} />
          </div>
          {armor.armorCategory !== "shield" ? (
            <div className={styles.row}>
              <Check checked={armor.dexModifierCap === undefined} onChange={(unlimited) => { if (unlimited) { const { dexModifierCap: _cap, ...kept } = armor; set({ armor: kept }); } else setArmor({ dexModifierCap: armor.armorCategory === "heavy" ? 0 : 2 }); }}>Sem limite no bônus de Destreza</Check>
              {armor.dexModifierCap !== undefined ? <NumberField id={id("armor-cap")} label="Máximo de bônus de Destreza" min={0} max={10} value={armor.dexModifierCap} onValue={(dexModifierCap) => setArmor({ dexModifierCap })} /> : null}
            </div>
          ) : null}
          <div className={styles.row}>
            <Check checked={armor.strengthRequirement !== undefined} onChange={(required) => { if (required) setArmor({ strengthRequirement: 13 }); else { const { strengthRequirement: _req, ...kept } = armor; set({ armor: kept }); } }}>Exige Força mínima</Check>
            {armor.strengthRequirement !== undefined ? <NumberField id={id("armor-str")} label="Força mínima" min={1} max={30} value={armor.strengthRequirement} onValue={(strengthRequirement) => setArmor({ strengthRequirement })} /> : null}
          </div>
          <Check checked={armor.stealthDisadvantage} onChange={(stealthDisadvantage) => setArmor({ stealthDisadvantage })}>Desvantagem em Furtividade</Check>
        </fieldset>
      ) : null}

      {weapon ? (
        <fieldset className={styles.group} disabled={disabled}>
          <legend>Arma</legend>
          <div className={styles.row}>
            <Select id={id("weapon-proficiency")} label="Proficiência" value={weapon.proficiencyCategory} onChange={(event) => setWeapon({ proficiencyCategory: event.currentTarget.value as WeaponDefinition["proficiencyCategory"] })}>
              <option value="simple">Simples</option>
              <option value="martial">Marcial</option>
            </Select>
            <Select
              id={id("weapon-ability")}
              label="Atributo do ataque"
              value={weapon.abilityPolicy.kind === "fixed" ? weapon.abilityPolicy.ability : weapon.abilityPolicy.kind === "finesse" ? "finesse" : "spellcasting"}
              onChange={(event) => {
                const choice = event.currentTarget.value;
                setWeapon({ abilityPolicy: choice === "finesse" ? { kind: "finesse", abilities: ["str", "dex"] } : choice === "spellcasting" ? { kind: "spellcasting-ability" } : { kind: "fixed", ability: choice as Ability } });
              }}
            >
              {ABILITY_ORDER.map((ability) => <option key={ability} value={ability}>{ABILITY_LABELS[ability]}</option>)}
              <option value="finesse">Força ou Destreza (o maior)</option>
            </Select>
          </div>
          <div className={styles.stack}>
            <span className={styles.label}>Dano</span>
            {weapon.damageParts.map((part, index) => (
              <div className={styles.damageRow} key={index}>
                <NumberField id={id(`dmg-qty-${index}`)} label="Dados" min={1} max={20} value={part.expression.quantity} onValue={(quantity) => setWeapon({ damageParts: weapon.damageParts.map((current, position) => position === index ? { ...current, expression: { ...current.expression, quantity } } : current) })} />
                <Select id={id(`dmg-faces-${index}`)} label="Faces" value={String(part.expression.faces)} onChange={(event) => setWeapon({ damageParts: weapon.damageParts.map((current, position) => position === index ? { ...current, expression: { ...current.expression, faces: Number(event.currentTarget.value) as typeof part.expression.faces } } : current) })}>
                  {WEAPON_DICE_FACES.map((faces) => <option key={faces} value={faces}>d{faces}</option>)}
                </Select>
                <Select id={id(`dmg-type-${index}`)} label="Tipo de dano" value={part.damageType} onChange={(event) => setWeapon({ damageParts: weapon.damageParts.map((current, position) => position === index ? { ...current, damageType: event.currentTarget.value as DamageType } : current) })}>
                  {DAMAGE_TYPES.map((type) => <option key={type} value={type}>{DAMAGE_TYPE_LABELS[type]}</option>)}
                </Select>
                {weapon.damageParts.length > 1 ? <Button type="button" variant="ghost" size="sm" aria-label={`Remover dano ${index + 1}`} onClick={() => setWeapon({ damageParts: weapon.damageParts.filter((_, position) => position !== index) })}><Trash size={18} aria-hidden="true" /></Button> : null}
              </div>
            ))}
            {weapon.damageParts.length < ITEM_LIMITS.maxDamageParts ? <Button type="button" variant="secondary" size="sm" onClick={() => setWeapon({ damageParts: [...weapon.damageParts, { expression: { quantity: 1, faces: 6 }, damageType: "fire" }] })}><Plus size={16} aria-hidden="true" /> Outro tipo de dano</Button> : null}
          </div>
          <div className={styles.row}>
            <NumberField id={id("weapon-reach")} label="Alcance corpo a corpo (m)" decimals min={0} max={10} step={0.5} value={weapon.reachCm / 100} onValue={(meters) => setWeapon({ reachCm: Math.round(meters * 100) as WeaponDefinition["reachCm"] })} />
          </div>
          <div className={styles.row}>
            <Check checked={weapon.rangeCm !== undefined} onChange={(ranged) => { if (ranged) setWeapon({ rangeCm: { normal: 900 as never, long: 3600 as never } }); else { const { rangeCm: _range, ...kept } = weapon; set({ weapon: kept as WeaponDefinition }); } }}>Ataca à distância</Check>
            {weapon.rangeCm ? (
              <>
                <NumberField id={id("weapon-range")} label="Alcance normal (m)" decimals min={1.5} max={1000} step={1.5} value={weapon.rangeCm.normal / 100} onValue={(meters) => setWeapon({ rangeCm: { normal: Math.round(meters * 100) as never, long: Math.max(Math.round(meters * 100), weapon.rangeCm!.long) as never } })} />
                <NumberField id={id("weapon-range-long")} label="Alcance máximo (m)" decimals min={1.5} max={1000} step={1.5} value={weapon.rangeCm.long / 100} onValue={(meters) => setWeapon({ rangeCm: { normal: Math.min(Math.round(meters * 100), weapon.rangeCm!.normal) as never, long: Math.round(meters * 100) as never } })} />
              </>
            ) : null}
          </div>
          <div className={styles.stack}>
            <span className={styles.label}>Propriedades</span>
            <div className={styles.checks}>
              {EQUIPMENT_PROPERTIES.map((property: EquipmentProperty) => (
                <Check key={property} checked={value.properties.includes(property)} onChange={(on) => set({ properties: on ? [...value.properties, property] : value.properties.filter((current) => current !== property) })}>{PROPERTY_LABELS[property]}</Check>
              ))}
            </div>
          </div>
        </fieldset>
      ) : null}

      {value.tool ? (
        <fieldset className={styles.group} disabled={disabled}>
          <legend>Ferramenta</legend>
          <div className={styles.row}>
            <Select id={id("tool-category")} label="Tipo" value={value.tool.toolCategory} onChange={(event) => setTool({ toolCategory: event.currentTarget.value as ToolDefinition["toolCategory"] })}>
              {(Object.keys(TOOL_CATEGORY_LABELS) as (keyof typeof TOOL_CATEGORY_LABELS)[]).map((category) => <option key={category} value={category}>{TOOL_CATEGORY_LABELS[category]}</option>)}
            </Select>
            <Select id={id("tool-ability")} label="Atributo associado" value={value.tool.associatedAbility ?? ""} onChange={(event) => { const ability = event.currentTarget.value as Ability | ""; if (ability) setTool({ associatedAbility: ability }); else { const { associatedAbility: _ability, ...kept } = value.tool!; set({ tool: kept }); } }}>
              <option value="">Nenhum</option>
              {ABILITY_ORDER.map((ability) => <option key={ability} value={ability}>{ABILITY_LABELS[ability]}</option>)}
            </Select>
          </div>
        </fieldset>
      ) : null}

      {value.consumable ? (
        <fieldset className={styles.group} disabled={disabled}>
          <legend>Consumível</legend>
          <div className={styles.field}>
            <label htmlFor={id("effect")} className={styles.label}>Efeito ao usar</label>
            <textarea id={id("effect")} className={styles.textarea} rows={2} maxLength={ITEM_LIMITS.effectDescription} value={value.consumable.effectDescription} placeholder="Ex.: recupera 2d4+2 pontos de vida." onChange={(event) => setConsumable({ effectDescription: event.currentTarget.value })} />
          </div>
          <div className={styles.row}>
            <Check checked={value.consumable.consumeOnUse} onChange={(consumeOnUse) => setConsumable({ consumeOnUse })}>Some ao usar</Check>
            <Check checked={value.consumable.charges !== undefined} onChange={(withCharges) => { if (withCharges) setConsumable({ charges: 3 }); else { const { charges: _charges, ...kept } = value.consumable!; set({ consumable: kept }); } }}>Tem cargas</Check>
            {value.consumable.charges !== undefined ? <NumberField id={id("charges")} label="Cargas" min={1} max={100} value={value.consumable.charges} onValue={(charges) => setConsumable({ charges })} /> : null}
          </div>
        </fieldset>
      ) : null}

      <fieldset className={styles.group} disabled={disabled}>
        <legend>Bônus enquanto equipado</legend>
        <p className={styles.hint}>Valem só com o item equipado. Itens que dão bônus ganham o botão de equipar no inventário.</p>
        {value.bonuses.map((bonus, index) => (
          <div className={styles.bonusRow} key={index}>
            <Select id={id(`bonus-kind-${index}`)} label="Efeito" value={bonus.kind} onChange={(event) => setBonus(index, defaultBonus(event.currentTarget.value as ItemBonusKind))}>
              {ITEM_BONUS_KINDS.map((kind) => <option key={kind} value={kind}>{BONUS_KIND_LABELS[kind]}</option>)}
            </Select>
            {"ability" in bonus ? (
              <Select id={id(`bonus-ability-${index}`)} label="Atributo" value={bonus.ability} onChange={(event) => setBonus(index, { ...bonus, ability: event.currentTarget.value as Ability } as ItemBonus)}>
                {ABILITY_ORDER.map((ability) => <option key={ability} value={ability}>{ABILITY_LABELS[ability]}</option>)}
              </Select>
            ) : null}
            {"skill" in bonus ? (
              <Select id={id(`bonus-skill-${index}`)} label="Perícia" value={bonus.skill} onChange={(event) => setBonus(index, { ...bonus, skill: event.currentTarget.value as Skill } as ItemBonus)}>
                {SKILLS.map((skill) => <option key={skill} value={skill}>{SKILL_LABELS[skill]}</option>)}
              </Select>
            ) : null}
            {"damageType" in bonus ? (
              <Select id={id(`bonus-damage-${index}`)} label="Tipo de dano" value={bonus.damageType} onChange={(event) => setBonus(index, { ...bonus, damageType: event.currentTarget.value as DamageType })}>
                {DAMAGE_TYPES.map((type) => <option key={type} value={type}>{DAMAGE_TYPE_LABELS[type]}</option>)}
              </Select>
            ) : null}
            {"amount" in bonus ? <NumberField id={id(`bonus-amount-${index}`)} label={bonus.kind === "hit-points-max" ? "PV extras" : "Valor"} min={bonus.kind === "hit-points-max" ? ITEM_BONUS_LIMITS.hitPoints.min : ITEM_BONUS_LIMITS.amount.min} max={bonus.kind === "hit-points-max" ? ITEM_BONUS_LIMITS.hitPoints.max : ITEM_BONUS_LIMITS.amount.max} value={bonus.amount} onValue={(amount) => setBonus(index, { ...bonus, amount })} /> : null}
            {"meters" in bonus ? <NumberField id={id(`bonus-meters-${index}`)} label="Metros" hint="1,5 m = 5 pés" decimals min={ITEM_BONUS_LIMITS.speedMeters.min} max={ITEM_BONUS_LIMITS.speedMeters.max} step={0.01} value={bonus.meters} onValue={(meters) => setBonus(index, { ...bonus, meters })} /> : null}
            <Button type="button" variant="ghost" size="sm" aria-label={`Remover bônus ${index + 1}`} onClick={() => set({ bonuses: value.bonuses.filter((_, position) => position !== index) })}><Trash size={18} aria-hidden="true" /></Button>
          </div>
        ))}
        {value.bonuses.length < ITEM_LIMITS.maxBonuses ? <Button type="button" variant="secondary" size="sm" onClick={() => set({ bonuses: [...value.bonuses, defaultBonus("armor-class")] })}><Plus size={16} aria-hidden="true" /> Adicionar bônus</Button> : null}
      </fieldset>
    </div>
  );
}
