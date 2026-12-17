import { lazy, Suspense, useEffect, useState } from "react";

import { describeEffects } from "@features/campaign-items/labels";
import type { CampaignItem, ItemProposal } from "@domain/campaign/items";
import type { Character } from "@domain/contracts/character";
import { appError, err } from "@domain/contracts/errors";
import { asEntityId, type AccountId, type Uuid } from "@domain/contracts/ids";
import type { InventoryCatalogOption, InventoryCustomItems, InventoryPendingItemView } from "@features/inventory";
import type { FeatureRegistry } from "./feature-registry";

const LazyItemProposalBoard = lazy(() => import("@features/campaign-items").then((module) => ({ default: module.ItemProposalBoard })));

export interface CampaignItemsBoardData {
  readonly items: readonly CampaignItem[];
  readonly proposals: readonly ItemProposal[];
  readonly loadError?: string;
  /** Relê itens e sugestões (depois de aprovar, recusar, cadastrar ou editar). */
  readonly refresh: () => void;
  readonly pendingCount: number;
}

/**
 * Itens e sugestões da campanha para o mestre. Só lê quando `enabled`: jogadores nunca carregam a lista
 * de sugestões dos outros. `syncHydration` relê quando o sync traz sugestões novas.
 */
export function useCampaignItemsBoardData(registry: FeatureRegistry, campaignId: Uuid | undefined, viewerId: AccountId | undefined, enabled: boolean, syncHydration?: object): CampaignItemsBoardData {
  const service = registry.journey.items;
  const [data, setData] = useState<{ readonly items: readonly CampaignItem[]; readonly proposals: readonly ItemProposal[]; readonly loadError?: string; readonly campaignId?: Uuid }>({ items: [], proposals: [] });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!service || !campaignId || !viewerId || !enabled) { setData({ items: [], proposals: [] }); return undefined; }
    let active = true;
    void Promise.all([
      service.listItems(campaignId),
      service.listProposals(campaignId, { accountId: viewerId, scope: "all" }),
    ]).then(([items, proposals]) => {
      if (!active) return;
      const failure = !items.ok ? items.error.message : !proposals.ok ? proposals.error.message : undefined;
      setData({ campaignId, items: items.ok ? items.value : [], proposals: proposals.ok ? proposals.value : [], ...(failure ? { loadError: failure } : {}) });
    });
    return () => { active = false; };
  }, [service, campaignId, viewerId, enabled, syncHydration, version]);

  // Trocar de campanha não pode mostrar por um instante a lista da anterior.
  const current = data.campaignId === campaignId ? data : { items: [], proposals: [] };
  return {
    items: current.items,
    proposals: current.proposals,
    ...("loadError" in current && current.loadError ? { loadError: current.loadError } : {}),
    refresh: () => setVersion((value) => value + 1),
    pendingCount: current.proposals.filter((proposal) => proposal.status === "pending").length,
  };
}

/**
 * Painel do mestre para itens avulsos (aba Itens da Jornada): liga as ações do quadro (aprovar, recusar,
 * cadastrar, editar) ao serviço de itens.
 */
export function CampaignItemsBoardRoute({ registry, campaignId, viewerId, data, authorName }: {
  readonly registry: FeatureRegistry;
  readonly campaignId: Uuid;
  readonly viewerId: AccountId;
  readonly data: CampaignItemsBoardData;
  /** Como o mestre reconhece quem sugeriu (personagem e classe quando a conta tem ficha na mesa). */
  readonly authorName: (accountId: string) => string;
}) {
  const service = registry.journey.items;
  if (!service) return null;
  return (
    <Suspense fallback={null}>
      <LazyItemProposalBoard
        proposals={data.proposals}
        items={data.items}
        authorName={authorName}
        {...(data.loadError ? { loadError: data.loadError } : {})}
        onReview={async ({ proposal, decision, reviewedDraft, reviewNote }) => {
          const result = await service.reviewProposal({
            campaignId,
            proposalId: proposal.id,
            expectedRevision: proposal.revision,
            reviewedBy: viewerId,
            reviewerRole: "owner",
            decision,
            ...(reviewNote ? { reviewNote } : {}),
            ...(reviewedDraft ? { reviewedDraft } : {}),
          });
          data.refresh();
          return result;
        }}
        onCreate={async (draft) => {
          const result = await service.createItem({ campaignId, createdBy: viewerId, draft });
          data.refresh();
          return result;
        }}
        onUpdate={async (item, draft) => {
          const result = await service.updateItem(item, draft);
          data.refresh();
          return result;
        }}
        onSetDisabled={async (item, disabled) => {
          const result = await service.setItemDisabled(item, disabled);
          data.refresh();
          return result;
        }}
        onDelete={async (item) => {
          const result = await service.deleteItem(item);
          data.refresh();
          return result;
        }}
      />
    </Suspense>
  );
}

