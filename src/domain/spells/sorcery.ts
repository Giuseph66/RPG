import { type Character, type SpellSlotState } from "@domain/contracts/character";
import { asUuid, type Uuid } from "@domain/contracts/ids";

/** Id do recurso de Pontos de Feitiçaria no pack. */
export const SORCERY_POINTS_RESOURCE_ID = "sorcerer.sorcery-points";

/** LdJ, Fonte de Magia (TXT 8881–8894): custo em pontos para criar um espaço (círculos 1 a 5). */
export const SLOT_CREATION_COST: Readonly<Record<number, number>> = { 1: 2, 2: 3, 3: 5, 4: 6, 5: 7 };

/** Metamagia do LdJ: custo fixo ou igual ao círculo da magia (mínimo 1; truque custa 1). */
export interface MetamagicInfo {
  readonly id: string;
  readonly name: string;
  readonly cost: number | "spell-level";
}

export const METAMAGIC_CATALOG: readonly MetamagicInfo[] = [
  { id: "careful-spell", name: "Magia Cuidadosa", cost: 1 },
  { id: "distant-spell", name: "Magia Distante", cost: 1 },
  { id: "empowered-spell", name: "Magia Potencializada", cost: 1 },
  { id: "extended-spell", name: "Magia Estendida", cost: 1 },
  { id: "heightened-spell", name: "Magia Aumentada", cost: 3 },
  { id: "quickened-spell", name: "Magia Acelerada", cost: 2 },
  { id: "subtle-spell", name: "Magia Sutil", cost: 1 },
  { id: "twinned-spell", name: "Magia Duplicada", cost: "spell-level" },
];

/** Custo efetivo de uma metamagia. Custo variável exige o círculo da magia (0 = truque, custa 1). */
export function metamagicCost(info: MetamagicInfo, spellLevel?: number): number | undefined {
  if (info.cost !== "spell-level") return info.cost;
  if (spellLevel === undefined || !Number.isInteger(spellLevel) || spellLevel < 0 || spellLevel > 9) return undefined;
  return Math.max(1, spellLevel);
}

/** Metamagias já escolhidas na ficha (criação, evolução e histórico); nenhuma nova seleção é exigida. */
export function chosenMetamagic(character: Character): readonly MetamagicInfo[] {
  const ids = new Set<string>();
  const scan = (choices: readonly { readonly selectedIds: readonly { readonly entityId: unknown }[] }[]) => {
    for (const choice of choices) for (const selected of choice.selectedIds) {
      const id = String(selected.entityId);
      if (id.startsWith("metamagic.")) ids.add(id.slice("metamagic.".length));
    }
  };
  scan(character.choices);
  for (const entry of character.classes) scan(entry.choices);
  for (const entry of character.progressionHistory) scan(entry.choices);
  return METAMAGIC_CATALOG.filter((info) => ids.has(info.id));
}

export type SorceryResult =
  | { readonly ok: true; readonly character: Character; readonly message: string }
  | { readonly ok: false; readonly message: string };

const fail = (message: string): SorceryResult => ({ ok: false, message });

function find(character: Character, resourceStateId: string, capacity: number): { readonly index: number; readonly spent: number } | string {
  if (!Number.isInteger(capacity) || capacity < 0) return "Capacidade de Pontos de Feitiçaria não derivada; nada foi alterado.";
  const index = character.resources.findIndex((resource) => resource.id === resourceStateId);
  if (index < 0) return "Recurso de Pontos de Feitiçaria não encontrado na ficha.";
  const resource = character.resources[index];
  if (String(resource.definitionRef.entityId) !== SORCERY_POINTS_RESOURCE_ID) return "O recurso informado não é Pontos de Feitiçaria; nada foi alterado.";
  const spent = resource.spent;
  if (!Number.isInteger(spent) || spent < 0 || spent > capacity) return "Estado de gasto dos pontos é inválido; ajuste manualmente antes de converter.";
  return { index, spent };
}

function withSpent(character: Character, index: number, spent: number): Character {
  return { ...character, resources: character.resources.map((resource, i) => (i === index ? { ...resource, spent } : resource)) };
}

/** Gasto/recuperação assistida: `delta` > 0 gasta, < 0 recupera; limitado a 0..capacidade. */
export function adjustSorceryPoints(character: Character, input: { readonly resourceStateId: string; readonly capacity: number; readonly delta: number }): SorceryResult {
  if (!Number.isInteger(input.delta) || input.delta === 0) return fail("Quantidade inválida.");
  const found = find(character, input.resourceStateId, input.capacity);
  if (typeof found === "string") return fail(found);
  const remaining = input.capacity - found.spent;
  if (input.delta > 0 && input.delta > remaining) return fail(`Saldo insuficiente: restam ${remaining} de ${input.capacity}.`);
  if (input.delta < 0 && -input.delta > found.spent) return fail("Os pontos já estão no máximo.");
  const next = withSpent(character, found.index, found.spent + input.delta);
  return { ok: true, character: next, message: input.delta > 0 ? `${input.delta} ponto(s) de feitiçaria gasto(s).` : `${-input.delta} ponto(s) de feitiçaria recuperado(s).` };
}

