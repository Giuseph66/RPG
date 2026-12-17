import type { ReactNode } from "react";

import type { ItemDraft } from "@domain/campaign/items";

import {
  ABILITY_LABELS,
  ARMOR_CATEGORY_LABELS,
  CATEGORY_LABELS,
  DAMAGE_TYPE_LABELS,
  PROPERTY_LABELS,
  TOOL_CATEGORY_LABELS,
  describeBonus,
  formatCopper,
  formatKilograms,
} from "./labels";
import styles from "./campaign-items.module.css";

function meters(cm: number): string {
  return `${(cm / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} m`;
}

function Row({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return <div className={styles.detailRow}><dt>{label}</dt><dd>{children}</dd></div>;
}

/** Leitura completa de um item, sem campos editáveis: usada no detalhe do quadro do mestre. */
export function ItemDraftDetails({ draft }: { readonly draft: ItemDraft }) {
  const { armor, weapon, tool, consumable } = draft;
  const abilityPolicy = weapon?.abilityPolicy;
  return (
    <div className={styles.details}>
      <dl className={styles.detailGrid}>
        <Row label="Categoria">{CATEGORY_LABELS[draft.category]}</Row>
        <Row label="Peso">{draft.weightGrams > 0 ? formatKilograms(draft.weightGrams) : "—"}</Row>
        <Row label="Preço">{draft.valueCp > 0 ? formatCopper(draft.valueCp) : "—"}</Row>
        <Row label="Empilha">{draft.stackable ? "Sim" : "Não"}</Row>
      </dl>
      {draft.description ? <p className={styles.detailText}>{draft.description}</p> : null}

      {armor ? (
        <section className={styles.detailSection} aria-label="Armadura">
          <h4>Armadura</h4>
          <dl className={styles.detailGrid}>
            <Row label="Tipo">{ARMOR_CATEGORY_LABELS[armor.armorCategory]}</Row>
            <Row label={armor.armorCategory === "shield" ? "Bônus de CA" : "CA base"}>{armor.armorCategory === "shield" ? `+${armor.baseArmorClass}` : armor.baseArmorClass}</Row>
            {armor.armorCategory !== "shield" ? <Row label="Bônus de Destreza">{armor.dexModifierCap === undefined ? "Sem limite" : `até +${armor.dexModifierCap}`}</Row> : null}
            {armor.strengthRequirement !== undefined ? <Row label="Força mínima">{armor.strengthRequirement}</Row> : null}
            <Row label="Furtividade">{armor.stealthDisadvantage ? "Desvantagem" : "Sem penalidade"}</Row>
          </dl>
        </section>
      ) : null}

      {weapon ? (
        <section className={styles.detailSection} aria-label="Arma">
          <h4>Arma</h4>
          <dl className={styles.detailGrid}>
            <Row label="Proficiência">{weapon.proficiencyCategory === "martial" ? "Marcial" : "Simples"}</Row>
            <Row label="Dano">{weapon.damageParts.map((part) => `${part.expression.quantity}d${part.expression.faces} ${DAMAGE_TYPE_LABELS[part.damageType].toLowerCase()}`).join(" + ")}</Row>
            <Row label="Atributo">{abilityPolicy?.kind === "fixed" ? ABILITY_LABELS[abilityPolicy.ability] : abilityPolicy?.kind === "finesse" ? "Força ou Destreza (o maior)" : "Atributo de conjuração"}</Row>
            <Row label="Alcance corpo a corpo">{meters(weapon.reachCm)}</Row>
            {weapon.rangeCm ? <Row label="Alcance à distância">{`${meters(weapon.rangeCm.normal)} / ${meters(weapon.rangeCm.long)}`}</Row> : null}
            {weapon.properties.length ? <Row label="Propriedades">{weapon.properties.map((property) => PROPERTY_LABELS[property]).join(", ")}</Row> : null}
          </dl>
        </section>
      ) : null}

      {tool ? (
        <section className={styles.detailSection} aria-label="Ferramenta">
          <h4>Ferramenta</h4>
          <dl className={styles.detailGrid}>
            <Row label="Tipo">{TOOL_CATEGORY_LABELS[tool.toolCategory]}</Row>
            {tool.associatedAbility ? <Row label="Atributo associado">{ABILITY_LABELS[tool.associatedAbility]}</Row> : null}
          </dl>
        </section>
      ) : null}

      {consumable ? (
        <section className={styles.detailSection} aria-label="Consumível">
          <h4>Consumível</h4>
          <dl className={styles.detailGrid}>
            <Row label="Efeito">{consumable.effectDescription}</Row>
            <Row label="Ao usar">{consumable.consumeOnUse ? "Some" : "Permanece"}</Row>
            {consumable.charges !== undefined ? <Row label="Cargas">{consumable.charges}</Row> : null}
          </dl>
        </section>
      ) : null}

      <section className={styles.detailSection} aria-label="Bônus enquanto equipado">
        <h4>Bônus enquanto equipado</h4>
        {draft.bonuses.length === 0 ? <p className={styles.empty}>Nenhum bônus.</p> : <ul className={styles.bonusList}>{draft.bonuses.map((bonus, index) => <li key={index}>{describeBonus(bonus)}</li>)}</ul>}
      </section>
    </div>
  );
}
