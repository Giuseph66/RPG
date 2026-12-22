import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import { click, keyDown, mount } from "@components/ui/testUtils";
import { SectionDrawer, scanScreen } from "./SectionDrawer";

/** jsdom não calcula layout: marca os elementos como visíveis para a leitura da tela. */
function visible(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>("*").forEach((element) => { element.getClientRects = () => [{}] as unknown as DOMRectList; });
}

function Screen({ onTab, onExtra }: { readonly onTab?: () => void; readonly onExtra?: () => void }) {
  const ref = createRef<HTMLElement>();
  return <>
    <main ref={ref}>
      <div role="tablist"><button role="tab" aria-selected="true">Visão geral</button><button role="tab" aria-selected="false" onClick={onTab}>Mapa</button></div>
      <h2>Atributos</h2><h2>Perícias</h2><h2>Perícias</h2><h2> </h2>
      <div role="dialog"><h2>Dentro do modal</h2></div>
    </main>
    <SectionDrawer mainRef={ref} routeKey="a" extras={onExtra ? [{ id: "n", label: "Notificações", onSelect: onExtra }] : []} />
  </>;
}

describe("índice da tela", () => {
  it("lê títulos e abas da página, sem repetir, sem vazios e sem o que está num modal", async () => {
    const main = document.createElement("main");
    main.innerHTML = `<div role="tablist"><button role="tab" aria-selected="true">Visão geral</button></div><h2>Atributos</h2><h2>Perícias</h2><h2>Perícias</h2><h2> </h2><div role="dialog"><h2>Modal</h2></div>`;
    visible(main);
    const result = scanScreen(main);
    expect(result.sections.map((entry) => entry.label)).toEqual(["Atributos", "Perícias"]);
    expect(result.tabs.map((entry) => entry.label)).toEqual(["Visão geral"]);
    expect(result.activeTab).toBe("tab-0");
  });

  it("a alça abre a lista; tocar numa seção rola até ela e fecha; abas e atalhos funcionam", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const originalRects = Element.prototype.getClientRects;
    Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
    const onTab = vi.fn();
    const onExtra = vi.fn();
    const { container, unmount } = await mount(<Screen onTab={onTab} onExtra={onExtra} />);
    try {
      await vi.waitFor(() => expect(document.body.querySelector('button[aria-label^="Abrir índice desta tela"]')).toBeTruthy());
      await click(document.body.querySelector('button[aria-label^="Abrir índice desta tela"]')!);
      const dialog = document.body.querySelector('[role="dialog"][aria-labelledby]') as HTMLElement;
      expect(dialog.textContent).toContain("Nesta tela");
      const labels = [...dialog.querySelectorAll("nav li button")].map((button) => button.textContent);
      expect(labels).toEqual(["Visão geral", "Mapa", "Atributos", "Perícias", "Notificações"]);
      await click([...dialog.querySelectorAll("nav li button")].find((button) => button.textContent === "Perícias")!);
      await vi.waitFor(() => expect(scroll).toHaveBeenCalledOnce());
      expect(document.body.querySelector('[aria-label="Partes desta tela"]')).toBeNull();
      await click(document.body.querySelector('button[aria-label^="Abrir índice desta tela"]')!);
      await click([...document.body.querySelectorAll("nav li button")].find((button) => button.textContent === "Mapa")!);
      expect(onTab).toHaveBeenCalledOnce();
      await click(document.body.querySelector('button[aria-label^="Abrir índice desta tela"]')!);
      await click([...document.body.querySelectorAll("nav li button")].find((button) => button.textContent === "Notificações")!);
      expect(onExtra).toHaveBeenCalledOnce();
    } finally {
      Element.prototype.getClientRects = originalRects;
      await unmount();
      container.remove();
    }
  });

  it("o cartão é modal leve: foco entra na seção atual, Esc e o fundo fecham e o foco volta à alça", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    const originalRects = Element.prototype.getClientRects;
    Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
    const { container, unmount } = await mount(<Screen />);
    try {
      const handle = await vi.waitFor(() => {
        const found = document.body.querySelector<HTMLButtonElement>('button[aria-label^="Abrir índice desta tela"]');
        expect(found).toBeTruthy();
        return found!;
      });
      expect(handle.getAttribute("aria-expanded")).toBe("false");
      await click(handle);
      const dialog = document.body.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]')!;
      expect(dialog).toBeTruthy();
      expect(handle.getAttribute("aria-expanded")).toBe("true");
      expect(document.activeElement?.getAttribute("aria-current")).toBe("true");
      await keyDown(document, "Escape");
      await vi.waitFor(() => expect(document.body.querySelector('[aria-label="Partes desta tela"]')).toBeNull());
      await vi.waitFor(() => expect(document.activeElement).toBe(handle));
      await click(handle);
      await click(document.body.querySelector("[data-state='open'][aria-hidden='true']")!);
      await vi.waitFor(() => expect(document.body.querySelector('[aria-label="Partes desta tela"]')).toBeNull());
    } finally {
      Element.prototype.getClientRects = originalRects;
      await unmount();
      container.remove();
    }
  });

  it("no celular, arrastar da borda direita para a esquerda abre o índice; no meio da tela não abre", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    const originalRects = Element.prototype.getClientRects;
    Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
    const originalMatch = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes("max-width: 767px"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    const { container, unmount } = await mount(<Screen />);
    const touch = (type: string, x: number, y: number) => {
      const event = new Event(type, { bubbles: true });
      Object.assign(event, { touches: type === "touchend" ? [] : [{ clientX: x, clientY: y }] });
      window.dispatchEvent(event);
    };
    try {
      await vi.waitFor(() => expect(document.body.querySelector('button[aria-label^="Abrir índice desta tela"]')).toBeTruthy());
      // Começa no meio da tela: nada acontece.
      touch("touchstart", 200, 400); touch("touchmove", 120, 402); touch("touchend", 120, 402);
      expect(document.body.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();
      // Rolar a página na vertical, perto da borda, também não abre.
      touch("touchstart", 380, 300); touch("touchmove", 376, 420); touch("touchend", 376, 420);
      expect(document.body.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();
      // Da borda direita para a esquerda: abre.
      touch("touchstart", 382, 400); touch("touchmove", 330, 404);
      await vi.waitFor(() => expect(document.body.querySelector('[role="dialog"][aria-modal="true"]')).toBeTruthy());
    } finally {
      window.matchMedia = originalMatch;
      Object.defineProperty(window, "innerWidth", { configurable: true, value: originalWidth });
      Element.prototype.getClientRects = originalRects;
      await unmount();
      container.remove();
    }
  });
});
