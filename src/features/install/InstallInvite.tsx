import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CaretDown, Check, Copy, DotsThreeVertical, DownloadSimple, Export, PlusSquare, X } from "@phosphor-icons/react";

import { Button, IconButton, useLiquidGlass } from "@components/ui";
import type { InstallController, InstallPlace } from "@application/ports/install";
import styles from "./install.module.css";

/** Deixa a tela aparecer antes do convite. */
const ENTER_DELAY_MS = 1400;
const LEAVE_MS = 200;

interface Step {
  readonly icon: ReactNode;
  readonly text: ReactNode;
  readonly hint?: string;
}

const icon = { size: 20, "aria-hidden": true } as const;

function iphoneSteps(shareHint: string): readonly Step[] {
  return [
    { icon: <Export {...icon} />, text: <>Toque em <strong>Compartilhar</strong></>, hint: shareHint },
    { icon: <PlusSquare {...icon} />, text: <>Escolha <strong>Adicionar à Tela de Início</strong></>, hint: "Se não aparecer, role a lista para baixo." },
    { icon: <Check {...icon} />, text: <>Confirme em <strong>Adicionar</strong></> },
  ];
}

const STEPS: Readonly<Partial<Record<InstallPlace, readonly Step[]>>> = {
  "ios-safari": iphoneSteps("Não achou? Ele pode estar dentro do botão “•••”."),
  "ios-browser": iphoneSteps("Fica na barra de endereço ou no menu do navegador."),
  android: [
    { icon: <DotsThreeVertical {...icon} weight="bold" />, text: <>Abra o <strong>menu do navegador</strong></>, hint: "Normalmente são três pontinhos no canto da tela." },
    { icon: <PlusSquare {...icon} />, text: <>Toque em <strong>Adicionar à tela inicial</strong></>, hint: "Em alguns aparelhos aparece como “Instalar app”." },
    { icon: <Check {...icon} />, text: <>Confirme em <strong>Instalar</strong></> },
  ],
};

export interface InstallInviteProps {
  readonly controller: InstallController;
  readonly enterDelayMs?: number;
}

/**
 * Convite para instalar o app, em todo acesso pelo navegador do celular.
 * Fechar vale só até a próxima abertura do site: nada é gravado, de propósito.
 */
export function InstallInvite({ controller, enterDelayMs = ENTER_DELAY_MS }: InstallInviteProps) {
  const { place, alreadyInstalled, justInstalled } = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(false);
  const wanted = place !== "none" && (!alreadyInstalled || justInstalled);
  useEffect(() => {
    if (!wanted) return undefined;
    const timer = setTimeout(() => setReady(true), enterDelayMs);
    return () => clearTimeout(timer);
  }, [wanted, enterDelayMs]);
  if (!wanted || !ready || closed) return null;
  return <InviteCard controller={controller} onClosed={() => setClosed(true)} />;
}

/** Separado porque o vidro mede a superfície ao montar. */
function InviteCard({ controller, onClosed }: { readonly controller: InstallController; readonly onClosed: () => void }) {
  const { place, canPrompt, justInstalled } = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const surface = useRef<HTMLElement>(null);
  // Só aparece no celular, onde a refração pesa: fica o vidro fosco.
  const glass = useLiquidGlass(surface, 20, { refraction: false });
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const titleId = useId();
  const stepsId = useId();
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  const close = () => {
    if (leaving) return;
    setLeaving(true);
    leaveTimer.current = setTimeout(onClosed, LEAVE_MS);
  };
  const install = async () => {
    const outcome = await controller.prompt();
    if (outcome === "dismissed") close();
    else if (outcome === "unavailable") setOpen(true);
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  };

  const inApp = place === "ios-in-app" || place === "android-in-app";
  const iphone = place === "ios-safari" || place === "ios-browser";
  const browserName = place === "ios-in-app" ? "Safari" : "Chrome";
  const steps = justInstalled || canPrompt ? undefined : STEPS[place];
  const title = justInstalled ? "Tudo pronto!" : "Leve a mesa no bolso";
  const description = justInstalled
    ? "O ícone aparece na sua tela inicial em instantes. Abra o app por lá."
    : inApp
      ? `Para instalar o app, abra este endereço no ${browserName}.`
      : "Instale o app: abre em tela cheia, direto da sua tela inicial.";

  return <section ref={surface} className={`${glass.className} ${styles.card}`} style={glass.style} aria-labelledby={titleId} data-leaving={leaving || undefined}>
    {glass.filter}
    <div className={styles.head}>
      <img className={styles.appIcon} src="/icons/icon-192.png" width={56} height={56} alt="" />
      <div className={styles.copy} role="status">
        <h2 id={titleId} className={styles.title}>{title}</h2>
        <p className={styles.description}>{description}</p>
      </div>
      <IconButton label="Fechar convite para instalar" icon={<X size={16} weight="bold" />} variant="ghost" size="sm" className={styles.close} onClick={close} />
    </div>

    {steps ? <div id={stepsId} className={styles.reveal} data-open={open || undefined} inert={!open}>
      <div className={styles.revealInner}>
        <ol className={styles.steps}>
          {steps.map((step, index) => <li key={index} className={styles.step}>
            <span className={styles.stepIcon}>{step.icon}</span>
            <span className={styles.stepText}>{step.text}{step.hint ? <small>{step.hint}</small> : null}</span>
          </li>)}
        </ol>
        {iphone ? <p className={styles.note}>O app abre separado do navegador: entre com a sua conta para ver as fichas salvas nela.</p> : null}
      </div>
    </div> : null}

    <div className={styles.actions}>
      {justInstalled ? <Button className={styles.action} onClick={close}>Entendi</Button>
        : inApp ? <Button className={styles.action} onClick={() => void copyLink()}>{copy === "copied" ? <Check {...icon} weight="bold" /> : <Copy {...icon} weight="bold" />}{copy === "copied" ? "Endereço copiado" : "Copiar endereço"}</Button>
        : canPrompt ? <Button className={styles.action} onClick={() => void install()}><DownloadSimple {...icon} weight="bold" />Instalar app</Button>
        : <Button className={styles.action} aria-expanded={open} aria-controls={stepsId} onClick={() => setOpen((value) => !value)}>{open ? "Ocultar passos" : "Ver como instalar"}<CaretDown size={16} weight="bold" aria-hidden="true" className={styles.caret} data-open={open || undefined} /></Button>}
    </div>
    {inApp && copy !== "idle" ? <p className={styles.note} role="status">{copy === "copied" ? `Agora cole no ${browserName}.` : `Não deu para copiar. Digite no ${browserName}: ${window.location.host}`}</p> : null}
  </section>;
}
