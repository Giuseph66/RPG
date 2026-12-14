import { useState } from "react";
import type { ReactNode } from "react";

import type { Character, ResourceState } from "@domain/contracts/character";
import type { ResourceCapacityDerived } from "@domain/contracts/derived";

import styles from "./class-resource-controls.module.css";
import type { CharacterSheetService } from "./types";

/** Capacidade 999 no pack = usos ilimitados (Fúria no 20º nível). */
const UNLIMITED = 999;

interface ManagedResource {
  readonly label: string;
  /** Quantidades de gasto oferecidas (sempre explícitas; nada é gasto automaticamente). */
  readonly spend: readonly number[];
  readonly restore: readonly number[];
  readonly hint?: string;
}

/**
 * Allowlist explícita. Fora dela: Pontos de Feitiçaria (SorceryPanel), Forma Selvagem (fluxo próprio com
 * transformação/PV) e qualquer recurso automático ou de magia concedida (ex.: usos de magia racial).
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
  "wizard.arcane-recovery": { label: "Recuperação Arcana", spend: [1], restore: [1] },
  "rogue.stroke-of-luck": { label: "Golpe de Sorte", spend: [1], restore: [1] },
};

const MONK_TRADITION_REMINDERS: Readonly<Record<string, string>> = {
  "way-of-the-open-hand": "Mão Aberta: cada golpe da Rajada de Golpes pode derrubar (Destreza), empurrar 4,5 m (Força) ou impedir reações até o fim do seu próximo turno; sem custo extra de Chi.",
  "way-of-shadow": "Sombras: Artes Sombrias gasta 2 de chi por magia (escuridão, visão no escuro, passos sem pegadas, silêncio), sem componentes materiais; você também ganha o truque ilusão menor.",
  "way-of-the-four-elements": "Quatro Elementos: disciplinas elementais gastam Chi; o custo e o limite por uso seguem a descrição de cada disciplina.",
};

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

/** Lista de recursos com controle assistido (mestre/jogador decide quando gastar) para recursos de classe permitidos. */
export function ClassResourceControls({ character, capacities, canEdit, service, renderLabel }: ClassResourceControlsProps) {
  const [message, setMessage] = useState<string>();

  const adjust = (resource: ResourceState, total: number, delta: number) => {
    if (!service) { setMessage("Ficha sem serviço de gravação."); return; }
    let outcome = "Nada foi alterado.";
    const result = service.update((current) => {
      const latest = current.resources.find((entry) => entry.id === resource.id);
      if (!latest) { outcome = "Recurso não encontrado na ficha."; return current; }
      // Evita gasto em duplicidade: o valor mostrado precisa ser o da ficha gravada.
      if (latest.spent !== resource.spent) { outcome = "A ficha mudou; confira o valor e tente de novo."; return current; }
      const next = latest.spent + delta;
      if (next < 0 || next > total) { outcome = delta > 0 ? "Sem usos restantes." : "Nada gasto para restituir."; return current; }
      outcome = delta > 0 ? `Gasto ${delta}.` : `Restituído ${-delta}.`;
      return { ...current, resources: current.resources.map((entry) => (entry.id === latest.id ? { ...entry, spent: next } : entry)) };
    }, true);
    setMessage(result.ok ? outcome : result.error.message);
  };

  const monk = character.classes.find((entry) => String(entry.classId) === "monk" && entry.level >= 3);
  const tradition = monk?.subclassId ? MONK_TRADITION_REMINDERS[String(monk.subclassId)] : undefined;

  return (
    <div className={styles.list}>
      {character.resources.map((resource) => {
        const capacity = capacities?.find((item) => item.definitionRef.entityId === resource.definitionRef.entityId);
        const total = capacity?.capacity.value;
        const managed = MANAGED_CLASS_RESOURCES[resourceKey(resource)];
        const unlimited = total !== undefined && total >= UNLIMITED;
        const remaining = total === undefined ? undefined : Math.max(0, total - resource.spent);
        const showControls = Boolean(managed && canEdit && total !== undefined && !unlimited);
        return (
          <div className={styles.row} key={resource.id}>
            <div className={styles.head}>
              <div className={styles.label}>{renderLabel(resource, capacity)}</div>
              <span className={styles.value}>{total === undefined ? "—" : unlimited ? "Ilimitado" : `${remaining} / ${total}`}</span>
            </div>
            {showControls && managed && total !== undefined ? (
              <div className={styles.controls} role="group" aria-label={`Ajustar ${managed.label}`}>
                {managed.spend.map((amount) => (
                  <button type="button" key={`s${amount}`} className={styles.button} disabled={resource.spent + amount > total} aria-label={`Gastar ${amount} de ${managed.label}`} onClick={() => adjust(resource, total, amount)}>Gastar {amount}</button>
                ))}
                {managed.restore.map((amount) => (
                  <button type="button" key={`r${amount}`} className={styles.button} disabled={resource.spent < amount} aria-label={`Restituir ${amount} de ${managed.label}`} onClick={() => adjust(resource, total, -amount)}>Restituir {amount}</button>
                ))}
              </div>
            ) : null}
            {managed?.hint && showControls ? <p className={styles.hint}>{managed.hint}</p> : null}
            {resourceKey(resource) === "monk.ki" && tradition ? (
              <details className={styles.reminder}><summary>Lembrete da tradição</summary><p>{tradition}</p></details>
            ) : null}
          </div>
        );
      })}
      <p className={styles.status} role="status" aria-live="polite">{message}</p>
    </div>
  );
}
