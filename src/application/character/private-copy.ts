/**
 * Cópia pessoal da ficha na conta do dono (`users/{uid}/characters/{id}`).
 *
 * Regra do produto: a ficha do jogador nunca é perdida. Enquanto ela está numa mesa, a mesa tem a sua cópia
 * (`campaigns/{id}/characters`) e a conta do dono mantém a dela, sem `campaignId`. Desvincular, remover da
 * mesa, revogar o acesso ou apagar a campanha só atingem a cópia da mesa.
 */

import { type Character } from "@domain/contracts/character";
import { type AccountId } from "@domain/contracts/ids";

/** A ficha como fica na conta pessoal: a mesma, sem vínculo com mesa e marcada com o dono. */
export function asPrivateCopy(character: Character, ownerUid: AccountId): Character {
  const { campaignId: _campaignId, ...rest } = character;
  return { ...rest, ownerUid };
}

/** A ficha é desta conta: sem dono registrado (criada neste aparelho) ou com o dono igual à conta. */
export function isOwnCharacter(character: Pick<Character, "ownerUid">, accountId: AccountId): boolean {
  return character.ownerUid === undefined || String(character.ownerUid) === String(accountId);
}
