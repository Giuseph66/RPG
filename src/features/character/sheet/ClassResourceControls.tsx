import { useState } from "react";
import type { ReactNode } from "react";

import type { Character, ResourceState } from "@domain/contracts/character";
import type { ResourceCapacityDerived } from "@domain/contracts/derived";

import styles from "./class-resource-controls.module.css";
import type { CharacterSheetService } from "./types";
import { adjustClassResource } from "@domain/character/evolution/class-resource";
import { useRuleHint } from "@features/compendium";
import { GiSparkles } from "react-icons/gi";
import { SpellIcon } from "./SpellIcon";
import sheetStyles from "./character-sheet.module.css";

/** Capacidade 999 no pack = usos ilimitados (Fúria no 20º nível). */
const UNLIMITED = 999;

interface ManagedResource {
  readonly label: string;
  /** Quantidades de gasto oferecidas (sempre explícitas; nada é gasto automaticamente). */
  readonly spend: readonly number[];
  readonly restore: readonly number[];
  readonly hint?: string;
  /** Rótulos opcionais dos botões (padrão: "Gastar N" / "Restituir N"). */
  readonly spendLabel?: string;
  readonly restoreLabel?: string;
}

const DEDICATED_RESOURCE_IDS = new Set([
  "sorcerer.sorcery-points",
  "wizard.arcane-recovery",
]);

const RECOVERY_BY_RESOURCE: Readonly<Record<string, string>> = {
  "monk.ki": "Descanso curto ou longo",
  "barbarian.rage": "Descanso longo",
  "cleric.channel-divinity": "Descanso curto ou longo",
  "druid.wild-shape": "Descanso curto ou longo",
  "fighter.second-wind": "Descanso curto ou longo",
  "fighter.action-surge": "Descanso curto ou longo",
  "fighter.indomitable": "Descanso longo",
  "bard.bardic-inspiration": "Descanso curto ou longo",
  "paladin.lay-on-hands": "Descanso longo",
  "paladin.divine-sense": "Descanso longo",
  "battle-master.superiority-dice": "Descanso curto ou longo",
  "paladin.channel-divinity": "Descanso curto ou longo",
  "rogue.stroke-of-luck": "Descanso curto ou longo",
  "bladesinging.bladesong-use": "Descanso curto ou longo",
  "order-of-scribes.awakened-spellbook-ritual-use": "Descanso longo",
};

const GROUP_BY_RESOURCE: Readonly<Record<string, string>> = {
  "monk.ki": "Combate",
  "barbarian.rage": "Combate",
  "fighter.second-wind": "Combate",
  "fighter.action-surge": "Combate",
  "fighter.indomitable": "Combate",
  "battle-master.superiority-dice": "Combate",
  "rogue.stroke-of-luck": "Combate",
  "bard.bardic-inspiration": "Apoio",
  "cleric.channel-divinity": "Apoio",
  "paladin.channel-divinity": "Apoio",
  "paladin.lay-on-hands": "Apoio",
  "paladin.divine-sense": "Apoio",
};

/**
 * Allowlist explícita. Fora dela: Pontos de Feitiçaria (SorceryPanel), Recuperação Arcana (ArcaneRecoveryControl, com orçamento e descanso curto confirmado) e qualquer
 * recurso automático ou de magia concedida (ex.: usos de magia racial).
 */
