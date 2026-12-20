import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { click, fireEvent, keyDown, mount } from "@components/ui/testUtils";

import { formatDay, formatRevealedAt, noticeSummary, revealItem, shouldDismissSwipe, type RevealNoticeView } from "./format";
import { AlertSettings, NoticesScreen, RevealBell, RevealToasts, DEFAULT_ALERT_PREFS, type AlertSettingsProps } from "./index";

const notice = (id: string, title: string): RevealNoticeView => ({ creatureId: id, title, kind: "enemy", isNew: false, revealed: ["appearance"], updated: [], at: "2026-12-20T14:32:05.000Z" });
const three = [notice("c", "Troll"), notice("b", "Bruxa"), notice("a", "Lobo")];
const items = three.map(revealItem);
const [c, b, a] = items.map((item) => item.id) as [string, string, string];
const handlers = () => ({ onOpen: vi.fn(), onDismiss: vi.fn(), onClearAll: vi.fn() });
const pointer = (target: Element, type: string, x: number) => fireEvent(target, Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, button: 0 }), { pointerId: 1, pointerType: "touch" }));
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 220)); });

describe("textos do aviso", () => {
  it("diz o que mudou e quando, até o segundo", () => {
    expect(noticeSummary({ ...three[0]!, isNew: true, revealed: [] })).toBe("Algo novo cruzou seu caminho");
    expect(noticeSummary({ ...three[0]!, updated: ["hitPoints"] })).toBe("Revelado: Aparência · Atualizado: Pontos de vida");
    expect(formatRevealedAt("2026-12-20T14:32:05.000Z")).toMatch(/^20\/12\/2026 às \d{2}:32:05$/);
    expect(formatRevealedAt("x")).toBe("");
  });
  it("dispensa com arraste longo ou peteleco, não com um tremor", () => {
    expect(shouldDismissSwipe(-120, 340, 900)).toBe(true);
    expect(shouldDismissSwipe(40, 340, 50)).toBe(true);
    expect(shouldDismissSwipe(40, 340, 400)).toBe(false);
  });
});

describe("pilha de avisos", () => {
  it("abre, dispensa no X e limpa todos; só o da frente é alcançável", async () => {
    const on = handlers();
    const { container, unmount } = await mount(<RevealToasts notices={items} {...on} />);
    const cards = [...container.querySelectorAll("article")];
    expect(cards.map((card) => card.hasAttribute("inert"))).toEqual([false, true, true]);
    await click(cards[0]!.querySelector("button")!);
    expect(on.onOpen).toHaveBeenCalledWith(c);
    await click([...container.querySelectorAll("button")].find((item) => item.textContent === "Limpar todas")!);
    expect(on.onClearAll).toHaveBeenCalledOnce();
    await click(container.querySelector('button[aria-label="Dispensar aviso de Troll"]')!);
    await settle();
    expect(on.onDismiss).toHaveBeenCalledWith(c);
    await unmount();
  });

  it("arrastar para o lado dispensa sem abrir; arrasto curto volta", async () => {
    const on = handlers();
    const { container, unmount } = await mount(<RevealToasts notices={items.slice(0, 1)} {...on} />);
    const card = container.querySelector("article")!;
    const button = card.querySelector("button")!;
    await pointer(button, "pointerdown", 200);
    await pointer(button, "pointermove", 180);
    await new Promise((resolve) => setTimeout(resolve, 60));
    await pointer(button, "pointerup", 180);
    await click(button);
    await settle();
    expect(on.onOpen).not.toHaveBeenCalled();
    expect(on.onDismiss).not.toHaveBeenCalled();
    await pointer(button, "pointerdown", 300);
    await pointer(button, "pointermove", 150);
    await pointer(button, "pointerup", 150);
    await settle();
    expect(on.onDismiss).toHaveBeenCalledWith(c);
    expect(on.onOpen).not.toHaveBeenCalled();
    await unmount();
  });
});

describe("sino", () => {
  it("mostra a contagem e a lista completa; Esc fecha", async () => {
    const on = handlers();
    const onOpenChange = vi.fn();
    const onOpenScreen = vi.fn();
    const { container, rerender, unmount } = await mount(<RevealBell notices={items} open={false} onOpenChange={onOpenChange} onOpenScreen={onOpenScreen} {...on} />);
    await click(container.querySelector('button[aria-label="Notificações: 3 novas"]')!);
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    await rerender(<RevealBell notices={items} open onOpenChange={onOpenChange} onOpenScreen={onOpenScreen} {...on} />);
    expect(container.querySelectorAll("li")).toHaveLength(3);
    await click(container.querySelector('button[aria-label="Dispensar aviso de Bruxa"]')!);
    expect(on.onDismiss).toHaveBeenCalledWith(b);
    await click(container.querySelectorAll("li")[2]!.querySelector("button")!);
    expect(on.onOpen).toHaveBeenCalledWith(a);
    await keyDown(document, "Escape");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await rerender(<RevealBell notices={[]} open onOpenChange={onOpenChange} onOpenScreen={onOpenScreen} {...on} />);
    expect(container.textContent).toContain("Nada novo");
    await click([...container.querySelectorAll("button")].find((item) => item.textContent?.includes("Abrir tela de notificações"))!);
    expect(onOpenScreen).toHaveBeenCalledOnce();
    await unmount();
  });
});

