import { describe, expect, it } from "vitest";
import type { CreatureStatBlock } from "@domain/creatures";
import { click, fireEvent, mount } from "@components/ui/testUtils";
import { asCentimeters } from "@domain/contracts/primitives";
import { StatBlock } from "./StatBlock";

const syntheticBeast: CreatureStatBlock = {
  id: "synthetic-wolf" as CreatureStatBlock["id"],
  name: "Lobo de teste",
  creatureType: "beast",
  size: "medium",
  tags: ["teste", "monster-manual-appendix-a"],
  armorClass: 13,
  hitPoints: { average: 11, hitDice: "2d8+2" },
  speeds: { walkCm: asCentimeters(4000), swimCm: asCentimeters(2000), flyCm: asCentimeters(6000), sourceText: "Escavação 3 m" },
  abilityScores: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
  challengeRating: { numerator: 1, denominator: 4 },
  sourceRefs: [{ sourceId: "manual-dos-monstros-apendice-a" as never, chapter: "Apêndice A: Criaturas Diversas", printedPage: 1 }],
  bonusActions: [{ id: "bonus", name: "Investida", description: "Move-se até o alvo." }],
  reactions: [{ id: "reaction", name: "Esquiva", description: "Afasta-se do perigo." }],
  legendaryActions: { actionsPerTurn: 2, actions: [{ id: "legend", name: "Uivo", description: "Emite um uivo." }] },
  lairActions: [{ id: "lair", name: "Névoa", description: "A névoa cobre a clareira." }],
  regionalEffects: [{ id: "regional", name: "Rastros", description: "Rastros aparecem no bosque." }],
  additionalInfo: { habitat: "Bosque de teste", equipment: "Coleira de couro" },
  sourceText: { "Nota da fonte": "Valor literal de teste" },
};

