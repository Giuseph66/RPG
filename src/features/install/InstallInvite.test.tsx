import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, mount, type Mounted } from "@components/ui/testUtils";
import { InstallInvite } from "./InstallInvite";
import type { InstallController, InstallOutcome, InstallSnapshot } from "@application/ports/install";

function fakeController(initial: Partial<InstallSnapshot>, outcome: InstallOutcome = "accepted") {
  let snapshot: InstallSnapshot = { place: "android", canPrompt: false, alreadyInstalled: false, justInstalled: false, ...initial };
  const listeners = new Set<() => void>();
  const set = (change: Partial<InstallSnapshot>) => { snapshot = { ...snapshot, ...change }; listeners.forEach((listener) => listener()); };
  const controller: InstallController = {
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => snapshot,
    prompt: vi.fn(async () => { set({ canPrompt: false, justInstalled: outcome === "accepted" }); return outcome; }),
  };
  return { controller, set };
}

describe("convite para instalar", () => {
  let mounted: Mounted | undefined;
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const show = async (controller: InstallController) => { mounted = await mount(<InstallInvite controller={controller} />); await wait(2000); };
  const text = () => mounted?.container.textContent ?? "";
  const button = (name: string) => {
    const found = [...mounted!.container.querySelectorAll("button")].find((item) => (item.getAttribute("aria-label") ?? item.textContent)?.includes(name));
    if (!found) throw new Error(`Botão ausente: ${name}`);
    return found;
  };
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(async () => { await mounted?.unmount(); mounted = undefined; vi.useRealTimers(); });

  it("não aparece no computador, no app aberto nem para quem já instalou", async () => {
    await show(fakeController({ place: "none" }).controller);
    expect(text()).toBe("");
    await mounted?.unmount();
    await show(fakeController({ alreadyInstalled: true }).controller);
    expect(text()).toBe("");
  });

  it("some ao fechar e volta no próximo acesso", async () => {
    const { controller } = fakeController({ place: "ios-safari" });
    await show(controller);
    await click(button("Fechar convite"));
    await wait(300);
    expect(text()).toBe("");
    await mounted?.unmount();
    await show(controller);
    expect(text()).toContain("Instale o app");
  });

  it("ensina o caminho no iPhone e avisa para entrar na conta", async () => {
    await show(fakeController({ place: "ios-safari" }).controller);
    const toggle = button("Ver como instalar");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect([...mounted!.container.querySelectorAll("li strong")].map((item) => item.textContent)).toEqual(["Compartilhar", "Adicionar à Tela de Início", "Adicionar"]);
    expect(text()).toContain("entre com a sua conta");
  });

  it("troca os passos pelo botão direto quando o Android oferece a instalação", async () => {
    const { controller, set } = fakeController({});
    await show(controller);
    expect(text()).toContain("Ver como instalar");
    await act(async () => set({ canPrompt: true }));
    await click(button("Instalar app"));
    expect(controller.prompt).toHaveBeenCalledTimes(1);
    expect(text()).toContain("Tudo pronto!");
  });

  it("fecha quando a pessoa recusa na janela do navegador", async () => {
    await show(fakeController({ canPrompt: true }, "dismissed").controller);
    await click(button("Instalar app"));
    await wait(300);
    expect(text()).toBe("");
  });

  it("dentro de outro app, manda abrir no navegador", async () => {
    await show(fakeController({ place: "ios-in-app" }).controller);
    expect(text()).toContain("abra este endereço no Safari");
    await click(button("Copiar endereço"));
    expect(text()).toContain("Safari: localhost");
  });
});