export const MANAGED_CLASS_RESOURCES: Readonly<Record<string, ManagedResource>> = {
  "monk.ki": { label: "Chi", spend: [1, 2], restore: [1], hint: "Rajada de Golpes, Defesa Paciente e Passo do Vento custam 1 Chi cada." },
  "barbarian.rage": { label: "Fúria", spend: [1], restore: [1], hint: "Gaste 1 uso ao entrar em fúria." },
  "cleric.channel-divinity": { label: "Canalizar Divindade", spend: [1], restore: [1] },
  "fighter.second-wind": { label: "Segundo Fôlego", spend: [1], restore: [1] },
  "fighter.action-surge": { label: "Surto de Ação", spend: [1], restore: [1] },
  "fighter.indomitable": { label: "Indomável", spend: [1], restore: [1] },
  "bard.bardic-inspiration": { label: "Inspiração de Bardo", spend: [1], restore: [1] },
  "paladin.lay-on-hands": { label: "Cura pelas Mãos", spend: [1, 5], restore: [1, 5], hint: "Reserva de pontos de cura; gaste a quantidade que curar." },
  "paladin.divine-sense": { label: "Sentido Divino", spend: [1], restore: [1] },
  "battle-master.superiority-dice": { label: "Dados de Superioridade", spend: [1], restore: [1], hint: "Gaste 1 dado ao usar uma manobra (4d8 no 3º nível)." },
  "paladin.channel-divinity": { label: "Canalizar Divindade (Juramento)", spend: [1], restore: [1], hint: "Uso compartilhado por todas as opções do seu juramento." },
  "rogue.stroke-of-luck": { label: "Golpe de Sorte", spend: [1], restore: [1] },
  "druid.wild-shape": { label: "Forma Selvagem", spend: [1], restore: [1], spendLabel: "Registrar uso", restoreLabel: "Recuperar uso", hint: "O botão de transformação do painel Forma Selvagem já registra o uso automaticamente. Use \"Registrar uso\" apenas para transformações feitas fora da ficha." },
  "bladesinging.bladesong-use": { label: "Canção da Lâmina", spend: [1], restore: [1], hint: "Gaste 1 uso ao iniciar a Canção; os benefícios são aplicados à mão." },
  "order-of-scribes.awakened-spellbook-ritual-use": { label: "Livro Desperto (ritual)", spend: [1], restore: [1], hint: "Gaste 1 uso ao conjurar um ritual de mago sem os 10 minutos extras." },
};

const MONK_TRADITION_REMINDERS: Readonly<Record<string, string>> = {
  "way-of-the-open-hand": "Mão Aberta: cada golpe da Rajada de Golpes pode derrubar (Destreza), empurrar 4,5 m (Força) ou impedir reações até o fim do seu próximo turno; sem custo extra de Chi.",
  "way-of-shadow": "Sombras: Artes Sombrias gasta 2 de chi por magia (escuridão, visão no escuro, passos sem pegadas, silêncio), sem componentes materiais; você também ganha o truque ilusão menor.",
  "way-of-the-four-elements": "Quatro Elementos: disciplinas elementais gastam Chi; o custo e o limite por uso seguem a descrição de cada disciplina.",
};

const SHADOW_SPELLS = [
  ["Escuridão", "escuridao", "evocation"],
  ["Visão No Escuro", "visao-no-escuro", "transmutation"],
  ["Passos sem Pegadas", "passos-sem-pegadas", "abjuration"],
  ["Silêncio", "silencio", "illusion"],
] as const;

export interface ClassResourceControlsProps {
  readonly character: Character;
  readonly capacities: readonly ResourceCapacityDerived[] | undefined;
  readonly canEdit: boolean;
  /** Mesmo serviço da ficha: o ajuste roda sobre a ficha gravada mais recente. */
  readonly service: Pick<CharacterSheetService, "update"> | undefined;
  /** Nome + procedência da linha, como na lista original. */
  readonly renderLabel: (resource: ResourceState, capacity: ResourceCapacityDerived | undefined) => ReactNode;
}

const resourceKey = (resource: ResourceState) => String(resource.definitionRef.entityId);
const recoveryFor = (key: string, character: Character): string | undefined => {
  if (key === "bard.bardic-inspiration") return (character.classes.find((entry) => String(entry.classId) === "bard")?.level ?? 0) >= 5 ? "Descanso curto ou longo" : "Descanso longo";
  return RECOVERY_BY_RESOURCE[key];
};

