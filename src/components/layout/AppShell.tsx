import { useEffect, useMemo, useRef, useState } from "react";
import { InlineStatus, ScreenSkeleton } from "@components/ui";
import { primaryRouteFor } from "@app/routes";
import { DiceOverlay } from "@features/dice";
import { ShellChromeContext } from "./chrome-context";
import { Header } from "./Header";
import { OverlayHost } from "./OverlayHost";
import { PrimaryNavigation } from "./PrimaryNavigation";
import { RouteFallback } from "./RouteFallback";
import { SectionDrawer } from "./SectionDrawer";
import type { AppShellProps } from "./layout.types";
import styles from "./layout.module.css";

export type { AppShellProps, BootState, SessionCharacter, SessionCampaign } from "./layout.types";

function navigationDiceSource(): "header" | "fab" {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "header";
  return window.matchMedia("(max-width: 767px)").matches ? "fab" : "header";
}

export function AppShell({
  character,
  campaign,
  isCampaignMaster,
  campaignRole,
  connection,
  bootState = "ready",
  bootErrorMessage,
  children,
  route,
  navigate,
  onOpenDice,
  diceOverlayController,
  onSelectCharacter,
  onCreateCharacter,
  onImportCharacter,
  onRetryBoot,
  settingsStore,
  navBadges,
  noticesBell,
  noticesStack,
}: AppShellProps) {
  const mainRef = useRef<HTMLElement>(null);
  const hasMountedRef = useRef(false);
  // Na criação, o primeiro salvamento troca `/character/create` por `/character/create/:id`. Se a chave seguisse o
  // endereço, a tela seria destruída e recriada ali: o campo perdia o foco e o teclado do celular fechava.
  const creating = route.kind === "character" && route.params.mode === "create";
  const routeKey = creating ? "character-create" : `${route.path}:${route.kind}`;
  /** The chat is immersive: on small screens the app bar and bottom nav fold away until the user asks for them. */
  const immersiveRoute = route.kind === "chat";
  // Índice lateral só nas telas compridas: a ficha aberta e Ações. Jornada já tem abas à vista e telas curtas.
  const hasSectionIndex = route.kind === "actions" || (route.kind === "character" && Boolean(route.params.id) && !route.params.mode);
  const [barsShown, setBarsShown] = useState(false);
  useEffect(() => { setBarsShown(false); }, [routeKey]);
  const collapsed = immersiveRoute && !barsShown;
  const chrome = useMemo(() => ({ supported: immersiveRoute, collapsed, setCollapsed: (value: boolean) => setBarsShown(!value) }), [immersiveRoute, collapsed]);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    const heading = mainRef.current?.querySelector<HTMLElement>("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }, [routeKey]);

  const routeContent = children ?? <RouteFallback route={route} session={character} navigate={navigate} onCreateCharacter={onCreateCharacter} onImportCharacter={onImportCharacter} />;
  const isPrimary = primaryRouteFor(route.kind) !== undefined;
  const openDice = (source: "header" | "fab") => {
    if (diceOverlayController) {
      const characterId = character?.value?.id;
      diceOverlayController.open({ source, ...(characterId ? { characterId } : {}) });
      return;
    }
    onOpenDice?.(source);
  };

  return (
    <ShellChromeContext.Provider value={chrome}>
    <div className={styles.appShell} data-immersive={collapsed || undefined}>
      <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
      <Header session={character} campaign={campaign} campaignRole={campaignRole} connection={connection} route={route} navigate={navigate} onSelectCharacter={onSelectCharacter} notices={noticesBell} />
      {noticesStack}
      <div className={styles.shellBody}>
        <PrimaryNavigation route={route} navigate={navigate} isCampaignMaster={isCampaignMaster} badges={navBadges} onOpenDice={() => openDice(navigationDiceSource())} />
        <main ref={mainRef} id="main-content" className={[styles.main, isPrimary ? "" : styles.utilityMain].filter(Boolean).join(" ")} tabIndex={-1}>
          {bootState === "booting" ? (
            <div className={styles.stateContent}><ScreenSkeleton label="Abrindo dados locais" /></div>
          ) : bootState === "error" ? (
            <section className={styles.stateContent} aria-labelledby="error-title"><p className={styles.eyebrow}>RECUPERAÇÃO</p><h1 id="error-title" tabIndex={-1} className={styles.pageTitle}>A mesa não abriu</h1><InlineStatus tone="error">{bootErrorMessage ?? "Não foi possível hidratar os dados locais."}</InlineStatus><button type="button" className={styles.retryButton} onClick={onRetryBoot}>Tentar novamente</button><p className={styles.mutedCopy}>Você pode continuar nas Regras e abrir dados avulsos enquanto a recuperação é resolvida.</p></section>
          ) : (
            <div key={routeKey} className={styles.routeMount}>
              {routeContent}
            </div>
          )}
        </main>
      </div>
      {bootState === "ready" && hasSectionIndex ? <SectionDrawer mainRef={mainRef} routeKey={routeKey} /> : null}
      <OverlayHost>{diceOverlayController ? <DiceOverlay controller={diceOverlayController} settingsStore={settingsStore} /> : null}</OverlayHost>
    </div>
    </ShellChromeContext.Provider>
  );
}
