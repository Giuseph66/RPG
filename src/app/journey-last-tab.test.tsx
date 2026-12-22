import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { click, mount } from "@components/ui/testUtils";

import { isJourneyPath, rememberJourneyPath, resolveJourneyTarget } from "./journey-last-tab";
import { useAppNavigation } from "./router";

function fakeStorage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
}

describe("última aba da Jornada", () => {
  it("reconhece rotas da Jornada", () => {
    expect(isJourneyPath("/journey")).toBe(true);
    expect(isJourneyPath("/journey/sessions")).toBe(true);
    expect(isJourneyPath("/journeyman")).toBe(false);
    expect(isJourneyPath("/character")).toBe(false);
  });

  it("volta à última aba ao entrar na Jornada vindo de outra tela", () => {
    const storage = fakeStorage();
    rememberJourneyPath("/journey/sessions", storage);
    expect(resolveJourneyTarget("/journey", "/character", storage)).toBe("/journey/sessions");
    expect(resolveJourneyTarget("/journey", "/actions", storage)).toBe("/journey/sessions");
  });

  it("dentro da Jornada, ir a /journey continua sendo a Visão geral", () => {
    const storage = fakeStorage();
    rememberJourneyPath("/journey/sessions", storage);
    expect(resolveJourneyTarget("/journey", "/journey/map", storage)).toBe("/journey");
    expect(resolveJourneyTarget("/journey", "/journey", storage)).toBe("/journey");
  });

  it("escolher a Visão geral limpa a memória", () => {
    const storage = fakeStorage();
    rememberJourneyPath("/journey/sessions", storage);
    rememberJourneyPath("/journey", storage);
    expect(resolveJourneyTarget("/journey", "/character", storage)).toBe("/journey");
  });

  it("avisos, abas desconhecidas e outras telas não mudam a memória", () => {
    const storage = fakeStorage();
    rememberJourneyPath("/journey/map", storage);
    rememberJourneyPath("/journey/notices", storage);
    rememberJourneyPath("/journey/creatures", storage);
    rememberJourneyPath("/character", storage);
    expect(resolveJourneyTarget("/journey", "/character", storage)).toBe("/journey/map");
  });

  it("outros destinos nunca são redirecionados", () => {
    const storage = fakeStorage();
    rememberJourneyPath("/journey/sessions", storage);
    expect(resolveJourneyTarget("/character", "/journey/sessions", storage)).toBe("/character");
    expect(resolveJourneyTarget("/journey/map", "/character", storage)).toBe("/journey/map");
  });

  it("sem armazenamento, segue para a Visão geral", () => {
    expect(resolveJourneyTarget("/journey", "/character", undefined)).toBe("/journey");
  });
});

function Probe() {
  const navigation = useAppNavigation("/character");
  return (
    <div>
      <output data-testid="path">{navigation.path}</output>
      {["/journey", "/journey/sessions", "/character"].map((to) => <button key={to} type="button" onClick={() => navigation.navigate(to)}>{to}</button>)}
    </div>
  );
}

describe("useAppNavigation com a última aba da Jornada", () => {
  const originalUrl = window.location.href;
  beforeEach(() => { window.localStorage.removeItem("rpg.journey.lastTab"); });
  afterEach(() => { window.localStorage.removeItem("rpg.journey.lastTab"); window.history.replaceState({}, "", originalUrl); });

  it("Jornada → Sessões → ficha → Jornada reabre em Sessões", async () => {
    const mounted = await mount(<Probe />);
    const go = async (to: string) => click([...mounted.container.querySelectorAll("button")].find((button) => button.textContent === to)!);
    const path = () => mounted.container.querySelector('[data-testid="path"]')!.textContent;
    await go("/journey");
    expect(path()).toBe("/journey");
    await go("/journey/sessions");
    expect(path()).toBe("/journey/sessions");
    await go("/character");
    expect(path()).toBe("/character");
    await go("/journey");
    expect(path()).toBe("/journey/sessions");
    await mounted.unmount();
  });

  it("sem aba lembrada, a primeira ida à Jornada abre a Visão geral", async () => {
    const mounted = await mount(<Probe />);
    await click([...mounted.container.querySelectorAll("button")].find((button) => button.textContent === "/journey")!);
    expect(mounted.container.querySelector('[data-testid="path"]')!.textContent).toBe("/journey");
    await mounted.unmount();
  });
});