/** Lista de recursos com controle assistido (mestre/jogador decide quando gastar) para recursos de classe permitidos. */
export function ClassResourceControls({ character, capacities, canEdit, service, renderLabel }: ClassResourceControlsProps) {
  const [message, setMessage] = useState<string>();
  const rule = useRuleHint();

  const adjust = (resource: ResourceState, total: number, delta: number) => {
    if (!service) { setMessage("Ficha sem serviço de gravação."); return; }
    let outcome = "Nada foi alterado.";
    const result = service.update((current) => {
      const adjusted = adjustClassResource(current, { resourceId: String(resource.id), expectedSpent: resource.spent, delta, capacity: total });
      if (!adjusted.ok) { outcome = adjusted.error.code === "conflict" ? "A ficha mudou; confira o valor e tente de novo." : adjusted.error.message; return current; }
      outcome = delta > 0 ? `Gasto ${delta}.` : `Restituído ${-delta}.`;
      return adjusted.value;
    }, true);
    setMessage(result.ok ? outcome : result.error.message);
  };

  const monk = character.classes.find((entry) => String(entry.classId) === "monk" && entry.level >= 3);
  const tradition = monk?.subclassId ? MONK_TRADITION_REMINDERS[String(monk.subclassId)] : undefined;

  const bladesinger = character.classes.some((entry) => String(entry.classId) === "wizard" && String(entry.subclassId ?? "") === "bladesinging" && entry.level >= 2);

  // Resumo conta todo recurso uma vez; a lista omite os que têm painel próprio.
  const resources = character.resources;
  const listed = resources.filter((resource) => !DEDICATED_RESOURCE_IDS.has(resourceKey(resource)));
  const available = resources.filter((resource) => {
    const capacity = capacities?.find((item) => item.definitionRef.entityId === resource.definitionRef.entityId)?.capacity.value;
    return capacity !== undefined && (capacity >= UNLIMITED || resource.spent < capacity);
  }).length;
  const tracked = resources.filter((resource) => {
    const capacity = capacities?.find((item) => item.definitionRef.entityId === resource.definitionRef.entityId)?.capacity.value;
    return capacity !== undefined && capacity < UNLIMITED;
  });
  const groups = listed.reduce((result, resource) => {
    const key = GROUP_BY_RESOURCE[resourceKey(resource)] ?? "Outros recursos";
    const group = result.get(key) ?? [];
    group.push(resource);
    result.set(key, group);
    return result;
  }, new Map<string, ResourceState[]>());

  return (
    <div>
      <ul className={styles.summary} aria-label="Resumo dos recursos de classe">
        <li className={styles.summaryMetric}><span>Recursos</span><strong>{resources.length}</strong></li>
        <li className={styles.summaryMetric}><span>Disponíveis</span><strong>{available}</strong></li>
        <li className={styles.summaryMetric}><span>Esgotados</span><strong>{tracked.filter((resource) => {
          const capacity = capacities?.find((item) => item.definitionRef.entityId === resource.definitionRef.entityId)?.capacity.value;
          return capacity !== undefined && resource.spent >= capacity;
        }).length}</strong></li>
      </ul>
      {character.classes.some((entry) => String(entry.classId) === "cleric" && entry.level >= 10) && !character.resources.some((resource) => resourceKey(resource).startsWith("cleric.divine-intervention")) ? <div className={styles.context}><p><strong>Intervenção Divina:</strong> no 10º nível, role d100 ≤ nível de clérigo; em caso de sucesso, não pode ser usada por 7 dias. Em caso de falha, retorna após descanso longo. No 20º nível, o sucesso é automático.</p></div> : null}
      <div className={styles.groups}>
      {[...groups.entries()].map(([groupName, groupResources]) => <section className={styles.group} key={groupName}>
        <h3 className={styles.groupTitle}>{groupName}</h3>
        <div className={styles.list}>
      {groupResources.map((resource) => {
        const capacity = capacities?.find((item) => item.definitionRef.entityId === resource.definitionRef.entityId);
        const total = capacity?.capacity.value;
        const managed = MANAGED_CLASS_RESOURCES[resourceKey(resource)];
        const unlimited = total !== undefined && total >= UNLIMITED;
        const remaining = total === undefined ? 0 : Math.max(0, total - resource.spent);
        const showControls = Boolean(managed && canEdit && total !== undefined && !unlimited);
        const depleted = total !== undefined && !unlimited && remaining === 0;
        const recovery = recoveryFor(resourceKey(resource), character);
        return (
          <div className={[styles.row, depleted ? styles.depleted : ""].join(" ")} key={resource.id}>
            <div className={styles.head}>
              <div className={styles.label}>{renderLabel(resource, capacity)}</div>
              <span className={styles.value}>{total === undefined ? "—" : unlimited ? "Ilimitado" : `${remaining} / ${total}`}</span>
            </div>
            {total !== undefined && total > 0 && !unlimited ? <div className={styles.meter} role="progressbar" aria-label={`${remaining} de ${total} usos disponíveis`} aria-valuemin={0} aria-valuemax={total} aria-valuenow={remaining}><span className={styles.meterFill} style={{ width: `${Math.min(100, (remaining / total) * 100)}%` }} /></div> : null}
            {depleted || recovery ? <div className={styles.states}>
              {depleted ? <span className={[styles.state, styles.depleted].join(" ")}>Esgotado</span> : null}
              {recovery ? <span className={[styles.state, styles.recovery].join(" ")}>{recovery}</span> : null}
            </div> : null}
            {showControls && managed && total !== undefined ? (
              <div className={styles.controls} role="group" aria-label={`Ajustar ${managed.label}`}>
                {managed.spend.map((amount) => (
                  <button type="button" key={`s${amount}`} className={styles.button} disabled={resource.spent + amount > total} aria-label={managed.spendLabel ? `${managed.spendLabel}: ${managed.label}` : `Gastar ${amount} de ${managed.label}`} onClick={() => adjust(resource, total, amount)}>{managed.spendLabel ?? `Gastar ${amount}`}</button>
                ))}
                {managed.restore.map((amount) => (
                  <button type="button" key={`r${amount}`} className={styles.button} disabled={resource.spent < amount} aria-label={managed.restoreLabel ? `${managed.restoreLabel}: ${managed.label}` : `Restituir ${amount} de ${managed.label}`} onClick={() => adjust(resource, total, -amount)}>{managed.restoreLabel ?? `Restituir ${amount}`}</button>
                ))}
              </div>
            ) : null}
            {managed?.hint && showControls ? <p className={styles.hint}>{managed.hint}</p> : null}
            {managed?.hint && !showControls ? <div className={styles.context}><p>{managed.hint}</p></div> : null}
            {resourceKey(resource) === "bladesinging.bladesong-use" && bladesinger ? (
              <details className={styles.reminder}><summary>Lembrete de treinamento</summary><p>Treinamento na Guerra e na Música: a proficiência com um tipo de arma corpo a corpo de uma mão é escolhida e registrada à mão na ficha; confira se ela foi anotada.</p></details>
            ) : null}
            {resourceKey(resource) === "monk.ki" && tradition ? (
              String(monk?.subclassId) === "way-of-shadow" ? (
                <details className={[styles.reminder, styles.shadowReminder].join(" ")}>
                  <summary><span>Artes Sombrias</span><small>nível 3</small></summary>
                  <div className={styles.shadowContent}>
                    <p className={styles.shadowLead}>Use seu Chi para simular magias. Escolha uma delas quando usar a habilidade.</p>
                    <div className={styles.shadowMeta} aria-label="Regras de Artes Sombrias">
                      <span>2 Chi</span><span>1 ação</span><span>sem componentes materiais</span>
                    </div>
                    <div className={styles.shadowSpellSection}>
                      <strong className={styles.shadowSectionTitle}>Magias simuladas</strong>
                      <p className={styles.shadowHint}>Toque e segure uma magia para abrir os detalhes.</p>
                      <div className={styles.shadowSpellGrid}>
                        {SHADOW_SPELLS.map(([title, entityId, school]) => (
                          <button {...rule({ category: "spell", title, entityId })} type="button" className={[sheetStyles.spellRow, styles.shadowSpellCard].join(" ")} key={entityId} aria-label={`Ver detalhes de ${title}`}>
                            <span className={[sheetStyles.spellIcon, sheetStyles[`school_${school}`] ?? ""].join(" ")} aria-hidden="true"><SpellIcon spellId={entityId} fallback={<GiSparkles />} /></span>
                            <span className={sheetStyles.spellRowInfo}>
                              <span className={sheetStyles.spellRowName}>{title}</span>
                              <span className={sheetStyles.spellRowMeta}>2 Chi · 1 ação</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className={styles.shadowCantrip}><strong>Truque concedido</strong><button {...rule({ category: "spell", title: "Ilusão Menor", entityId: "ilusao-menor" })} type="button" className={[sheetStyles.spellRow, styles.shadowCantripCard].join(" ")} aria-label="Ver detalhes de Ilusão Menor"><span className={[sheetStyles.spellIcon, sheetStyles.school_illusion].join(" ")} aria-hidden="true"><SpellIcon spellId="ilusao-menor" fallback={<GiSparkles />} /></span><span className={sheetStyles.spellRowInfo}><span className={sheetStyles.spellRowName}>Ilusão Menor</span><span className={sheetStyles.spellRowMeta}>Truque · concedido pela tradição</span></span></button></div>
                  </div>
                </details>
              ) : (
                <details className={styles.reminder}><summary>Lembrete da tradição</summary><p>{tradition}</p></details>
              )
            ) : null}
          </div>
        );
      })}
        </div>
      </section>)}
      </div>
      <p className={styles.status} role="status" aria-live="polite">{message}</p>
    </div>
  );
}