describe("tela de notificações", () => {
  it("agrupa por dia, marca as não vistas e reabre qualquer uma", async () => {
    const onOpen = vi.fn();
    const onMarkAllSeen = vi.fn();
    const onBack = vi.fn();
    const { container, unmount } = await mount(<NoticesScreen system={[{ id: "system:login", icon: "login", title: "Entre novamente na conta", summary: "x", at: three[0]!.at }]} history={items} unread={new Set([c])} onOpen={onOpen} onMarkAllSeen={onMarkAllSeen} onBack={onBack} />);
    await click(container.querySelector('button[aria-label="Voltar para a Jornada"]')!);
    expect(onBack).toHaveBeenCalledOnce();
    expect([...container.querySelectorAll("h2")].map((item) => item.textContent)).toEqual(["Precisa de atenção", formatDay(three[0]!.at)]);
    expect(container.querySelectorAll("[data-unread]")).toHaveLength(1);
    await click([...container.querySelectorAll("li button")].find((item) => item.textContent?.includes("Lobo"))!);
    expect(onOpen).toHaveBeenCalledWith(a);
    expect(formatDay("2026-12-19T15:00:00.000Z", new Date("2026-12-20T15:00:00.000Z"))).toBe("Ontem");
    await unmount();
  });
});

describe("ajustes de alerta", () => {
  const settings = (patch: Partial<AlertSettingsProps> = {}): AlertSettingsProps => ({
    prefs: DEFAULT_ALERT_PREFS, permission: "granted", canVibrate: true, open: true, onOpenChange: vi.fn(), onChange: vi.fn(),
    onPreviewSound: vi.fn(), onPreviewVibration: vi.fn(), onRequestPermission: vi.fn(async () => "granted" as const), onTest: vi.fn(), onTestDelayed: vi.fn(), ...patch,
  });
  const choose = (select: HTMLSelectElement, value: string) => {
    select.value = value;
    return fireEvent(select, new Event("change", { bubbles: true }));
  };

  it("troca o som e a vibração tocando uma prévia, e testa o alerta", async () => {
    const props = settings();
    const { container, unmount } = await mount(<AlertSettings {...props} />);
    const [sound, vibration] = [...container.querySelectorAll("select")] as HTMLSelectElement[];
    await choose(sound!, "horn");
    expect(props.onChange).toHaveBeenCalledWith({ sound: "horn" });
    expect(props.onPreviewSound).toHaveBeenCalledWith("horn");
    await choose(vibration!, "double");
    expect(props.onPreviewVibration).toHaveBeenCalledWith("double");
    await click([...container.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Testar agora")!);
    await click([...container.querySelectorAll("button")].find((item) => item.textContent?.startsWith("Testar em 5"))!);
    expect(props.onTest).toHaveBeenCalledOnce();
    expect(props.onTestDelayed).toHaveBeenCalledOnce();
    await unmount();
  });

  it("pede a permissão ao ligar o aviso no celular e explica quando não dá", async () => {
    const props = settings({ permission: "default" });
    const { container, rerender, unmount } = await mount(<AlertSettings {...props} />);
    await click(container.querySelector('[role="switch"]')!);
    expect(props.onRequestPermission).toHaveBeenCalledOnce();
    expect(props.onChange).toHaveBeenCalledWith({ system: true });
    await rerender(<AlertSettings {...settings({ permission: "denied" })} />);
    expect(container.textContent).toContain("Bloqueado neste navegador");
    expect((container.querySelector('[role="switch"]') as HTMLButtonElement).disabled).toBe(true);
    await rerender(<AlertSettings {...settings({ permission: "unsupported", canVibrate: false })} />);
    expect(container.textContent).toContain("instale o app na tela de início");
    expect(container.textContent).toContain("não vibra");
    expect((container.querySelectorAll("select")[1] as HTMLSelectElement).disabled).toBe(true);
    await unmount();
  });

  it("fica num ícone dentro da tela de notificações e abre sem cobrir a tela", async () => {
    const onOpenChange = vi.fn();
    const { container, unmount } = await mount(<NoticesScreen system={[]} history={items} unread={new Set()} onOpen={vi.fn()} onMarkAllSeen={vi.fn()} onBack={vi.fn()} alerts={settings({ open: false, onOpenChange })} />);
    await click(container.querySelector('button[aria-label="Personalizar alertas"]')!);
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    await unmount();
  });
});
