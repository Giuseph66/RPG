import { describe, expect, it, vi } from "vitest";
import { fireEvent, mount } from "@components/ui/testUtils";
import { JourneyCampaign } from "./JourneyCampaign";

describe("JourneyCampaign", () => {
  it("separa o catálogo em aba Criaturas e mantém Elenco sem catálogo", async () => {
    const onTabChange = vi.fn();
    const mounted = await mount(<JourneyCampaign campaigns={[]} creaturesPanel={<p>Gerenciamento do Elenco</p>} creaturesCatalogPanel={<p>Catálogo completo</p>} onTabChange={onTabChange} />);
    const tabs = [...mounted.container.querySelectorAll('[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toContain("Criaturas");
    await fireEvent(tabs.find((tab) => tab.textContent === "Elenco")!, new MouseEvent("click", { bubbles: true }));
    expect(mounted.container.textContent).toContain("Gerenciamento do Elenco");
    expect(mounted.container.textContent).not.toContain("Catálogo completo");
    await fireEvent(tabs.find((tab) => tab.textContent === "Criaturas")!, new MouseEvent("click", { bubbles: true }));
    expect(mounted.container.textContent).toContain("Catálogo completo");
    expect(onTabChange).toHaveBeenLastCalledWith("creatures");
    await mounted.unmount();
  });

  it("não oferece Criaturas só por a campanha reconhecer papel de mestre", async () => {
    const mounted = await mount(<JourneyCampaign campaigns={[]} role="master" creaturesPanel={<p>Gerenciamento do Elenco</p>} />);
    expect([...mounted.container.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)).not.toContain("Criaturas");
    await mounted.unmount();
  });

  it("mostra a aba Itens só para o mestre, com o número de sugestões pendentes", async () => {
    const onTabChange = vi.fn();
    const mounted = await mount(<JourneyCampaign campaigns={[]} role="master" itemsPanel={<p>Gestão de itens</p>} itemsPending={2} onTabChange={onTabChange} />);
    const tab = [...mounted.container.querySelectorAll('[role="tab"]')].find((candidate) => candidate.textContent === "Itens (2)")!;
    expect(tab).toBeTruthy();
    expect(mounted.container.textContent).not.toContain("Gestão de itens");
    await fireEvent(tab, new MouseEvent("click", { bubbles: true }));
    expect(mounted.container.textContent).toContain("Gestão de itens");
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
