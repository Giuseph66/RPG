import { describe, expect, it, vi } from "vitest";

import { createApplicationRuntime } from "@app/bootstrap";
import { emptyItemDraft, type ItemDraft } from "@domain/campaign/items";
import { createCampaign } from "@domain/campaign/journal";
import type { Character } from "@domain/contracts/character";
import { fixtureRulesetRef, minimalCharacter } from "@domain/contracts/fixtures";
import { asAccountId, asEntityId, asIsoTimestamp, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { IndexedDbCampaignRepository, openDatabase } from "@infrastructure/persistence/indexeddb";

const campaignId = asUuid("00000000-0000-4000-8000-0000000000c1");
const itemUuid = asUuid("00000000-0000-4000-8000-0000000000d1");

async function seedCampaign(name: string) {
  const db = await openDatabase({ name });
  if (!db.ok) throw new Error(db.error.message);
  const created = createCampaign({ id: campaignId, name: "Mesa dos itens", description: "", rulesetRef: fixtureRulesetRef, createdAt: asIsoTimestamp("2026-12-17T12:00:00.000Z") });
  if (!created.ok) throw new Error(created.error.message);
  const saved = await new IndexedDbCampaignRepository(db.value, { now: () => asIsoTimestamp("2026-12-17T12:00:00.000Z") }).save(created.value, asRevision(0));
  if (!saved.ok) throw new Error(saved.error.message);
  db.value.close();
}

function hero(): Character {
  return {
    ...minimalCharacter,
    id: itemUuid,
    name: "Heroína",
    campaignId,
    raceRef: { rulesetId: fixtureRulesetRef.id, entityId: asEntityId("human") },
    classes: [{ classId: asEntityId("fighter"), level: 1, choices: [] }],
    progressionHistory: [{ ...minimalCharacter.progressionHistory[0]!, classId: asEntityId("fighter"), hitPointGain: { kind: "first-level-max" as const, amount: 10 } }],
    hitDiceSpent: [{ classId: asEntityId("fighter"), hitDie: 10 as const, spent: 0 }],
    inventory: [],
  };
}

const amulet: ItemDraft = { ...emptyItemDraft("adventuring-gear"), name: "Amuleto do Corvo", description: "Osso entalhado.", weightGrams: 100, valueCp: 5000, bonuses: [{ kind: "armor-class", amount: 2 }, { kind: "resistance", damageType: "fire" }] };

describe("itens avulsos de ponta a ponta (runtime real)", () => {
  it("mestre aprova a sugestão e o item entra no catálogo, no inventário e na CA da ficha", async () => {
    const name = "campaign-items-integration";
    await seedCampaign(name);
    const runtime = await createApplicationRuntime({ database: { name } });
    try {
      const items = runtime.registry.journey.items!;
      const accountId = runtime.membership.localActor()!.accountId;
      const player = asAccountId("player-ana");

      // 1) Jogador sugere; nada entra no catálogo ainda.
      const submitted = await items.submitProposal({ campaignId, proposedBy: player, draft: amulet, note: "Achado no tesouro." });
      expect(submitted.ok).toBe(true);
      if (!submitted.ok) return;
      const before = await items.listItems(campaignId);
      expect(before.ok && before.value).toHaveLength(0);

      // 2) Mestre aprova com um ajuste de preço.
      const approved = await items.reviewProposal({ campaignId, proposalId: submitted.value.id, expectedRevision: submitted.value.revision, reviewedBy: accountId, reviewerRole: "owner", decision: "approve", reviewedDraft: { ...amulet, valueCp: 9000 } });
      expect(approved.ok).toBe(true);
      if (!approved.ok || !approved.value.item) return;
      const item = approved.value.item;

      // 3) O catálogo ativo passa a resolver o item, sem aparecer na enumeração do livro.
      const entityId = asEntityId(item.id);
      expect(runtime.pack.equipment.get(entityId)?.name).toBe("Amuleto do Corvo");
      expect(runtime.pack.equipment.get(entityId)?.valueCp).toBe(9000);
      expect([...runtime.pack.equipment.keys()]).not.toContain(entityId);

      // 3b) Regras → Equipamentos: o item aparece marcado como da jornada, ao lado do "amuleto" do livro.
      const compendium = runtime.registry.compendium.service;
      const found = compendium.search({ query: "amuleto" }).entries;
      expect(found.find((entry) => entry.origin === "campaign")?.title).toBe("Amuleto do Corvo");
      expect(found.some((entry) => entry.origin === undefined && entry.title.toLowerCase().includes("amuleto"))).toBe(true);
      expect(compendium.search({ query: "item da jornada" }).entries.map((entry) => entry.title)).toContain("Amuleto do Corvo");
      // Editar o item reflete na busca, sem deixar o nome antigo.
      const edited = await items.updateItem(item, { ...amulet, name: "Amuleto do Corvo Negro" });
      expect(edited.ok).toBe(true);
      expect(compendium.search({ query: "corvo negro" }).entries[0]?.origin).toBe("campaign");
      expect(compendium.search({ query: "amuleto do corvo" }).entries.filter((entry) => entry.origin === "campaign").map((entry) => entry.title)).toEqual(["Amuleto do Corvo Negro"]);
      // O detalhe devolve a definição com os bônus, para a tela de Regras.
      const detail = compendium.getDetail({ rulesetId: runtime.pack.manifest.id, entityType: "equipment", entityId: item.id, version: runtime.pack.manifest.version });
      expect(detail.ok && detail.value.origin).toBe("campaign");

      // 4) A ficha adiciona e equipa pelo despachante de inventário real.
      const saved = await runtime.services.character.saveCharacter(hero(), asRevision(0));
      expect(saved.ok).toBe(true);
      expect((await runtime.services.character.select(itemUuid)).ok).toBe(true);
      const inventory = runtime.registry.inventory.bindProps({ items: [], currency: hero().currency });
      const derivedAc = () => runtime.registry.character.bindSheetProps({ character: runtime.services.character.store.getSnapshot().value! }).derived?.armorClass.value;
      const baseAc = derivedAc();
      expect(baseAc).toBeDefined();
      inventory.onIntent?.({ kind: "add", equipmentRef: { rulesetId: runtime.pack.manifest.id, entityId }, quantity: 1 });
      await vi.waitFor(() => expect(runtime.services.character.store.getSnapshot().value?.inventory).toHaveLength(1));
      const added = runtime.services.character.store.getSnapshot().value!.inventory[0]!;
      expect(derivedAc()).toBe(baseAc);
      inventory.onIntent?.({ kind: "equip", itemId: added.id });
      await vi.waitFor(() => expect(runtime.services.character.store.getSnapshot().value?.inventory[0]?.equippedState).toBe("equipped"));
      const derived = runtime.registry.character.bindSheetProps({ character: runtime.services.character.store.getSnapshot().value! }).derived;
      expect(derived?.armorClass.value).toBe(baseAc! + 2);
      expect(derived?.resistanceProfile.resistances).toContain("fire");
      expect(derived?.armorClass.contributions.some((contribution) => contribution.description.includes("Amuleto do Corvo"))).toBe(true);

      // 5) Desequipar desfaz os bônus; o item some da lista de aprovados só se for apagado do catálogo.
      inventory.onIntent?.({ kind: "unequip", itemId: added.id });
      await vi.waitFor(() => expect(runtime.services.character.store.getSnapshot().value?.inventory[0]?.equippedState).not.toBe("equipped"));
      expect(derivedAc()).toBe(baseAc);
    } finally {
      runtime.services.character.dispose();
      runtime.services.campaign.dispose();
      runtime.services.settings.dispose();
      runtime.services.dice.dispose();
      runtime.database.close();
    }
  });

  it("reabrir o app mantém o item e a ficha continua calculando com ele", async () => {
    const name = "campaign-items-integration-reopen";
    await seedCampaign(name);
    const first = await createApplicationRuntime({ database: { name } });
    let entityId = asEntityId("custom.item-placeholder");
    try {
      const created = await first.registry.journey.items!.createItem({ campaignId, createdBy: first.membership.localActor()!.accountId, draft: amulet });
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      entityId = asEntityId(created.value.id);
      const withItem: Character = { ...hero(), inventory: [{ id: asUuid("00000000-0000-4000-8000-0000000000e1"), equipmentRef: { rulesetId: first.pack.manifest.id, entityId }, quantity: 1, equippedState: "equipped", notes: "" }] };
      expect((await first.services.character.saveCharacter(withItem, asRevision(0))).ok).toBe(true);
    } finally {
      first.services.character.dispose();
      first.services.campaign.dispose();
      first.services.settings.dispose();
      first.services.dice.dispose();
      first.database.close();
    }

    const second = await createApplicationRuntime({ database: { name } });
    try {
      // O catálogo da campanha é relido no boot: o item equipado resolve e o bônus vale.
      expect(second.pack.equipment.get(entityId)?.name).toBe("Amuleto do Corvo");
      expect((await second.services.character.select(itemUuid)).ok).toBe(true);
      const character = second.services.character.store.getSnapshot().value!;
      const derived = second.registry.character.bindSheetProps({ character }).derived;
      const bare = second.registry.character.bindSheetProps({ character: { ...character, inventory: [] } }).derived;
      expect(derived?.armorClass.value).toBe((bare?.armorClass.value ?? 0) + 2);
    } finally {
      second.services.character.dispose();
      second.services.campaign.dispose();
      second.services.settings.dispose();
      second.services.dice.dispose();
      second.database.close();
    }
  });
});
