import { type Character } from "@domain/contracts/character";
import { type CharacterRepository } from "@application/ports/character-repository";

import { applyChangedFields, changedFieldsOf } from "@application/sync/changed-fields";
import { AggregateStore, type AggregateStoreOptions } from "@application/state/aggregate-store";

export class CharacterStore extends AggregateStore<Character> {
  constructor(repository: CharacterRepository, options: AggregateStoreOptions = {}) {
    super(repository, options);
  }

  /** O mestre mudou a ficha enquanto o jogador editava: o que o jogador mexeu vale, o resto vem do mestre. */
  protected override mergeConflict(base: Character, local: Character, stored: Character): Character {
    return applyChangedFields(stored, local, changedFieldsOf(base, local));
  }
}

export function createCharacterStore(
  repository: CharacterRepository,
  options: AggregateStoreOptions = {},
): CharacterStore {
  return new CharacterStore(repository, options);
}

export const createCharacterStateStore = createCharacterStore;
