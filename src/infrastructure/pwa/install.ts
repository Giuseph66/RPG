/**
 * Instalação do app no celular.
 *
 * - Android (Chromium): o navegador avisa com `beforeinstallprompt`, às vezes antes de o React montar;
 *   por isso o ouvinte nasce com o módulo. O evento serve para um único pedido.
 * - iPhone/iPad: não existe API de instalação, só o caminho manual pelo botão Compartilhar.
 * - Navegador embutido em outro app (Instagram, Facebook…): não instala; é preciso abrir no navegador.
 */
import type { InstallController, InstallOutcome, InstallPlace, InstallSnapshot } from "@application/ports/install";

export const INSTALLED_KEY = "rpg-companion.installed";

interface BeforeInstallPromptEvent extends Event {
  readonly prompt: () => Promise<unknown>;
  readonly userChoice: Promise<{ readonly outcome: "accepted" | "dismissed" }>;
}

const IN_APP = /\b(FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|musical_ly|BytedanceWebview|LinkedInApp|Pinterest)/i;

export function detectInstallPlace(userAgent: string, maxTouchPoints = 0): InstallPlace {
  // O iPad se apresenta como Mac; só o toque denuncia.
  const apple = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (apple) {
    // Navegador de verdade no iPhone sempre traz "Safari/"; a janela embutida de outro app, não.
    if (IN_APP.test(userAgent) || !/Safari\//.test(userAgent)) return "ios-in-app";
    return /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Brave|GSA\//.test(userAgent) ? "ios-browser" : "ios-safari";
  }
  if (/Android/.test(userAgent)) return IN_APP.test(userAgent) || /; wv\)/.test(userAgent) ? "android-in-app" : "android";
  return "none";
}

export function isRunningInstalled(target: Window): boolean {
  if ((target.navigator as Navigator & { readonly standalone?: boolean }).standalone === true) return true;
  return ["standalone", "fullscreen", "minimal-ui"].some((mode) => target.matchMedia?.(`(display-mode: ${mode})`).matches ?? false);
}

export function createInstallController(target: Window): InstallController & { readonly dispose: () => void } {
  const listeners = new Set<() => void>();
  let pending: BeforeInstallPromptEvent | undefined;
  let snapshot: InstallSnapshot = {
    place: isRunningInstalled(target) ? "none" : detectInstallPlace(target.navigator.userAgent, target.navigator.maxTouchPoints),
    canPrompt: false,
    alreadyInstalled: readInstalled(target),
    justInstalled: false,
  };
  const update = (change: Partial<InstallSnapshot>) => {
    snapshot = { ...snapshot, ...change };
    listeners.forEach((listener) => listener());
  };

  const onOffer = (event: Event) => {
    // No computador o convite não aparece: deixa o navegador agir como sempre.
    if (snapshot.place === "none") return;
    event.preventDefault();
    pending = event as BeforeInstallPromptEvent;
    // O navegador só oferece quando o app não está instalado: a marca antiga ficou velha.
    writeInstalled(target, false);
    update({ canPrompt: true, alreadyInstalled: false });
  };
  const onInstalled = () => {
    pending = undefined;
    writeInstalled(target, true);
    update({ canPrompt: false, justInstalled: true });
  };
  target.addEventListener("beforeinstallprompt", onOffer);
  target.addEventListener("appinstalled", onInstalled);

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    prompt: async (): Promise<InstallOutcome> => {
      const event = pending;
      if (!event) return "unavailable";
      pending = undefined;
      try {
        await event.prompt();
        const { outcome } = await event.userChoice;
        update(outcome === "accepted" ? { canPrompt: false, justInstalled: true } : { canPrompt: false });
        return outcome;
      } catch {
        update({ canPrompt: false });
        return "unavailable";
      }
    },
    dispose: () => {
      target.removeEventListener("beforeinstallprompt", onOffer);
      target.removeEventListener("appinstalled", onInstalled);
      listeners.clear();
    },
  };
}

function readInstalled(target: Window): boolean {
  try { return target.localStorage.getItem(INSTALLED_KEY) === "1"; } catch { return false; }
}

function writeInstalled(target: Window, installed: boolean): void {
  try {
    if (installed) target.localStorage.setItem(INSTALLED_KEY, "1");
    else target.localStorage.removeItem(INSTALLED_KEY);
  } catch { /* armazenamento bloqueado: o convite apenas volta a aparecer */ }
}
