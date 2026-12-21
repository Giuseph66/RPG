import { type AccountId, type IsoTimestamp, type Uuid } from "@domain/contracts/ids";
import { type Revision } from "@domain/contracts/versioning";

export const SESSION_SCHEMA_VERSION = 1;
export type SessionStatus = "planned" | "active" | "ended";

/** Presença explícita: uma conta pode controlar mais de um personagem. */
export interface SessionAttendance {
  readonly characterId: Uuid;
  readonly playerId: AccountId;
  readonly present: boolean;
}

export interface EncounterCombatant {
  readonly entityType: "character" | "npc";
  readonly entityId: Uuid;
  readonly initiative: number;
  /** Já está na luta, mas ainda não disse a iniciativa (`initiative` fica 0 e não conta). */
  readonly waiting?: true;
}

/** Controle de ordem da mesa, sem criar regra de combate ou atributos. */
export interface EncounterState {
  readonly round: number;
  readonly activeCombatantKey?: string;
  /** Maior iniciativa age primeiro; entre empatados vale a ordem desta lista. */
  readonly combatants: readonly EncounterCombatant[];
  readonly startedAt?: IsoTimestamp;
  /** Posição do combate na sessão (1, 2, 3…): dá o nome padrão "Combate N" e não muda quando um antigo é reaberto. */
  readonly number?: number;
  /** Nome dado pelo mestre; ausente = nome padrão. Os jogadores leem. */
  readonly name?: string;
  /** Liberado para os jogadores verem. Ausente ou falso = só o mestre vê (combate em preparo). */
  readonly visible?: boolean;
}

/**
 * Combate que já acabou, guardado na sessão. Não leva nomes: o documento da sessão é lido pelos jogadores, e o nome
 * de uma criatura pode ser segredo do mestre.
 */
export interface SessionCombat {
  readonly id: Uuid;
  readonly number?: number;
  readonly name?: string;
  readonly visible?: boolean;
  readonly round: number;
  readonly combatants: readonly EncounterCombatant[];
  readonly startedAt?: IsoTimestamp;
  readonly endedAt: IsoTimestamp;
}

/** Nome de um combate: o que o mestre escreveu, ou "Combate N". `fallbackNumber` vale para combates antigos sem número. */
export function combatTitle(combat: { readonly number?: number; readonly name?: string }, fallbackNumber: number): string {
  return combat.name?.trim() || `Combate ${combat.number ?? fallbackNumber}`;
}

/** Maior número de combate já usado nesta sessão, mais um. Combates antigos, sem número, contam pela posição. */
export function nextCombatNumber(combats: readonly { readonly number?: number }[] = []): number {
  return Math.max(0, ...combats.map((combat, index) => combat.number ?? index + 1)) + 1;
}

/** Nome de uma sessão que ninguém batizou. */
export function defaultSessionTitle(number: number): string {
  return `Sessão ${number}`;
}

/** Registro serializável da sessão; permanece útil sem rede. */
export interface CampaignSession {
  readonly id: Uuid;
  readonly campaignId: Uuid;
  readonly schemaVersion: typeof SESSION_SCHEMA_VERSION;
  readonly revision: Revision;
  readonly number: number;
  readonly title: string;
  readonly notes: string;
  readonly summary: string;
  readonly status: SessionStatus;
  readonly attendance: readonly SessionAttendance[];
  /** Combate acontecendo agora; ausente fora de luta. */
  readonly encounter?: EncounterState;
  /** Combates encerrados, do primeiro ao último. */
  readonly combats?: readonly SessionCombat[];
  readonly startedAt?: IsoTimestamp;
  readonly endedAt?: IsoTimestamp;
  readonly createdAt: IsoTimestamp;
  readonly updatedAt: IsoTimestamp;
}
