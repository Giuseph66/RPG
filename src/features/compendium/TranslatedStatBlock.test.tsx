import { afterEach, describe, expect, it, vi } from "vitest";
import { click, mount } from "@components/ui/testUtils";
import type { CreatureStatBlock } from "@domain/creatures";
import { asCentimeters } from "@domain/contracts/primitives";
import { resetCreatureTranslationsForTests, translationKey } from "@application/creatures/translation-store";
import { TranslatedStatBlock } from "./TranslatedStatBlock";

const trait = { id: "a", name: "Mucous Cloud", description: "While underwater, the aboleth is surrounded by transformative mucus." };
const aboleth: CreatureStatBlock = {
  id: "aboleth" as CreatureStatBlock["id"], name: "Aboleth", creatureType: "aberration", size: "large", alignment: "lawful evil", armorClass: 17, challengeRating: { numerator: 2, denominator: 1 }, hitPoints: { average: 135 },
  speeds: { walkCm: asCentimeters(305) }, abilityScores: { str: 21, dex: 9, con: 15, int: 18, wis: 15, cha: 18 }, sourceRefs: [], traits: [trait],
};
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("ficha traduzida", () => {
  afterEach(() => { resetCreatureTranslationsForTests(); vi.unstubAllGlobals(); });

  it("mostra a tradução à parte e deixa voltar ao texto original em inglês", async () => {
    const entries = { [translationKey(trait.name, trait.description)]: { n: "Nuvem de Muco", t: "Enquanto submerso, o aboleth fica envolto em muco transformador." } };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ entries }))));
    const { container, unmount } = await mount(<TranslatedStatBlock creature={aboleth} chunk="x-001.json.gz" />);
    await flush(); await flush();
    expect(container.textContent).toContain("Nuvem de Muco");
    expect(container.textContent).toContain("Traduzido por IA");
    const toggle = [...container.querySelectorAll("button")].find((button) => button.textContent === "Mostrar texto em inglês")!;
    expect(toggle).toBeTruthy();
    await click(toggle);
    expect(container.textContent).toContain("Mucous Cloud");
    expect(container.textContent).not.toContain("Nuvem de Muco");
    expect(container.textContent).toContain("Texto original em inglês");
    await click([...container.querySelectorAll("button")].find((button) => button.textContent === "Mostrar tradução")!);
    expect(container.textContent).toContain("Nuvem de Muco");
    await unmount();
  });

  it("sem arquivo de traduções, ainda traduz o que dá no aparelho e continua oferecendo o original", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    const { container, unmount } = await mount(<TranslatedStatBlock creature={aboleth} chunk="x-001.json.gz" />);
    await flush(); await flush();
    expect(container.textContent).toContain("leal e mau");
    expect(container.textContent).toContain("Traduzido no aparelho");
    expect(container.textContent).toContain("Mostrar texto em inglês");
    await unmount();
  });

  it("fichas do livro (translate=false) não ganham barra nem botão", async () => {
    const fetcher = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    const { container, unmount } = await mount(<TranslatedStatBlock creature={aboleth} translate={false} />);
    await flush();
    expect(container.textContent).not.toContain("Mostrar texto em inglês");
    expect(container.textContent).toContain("lawful evil");
    expect(fetcher).not.toHaveBeenCalled();
    await unmount();
  });
});
