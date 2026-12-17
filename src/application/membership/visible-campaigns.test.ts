import { describe, expect, it } from "vitest";

import { appError, err, ok } from "@domain/contracts/errors";
import { asAccountId, asUuid } from "@domain/contracts/ids";

import { visibleCampaigns } from "./visible-campaigns";
import { type MembershipService } from "./service";

const me = asAccountId("account-me");
const other = asAccountId("account-other");
const local = asAccountId("local-device");
const campaign = (n: number) => ({ id: asUuid(`00000000-0000-4000-8000-00000000000${n}`), name: `Mesa ${n}` });

type Entry = { accountId: string; role: "master" | "player"; status: "active" | "invited" | "revoked" };

/** Como o serviço real: quem não é membro não lista; o mestre vê todos; o jogador, só o próprio vínculo. */
function service(table: Readonly<Record<string, readonly Entry[]>>): Pick<MembershipService, "listMemberships" | "localActor"> {
  return {
    localActor: () => ({ source: "local" as const, accountId: local, email: null, displayName: "Aparelho" }),
    listMemberships: async ({ actorId, campaignId }: { actorId: string; campaignId: string }) => {
      const all = table[campaignId] ?? [];
      const own = all.find((entry) => entry.accountId === actorId);
      if (!own) return err(appError.notFound("membership", campaignId)) as never;
      return ok(own.role === "master" && own.status === "active" ? all : [own]) as never;
    },
  };
}

const device: Entry = { accountId: local, role: "master", status: "active" };

describe("visibleCampaigns", () => {
  it("mostra só mesas com vínculo ativo da conta ou criadas no aparelho e nunca compartilhadas", async () => {
    const campaigns = [1, 2, 3, 4, 5].map(campaign);
    const table = {
      [campaigns[0]!.id]: [device, { accountId: me, role: "master" as const, status: "active" as const }, { accountId: other, role: "player" as const, status: "active" as const }],
      [campaigns[1]!.id]: [device, { accountId: me, role: "player" as const, status: "active" as const }],
      [campaigns[2]!.id]: [device, { accountId: me, role: "player" as const, status: "revoked" as const }],
      [campaigns[3]!.id]: [device, { accountId: other, role: "master" as const, status: "active" as const }],
      [campaigns[4]!.id]: [device],
    };
    const visible = await visibleCampaigns(campaigns, service(table), me);
    expect(visible.map((entry) => [entry.campaign.name, entry.role])).toEqual([["Mesa 1", "master"], ["Mesa 2", "player"], ["Mesa 5", "master"]]);
    expect(visible[0]?.participantCount).toBe(3);
  });

  it("sem conta conectada (dono local) o aparelho mostra o que tem", async () => {
    const campaigns = [1, 2].map(campaign);
    const visible = await visibleCampaigns(campaigns, service({ [campaigns[0]!.id]: [device] }), local);
    expect(visible).toHaveLength(2);
  });
});
