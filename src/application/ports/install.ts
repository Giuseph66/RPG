/** Onde o site está aberto, do ponto de vista de quem quer instalar o app. */
export type InstallPlace =
  | "ios-safari"
  | "ios-browser"
  | "ios-in-app"
  | "android"
  | "android-in-app"
  /** Computador, ou já aberto como app: não há convite. */
  | "none";

export interface InstallSnapshot {
  readonly place: InstallPlace;
  /** O navegador ofereceu a instalação direta (só Android). */
  readonly canPrompt: boolean;
  /** Instalado neste aparelho antes desta visita. */
  readonly alreadyInstalled: boolean;
  /** A pessoa acabou de instalar, nesta visita. */
  readonly justInstalled: boolean;
}

export type InstallOutcome = "accepted" | "dismissed" | "unavailable";

export interface InstallController {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => InstallSnapshot;
  /** Abre a janela de instalação do navegador. Precisa ser chamada direto no toque. */
  readonly prompt: () => Promise<InstallOutcome>;
}