export interface CharacterCustomItems {
  /** Itens aprovados da campanha da ficha, prontos para o seletor de itens do inventário. */
  readonly catalogExtras: readonly InventoryCatalogOption[];
  /** Resumo do que cada item avulso faz, por ID de definição (mostrado no inventário). */
  readonly summaryById: ReadonlyMap<string, string>;
  /** Sugestões desta conta ainda sem decisão do mestre, para a lista da ficha (não contam em nada). */
  readonly pendingItems: readonly InventoryPendingItemView[];
  /** Props do cadastro de item avulso; ausente quando não há serviço de itens. */
  readonly customItems?: InventoryCustomItems;
}

/**
 * Itens avulsos para a ficha aberta: o catálogo da campanha dela, as sugestões deste jogador e o
 * cadastro (sugestão ao mestre ou criação direta, quando quem abre é o mestre da campanha).
 */
export function useCharacterCustomItems(registry: FeatureRegistry, character: Character | undefined, viewerId: AccountId | undefined, isCampaignMaster: boolean, activeCampaignId: Uuid | undefined): CharacterCustomItems {
  const service = registry.journey.items;
  const campaignId = character?.campaignId;
  const [items, setItems] = useState<readonly CampaignItem[]>([]);
  const [proposals, setProposals] = useState<readonly ItemProposal[]>([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!service || !campaignId) { setItems([]); setProposals([]); return undefined; }
    let active = true;
    void Promise.all([
      service.listItems(campaignId),
      viewerId ? service.listProposals(campaignId, { accountId: viewerId, scope: "own" }) : Promise.resolve(undefined),
    ]).then(([listedItems, listedProposals]) => {
      if (!active) return;
      setItems(listedItems.ok ? listedItems.value : []);
      setProposals(listedProposals?.ok ? listedProposals.value : []);
    });
    return () => { active = false; };
    // `character` entra nas dependências: a ficha é republicada quando o sync traz itens novos da mesa.
  }, [service, campaignId, viewerId, character, version]);

  if (!service) return { catalogExtras: [], summaryById: new Map(), pendingItems: [] };
  const catalogExtras = items.filter((item) => !item.disabled).map((item): InventoryCatalogOption => ({
    equipmentRef: { rulesetId: item.rulesetId, entityId: asEntityId(item.id) },
    name: item.draft.name,
    category: item.draft.category,
    unitWeightGrams: item.draft.weightGrams,
    unitValueCp: item.draft.valueCp,
    custom: true,
    ...(describeEffects(item.draft) ? { summary: describeEffects(item.draft) } : {}),
  }));
  const master = isCampaignMaster && campaignId !== undefined && campaignId === activeCampaignId;
  const unavailable = !campaignId
    ? "Vincule esta ficha a uma campanha para cadastrar itens avulsos."
    : !viewerId
      ? "Entre na sua conta para cadastrar itens avulsos."
      : undefined;
  const customItems: InventoryCustomItems = {
    mode: master ? "create" : "propose",
    ...(unavailable ? { disabledReason: unavailable } : {}),
    proposals: proposals
      .slice()
      .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))
      .map((proposal) => ({
        id: proposal.id,
        name: (proposal.reviewedDraft ?? proposal.draft).name,
        status: proposal.status,
        ...(proposal.reviewNote ? { reviewNote: proposal.reviewNote } : {}),
      })),
    onSubmit: async (draft, note) => {
      if (!campaignId || !viewerId) return err(appError.validation("campaign", unavailable ?? "Campanha indisponível."));
      const result = master
        ? await service.createItem({ campaignId, createdBy: viewerId, draft })
        : await service.submitProposal({ campaignId, proposedBy: viewerId, draft, note });
      setVersion((current) => current + 1);
      return result;
    },
  };
  const pendingItems = proposals
    .filter((proposal) => proposal.status === "pending")
    .sort((left, right) => String(left.createdAt).localeCompare(String(right.createdAt)))
    .map((proposal): InventoryPendingItemView => ({
      id: proposal.id,
      name: proposal.draft.name,
      category: proposal.draft.category,
      ...(describeEffects(proposal.draft) ? { summary: describeEffects(proposal.draft) } : {}),
      ...(proposal.draft.description ? { description: proposal.draft.description } : {}),
    }));
  return { catalogExtras, pendingItems, summaryById: new Map(items.flatMap((item) => describeEffects(item.draft) ? [[item.id, describeEffects(item.draft)] as const] : [])), customItems };
}