describe("StatBlock", () => {
  it("renderiza imagem HTTPS, não reserva placeholder e permite recuperação após falha", async () => {
    const withImage = { ...syntheticBeast, image: { src: "https://raw.githubusercontent.com/CapsE/FreeTokens/main/images/Wolf.png", origin: "remote" as const, alt: "Lobo em um bosque", attribution: "CapsE / FreeTokens" } };
    const rendered = await mount(<StatBlock creature={withImage} />);
    const image = rendered.container.querySelector("img");
    expect(image?.getAttribute("src")).toBe("https://raw.githubusercontent.com/CapsE/FreeTokens/main/images/Wolf.png");
    expect(image?.getAttribute("alt")).toBe("Lobo em um bosque");
    expect(image?.getAttribute("loading")).toBe("eager");
    expect(image?.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(rendered.container.textContent).toContain("CapsE / FreeTokens");
    await fireEvent(image!, new Event("error"));
    expect(rendered.container.querySelector("img")).toBeNull();
    expect(rendered.container.querySelector('[data-testid="creature-image-fallback"]')).toBeNull();
    expect(rendered.container.textContent).toContain("Tentar carregar imagem novamente");

    await fireEvent(rendered.container.querySelector("button")!, new MouseEvent("click", { bubbles: true }));
    const manuallyRetriedImage = rendered.container.querySelector("img");
    expect(manuallyRetriedImage?.getAttribute("src")).toBe("https://raw.githubusercontent.com/CapsE/FreeTokens/main/images/Wolf.png");
    await fireEvent(manuallyRetriedImage!, new Event("error"));
    expect(rendered.container.querySelector("img")).toBeNull();

    await fireEvent(window, new Event("online"));
    const retriedImage = rendered.container.querySelector("img");
    expect(retriedImage?.getAttribute("src")).toBe("https://raw.githubusercontent.com/CapsE/FreeTokens/main/images/Wolf.png");
    await fireEvent(retriedImage!, new Event("load"));
    expect(rendered.container.textContent).not.toContain("Tentar carregar imagem novamente");
    await rendered.unmount();

    const withoutImage = await mount(<StatBlock creature={syntheticBeast} />);
    expect(withoutImage.container.querySelector("img")).toBeNull();
    expect(withoutImage.container.querySelector("button")).toBeNull();
    expect(withoutImage.container.querySelector('[data-testid="creature-image-fallback"]')).toBeNull();
    await withoutImage.unmount();
  });

  it("na visão do mestre mostra modificadores, os seis testes de resistência e todas as perícias somados", async () => {
    const block = { ...syntheticBeast, savingThrows: { dex: 4 }, skills: { perception: 3, stealth: 6 } };
    const rendered = await mount(<StatBlock creature={block} rollBonuses />);
    const table = rendered.container.querySelector('[aria-label="Atributos e testes de resistência"]')!;
    const saves = [...table.querySelectorAll("tbody tr:last-child td")];
    // Publicado (DES +4) vem marcado; os demais usam o modificador do atributo.
    expect(saves.map((cell) => cell.textContent)).toEqual(["+1", "+4 (proficiente)", "+1", "-4", "+1", "-2"]);
    expect(saves.filter((cell) => cell.getAttribute("data-tone") === "proficient")).toHaveLength(1);
    expect([...table.querySelectorAll("tbody tr:first-child td span:last-child")].map((cell) => cell.textContent)).toEqual(["+1", "+2", "+1", "-4", "+1", "-2"]);
    const skills = [...rendered.container.querySelectorAll('[aria-label="Perícias"] li')];
    expect(skills).toHaveLength(18);
    const skill = (name: string) => skills.find((item) => item.textContent?.startsWith(name))!;
    expect(skill("Furtividade").querySelector("strong")?.textContent).toBe("+6");
    expect(skill("Furtividade").getAttribute("data-tone")).toBe("proficient");
    expect(skill("Atletismo").querySelector("strong")?.textContent).toBe("+1");
    expect(skill("Arcanismo").querySelector("strong")?.textContent).toBe("-4");
    // Sem duplicar as linhas do livro, que a tabela e a grade já cobrem.
    expect(rendered.container.textContent).not.toContain("Testes de resistência");
    await rendered.unmount();
  });

  it("na visão do mestre marca valor abaixo do modificador como penalidade", async () => {
    // SAB 12 (+1): resistência −2 e Percepção −1 são penalidades, não proficiência.
    const rendered = await mount(<StatBlock creature={{ ...syntheticBeast, savingThrows: { wis: -2 }, skills: { perception: -1 } }} rollBonuses />);
    const wisdom = rendered.container.querySelectorAll('[aria-label="Atributos e testes de resistência"] tbody tr:last-child td')[4]!;
    expect(wisdom.getAttribute("data-tone")).toBe("penalty");
    expect(wisdom.textContent).toBe("-2 (penalidade)");
    const perception = [...rendered.container.querySelectorAll('[aria-label="Perícias"] li')].find((item) => item.textContent?.startsWith("Percepção"))!;
    expect(perception.getAttribute("data-tone")).toBe("penalty");
    expect(rendered.container.textContent).toContain("penalidade");
    await rendered.unmount();
  });

  it("fora da visão do mestre mantém o formato do livro", async () => {
    const rendered = await mount(<StatBlock creature={{ ...syntheticBeast, savingThrows: { dex: 4 }, skills: { perception: 3 } }} />);
    expect(rendered.container.querySelector('[aria-label="Perícias"]')).toBeNull();
    expect(rendered.container.textContent).toContain("Testes de resistência DES +4");
    expect(rendered.container.textContent).toContain("Perícias Percepção +3");
    await rendered.unmount();
  });

  it("renderiza o bloco suplementar sem perder campos e sinaliza movimento indisponível", async () => {
    const { container, unmount } = await mount(<StatBlock creature={syntheticBeast} hitPointsOverride={{ current: 8, maximum: 11 }} hiddenSpeeds={["flyCm", "swimCm"]} />);
    const text = container.textContent ?? "";
    expect(text).toContain("Lobo de teste");
    expect(text).toContain("8/11 (2d8+2)");
    expect(text).toContain("Ações bônus");
    expect(text).toContain("Investida");
    expect(text).toContain("Reações");
    expect(text).toContain("Ações lendárias (2 por turno)");
    expect(text).toContain("Ações de covil");
    expect(text).toContain("Efeitos regionais");
    expect(text).toContain("Coleira de couro");
    expect(text).toContain("Valor literal de teste");
    expect(text).toContain("Deslocamento: 40 m");
    expect(text).not.toContain("Deslocamento Deslocamento:");
    expect(text).toContain("Apêndice A: Criaturas Diversas");
    expect(text).not.toContain("monster-manual-appendix-a");
    expect(text).not.toContain("Voo: 60 m");
    expect(text).not.toContain("Natação: 20 m");
    expect(text).toContain("voo e natação indisponíveis nesta forma");
    await unmount();
  });

  it("abre a arte inteira por cima do bloco e fecha só ela", async () => {
    const withImage = { ...syntheticBeast, image: { src: "https://images.example/wolf.png", origin: "remote" as const, attribution: "Fonte de teste" } };
    const rendered = await mount(<StatBlock creature={withImage} embedded />);
    const expand = rendered.container.querySelector<HTMLButtonElement>(`button[aria-label="Ver imagem inteira de ${syntheticBeast.name}"]`);
    expect(expand).not.toBeNull();
    await click(expand!);
    const viewer = document.body.querySelector("[role='dialog']");
    expect(viewer?.querySelector("h2")?.textContent).toBe(syntheticBeast.name);
    expect(viewer?.querySelector("img")?.getAttribute("src")).toBe("https://images.example/wolf.png");
    await click(viewer!.querySelector<HTMLButtonElement>("button[aria-label='Fechar']")!);
    expect(document.body.querySelector("[role='dialog']")).toBeNull();
    expect(rendered.container.querySelector("article")).not.toBeNull();
    await rendered.unmount();
  });

  it("mostra o retrato que já estava em cache, sem esperar um evento de carga que não vem", async () => {
    const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "complete");
    const naturalWidth = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "naturalWidth");
    Object.defineProperty(HTMLImageElement.prototype, "complete", { configurable: true, get: () => true });
    Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", { configurable: true, get: () => 512 });
    try {
      const withImage = { ...syntheticBeast, image: { src: "https://images.example/cached.png", origin: "remote" as const } };
      const rendered = await mount(<StatBlock creature={withImage} embedded />);
      const avatar = rendered.container.querySelector(`button[aria-label="Ver imagem inteira de ${syntheticBeast.name}"]`);
      expect(avatar?.hasAttribute("data-loading")).toBe(false);
      await rendered.unmount();
    } finally {
      if (complete) Object.defineProperty(HTMLImageElement.prototype, "complete", complete); else delete (HTMLImageElement.prototype as { complete?: boolean }).complete;
      if (naturalWidth) Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", naturalWidth); else delete (HTMLImageElement.prototype as { naturalWidth?: number }).naturalWidth;
    }
  });

  it("tira o selo de espera quando a arte termina de carregar", async () => {
    const withImage = { ...syntheticBeast, image: { src: "https://images.example/slow.png", origin: "remote" as const } };
    const rendered = await mount(<StatBlock creature={withImage} embedded />);
    const avatar = rendered.container.querySelector(`button[aria-label="Ver imagem inteira de ${syntheticBeast.name}"]`)!;
    expect(avatar.hasAttribute("data-loading")).toBe(true);
    await fireEvent(avatar.querySelector("img")!, new Event("load"));
    expect(avatar.hasAttribute("data-loading")).toBe(false);
    await rendered.unmount();
  });
});

