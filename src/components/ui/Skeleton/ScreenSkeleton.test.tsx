import { describe, expect, it } from "vitest";

import { mount } from "../testUtils";
import { ScreenSkeleton } from "./ScreenSkeleton";

describe("ScreenSkeleton", () => {
  it("keeps the loading label in the DOM for assistive technology", async () => {
    const { container, unmount } = await mount(<ScreenSkeleton label="Carregando personagens" />);
    expect(container.textContent).toContain("Carregando personagens");
    expect(container.querySelector("h1")?.textContent).toBe("Carregando personagens");
    await unmount();
  });

  it("announces the busy state politely", async () => {
    const { container, unmount } = await mount(<ScreenSkeleton label="Carregando destino" />);
    const root = container.querySelector("section") as HTMLElement;
    expect(root.getAttribute("aria-busy")).toBe("true");
    expect(root.getAttribute("aria-live")).toBe("polite");
    await unmount();
  });

  it("hides the decorative bars from assistive technology and renders the requested cards", async () => {
    const { container, unmount } = await mount(<ScreenSkeleton label="Carregando" cards={2} />);
    const decorative = Array.from(container.querySelectorAll<HTMLElement>('[aria-hidden="true"]'));
    expect(decorative.length).toBe(4);
    const cardsRow = decorative[3];
    expect(cardsRow?.children.length).toBe(2);
    await unmount();
  });
});
