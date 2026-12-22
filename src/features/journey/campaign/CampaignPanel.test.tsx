import { describe, expect, it, vi } from "vitest";
import { act } from "react";

import { fireEvent, mount } from "@components/ui/testUtils";

import { CampaignPanel, CampaignRecords, JourneyCampaign } from "./index";

/** FileReader termina fora do ciclo do React: espera dentro de act para as atualizações de estado entrarem na tela. */
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 120)); });

const campaigns = [{ id: "one", name: "Costa", description: "Uma campanha" }, { id: "two", name: "Ruínas" }];

describe("CampaignPanel", () => {
  it("requests a guarded switch when a draft is pending", async () => {
    const onIntent = vi.fn();
    const { container, unmount } = await mount(<CampaignPanel campaigns={campaigns} activeCampaignId="one" draftPending onIntent={onIntent} />);
    const selector = container.querySelector('select[aria-label="Campanha ativa"]') as HTMLSelectElement;
    selector.value = "two";
    await fireEvent(selector, new Event("change", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledWith({ kind: "switch-campaign", campaignId: "two" });
    await unmount();
  });

  it("does not delete when exclusion is canceled and requires backup confirmation", async () => {
    const onIntent = vi.fn();
    const { container, unmount } = await mount(<CampaignPanel campaigns={campaigns} activeCampaignId="one" onIntent={onIntent} />);
    const remove = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Excluir campanha")) as HTMLButtonElement;
    await fireEvent(remove, new MouseEvent("click", { bubbles: true }));
    const cancel = Array.from(document.body.querySelectorAll("button")).find((button) => button.textContent?.includes("Cancelar")) as HTMLButtonElement;
    expect(cancel).toBeDefined();
    await fireEvent(cancel, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).not.toHaveBeenCalled();
    await unmount();
  });

  it("edita nome e descrição da campanha ativa e esconde o botão de quem não pode editar", async () => {
    const onIntent = vi.fn();
    const { container, unmount } = await mount(<CampaignPanel campaigns={campaigns} activeCampaignId="one" onIntent={onIntent} />);
    const edit = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Editar campanha")) as HTMLButtonElement;
    await fireEvent(edit, new MouseEvent("click", { bubbles: true }));
    const name = document.body.querySelector('input[required]') as HTMLInputElement;
    expect(name.value).toBe("Costa");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(name, "Costa Partida");
    await fireEvent(name, new Event("input", { bubbles: true }));
    const save = Array.from(document.body.querySelectorAll("button")).find((button) => button.textContent?.includes("Salvar campanha")) as HTMLButtonElement;
    await fireEvent(save, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledWith({ kind: "update-campaign", campaignId: "one", name: "Costa Partida", description: "Uma campanha" });
    await unmount();
    const player = await mount(<CampaignPanel campaigns={campaigns} activeCampaignId="one" canDelete={false} onIntent={onIntent} />);
    expect(player.container.textContent).not.toContain("Editar campanha");
    await player.unmount();
  });

  it("só exclui depois de marcar a confirmação, oferece o backup e manda o alcance escolhido", async () => {
    const onIntent = vi.fn();
    const backup = { exportCampaign: vi.fn(async () => ({ ok: true as const, value: undefined })), inspect: vi.fn(), importInspected: vi.fn() };
    const { container, unmount } = await mount(<CampaignPanel campaigns={campaigns} activeCampaignId="one" backup={backup} onIntent={onIntent} />);
    await fireEvent(Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Excluir campanha")) as HTMLButtonElement, new MouseEvent("click", { bubbles: true }));
    const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement;
    const confirm = () => Array.from(dialog().querySelectorAll("button")).find((button) => button.textContent?.includes("Excluir campanha")) as HTMLButtonElement;
    // Sem marcar, o botão fica travado.
    expect(confirm().getAttribute("aria-disabled")).toBe("true");
    // Backup à mão: baixa a campanha aberta.
    await fireEvent(Array.from(dialog().querySelectorAll("button")).find((button) => button.textContent?.includes("Baixar backup")) as HTMLButtonElement, new MouseEvent("click", { bubbles: true }));
    expect(backup.exportCampaign).toHaveBeenCalledWith("one");
    // Escolhe "só a campanha" e marca a confirmação.
    await fireEvent(dialog().querySelector('input[type="radio"][value="campaign-only"]') as HTMLInputElement, new MouseEvent("click", { bubbles: true }));
    await fireEvent(dialog().querySelector('input[type="checkbox"]') as HTMLInputElement, new MouseEvent("click", { bubbles: true }));
    expect(confirm().getAttribute("aria-disabled")).toBeNull();
    await fireEvent(confirm(), new MouseEvent("click", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledWith({ kind: "delete-campaign", campaignId: "one", scope: "campaign-only", backupConfirmed: true });
    await unmount();
  });

  it("cria campanha nova a partir de um arquivo de backup e abre a campanha criada", async () => {
    const onIntent = vi.fn();
    const backup = {
      exportCampaign: vi.fn(),
      inspect: vi.fn(async () => ({ ok: true as const, value: { name: "Costa Partida", counts: { characters: 2, sessions: 3, maps: 1 }, warnings: [] } })),
      importInspected: vi.fn(async () => ({ ok: true as const, value: { campaignId: "novo-id" } })),
    };
    const { container, unmount } = await mount(<CampaignPanel campaigns={campaigns} activeCampaignId="one" backup={backup} onIntent={onIntent} />);
    await fireEvent(Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Nova campanha")) as HTMLButtonElement, new MouseEvent("click", { bubbles: true }));
    const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement;
    await fireEvent(Array.from(dialog().querySelectorAll("button")).find((button) => button.textContent?.includes("Importar backup")) as HTMLButtonElement, new MouseEvent("click", { bubbles: true }));
    const create = () => Array.from(dialog().querySelectorAll("button")).find((button) => button.textContent?.includes("Criar a partir do arquivo")) as HTMLButtonElement;
    expect(create().getAttribute("aria-disabled")).toBe("true");
    const input = dialog().querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['{"format":"x"}'], "costa.json", { type: "application/json" });
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await fireEvent(input, new Event("change", { bubbles: true }));
    await settle();
    expect(backup.inspect).toHaveBeenCalledWith('{"format":"x"}');
    expect(dialog().textContent).toContain("Costa Partida");
    expect(dialog().textContent).toContain("3 sessões");
    expect(dialog().textContent).toContain("2 personagens");
    expect(create().getAttribute("aria-disabled")).toBeNull();
    await fireEvent(create(), new MouseEvent("click", { bubbles: true }));
    await settle();
    expect(backup.importInspected).toHaveBeenCalled();
    expect(onIntent).toHaveBeenCalledWith({ kind: "select-campaign", campaignId: "novo-id" });
    await unmount();
  });

  it("mostra o erro do arquivo inválido e não deixa criar", async () => {
    const backup = { exportCampaign: vi.fn(), inspect: vi.fn(async () => ({ ok: false as const, message: "JSON inválido." })), importInspected: vi.fn() };
    const { container, unmount } = await mount(<CampaignPanel campaigns={campaigns} activeCampaignId="one" backup={backup} onIntent={vi.fn()} />);
    await fireEvent(Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Nova campanha")) as HTMLButtonElement, new MouseEvent("click", { bubbles: true }));
    const dialog = () => document.body.querySelector('[role="dialog"]') as HTMLElement;
    await fireEvent(Array.from(dialog().querySelectorAll("button")).find((button) => button.textContent?.includes("Importar backup")) as HTMLButtonElement, new MouseEvent("click", { bubbles: true }));
    const input = dialog().querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [new File(["oi"], "ruim.json")], configurable: true });
    await fireEvent(input, new Event("change", { bubbles: true }));
    await settle();
    expect(dialog().textContent).toContain("JSON inválido.");
    expect((Array.from(dialog().querySelectorAll("button")).find((button) => button.textContent?.includes("Criar a partir do arquivo")) as HTMLButtonElement).getAttribute("aria-disabled")).toBe("true");
    await unmount();
  });

  it("keeps mission completion as an explicit intent", async () => {
    const onIntent = vi.fn();
    const timestamp = "2026-01-01T00:00:00.000Z" as never;
    const { container, unmount } = await mount(<CampaignRecords quests={[{ id: "quest" as never, title: "Ponte", description: "Encontrar", status: "active", linkedEntityIds: [], createdAt: timestamp, updatedAt: timestamp }]} onIntent={onIntent} />);
    const complete = Array.from(container.querySelectorAll("button")).find((button) => button.textContent?.includes("Concluir")) as HTMLButtonElement;
    await fireEvent(complete, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledWith({ kind: "complete-quest", questId: "quest" });
    await unmount();
  });

  it("allows the coordinator to create and edit objectives and missions", async () => {
    const onIntent = vi.fn();
    const timestamp = "2026-01-01T00:00:00.000Z" as never;
    const quest = { id: "quest" as never, title: "Ponte", description: "Encontrar", status: "active" as const, linkedEntityIds: [], createdAt: timestamp, updatedAt: timestamp };
    const { container, unmount } = await mount(<CampaignRecords objectives={["Chegar ao norte"]} quests={[quest]} onIntent={onIntent} />);
    const objectiveInput = container.querySelectorAll("form")[0]!.querySelector("input") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(objectiveInput, "Salvar a vila");
    await fireEvent(objectiveInput, new Event("input", { bubbles: true }));
    await fireEvent(container.querySelectorAll("form")[0]!.querySelector('button[type="submit"]')!, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledWith({ kind: "create-objective", text: "Salvar a vila" });

    const editObjective = [...container.querySelectorAll("button")].find((button) => button.textContent === "Editar") as HTMLButtonElement;
    await fireEvent(editObjective, new MouseEvent("click", { bubbles: true }));
    const objectiveEditInput = container.querySelectorAll("form")[0]!.querySelector("input") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(objectiveEditInput, "Proteger a vila");
    await fireEvent(objectiveEditInput, new Event("input", { bubbles: true }));
    await fireEvent(container.querySelectorAll("form")[0]!.querySelector('button[type="submit"]')!, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledWith({ kind: "update-objective", index: 0, text: "Proteger a vila" });

    const title = container.querySelectorAll("form")[1]!.querySelector("input") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(title, "Abrir o portão");
    await fireEvent(title, new Event("input", { bubbles: true }));
    await fireEvent(container.querySelectorAll("form")[1]!.querySelector('button[type="submit"]')!, new MouseEvent("click", { bubbles: true }));
    expect(onIntent).toHaveBeenCalledWith({ kind: "create-quest", title: "Abrir o portão", description: "" });
    await unmount();
  });

  it("keeps players away from mission completion and campaign deletion", async () => {
    const timestamp = "2026-01-01T00:00:00.000Z" as never;
    const records = await mount(<CampaignRecords quests={[{ id: "quest" as never, title: "Ponte", description: "Encontrar", status: "active", linkedEntityIds: [], createdAt: timestamp, updatedAt: timestamp }]} />);
    expect(records.container.textContent).not.toContain("Concluir");
    await records.unmount();
    const panel = await mount(<CampaignPanel campaigns={campaigns} activeCampaignId="one" canDelete={false} sectionLinks={["map", "journal", "npcs"]} metrics={[{ label: "Encontros", value: 2 }]} onIntent={vi.fn()} />);
    expect(panel.container.textContent).not.toContain("Excluir campanha");
    expect(panel.container.textContent).not.toContain("Sessões");
    expect(panel.container.textContent).toContain("Encontros2");
    await panel.unmount();
  });

  it("expõe Participantes ao jogador para vincular somente a própria ficha", async () => {
    const mounted = await mount(<JourneyCampaign campaigns={campaigns} role="player" requestedTabId="participants" participantsPanel={<p>Minha ficha na campanha</p>} />);
    const selected = mounted.container.querySelector('[role="tab"][aria-selected="true"]');
    expect(selected?.textContent).toContain("Participantes");
    expect(mounted.container.textContent).toContain("Minha ficha na campanha");
    // O jogador acompanha as sessões (só leitura), mas só a aba escolhida fica visível.
    expect([...mounted.container.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)).toContain("Sessões");
    const hidden = [...mounted.container.querySelectorAll('[role="tabpanel"][hidden]')];
    expect(hidden.some((panel) => panel.textContent?.includes("Minha ficha na campanha"))).toBe(false);
    await mounted.unmount();
  });
});
