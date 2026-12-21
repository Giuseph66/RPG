import { CREATURE_KINDS, type CreatureKind } from "@domain/campaign/creatures";
import { markersOf, type CreatureMarker } from "@domain/campaign/creatures/markers";

export type CreatureSort = "default" | "alpha" | "category" | "marker" | "revealed";

export const SORT_OPTIONS: ReadonlyArray<{ readonly value: CreatureSort; readonly label: string }> = [
  { value: "default", label: "Ordem padrão" },
  { value: "alpha", label: "Ordem alfabética" },
  { value: "category", label: "Categoria" },
  { value: "marker", label: "Marcadores" },
  { value: "revealed", label: "Mais reveladas" },
];

/** O que cada quadro sabe de uma criatura para ordenar; os dois quadros (mestre e jogador) montam isto. */
export interface SortKeys {
  readonly name: string;
  readonly kind: CreatureKind;
  /** Nome do primeiro marcador (em ordem alfabética) que contém a criatura; ausente se não tem nenhum. */
  readonly markerName?: string;
  /** Mestre: quantos jogadores sabem algo. Jogador: quantas informações o mestre revelou. */
  readonly revealed: number;
  readonly favorite: boolean;
}

const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
const byName = (a: SortKeys, b: SortKeys) => collator.compare(a.name, b.name);

/**
 * Favoritas sempre primeiro; dentro de cada grupo vale a ordem escolhida. `Array.prototype.sort` é estável,
 * então "ordem padrão" (empate em tudo) mantém a ordem original da lista.
 */
export function compareCreatures(sort: CreatureSort): (a: SortKeys, b: SortKeys) => number {
  return (a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    switch (sort) {
      case "alpha": return byName(a, b);
      case "category": return CREATURE_KINDS.indexOf(a.kind) - CREATURE_KINDS.indexOf(b.kind) || byName(a, b);
      case "marker":
        if (a.markerName === undefined || b.markerName === undefined) {
          if (a.markerName === b.markerName) return byName(a, b);
          return a.markerName === undefined ? 1 : -1;
        }
        return collator.compare(a.markerName, b.markerName) || byName(a, b);
      case "revealed": return b.revealed - a.revealed || byName(a, b);
      default: return 0;
    }
  };
}

/** Primeiro marcador (em ordem alfabética) que contém a criatura, entre os visíveis a esta pessoa. */
export function firstMarkerName(creatureId: string, markers: readonly CreatureMarker[]): string | undefined {
  return markersOf(creatureId, markers).map((marker) => marker.name).sort(collator.compare)[0];
}

export function sortCreatures<T>(items: readonly T[], sort: CreatureSort, keysOf: (item: T) => SortKeys): T[] {
  const compare = compareCreatures(sort);
  return [...items].sort((a, b) => compare(keysOf(a), keysOf(b)));
}
