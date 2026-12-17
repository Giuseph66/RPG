import { afterEach, describe, expect, it, vi } from "vitest";

import { fireEvent, mount, type Mounted } from "@components/ui/testUtils";
import { emptyItemDraft, type CampaignItem, type ItemDraft, type ItemProposal } from "@domain/campaign/items";
import { ok } from "@domain/contracts/errors";
import { asAccountId, asIsoTimestamp, asRulesetId, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";

import { ItemDraftModal } from "./ItemDraftModal";
import { ItemProposalBoard } from "./ItemProposalBoard";

const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
const setArea = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
const now = asIsoTimestamp("2026-12-17T12:00:00.000Z");
const amulet: ItemDraft = { ...emptyItemDraft("adventuring-gear"), name: "Amuleto do Corvo", weightGrams: 100, valueCp: 5000, bonuses: [{ kind: "armor-class", amount: 1 }] };

function proposal(overrides: Partial<ItemProposal> = {}): ItemProposal {
  return {
    id: "item-proposal__00000000-0000-4000-8000-0000000000bb",
    campaignId: asUuid("00000000-0000-4000-8000-000000000001"),
    schemaVersion: 1,
    revision: asRevision(1),
    proposedBy: asAccountId("player-ana"),
    status: "pending",
    draft: amulet,
    note: "Achado no tesouro do dragão.",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

// Um teste que falha no meio não pode deixar o modal aberto para o próximo.
const opened: Mounted[] = [];
afterEach(async () => { for (const entry of opened.splice(0)) await entry.unmount(); });
async function open(node: Parameters<typeof mount>[0]): Promise<Mounted> {
  const entry = await mount(node);
  opened.push(entry);
  return entry;
}

async function type(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  (element instanceof HTMLTextAreaElement ? setArea : setValue)?.call(element, value);
  await fireEvent(element, new Event("input", { bubbles: true }));
}

const dialog = () => document.querySelector('[role="dialog"]') as HTMLElement;
const button = (label: string) => [...dialog().querySelectorAll("button")].find((candidate) => candidate.textContent?.includes(label)) as HTMLButtonElement;

describe("ItemDraftModal", () => {
  it("avisa que é só uma sugestão e envia o rascunho com o recado ao mestre", async () => {
    const onSubmit = vi.fn(async () => ok(undefined));
    const onClose = vi.fn();
    const mounted = await open(<ItemDraftModal open mode="propose" initialName="amuleto" onClose={onClose} onSubmit={onSubmit} />);
    expect(dialog().textContent).toContain("apenas uma sugestão");
    expect(dialog().textContent).toContain("aprová-la");
    const name = dialog().querySelector<HTMLInputElement>('input[maxlength="80"]')!;
    expect(name.value).toBe("amuleto");
    await type(name, "  Amuleto do Corvo ");
    await type(dialog().querySelector<HTMLTextAreaElement>("textarea[placeholder^='Onde']")!, "Veio do dragão.");
    await fireEvent(button("Enviar sugestão"), new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const [draft, note] = onSubmit.mock.calls[0] as unknown as [ItemDraft, string];
    expect(draft).toMatchObject({ name: "Amuleto do Corvo", category: "adventuring-gear", bonuses: [] });
    expect(note).toBe("Veio do dragão.");
    expect(onClose).toHaveBeenCalled();
  });

  it("não envia com nome inválido e mostra o motivo no campo", async () => {
    const onSubmit = vi.fn(async () => ok(undefined));
    const mounted = await open(<ItemDraftModal open mode="propose" onClose={vi.fn()} onSubmit={onSubmit} />);
    await fireEvent(button("Enviar sugestão"), new MouseEvent("click", { bubbles: true }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(dialog().textContent).toContain("O nome precisa ter de 2 a 80 caracteres");
  });

  it("mostra os campos da categoria escolhida e o editor de bônus", async () => {
    const mounted = await open(<ItemDraftModal open mode="create" onClose={vi.fn()} onSubmit={async () => ok(undefined)} />);
    expect(dialog().textContent).not.toContain("CA base");
    const select = dialog().querySelector<HTMLSelectElement>("select")!;
    const category = [...dialog().querySelectorAll("select")].find((candidate) => [...candidate.options].some((option) => option.value === "armor"))!;
    category.value = "armor";
    await fireEvent(category, new Event("change", { bubbles: true }));
    expect(select).toBeTruthy();
    expect(dialog().textContent).toContain("CA base");
    await fireEvent(button("Adicionar bônus"), new MouseEvent("click", { bubbles: true }));
    expect(dialog().textContent).toContain("Classe de Armadura (CA)");
  });
});

describe("ItemProposalBoard", () => {
  const item: CampaignItem = {
    id: "custom.item-00000000-0000-4000-8000-0000000000aa",
    campaignId: asUuid("00000000-0000-4000-8000-000000000001"),
    schemaVersion: 1,
    revision: asRevision(1),
    createdBy: asAccountId("master-1"),
    rulesetId: asRulesetId("phb-ptbr-local-2017"),
    draft: { ...amulet, name: "Anel de Prata" },
    createdAt: now,
    updatedAt: now,
  };

  it("lista pendentes, itens e decididas, e aprova com ajustes do mestre", async () => {
    const onReview = vi.fn(async () => ok(undefined));
    const decided = proposal({ id: "item-proposal__00000000-0000-4000-8000-0000000000cc", status: "rejected", reviewNote: "Forte demais.", draft: { ...amulet, name: "Espada Sagrada" } });
    const mounted = await open(<ItemProposalBoard proposals={[proposal(), decided]} items={[item]} authorName={() => "Ana"} onReview={onReview} onCreate={vi.fn()} onUpdate={vi.fn()} onSetDisabled={vi.fn()} onDelete={vi.fn()} />);
    expect(mounted.container.textContent).toContain("Aguardando você (1)");
    expect(mounted.container.textContent).toContain("Sugerido por Ana");
    expect(mounted.container.textContent).toContain("Anel de Prata");
    expect(mounted.container.textContent).toContain("Forte demais.");
    const review = [...mounted.container.querySelectorAll("button")].find((candidate) => candidate.textContent === "Revisar")!;
    await fireEvent(review, new MouseEvent("click", { bubbles: true }));
    expect(dialog().textContent).toContain("Ana");
    expect(dialog().textContent).toContain("Achado no tesouro do dragão.");
    // Ajusta o nome antes de aprovar: a versão do mestre vai como reviewedDraft.
    await type(dialog().querySelector<HTMLInputElement>('input[maxlength="80"]')!, "Amuleto do Corvo Negro");
    await fireEvent(button("Aprovar"), new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onReview).toHaveBeenCalledTimes(1));
    const call = (onReview.mock.calls[0] as unknown as [{ decision: string; reviewedDraft?: ItemDraft; proposal: ItemProposal }])[0];
    expect(call.decision).toBe("approve");
    expect(call.reviewedDraft).toMatchObject({ name: "Amuleto do Corvo Negro" });
    expect(call.proposal.id).toBe(proposal().id);
  });

  it("aprova sem alterações sem mandar versão revisada, e recusa com recado", async () => {
    const onReview = vi.fn(async () => ok(undefined));
    const mounted = await open(<ItemProposalBoard proposals={[proposal()]} items={[]} authorName={() => "Ana"} onReview={onReview} onCreate={vi.fn()} onUpdate={vi.fn()} onSetDisabled={vi.fn()} onDelete={vi.fn()} />);
    const reviewButton = () => [...mounted.container.querySelectorAll("button")].find((candidate) => candidate.textContent === "Revisar")!;
    await fireEvent(reviewButton(), new MouseEvent("click", { bubbles: true }));
    await fireEvent(button("Aprovar"), new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onReview).toHaveBeenCalledTimes(1));
    expect((onReview.mock.calls[0] as unknown as [{ reviewedDraft?: ItemDraft }])[0].reviewedDraft).toBeUndefined();
    await fireEvent(reviewButton(), new MouseEvent("click", { bubbles: true }));
    await type(dialog().querySelector<HTMLTextAreaElement>("textarea[placeholder^='Explique']")!, "Muito forte.");
    await fireEvent(button("Recusar"), new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onReview).toHaveBeenCalledTimes(2));
    expect((onReview.mock.calls[1] as unknown as [{ decision: string; reviewNote: string }])[0]).toMatchObject({ decision: "reject", reviewNote: "Muito forte." });
  });

  it("mostra o erro do serviço dentro do modal e não o fecha", async () => {
    const onReview = vi.fn(async () => ({ ok: false as const, error: { code: "validation-error" as const, field: "reviewedDraft", message: "Anel de Prata já existe entre os itens desta campanha." } }));
    const mounted = await open(<ItemProposalBoard proposals={[proposal()]} items={[item]} authorName={() => "Ana"} onReview={onReview as never} onCreate={vi.fn()} onUpdate={vi.fn()} onSetDisabled={vi.fn()} onDelete={vi.fn()} />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((candidate) => candidate.textContent === "Revisar")!, new MouseEvent("click", { bubbles: true }));
    await fireEvent(button("Aprovar"), new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(dialog().textContent).toContain("já existe entre os itens"));
    expect(dialog()).toBeTruthy();
  });

  it("abre um modal só de leitura ao clicar no nome, com tudo do item, e leva à revisão", async () => {
    const weaponDraft: ItemDraft = {
      ...emptyItemDraft("weapon"),
      name: "Lâmina do Corvo",
      description: "Espada curva de aço negro.",
      weightGrams: 1500,
      valueCp: 15000,
      properties: ["finesse"],
      weapon: { damageParts: [{ expression: { quantity: 1, faces: 8 }, damageType: "slashing" }], reachCm: 150 as never, abilityPolicy: { kind: "finesse", abilities: ["str", "dex"] }, proficiencyCategory: "martial", properties: ["finesse"] },
      bonuses: [{ kind: "attack-roll", amount: 1 }, { kind: "resistance", damageType: "fire" }],
    };
    const mounted = await open(<ItemProposalBoard proposals={[proposal({ draft: weaponDraft })]} items={[]} authorName={() => "Ana (Clérigo)"} onReview={vi.fn()} onCreate={vi.fn()} onUpdate={vi.fn()} onSetDisabled={vi.fn()} onDelete={vi.fn()} />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((candidate) => candidate.textContent === "Lâmina do Corvo")!, new MouseEvent("click", { bubbles: true }));
    const text = dialog().textContent ?? "";
    expect(text).toContain("Sugestão de item");
    expect(text).toContain("Ana (Clérigo)");
    expect(text).toContain("Espada curva de aço negro.");
    expect(text).toContain("1d8 cortante");
    expect(text).toContain("150 po");
    expect(text).toContain("+1 nos ataques");
    expect(text).toContain("Resistência a dano fogo");
    expect(text).toContain("Achado no tesouro do dragão.");
    // Só leitura: nenhum campo editável.
    expect(dialog().querySelectorAll("input, textarea, select")).toHaveLength(0);
    await fireEvent(button("Revisar e decidir"), new MouseEvent("click", { bubbles: true }));
    expect(dialog().textContent).toContain("Revisar sugestão de item");
    expect(dialog().querySelectorAll("input").length).toBeGreaterThan(0);
  });

  it("itens aprovados e sugestões decididas também abrem em modal", async () => {
    const approvedItem: CampaignItem = { id: "custom.item-00000000-0000-4000-8000-0000000000aa", campaignId: asUuid("00000000-0000-4000-8000-000000000001"), schemaVersion: 1, revision: asRevision(1), createdBy: asAccountId("master-1"), rulesetId: asRulesetId("phb-ptbr-local-2017"), draft: { ...amulet, name: "Anel de Prata" }, createdAt: now, updatedAt: now };
    const rejected = proposal({ id: "item-proposal__00000000-0000-4000-8000-0000000000cc", status: "rejected", reviewNote: "Forte demais.", reviewedAt: now, draft: { ...amulet, name: "Espada Sagrada" } });
    const mounted = await open(<ItemProposalBoard proposals={[rejected]} items={[approvedItem]} authorName={() => "Ana"} onReview={vi.fn()} onCreate={vi.fn()} onUpdate={vi.fn()} onSetDisabled={vi.fn()} onDelete={vi.fn()} />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((candidate) => candidate.textContent === "Anel de Prata")!, new MouseEvent("click", { bubbles: true }));
    expect(dialog().textContent).toContain("Item da campanha");
    expect(dialog().textContent).toContain("+1 na CA");
    await fireEvent(button("Editar item"), new MouseEvent("click", { bubbles: true }));
    expect(dialog().textContent).toContain("Editar item da campanha");
    await fireEvent(button("Cancelar"), new MouseEvent("click", { bubbles: true }));
    await fireEvent([...mounted.container.querySelectorAll("button")].find((candidate) => candidate.textContent === "Espada Sagrada")!, new MouseEvent("click", { bubbles: true }));
    expect(dialog().textContent).toContain("Recusada");
    expect(dialog().textContent).toContain("Recado do mestre: “Forte demais.”");
    expect(dialog().textContent).not.toContain("Revisar e decidir");
  });
});

describe("campos numéricos do item", () => {
  const field = (label: string) => [...dialog().querySelectorAll<HTMLInputElement>("input")].find((input) => document.querySelector(`label[for="${input.id}"]`)?.textContent?.startsWith(label))!;
  const focus = (input: HTMLInputElement) => fireEvent(input, new FocusEvent("focusin", { bubbles: true }));
  const blur = (input: HTMLInputElement) => fireEvent(input, new FocusEvent("focusout", { bubbles: true }));
  const withBonus = (bonuses: ItemDraft["bonuses"]): ItemDraft => ({ ...amulet, bonuses });

  async function submitted(initial: ItemDraft, edit: () => Promise<void>): Promise<ItemDraft> {
    const onSubmit = vi.fn(async () => ok(undefined));
    await open(<ItemDraftModal open mode="edit" initial={initial} onClose={vi.fn()} onSubmit={onSubmit} />);
    await edit();
    await fireEvent(button("Salvar alterações"), new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    return (onSubmit.mock.calls[0] as unknown as [ItemDraft])[0];
  }

  it("deslocamento aceita 5, 5,0 e 1,5 e fica como foi digitado depois de sair do campo", async () => {
    for (const [typed, expected, shown] of [["5", 5, "5"], ["5,0", 5, "5"], ["1,5", 1.5, "1,5"], ["4,25", 4.25, "4,25"]] as const) {
      const draft = await submitted(withBonus([{ kind: "speed", meters: 1.5 }]), async () => {
        const meters = field("Metros");
        await focus(meters);
        await type(meters, typed);
        await blur(meters);
        expect(field("Metros").value).toBe(shown);
      });
      expect(draft.bonuses).toEqual([{ kind: "speed", meters: expected }]);
      document.querySelectorAll('[role="dialog"]').forEach((dialogElement) => dialogElement.remove());
    }
  });

  it("diminuir um bônus existente e sair do campo mantém o valor novo", async () => {
    const draft = await submitted(withBonus([{ kind: "armor-class", amount: 5 }, { kind: "initiative", amount: 3 }]), async () => {
      const [first, second] = [...dialog().querySelectorAll<HTMLInputElement>("input")].filter((input) => document.querySelector(`label[for="${input.id}"]`)?.textContent?.startsWith("Valor"));
      await focus(first!); await type(first!, "2"); await blur(first!);
      await focus(second!); await type(second!, "-1"); await blur(second!);
      expect(first!.value).toBe("2");
      expect(second!.value).toBe("-1");
    });
    expect(draft.bonuses).toEqual([{ kind: "armor-class", amount: 2 }, { kind: "initiative", amount: -1 }]);
  });

  it("valor fora da faixa mostra a faixa permitida e, ao sair, vai para o limite em vez de sumir", async () => {
    const draft = await submitted(withBonus([{ kind: "speed", meters: 3 }]), async () => {
      const meters = field("Metros");
      await focus(meters);
      await type(meters, "200");
      expect(dialog().textContent).toContain("Use um valor de -30 a 60");
      await blur(meters);
      expect(field("Metros").value).toBe("60");
      expect(dialog().textContent).not.toContain("Use um valor de");
    });
    expect(draft.bonuses).toEqual([{ kind: "speed", meters: 60 }]);
  });

  it("campo apagado e texto que não é número voltam ao valor anterior ao sair", async () => {
    const draft = await submitted(withBonus([{ kind: "armor-class", amount: 4 }]), async () => {
      const amount = field("Valor");
      await focus(amount); await type(amount, ""); await blur(amount);
      expect(field("Valor").value).toBe("4");
      await focus(amount); await type(amount, "abc"); await blur(amount);
      expect(field("Valor").value).toBe("4");
    });
    expect(draft.bonuses).toEqual([{ kind: "armor-class", amount: 4 }]);
  });

  it("oferece Vida extra (PV máximos) com a faixa própria", async () => {
    const draft = await submitted(withBonus([]), async () => {
      await fireEvent(button("Adicionar bônus"), new MouseEvent("click", { bubbles: true }));
      const kind = [...dialog().querySelectorAll("select")].find((select) => [...select.options].some((option) => option.value === "hit-points-max"))!;
      expect([...kind.options].find((option) => option.value === "hit-points-max")?.textContent).toBe("Vida extra (PV máximos)");
      kind.value = "hit-points-max";
      await fireEvent(kind, new Event("change", { bubbles: true }));
      const extra = field("PV extras");
      expect(extra.value).toBe("5");
      await focus(extra); await type(extra, "40"); await blur(extra);
    });
    expect(draft.bonuses).toEqual([{ kind: "hit-points-max", amount: 40 }]);
  });
});

describe("desativar e excluir item aprovado", () => {
  const approved: CampaignItem = { id: "custom.item-00000000-0000-4000-8000-0000000000aa", campaignId: asUuid("00000000-0000-4000-8000-000000000001"), schemaVersion: 1, revision: asRevision(1), createdBy: asAccountId("master-1"), rulesetId: asRulesetId("phb-ptbr-local-2017"), draft: { ...amulet, name: "Anel de Prata" }, createdAt: now, updatedAt: now };
  const inBoard = (container: HTMLElement, label: string) => [...container.querySelectorAll("button")].find((candidate) => candidate.textContent === label) as HTMLButtonElement;

  it("desativa e reativa sem pedir confirmação", async () => {
    const onSetDisabled = vi.fn(async () => ok(undefined));
    const mounted = await open(<ItemProposalBoard proposals={[]} items={[approved]} authorName={() => "Ana"} onReview={vi.fn()} onCreate={vi.fn()} onUpdate={vi.fn()} onSetDisabled={onSetDisabled} onDelete={vi.fn()} />);
    await fireEvent(inBoard(mounted.container, "Desativar"), new MouseEvent("click", { bubbles: true }));
    expect(onSetDisabled).toHaveBeenLastCalledWith(approved, true);
    const off = await open(<ItemProposalBoard proposals={[]} items={[{ ...approved, disabled: true }]} authorName={() => "Ana"} onReview={vi.fn()} onCreate={vi.fn()} onUpdate={vi.fn()} onSetDisabled={onSetDisabled} onDelete={vi.fn()} />);
    expect(off.container.textContent).toContain("Desativado");
    await fireEvent(inBoard(off.container, "Reativar"), new MouseEvent("click", { bubbles: true }));
    expect(onSetDisabled).toHaveBeenLastCalledWith({ ...approved, disabled: true }, false);
  });

  it("excluir pede confirmação; cancelar não apaga", async () => {
    const onDelete = vi.fn(async () => ok(undefined));
    const mounted = await open(<ItemProposalBoard proposals={[]} items={[approved]} authorName={() => "Ana"} onReview={vi.fn()} onCreate={vi.fn()} onUpdate={vi.fn()} onSetDisabled={vi.fn()} onDelete={onDelete} />);
    await fireEvent(inBoard(mounted.container, "Excluir"), new MouseEvent("click", { bubbles: true }));
    expect(dialog().textContent).toContain("Anel de Prata");
    await fireEvent(button("Cancelar"), new MouseEvent("click", { bubbles: true }));
    expect(onDelete).not.toHaveBeenCalled();
    await fireEvent(inBoard(mounted.container, "Excluir"), new MouseEvent("click", { bubbles: true }));
    await fireEvent(button("Excluir item"), new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onDelete).toHaveBeenCalledWith(approved));
  });
});

