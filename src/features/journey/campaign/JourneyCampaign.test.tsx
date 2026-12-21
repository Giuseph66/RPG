import { describe, expect, it, vi } from "vitest";
import { fireEvent, mount } from "@components/ui/testUtils";
import { JourneyCampaign } from "./JourneyCampaign";

describe("JourneyCampaign", () => {
  it("não tem aba Criaturas, nem para o mestre: o catálogo é aberto de dentro do Elenco", async () => {
    const mounted = await mount(<JourneyCampaign campaigns={[]} role="master" creaturesPanel={<p>Gerenciamento do Elenco</p>} requestedTabId="creatures" />);
    const tabs = [...mounted.container.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent);
    expect(tabs).toContain("Elenco");
    expect(tabs).not.toContain("Criaturas");
    // Um link antigo para a aba não abre uma tela em branco.
    expect(mounted.container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("Visão geral");
    await mounted.unmount();
    const player = await mount(<JourneyCampaign campaigns={[]} role="player" creaturesPanel={<p>Seu Elenco</p>} />);
    expect([...player.container.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)).not.toContain("Criaturas");
    await player.unmount();
  });

  it("mostra a aba Itens só para o mestre, com o número de sugestões pendentes", async () => {
    const onTabChange = vi.fn();
    const mounted = await mount(<JourneyCampaign campaigns={[]} role="master" itemsPanel={<p>Gestão de itens</p>} itemsPending={2} onTabChange={onTabChange} />);
    const tab = [...mounted.container.querySelectorAll('[role="tab"]')].find((candidate) => candidate.textContent === "Itens (2)")!;
    expect(tab).toBeTruthy();
    // A aba fica montada desde a abertura da Jornada, mas escondida até ser escolhida.
    const panel = () => [...mounted.container.querySelectorAll('[role="tabpanel"]')].find((candidate) => candidate.textContent?.includes("Gestão de itens"));
    expect(panel()?.hasAttribute("hidden")).toBe(true);
    await fireEvent(tab, new MouseEvent("click", { bubbles: true }));
    expect(panel()?.hasAttribute("hidden")).toBe(false);
    expect(onTabChange).toHaveBeenLastCalledWith("items");
    await mounted.unmount();
  });

  it("o nome da aba não leva contador quando não há sugestão pendente", async () => {
    const mounted = await mount(<JourneyCampaign campaigns={[]} role="master" itemsPanel={<p>Gestão de itens</p>} />);
    expect([...mounted.container.querySelectorAll('[role="tab"]')].map((candidate) => candidate.textContent)).toContain("Itens");
    await mounted.unmount();
  });

  it("jogador não vê a aba Itens nem abre por URL, mesmo que o painel chegue", async () => {
    const mounted = await mount(<JourneyCampaign campaigns={[]} role="player" requestedTabId="items" itemsPanel={<p>Gestão de itens</p>} />);
    expect([...mounted.container.querySelectorAll('[role="tab"]')].map((candidate) => candidate.textContent)).not.toContain("Itens");
    expect(mounted.container.textContent).not.toContain("Gestão de itens");
    await mounted.unmount();
  });

  it("sem painel de itens a aba não existe", async () => {
    const mounted = await mount(<JourneyCampaign campaigns={[]} role="master" />);
    expect([...mounted.container.querySelectorAll('[role="tab"]')].map((candidate) => candidate.textContent)).not.toContain("Itens");
    await mounted.unmount();
  });
});
