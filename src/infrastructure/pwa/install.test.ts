import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createInstallController, detectInstallPlace, INSTALLED_KEY } from "./install";

const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1";
const IPHONE_INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 390.0";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const ANDROID_WEBVIEW = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

describe("onde o site está aberto", () => {
  it.each([
    ["Safari do iPhone", IPHONE_SAFARI, 5, "ios-safari"],
    ["Chrome do iPhone", IPHONE_CHROME, 5, "ios-browser"],
    ["dentro do Instagram no iPhone", IPHONE_INSTAGRAM, 5, "ios-in-app"],
    ["iPad, que se apresenta como Mac", MAC, 5, "ios-safari"],
    ["Mac de verdade", MAC, 0, "none"],
    ["Chrome do Android", ANDROID, 5, "android"],
    ["dentro de outro app no Android", ANDROID_WEBVIEW, 5, "android-in-app"],
    ["Windows com tela de toque", WINDOWS, 10, "none"],
  ])("%s", (_name, userAgent, touch, expected) => {
    expect(detectInstallPlace(userAgent, touch)).toBe(expected);
  });
});

describe("oferta de instalação", () => {
  let controller: ReturnType<typeof createInstallController>;
  const offer = (outcome: "accepted" | "dismissed") => Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: vi.fn(async () => undefined), userChoice: Promise.resolve({ outcome }) });
  const open = (userAgent = ANDROID) => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(userAgent);
    controller = createInstallController(window);
  };
  beforeEach(() => localStorage.clear());
  afterEach(() => { controller.dispose(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("guarda a oferta e a usa uma única vez", async () => {
    open();
    const listener = vi.fn();
    controller.subscribe(listener);
    const event = offer("dismissed");
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().canPrompt).toBe(true);
    expect(await controller.prompt()).toBe("dismissed");
    expect(controller.getSnapshot()).toMatchObject({ canPrompt: false, justInstalled: false });
    expect(await controller.prompt()).toBe("unavailable");
    expect(event.prompt).toHaveBeenCalledTimes(1);
  });

  it("lembra que instalou e esquece quando o navegador volta a oferecer", () => {
    open();
    window.dispatchEvent(new Event("appinstalled"));
    expect(controller.getSnapshot().justInstalled).toBe(true);
    expect(localStorage.getItem(INSTALLED_KEY)).toBe("1");
    controller.dispose();
    open();
    expect(controller.getSnapshot().alreadyInstalled).toBe(true);
    window.dispatchEvent(offer("accepted"));
    expect(controller.getSnapshot()).toMatchObject({ alreadyInstalled: false, canPrompt: true });
    expect(localStorage.getItem(INSTALLED_KEY)).toBeNull();
  });

  it("não interfere no navegador do computador", () => {
    open(WINDOWS);
    const event = offer("accepted");
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(controller.getSnapshot().canPrompt).toBe(false);
  });

  it("não convida quem já está no app", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("standalone") }));
    open();
    expect(controller.getSnapshot().place).toBe("none");
  });
});