/**
 * Gasto manual de pontos para uma metamagia já escolhida. Não é obrigatório em toda conjuração:
 * o jogador aciona só quando aplica a opção. Para custo variável informe `spellLevel`.
 */
export function spendMetamagic(character: Character, input: { readonly resourceStateId: string; readonly capacity: number; readonly optionId: string; readonly spellLevel?: number }): SorceryResult {
  const info = chosenMetamagic(character).find((entry) => entry.id === input.optionId);
  if (!info) return fail("Essa metamagia não foi escolhida por este personagem; nada foi alterado.");
  const cost = metamagicCost(info, input.spellLevel);
  if (cost === undefined) return fail(`${info.name} custa o círculo da magia; informe o círculo (0 a 9).`);
  const result = adjustSorceryPoints(character, { resourceStateId: input.resourceStateId, capacity: input.capacity, delta: cost });
  return result.ok ? { ...result, message: `${info.name}: ${cost} ponto(s) de feitiçaria gasto(s).` } : result;
}

function randomPoolId(): Uuid {
  return asUuid(globalThis.crypto.randomUUID());
}

/**
 * Pontos → espaço EXTRA temporário (`temporarySorcery: true`), com poolId próprio, vinculado apenas às
 * origens de Conjuração autorizadas (as que já usam espaços de conjuração de círculo ≤ ao criado).
 * Pacto fica separado: nunca é tocado nem vinculado. Pode ser criado com todos os espaços cheios.
 */
export function convertPointsToSlot(character: Character, input: { readonly resourceStateId: string; readonly capacity: number; readonly slotLevel: number; readonly newPoolId?: Uuid }): SorceryResult {
  const level = input.slotLevel;
  const cost = Number.isInteger(level) ? SLOT_CREATION_COST[level] : undefined;
  if (cost === undefined) return fail("Só é possível criar espaços de 1º a 5º círculo.");
  const found = find(character, input.resourceStateId, input.capacity);
  if (typeof found === "string") return fail(found);
  const remaining = input.capacity - found.spent;
  if (cost > remaining) return fail(`Criar espaço de ${level}º custa ${cost} pontos; restam ${remaining}.`);

  const spellcastingPools = new Map<Uuid, SpellSlotState>(character.spellSlots.filter((slot) => slot.kind === "spellcasting" && slot.temporarySorcery !== true).map((slot) => [slot.poolId, slot]));
  const authorized = new Set<number>();
  character.castingSources.forEach((source, index) => {
    const linked = source.resourcePoolIds.map((id) => spellcastingPools.get(id)).filter((slot): slot is SpellSlotState => slot !== undefined);
    if (linked.length > 0 && Math.min(...linked.map((slot) => slot.slotLevel)) <= level) authorized.add(index);
  });
  if (authorized.size === 0) return fail("Nenhuma origem de Conjuração autorizada a usar espaços; nada foi alterado.");

  const poolId = input.newPoolId ?? randomPoolId();
  if (character.spellSlots.some((slot) => slot.poolId === poolId) || character.castingSources.some((source) => source.resourcePoolIds.includes(poolId))) return fail("Identificador do novo espaço já está em uso; nada foi alterado.");
  const slot: SpellSlotState = { poolId, kind: "spellcasting", slotLevel: level, spent: 0, temporarySorcery: true };
  const created: Character = {
    ...character,
    spellSlots: [...character.spellSlots, slot],
    castingSources: character.castingSources.map((source, index) => (authorized.has(index) ? { ...source, resourcePoolIds: [...source.resourcePoolIds, poolId] } : source)),
  };
  return { ok: true, character: withSpent(created, found.index, found.spent + cost), message: `Espaço extra temporário de ${level}º círculo criado por ${cost} pontos (some no descanso longo).` };
}

/** Espaço → pontos: gasta um espaço de conjuração disponível e recupera pontos iguais ao círculo, até a capacidade. */
export function convertSlotToPoints(character: Character, input: { readonly resourceStateId: string; readonly capacity: number; readonly slotLevel: number }): SorceryResult {
  const found = find(character, input.resourceStateId, input.capacity);
  if (typeof found === "string") return fail(found);
  if (found.spent <= 0) return fail("Pontos de feitiçaria já estão no máximo; nenhum espaço foi gasto.");
  const slotIndex = character.spellSlots.findIndex((slot) => slot.kind === "spellcasting" && slot.slotLevel === input.slotLevel && slot.spent < 1);
  if (slotIndex < 0) return fail(`Nenhum espaço de ${input.slotLevel}º círculo disponível (Pacto não conta).`);
  const gained = Math.min(input.slotLevel, found.spent);
  const withSlots: Character = { ...character, spellSlots: character.spellSlots.map((slot, i) => (i === slotIndex ? { ...slot, spent: slot.spent + 1 } : slot)) };
  return { ok: true, character: withSpent(withSlots, found.index, found.spent - gained), message: `Espaço de ${input.slotLevel}º círculo convertido em ${gained} ponto(s).` };
}
