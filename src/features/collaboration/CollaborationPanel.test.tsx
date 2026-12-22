import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, mount } from "@components/ui/testUtils";
import { asAccountId, asEntityId, asRulesetId, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { appError, err, ok } from "@domain/contracts/errors";
import type { MembershipService } from "@application/membership";
import { CollaborationPanel } from "./CollaborationPanel";
import { UNLINK_HOLD_MS } from "./UnlinkCharacterModal";
import type { CollaborationCharacterState, CollaborationPanelProps } from "./types";

type UpdateCharacterParameters = Parameters<NonNullable<CollaborationPanelProps["onUpdateCharacter"]>>;

const campaign = { id: asUuid("00000000-0000-4000-8000-000000000001"), name: "Tumba Rubra" };
const session = { uid: "master-1", email: "mestre@example.com" };
const playerSession = { uid: "player-2", email: "player@example.com" };
const inviteToken = "a".repeat(64);

function fakeMembership() {
  const master = { campaignId: campaign.id, accountId: asAccountId(session.uid), role: "master" as const, status: "active" as const, revision: 0, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" };
  const memberships = [master];
  return {
    listReceivedInvitations: vi.fn(async () => ok([])),
    listMemberships: vi.fn(async () => ok(memberships)),
    issuePlayerInvite: vi.fn(async ({ playerAccountId }: { playerAccountId: ReturnType<typeof asAccountId> }) => ok({ ...master, accountId: playerAccountId, role: "player" as const, status: "invited" as const })),
    revokeMembership: vi.fn(async () => ok(master)),
    acceptInvite: vi.fn(async () => ok(master)),
    createPlayerInviteLink: vi.fn(async () => ok({ campaignId: campaign.id, token: inviteToken, expiresAt: "2026-09-20T10:00:00.000Z" })),
    revokePlayerInviteLink: vi.fn(async () => ok(undefined)),
    acceptPlayerInviteLink: vi.fn(async () => ok({ ...master, accountId: asAccountId(playerSession.uid), role: "player" as const, status: "active" as const })),
  } as unknown as MembershipService;
}

/** Segura o botão da confirmação aberta por `ms` e solta. */
async function holdUnlink(ms: number) {
  const button = [...document.querySelectorAll('[role="dialog"] button')].find((item) => item.textContent?.includes("Segure"))!;
  vi.useFakeTimers();
  try {
    await fireEvent(button, new MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    await fireEvent(button, new MouseEvent("pointerup", { bubbles: true, button: 0 }));
  } finally { vi.useRealTimers(); }
}

describe("CollaborationPanel", () => {
  it("não atribui Brom ao jogador quando a ficha dele é Teste", async () => {
    const playerAccountId = asAccountId("8q5RwxbENyOYqGxGe4WIczdMM442");
    const membership = {
      listReceivedInvitations: vi.fn(async () => ok([])),
      listMemberships: vi.fn(async () => ok([
        { campaignId: campaign.id, accountId: asAccountId(session.uid), role: "master" as const, status: "active" as const },
        { campaignId: campaign.id, accountId: playerAccountId, role: "player" as const, status: "active" as const },
      ])),
    } as unknown as MembershipService;
    const characters = [
      { id: asUuid("00000000-0000-4000-8000-000000000021"), name: "Brom", ownerUid: session.uid, campaignId: campaign.id, revision: asRevision(1) },
      { id: asUuid("00000000-0000-4000-8000-000000000022"), name: "Teste", ownerUid: playerAccountId, campaignId: campaign.id, revision: asRevision(1) },
    ];
    const mounted = await mount(<CollaborationPanel membership={membership} session={session} campaigns={[campaign]} characters={characters} view="participants" />);
    const player = [...mounted.container.querySelectorAll("li")].find((item) => item.textContent?.includes("Ficha: Teste"));
    expect(player?.textContent).toContain("Ficha: Teste");
    expect(player?.textContent).not.toContain("Brom");
    expect(player?.textContent).not.toContain(playerAccountId);
    await mounted.unmount();
  });

  it("explica a necessidade de conta no modo local", async () => {
    const mounted = await mount(<CollaborationPanel />);
    expect(mounted.container.textContent).toContain("Entre em uma conta");
    await mounted.unmount();
  });

  it("gera e exibe link de convite sem pedir o ID da conta do jogador", async () => {
    const membership = fakeMembership();
    const mounted = await mount(<CollaborationPanel membership={membership} session={session} campaigns={[campaign]} />);
    const participantsTab = [...mounted.container.querySelectorAll('[role="tab"]')].find((item) => item.textContent?.includes("Participantes"))!;
    await fireEvent(participantsTab, new MouseEvent("click", { bubbles: true }));
    expect(mounted.container.textContent).toContain("Você");
    const button = [...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Gerar link de convite"));
    await fireEvent(button!, new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(membership.createPlayerInviteLink).toHaveBeenCalledWith({ actorId: asAccountId(session.uid), campaignId: campaign.id }));
    expect(mounted.container.textContent).toContain(`#invite=${campaign.id}.${inviteToken}`);
    expect(mounted.container.textContent).not.toContain("UID ou identificador");
    const disable = [...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Desativar link"));
    await fireEvent(disable!, new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(membership.revokePlayerInviteLink).toHaveBeenCalledWith({
      actorId: asAccountId(session.uid), campaignId: campaign.id, token: inviteToken,
    }));
    expect(mounted.container.textContent).not.toContain(inviteToken);
    expect(mounted.container.textContent).toContain("Link desativado.");
    await mounted.unmount();
  });

  it("aceita convite ao abrir o link em uma conta autenticada", async () => {
    const previousHash = window.location.hash;
    window.location.hash = `#invite=${campaign.id}.${inviteToken}`;
    const membership = fakeMembership();
    const mounted = await mount(<CollaborationPanel membership={membership} session={playerSession} campaigns={[]} view="participants" />);

    expect(mounted.container.textContent).toContain("Convite recebido");
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Aceitar convite"))!, new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(membership.acceptPlayerInviteLink).toHaveBeenCalledWith({ accountId: asAccountId(playerSession.uid), campaignId: campaign.id, token: inviteToken }));
    expect(window.location.hash).toBe("");
    await mounted.unmount();
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${previousHash}`);
  });

  it("navega as abas do mestre pelo teclado e associa cada conteúdo à sua aba", async () => {
    const membership = fakeMembership();
    const mounted = await mount(<CollaborationPanel membership={membership} session={session} campaigns={[campaign]} />);
    const tab = (name: string) => [...mounted.container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((item) => item.textContent?.includes(name))!;
    const overview = tab("Resumo");
    expect(overview.tabIndex).toBe(0);
    expect(mounted.container.querySelector(`#${overview.getAttribute("aria-controls")}`)?.getAttribute("role")).toBe("tabpanel");

    await fireEvent(overview, new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    const characters = tab("Personagens");
    expect(characters.getAttribute("aria-selected")).toBe("true");
    expect(mounted.container.ownerDocument.activeElement).toBe(characters);
    expect(mounted.container.querySelector(`#${characters.getAttribute("aria-controls")}`)?.getAttribute("aria-labelledby")).toBe(characters.id);

    await fireEvent(characters, new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    const sessions = tab("Sessões");
    expect(sessions.getAttribute("aria-selected")).toBe("true");
    expect(mounted.container.querySelector(`#${sessions.getAttribute("aria-controls")}`)?.getAttribute("role")).toBe("tabpanel");
    await mounted.unmount();
  });

  it("opera com identidade local persistente sem sessão Firebase", async () => {
    const localAccount = asAccountId("local-device-1");
    const membership = fakeMembership();
    Object.assign(membership, {
      localActor: () => ({ source: "local" as const, accountId: localAccount, email: null, displayName: "Jogador local" }),
      ensureAccount: vi.fn(async () => ok({})),
      ensureCampaignOwner: vi.fn(async () => ok({ campaignId: campaign.id, accountId: localAccount, role: "master" as const, status: "active" as const, revision: 0, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" })),
      listMemberships: vi.fn(async () => ok([{ campaignId: campaign.id, accountId: localAccount, role: "master" as const, status: "active" as const, revision: 0, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" }])),
    });
    const mounted = await mount(<CollaborationPanel membership={membership} campaigns={[campaign]} />);
    expect(mounted.container.textContent).toContain("identidade local persistente");
    const participantsTab = [...mounted.container.querySelectorAll('[role="tab"]')].find((item) => item.textContent?.includes("Participantes"))!;
    await fireEvent(participantsTab, new MouseEvent("click", { bubbles: true }));
    expect(mounted.container.textContent).toContain("Jogadores e mestre");
    expect((membership as any).ensureCampaignOwner).toHaveBeenCalled();
    await mounted.unmount();
  });

  it("mostra a classe e o nível da ficha do jogador antes de vincular", async () => {
    const membership = {
      listReceivedInvitations: vi.fn(async () => ok([])),
      listMemberships: vi.fn(async () => ok([
        { campaignId: campaign.id, accountId: asAccountId(session.uid), role: "master" as const, status: "active" as const },
        { campaignId: campaign.id, accountId: asAccountId(playerSession.uid), role: "player" as const, status: "active" as const },
      ])),
    } as unknown as MembershipService;
    const local = { id: asUuid("00000000-0000-4000-8000-000000000041"), name: "Lys", ownerUid: playerSession.uid, className: "Clérigo", classDetail: "Clérigo 3", revision: asRevision(1) };
    const mounted = await mount(<CollaborationPanel membership={membership} session={playerSession} campaigns={[campaign]} characters={[local]} view="participants" onLinkCharacter={vi.fn()} />);
    const row = [...mounted.container.querySelectorAll("li")].find((item) => item.textContent?.includes("Lys"));
    expect(row?.textContent).toContain("Clérigo 3");
    await mounted.unmount();
  });

  it("trocar a campanha na central de colaboração troca a campanha ativa do app", async () => {
    const other = { id: asUuid("00000000-0000-4000-8000-000000000002"), name: "Costa Gélida" };
    const onSelectCampaign = vi.fn();
    const mounted = await mount(<CollaborationPanel membership={fakeMembership()} session={session} campaigns={[campaign, other]} activeCampaignId={campaign.id} onSelectCampaign={onSelectCampaign} />);
    const select = mounted.container.querySelector<HTMLSelectElement>("#collaboration-campaign")!;
    select.value = String(other.id);
    await fireEvent(select, new Event("change", { bubbles: true }));
    expect(onSelectCampaign).toHaveBeenCalledWith(other.id);
    await mounted.unmount();
  });

  it("permite ao mestre vincular e desvincular ficha local", async () => {
    const membership = fakeMembership();
    const character = { id: asUuid("00000000-0000-4000-8000-000000000011"), name: "Artemis", revision: asRevision(2) };
    const onLinkCharacter = vi.fn(async () => ok(asRevision(3)));
    const onUnlinkCharacter = vi.fn(async () => ok(asRevision(4)));
    const mounted = await mount(<CollaborationPanel membership={membership} session={session} campaigns={[campaign]} characters={[character]} onLinkCharacter={onLinkCharacter} onUnlinkCharacter={onUnlinkCharacter} />);
    const charactersTab = [...mounted.container.querySelectorAll('[role="tab"]')].find((item) => item.textContent?.includes("Personagens"))!;
    await fireEvent(charactersTab, new MouseEvent("click", { bubbles: true }));
    const link = [...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Vincular"));
    await fireEvent(link!, new MouseEvent("click", { bubbles: true }));
    expect(onLinkCharacter).toHaveBeenCalledWith(character.id, campaign.id, character.revision);
    expect(mounted.container.textContent).toContain("Vinculado a esta campanha");
    const unlink = [...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Desvincular"));
    await fireEvent(unlink!, new MouseEvent("click", { bubbles: true }));
    expect(onUnlinkCharacter).not.toHaveBeenCalled();
    await holdUnlink(UNLINK_HOLD_MS);
    expect(onUnlinkCharacter).toHaveBeenCalledWith(character.id, campaign.id, asRevision(3));
    expect(mounted.container.textContent).toContain("Sem campanha");
    await mounted.unmount();
  });

  it("soltar antes do fim não desvincula, e o erro aparece na própria confirmação", async () => {
    const sheet = { id: asUuid("00000000-0000-4000-8000-000000000014"), name: "Lys", ownerUid: "outro-jogador", campaignId: campaign.id, revision: asRevision(2) };
    const onUnlinkCharacter = vi.fn(async () => err(appError.storageUnavailable("Sem conexão.")));
    const mounted = await mount(<CollaborationPanel view="characters" membership={fakeMembership()} session={session} campaigns={[campaign]} characters={[sheet]} onUnlinkCharacter={onUnlinkCharacter} />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent === "Desvincular")!, new MouseEvent("click", { bubbles: true }));
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("Lys");
    expect(dialog.textContent).toContain("continua com o jogador");
    await holdUnlink(UNLINK_HOLD_MS - 100);
    expect(onUnlinkCharacter).not.toHaveBeenCalled();
    await holdUnlink(UNLINK_HOLD_MS);
    expect(onUnlinkCharacter).toHaveBeenCalledTimes(1);
    expect(dialog.textContent).toContain("Sem conexão.");
    await mounted.unmount();
  });

  it("o mestre abre para leitura qualquer ficha do grupo, inclusive a de um jogador", async () => {
    const sheet = { id: asUuid("00000000-0000-4000-8000-000000000015"), name: "Lys", ownerUid: "outro-jogador", campaignId: campaign.id, revision: asRevision(2) };
    const onViewCharacter = vi.fn();
    const mounted = await mount(<CollaborationPanel view="characters" membership={fakeMembership()} session={session} campaigns={[campaign]} characters={[sheet]} onOpenCharacter={vi.fn()} onViewCharacter={onViewCharacter} />);
    await fireEvent(mounted.container.querySelector('button[aria-label="Ver ficha de Lys"]')!, new MouseEvent("click", { bubbles: true }));
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent === "Ver ficha")!, new MouseEvent("click", { bubbles: true }));
    expect(onViewCharacter.mock.calls).toEqual([[sheet.id], [sheet.id]]);
    expect(mounted.container.textContent).not.toContain("Editar ficha");
    await mounted.unmount();
  });

  it("protege fichas ligadas a outra campanha", async () => {
    const membership = fakeMembership();
    const otherCampaign = asUuid("00000000-0000-4000-8000-000000000012");
    const mounted = await mount(<CollaborationPanel membership={membership} session={session} campaigns={[campaign]} characters={[{ id: asUuid("00000000-0000-4000-8000-000000000013"), name: "Protegida", campaignId: otherCampaign, revision: asRevision(1) }]} onLinkCharacter={vi.fn()} />);
    const charactersTab = [...mounted.container.querySelectorAll('[role="tab"]')].find((item) => item.textContent?.includes("Personagens"))!;
    await fireEvent(charactersTab, new MouseEvent("click", { bubbles: true }));
    expect(mounted.container.textContent).toContain("ligadas a outra campanha");
    expect([...mounted.container.querySelectorAll("button")].some((item) => item.textContent?.includes("Vincular"))).toBe(false);
    await mounted.unmount();
  });

  it("o mestre edita e exclui qualquer ficha, com confirmação antes de apagar", async () => {
    const membership = fakeMembership();
    const inGroup = { id: asUuid("00000000-0000-4000-8000-000000000031"), name: "Artemis", campaignId: campaign.id, revision: asRevision(2), hitPoints: { current: 8, temporary: 0, maximum: 12 } };
    const loose = { id: asUuid("00000000-0000-4000-8000-000000000032"), name: "Solta", revision: asRevision(1) };
    const onOpenCharacter = vi.fn();
    const onDeleteCharacter = vi.fn(async () => ok(undefined));
    const playerSheet = { id: asUuid("00000000-0000-4000-8000-000000000033"), name: "DoJogador", ownerUid: "outro-jogador", campaignId: campaign.id, revision: asRevision(1), hitPoints: { current: 5, temporary: 0, maximum: 9 } };
    const mounted = await mount(<CollaborationPanel view="characters" membership={membership} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[inGroup, loose, playerSheet]} onLinkCharacter={vi.fn()} onOpenCharacter={onOpenCharacter} onDeleteCharacter={onDeleteCharacter} />);
    const buttons = (text: string) => [...mounted.container.querySelectorAll("button")].filter((item) => item.textContent?.trim().endsWith(text));
    // Só as fichas do próprio mestre têm editar/excluir; a de um jogador não.
    expect(buttons("Editar ficha")).toHaveLength(1);
    expect(mounted.container.textContent).toContain("DoJogador");
    await fireEvent(buttons("Editar ficha")[0]!, new MouseEvent("click", { bubbles: true }));
    expect(onOpenCharacter).toHaveBeenCalledWith(inGroup.id);
    await fireEvent(buttons("Editar")[0]!, new MouseEvent("click", { bubbles: true }));
    expect(onOpenCharacter).toHaveBeenCalledWith(loose.id);
    // Excluir a ficha solta: primeiro só pergunta.
    await fireEvent(buttons("Excluir").at(-1)!, new MouseEvent("click", { bubbles: true }));
    expect(onDeleteCharacter).not.toHaveBeenCalled();
    const dialog = document.body.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain("Solta");
    await fireEvent([...dialog.querySelectorAll("button")].find((item) => item.textContent === "Excluir ficha")!, new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onDeleteCharacter).toHaveBeenCalledWith(expect.objectContaining({ id: loose.id })));
    await mounted.unmount();
  });

  it("mostra somente a campanha ativa e permite ao mestre ajustar PV", async () => {
    const membership = fakeMembership();
    const character = { id: asUuid("00000000-0000-4000-8000-000000000021"), name: "Artemis", campaignId: campaign.id, revision: asRevision(2), hitPoints: { current: 8, temporary: 0, maximum: 12 } };
    const other = { id: asUuid("00000000-0000-4000-8000-000000000022"), name: "Outro grupo", campaignId: asUuid("00000000-0000-4000-8000-000000000023"), revision: asRevision(1) };
    const onUpdateCharacter = vi.fn(async () => ok({ revision: asRevision(3), hitPoints: { current: 6, temporary: 0, maximum: 12 }, armorClass: undefined, initiative: undefined, conditionIds: [], conditions: [], adjustments: [] }));
    const mounted = await mount(<CollaborationPanel view="characters" membership={membership} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[character, other]} onUpdateCharacter={onUpdateCharacter} />);
    expect(mounted.container.textContent).toContain("Artemis");
    expect(mounted.container.textContent).not.toContain("Outro grupo");
    const edit = [...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Ajustar estado"))!;
    await fireEvent(edit, new MouseEvent("click", { bubbles: true }));
    const hp = mounted.container.querySelector('[role="dialog"] input[type="number"]') as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(hp, "6");
    await fireEvent(hp, new Event("input", { bubbles: true }));
    await fireEvent(hp, new Event("focusout", { bubbles: true }));
    const done = [...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Concluir"))!;
    await fireEvent(done, new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onUpdateCharacter).toHaveBeenCalledWith(character.id, character.revision, expect.objectContaining({ hp: 6, tempHp: 0, conditionIds: [], adjustments: [], opened: { hp: 8, tempHp: 0, conditionIds: [], adjustments: [] } })));
    await vi.waitFor(() => expect(mounted.container.textContent).toContain("6 / 12"));
    await mounted.unmount();
  });

  it("aplica uma penalidade numérica com motivo à ficha da campanha", async () => {
    const membership = fakeMembership();
    const character = { id: asUuid("00000000-0000-4000-8000-000000000031"), name: "Iris", campaignId: campaign.id, revision: asRevision(1), hitPoints: { current: 10, temporary: 0, maximum: 10 }, armorClass: 15 };
    const onUpdateCharacter = vi.fn(async (_id: UpdateCharacterParameters[0], _revision: UpdateCharacterParameters[1], values: UpdateCharacterParameters[2]) => ok({ revision: asRevision(2), hitPoints: { current: 10, temporary: 0, maximum: 10 }, armorClass: 13, initiative: undefined, conditionIds: [], conditions: [], adjustments: values.adjustments }));
    const mounted = await mount(<CollaborationPanel view="characters" membership={membership} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[character]} onUpdateCharacter={onUpdateCharacter} />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Ajustar estado"))!, new MouseEvent("click", { bubbles: true }));
    const amount = mounted.container.querySelector('input[min="-20"]') as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(amount, "-2");
    await fireEvent(amount, new Event("input", { bubbles: true }));
    const reason = mounted.container.querySelector('input[placeholder^="Ex.:"]') as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(reason, "Maldição");
    await fireEvent(reason, new Event("input", { bubbles: true }));
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Adicionar ajuste"))!, new MouseEvent("click", { bubbles: true }));
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Concluir"))!, new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onUpdateCharacter).toHaveBeenCalledWith(character.id, character.revision, expect.objectContaining({ adjustments: [expect.objectContaining({ target: "armor-class", amount: -2, reason: "Maldição" })] })));
    await vi.waitFor(() => expect(mounted.container.textContent).toContain("CA 13"));
    await mounted.unmount();
  });

  it("usa a projeção persistida ao encerrar uma forma e preserva os outros cards", async () => {
    const membership = fakeMembership();
    const transformed = { id: asUuid("00000000-0000-4000-8000-000000000041"), name: "Druida", campaignId: campaign.id, revision: asRevision(4), hitPoints: { current: 8, temporary: 0, maximum: 8 } };
    const other = { id: asUuid("00000000-0000-4000-8000-000000000042"), name: "Aliado", campaignId: campaign.id, revision: asRevision(2), hitPoints: { current: 9, temporary: 0, maximum: 10 } };
    const unconsciousId = "unconscious";
    const canonical: CollaborationCharacterState = {
      revision: asRevision(5),
      hitPoints: { current: 17, temporary: 0, maximum: 17 },
      armorClass: 14,
      initiative: 2,
      conditionIds: [unconsciousId],
      conditions: ["Inconsciente"],
      adjustments: [],
    };
    const onUpdateCharacter = vi.fn(async () => ok(canonical));
    const conditionOptions: CollaborationPanelProps["conditionOptions"] = [{ name: "Inconsciente", ref: { rulesetId: asRulesetId("phb-ptbr-local-2017"), entityId: asEntityId(unconsciousId) } }];
    const mounted = await mount(<CollaborationPanel view="characters" membership={membership} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[transformed, other]} conditionOptions={conditionOptions} onUpdateCharacter={onUpdateCharacter} />);
    const transformedCard = [...mounted.container.querySelectorAll("li")].find((item) => item.textContent?.includes("Druida"))!;
    const edit = [...transformedCard.querySelectorAll("button")].find((item) => item.textContent?.includes("Ajustar estado"))!;
    await fireEvent(edit, new MouseEvent("click", { bubbles: true }));
    const apply = document.body.querySelector<HTMLButtonElement>('[role="dialog"] button[aria-label="Aplicar Inconsciente"]')!;
    await fireEvent(apply, new MouseEvent("click", { bubbles: true }));
    const done = [...document.body.querySelectorAll('[role="dialog"] button')].find((item) => item.textContent?.includes("Concluir"))!;
    await fireEvent(done, new MouseEvent("click", { bubbles: true }));

    await vi.waitFor(() => expect(onUpdateCharacter).toHaveBeenCalledWith(transformed.id, transformed.revision, expect.objectContaining({ hp: 8, tempHp: 0, conditionIds: [unconsciousId], adjustments: [] })));
    await vi.waitFor(() => expect(transformedCard.textContent).toContain("17 / 17"));
    expect(transformedCard.textContent).toContain("Inconsciente");
    expect([...mounted.container.querySelectorAll("li")].find((item) => item.textContent?.includes("Aliado"))?.textContent).toContain("9 / 10");
    await mounted.unmount();
  });

  it("salva sozinho ao ajustar o estado: o diálogo continua aberto e a próxima mudança parte da última salva", async () => {
    const membership = fakeMembership();
    const character = { id: asUuid("00000000-0000-4000-8000-000000000061"), name: "Lia", campaignId: campaign.id, revision: asRevision(4), hitPoints: { current: 10, temporary: 0, maximum: 12 } };
    const onUpdateCharacter = vi.fn(async (_id: UpdateCharacterParameters[0], _revision: UpdateCharacterParameters[1], values: UpdateCharacterParameters[2]) => ok({ revision: asRevision(5), hitPoints: { current: values.hp, temporary: values.tempHp, maximum: 12 }, armorClass: undefined, initiative: undefined, conditionIds: values.conditionIds, conditions: [], adjustments: values.adjustments }));
    const mounted = await mount(<CollaborationPanel view="characters" membership={membership} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[character]} onUpdateCharacter={onUpdateCharacter} />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Ajustar estado"))!, new MouseEvent("click", { bubbles: true }));
    const minus = [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((item) => item.textContent === "−5")!;
    await fireEvent(minus, new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onUpdateCharacter).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(onUpdateCharacter).toHaveBeenLastCalledWith(character.id, character.revision, expect.objectContaining({ hp: 5 }));
    // Diálogo continua aberto e o estado mostrado é o salvo.
    await vi.waitFor(() => expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain("Salvo automaticamente"));
    await fireEvent([...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((item) => item.textContent === "+1")!, new MouseEvent("click", { bubbles: true }));
    // Segunda mudança usa a revisão nova devolvida pelo servidor e o PV anterior como base.
    await vi.waitFor(() => expect(onUpdateCharacter).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(onUpdateCharacter).toHaveBeenLastCalledWith(character.id, asRevision(5), expect.objectContaining({ hp: 6, opened: expect.objectContaining({ hp: 5 }) }));
    await mounted.unmount();
  });

  it("não salva PV 0 enquanto o mestre apaga o campo para digitar outro número", async () => {
    const membership = fakeMembership();
    const character = { id: asUuid("00000000-0000-4000-8000-000000000071"), name: "Nora", campaignId: campaign.id, revision: asRevision(3), hitPoints: { current: 8, temporary: 0, maximum: 12 } };
    const onUpdateCharacter = vi.fn(async () => ok({ revision: asRevision(4), hitPoints: { current: 8, temporary: 0, maximum: 12 }, armorClass: undefined, initiative: undefined, conditionIds: [], conditions: [], adjustments: [] }));
    const mounted = await mount(<CollaborationPanel view="characters" membership={membership} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[character]} onUpdateCharacter={onUpdateCharacter} />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Ajustar estado"))!, new MouseEvent("click", { bubbles: true }));
    const hp = document.body.querySelector('[role="dialog"] input[type="number"]') as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(hp, "");
    await fireEvent(hp, new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(onUpdateCharacter).not.toHaveBeenCalled();
    await fireEvent(hp, new Event("focusout", { bubbles: true }));
    expect(onUpdateCharacter).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain("Pontos de vida: use um número inteiro de 0 a 12."));
    await vi.waitFor(() => expect(hp.value).toBe("8"));
    await mounted.unmount();
  });

  it("aceita PV até o teto da forma selvagem (vem do resumo, já com o máximo da forma)", async () => {
    const membership = fakeMembership();
    const character = { id: asUuid("00000000-0000-4000-8000-000000000081"), name: "Íria", campaignId: campaign.id, revision: asRevision(6), hitPoints: { current: 30, temporary: 0, maximum: 40 } };
    const onUpdateCharacter = vi.fn(async (_id: UpdateCharacterParameters[0], _revision: UpdateCharacterParameters[1], values: UpdateCharacterParameters[2]) => ok({ revision: asRevision(7), hitPoints: { current: values.hp, temporary: 0, maximum: 40 }, armorClass: undefined, initiative: undefined, conditionIds: [], conditions: [], adjustments: [] }));
    const mounted = await mount(<CollaborationPanel view="characters" membership={membership} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[character]} onUpdateCharacter={onUpdateCharacter} />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Ajustar estado"))!, new MouseEvent("click", { bubbles: true }));
    const hp = document.body.querySelector('[role="dialog"] input[type="number"]') as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(hp, "35");
    await fireEvent(hp, new Event("input", { bubbles: true }));
    await fireEvent(hp, new Event("focusout", { bubbles: true }));
    await vi.waitFor(() => expect(onUpdateCharacter).toHaveBeenCalledWith(character.id, character.revision, expect.objectContaining({ hp: 35 })), { timeout: 3000 });
    expect(document.body.querySelector('[role="dialog"]')?.textContent).not.toContain("use um número inteiro");
    await mounted.unmount();
  });

  it("mostra o PV limitado pelo servidor quando o máximo cai (exaustão), sem erro", async () => {
    const membership = fakeMembership();
    const character = { id: asUuid("00000000-0000-4000-8000-000000000091"), name: "Bia", campaignId: campaign.id, revision: asRevision(2), hitPoints: { current: 8, temporary: 0, maximum: 12 } };
    // Exaustão 4 reduz o máximo pela metade: o servidor devolve o PV já limitado a 5.
    const onUpdateCharacter = vi.fn(async () => ok({ revision: asRevision(3), hitPoints: { current: 5, temporary: 0, maximum: 5 }, armorClass: undefined, initiative: undefined, conditionIds: [], conditions: [], adjustments: [] }));
    const mounted = await mount(<CollaborationPanel view="characters" membership={membership} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[character]} onUpdateCharacter={onUpdateCharacter} />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Ajustar estado"))!, new MouseEvent("click", { bubbles: true }));
    await fireEvent([...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((item) => item.textContent === "Cheio")!, new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(onUpdateCharacter).toHaveBeenCalledWith(character.id, character.revision, expect.objectContaining({ hp: 12 })), { timeout: 3000 });
    await vi.waitFor(() => expect((document.body.querySelector('[role="dialog"] input[type="number"]') as HTMLInputElement).value).toBe("5"));
    expect(document.body.querySelector('[role="dialog"]')?.textContent).not.toContain("use um número inteiro");
    await vi.waitFor(() => expect(mounted.container.textContent).toContain("5 / 5"));
    await mounted.unmount();
  });

  describe("explicações de regra fixadas no diálogo do mestre", () => {
    const pinOptions = [
      { name: "Amedrontado", ref: { rulesetId: asRulesetId("phb-ptbr-local-2017"), entityId: asEntityId("frightened") } },
      { name: "Cego", ref: { rulesetId: asRulesetId("phb-ptbr-local-2017"), entityId: asEntityId("blinded") } },
      { name: "Enfeitiçado", ref: { rulesetId: asRulesetId("phb-ptbr-local-2017"), entityId: asEntityId("charmed") } },
    ];
    const pinnedCharacter = (conditionIds: string[]) => ({ id: asUuid("00000000-0000-4000-8000-0000000000a1"), name: "Dara", campaignId: campaign.id, revision: asRevision(2), hitPoints: { current: 8, temporary: 0, maximum: 12 }, conditionIds, conditions: conditionIds });
    const wideScreen = () => {
      const original = window.matchMedia;
      window.matchMedia = ((query: string) => ({ matches: query.includes("min-width"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
      return () => { window.matchMedia = original; };
    };
    const openFor = async (conditionIds: string[]) => {
      const mounted = await mount(<CollaborationPanel view="characters" membership={fakeMembership()} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[pinnedCharacter(conditionIds)]} conditionOptions={pinOptions} onUpdateCharacter={vi.fn(async () => ok(undefined as never))} />);
      await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Ajustar estado"))!, new MouseEvent("click", { bubbles: true }));
      return mounted;
    };
    const addChip = (name: string) => document.body.querySelector<HTMLButtonElement>(`[role="dialog"] button[aria-label="Aplicar ${name}"]`)!;
    const activeName = (name: string) => [...document.body.querySelectorAll<HTMLElement>('[role="dialog"] span')].find((item) => item.textContent === name)!;
    const asides = () => [...document.body.querySelectorAll("aside")];

    it("botão direito fixa à direita, o segundo à esquerda, e o terceiro tira o da direita para flutuante", async () => {
      const restore = wideScreen();
      try {
        const mounted = await openFor([]);
        const first = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
        await fireEvent(addChip("Amedrontado"), first);
        expect(first.defaultPrevented).toBe(true);
        await vi.waitFor(() => expect(asides()[0]?.textContent).toContain("Amedrontado"));
        await fireEvent(addChip("Cego"), new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(asides()).toHaveLength(2));
        expect(asides()[0]?.textContent).toContain("Amedrontado");
        expect(asides()[1]?.textContent).toContain("Cego");
        await fireEvent(addChip("Enfeitiçado"), new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(document.body.querySelector('section[aria-label="Regra · Amedrontado"]')).not.toBeNull());
        expect(asides()[0]?.textContent).toContain("Enfeitiçado");
        expect(asides()[1]?.textContent).toContain("Cego");
        await mounted.unmount();
      } finally { restore(); }
    });

    it("botão do meio fixa a explicação e não aplica a condição", async () => {
      const restore = wideScreen();
      try {
        const mounted = await openFor([]);
        await fireEvent(addChip("Cego"), new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }));
        await vi.waitFor(() => expect(asides()[0]?.textContent).toContain("Cego"));
        expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain("Nenhuma condição ativa.");
        await mounted.unmount();
      } finally { restore(); }
    });

    it("remover uma condition ativa tira a explicação dela", async () => {
      const restore = wideScreen();
      try {
        const mounted = await openFor(["blinded"]);
        await fireEvent(activeName("Cego"), new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(asides()[0]?.textContent).toContain("Cego"));
        await fireEvent(document.body.querySelector<HTMLButtonElement>('[role="dialog"] button[aria-label="Remover Cego"]')!, new MouseEvent("click", { bubbles: true }));
        await vi.waitFor(() => expect(asides()).toHaveLength(0));
        await mounted.unmount();
      } finally { restore(); }
    });

    it("pede o texto da regra ao provider do compêndio (título da condição, como na aba Regras)", async () => {
      const restore = wideScreen();
      const { RuleLookupProvider } = await import("@features/compendium");
      const lookup = vi.fn(() => undefined);
      try {
        const mounted = await mount(
          <RuleLookupProvider lookup={lookup}>
            <CollaborationPanel view="characters" membership={fakeMembership()} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[pinnedCharacter([])]} conditionOptions={pinOptions} onUpdateCharacter={vi.fn(async () => ok(undefined as never))} />
          </RuleLookupProvider>,
        );
        await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Ajustar estado"))!, new MouseEvent("click", { bubbles: true }));
        await fireEvent(addChip("Amedrontado"), new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
        await vi.waitFor(() => expect(lookup).toHaveBeenCalledWith(expect.objectContaining({ category: "condition", title: "Amedrontado" })));
        await vi.waitFor(() => expect(asides()[0]?.textContent).toContain("Este catálogo ainda não tem o texto desta regra."));
        await mounted.unmount();
      } finally { restore(); }
    });

    it("sem tela larga, o botão direito continua com o menu do navegador e nada fica fixado", async () => {
      const mounted = await openFor([]);
      const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      await fireEvent(addChip("Cego"), event);
      expect(event.defaultPrevented).toBe(false);
      expect(asides()).toHaveLength(0);
      await mounted.unmount();
    });
  });

  it("mantém os cards e o formulário se o salvamento do estado falhar", async () => {
    const membership = fakeMembership();
    const character = { id: asUuid("00000000-0000-4000-8000-000000000051"), name: "Artemis", campaignId: campaign.id, revision: asRevision(2), hitPoints: { current: 8, temporary: 0, maximum: 12 } };
    const other = { id: asUuid("00000000-0000-4000-8000-000000000052"), name: "Outro", campaignId: campaign.id, revision: asRevision(1), hitPoints: { current: 9, temporary: 0, maximum: 10 } };
    const onUpdateCharacter = vi.fn(async () => err({ code: "validation-error" as const, field: "hp", message: "Falha ao salvar estado." }));
    const mounted = await mount(<CollaborationPanel view="characters" membership={membership} session={session} campaigns={[campaign]} activeCampaignId={campaign.id} characters={[character, other]} onUpdateCharacter={onUpdateCharacter} />);
    const characterCard = [...mounted.container.querySelectorAll("li")].find((item) => item.textContent?.includes("Artemis"))!;
    await fireEvent([...characterCard.querySelectorAll("button")].find((item) => item.textContent?.includes("Ajustar estado"))!, new MouseEvent("click", { bubbles: true }));
    await fireEvent([...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((item) => item.textContent === "−1")!, new MouseEvent("click", { bubbles: true }));
    await fireEvent([...document.body.querySelectorAll('[role="dialog"] button')].find((item) => item.textContent?.includes("Concluir"))!, new MouseEvent("click", { bubbles: true }));

    await vi.waitFor(() => expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain("Falha ao salvar estado."));
    expect(mounted.container.textContent).toContain("8 / 12");
    expect(mounted.container.textContent).toContain("9 / 10");
    await mounted.unmount();
  });
});
