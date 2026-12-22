import { type AccountId, type Uuid } from "@domain/contracts/ids";

import { type Membership } from "@domain/contracts/cloud-sync";

import { type MembershipService } from "./service";

export interface VisibleCampaign<T> {
  readonly campaign: T;
  readonly role?: Membership["role"];
  readonly participantCount?: number;
}

/**
 * Campanhas que a conta pode ver. O aparelho guarda tudo o que já passou por ele (outra conta, mesas de que a
 * pessoa saiu), então a lista local não é a lista da conta. Vale:
 *
 * - vínculo **ativo** desta conta (mestre ou jogador); ou
 * - campanha criada neste aparelho que nunca teve vínculo de conta nenhuma (só o dono local).
 *
 * Sem conta conectada (`accountId` = dono local) o aparelho mostra o que tem, como antes.
 */
export async function visibleCampaigns<T extends { readonly id: Uuid }>(
  campaigns: readonly T[],
  membership: Pick<MembershipService, "listMemberships" | "localActor">,
  accountId: AccountId,
): Promise<readonly VisibleCampaign<T>[]> {
  const localId = membership.localActor?.()?.accountId;
  const resolved = await Promise.all(campaigns.map(async (campaign): Promise<VisibleCampaign<T> | undefined> => {
    const mine = await membership.listMemberships({ actorId: accountId, campaignId: campaign.id });
    const own = mine.ok ? mine.value.find((entry) => entry.accountId === accountId) : undefined;
    if (own) {
      if (own.status !== "active") return undefined;
      return { campaign, role: own.role, participantCount: mine.ok ? mine.value.filter((entry) => entry.status === "active").length : undefined };
    }
    if (localId === undefined || accountId === localId) return { campaign };
    const device = await membership.listMemberships({ actorId: localId, campaignId: campaign.id });
    if (!device.ok) return undefined;
    const neverShared = device.value.every((entry) => entry.accountId === localId);
    return neverShared ? { campaign, role: "master" } : undefined;
  }));
  return resolved.filter((entry): entry is VisibleCampaign<T> => entry !== undefined);
}
