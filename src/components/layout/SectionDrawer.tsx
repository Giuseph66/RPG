import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { CaretRight, Lightning, ListNumbers, SquaresFour, X } from "@phosphor-icons/react";

import { useLiquidGlass } from "@components/ui/Glass/useLiquidGlass";
import glassStyles from "@components/ui/Glass/Glass.module.css";
import { useEscapeKey } from "@components/ui/feedback/internal/useEscapeKey";
import { useFocusTrap } from "@components/ui/feedback/internal/useFocusTrap";
import styles from "./section-drawer.module.css";

/** Parte da tela atual: um título de seção ou uma aba. */
interface ScreenEntry {
  readonly id: string;
  readonly label: string;
  readonly element: HTMLElement;
}

export interface SectionDrawerExtra {
  readonly id: string;
  readonly label: string;
  readonly icon?: ReactNode;
  readonly onSelect: () => void;
}

export interface SectionDrawerProps {
  /** A área principal da tela: é nela que se procuram seções e abas. */
  readonly mainRef: RefObject<HTMLElement | null>;
  /** Muda a cada tela; força uma nova leitura das seções. */
  readonly routeKey: string;
  /** Atalhos próprios da tela (por exemplo, Notificações na Jornada). */
  readonly extras?: readonly SectionDrawerExtra[];
  /** Folga do topo ocupada pela barra fixa, para a seção não parar embaixo dela. */
  readonly topOffsetPx?: number;
}

type Screen = { readonly sections: readonly ScreenEntry[]; readonly tabs: readonly ScreenEntry[]; readonly activeTab?: string; readonly title?: string };
type Phase = "closed" | "open" | "closing";

const MIN_SECTIONS = 2;
/** Raio do cartão de vidro em px; o mesmo do CSS, para a refração acompanhar a curva. */
const PANEL_RADIUS = 22;
const EXIT_MS = 170;
const REST_MS = 1400;

const isVisible = (element: HTMLElement): boolean =>
  element.getClientRects().length > 0 && !element.closest("[hidden], [aria-hidden='true'], [role='dialog'], [inert]");

const textOf = (element: HTMLElement): string => element.textContent?.replace(/\s+/g, " ").trim() ?? "";

const prefersReducedMotion = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Lê da página os títulos das seções e as abas; assim cada tela ganha o índice sem registrar nada. */
export function scanScreen(main: HTMLElement): Screen {
  const sections: ScreenEntry[] = [];
  const seen = new Set<string>();
  main.querySelectorAll<HTMLElement>("h2").forEach((heading, index) => {
    const label = textOf(heading);
    if (!label || !isVisible(heading) || seen.has(label)) return;
    seen.add(label);
    sections.push({ id: `section-${index}`, label, element: heading });
  });
  const tabs: ScreenEntry[] = [];
  let activeTab: string | undefined;
  main.querySelectorAll<HTMLElement>("[role='tab']").forEach((tab, index) => {
    const label = textOf(tab);
    if (!label || !isVisible(tab)) return;
    tabs.push({ id: `tab-${index}`, label, element: tab });
    if (tab.getAttribute("aria-selected") === "true") activeTab = `tab-${index}`;
  });
  // Nome da tela para o cabeçalho do índice: o primeiro título principal visível.
  const heading = [...main.querySelectorAll<HTMLElement>("h1")].find((element) => isVisible(element) && textOf(element));
  const title = heading ? textOf(heading) : undefined;
  return { sections, tabs, ...(activeTab ? { activeTab } : {}), ...(title ? { title } : {}) };
}

interface IndexPanelProps {
  readonly panelRef: RefObject<HTMLDivElement | null>;
  readonly phase: Exclude<Phase, "closed">;
  readonly screen: Screen;
  readonly current?: string;
  readonly progress: number;
  readonly extras: readonly SectionDrawerExtra[];
  readonly onClose: () => void;
  readonly onSection: (entry: ScreenEntry) => void;
  readonly onTab: (entry: ScreenEntry) => void;
  readonly onExtra: (extra: SectionDrawerExtra) => void;
}

/**
 * O cartão de vidro em si. Fica num componente próprio porque o vidro mede a superfície ao montar:
 * se o hook vivesse no pai, a referência ainda estaria vazia e a refração nunca ligaria.
 */
function IndexPanel({ panelRef, phase, screen, current, progress, extras, onClose, onSection, onTab, onExtra }: IndexPanelProps) {
  const glass = useLiquidGlass(panelRef, PANEL_RADIUS);
  const titleId = useId();
  const listRef = useRef<HTMLOListElement>(null);
  const scrollerRef = useRef<HTMLElement>(null);
  const open = phase === "open";
  useFocusTrap(panelRef, open);
  useEscapeKey(open, onClose);

  // Ao abrir: a seção atual já aparece no meio da lista e recebe o foco.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const scroller = scrollerRef.current;
    if (!panel) return;
    const target = panel.querySelector<HTMLButtonElement>("nav button[aria-current='true']") ?? panel.querySelector<HTMLButtonElement>("nav button");
    if (scroller && target) {
      const offset = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      scroller.scrollTop = Math.max(0, scroller.scrollTop + offset - scroller.clientHeight / 2 + target.offsetHeight / 2);
    }
    (target ?? panel).focus({ preventScroll: true });
    // Só ao montar (a referência é estável): depois disso o foco é da pessoa.
  }, [panelRef]);

  // Pílula dourada que desliza até a seção à vista.
  useLayoutEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLButtonElement>("button[aria-current='true']");
    if (!list) return;
    list.style.setProperty("--pill-y", `${active?.offsetTop ?? 0}px`);
    list.style.setProperty("--pill-h", `${active?.offsetHeight ?? 0}px`);
    list.toggleAttribute("data-pill", Boolean(active));
  }, [current, screen.sections]);

  const position = screen.sections.findIndex((entry) => entry.id === current);
  return <div
    ref={panelRef}
    role="dialog"
    aria-modal="true"
    aria-labelledby={titleId}
    tabIndex={-1}
    data-state={phase}
    className={`${glass.className} ${styles.panel}`}
    style={{ ...glass.style, "--read": progress } as CSSProperties}
  >
    {glass.filter}
    <header className={styles.head}>
      <div id={titleId} className={styles.title}>
        <span className={styles.eyebrow}>Nesta tela</span>
        {screen.title ? <strong>{screen.title}</strong> : null}
      </div>
      <button type="button" className={styles.close} aria-label="Fechar índice" onClick={onClose}><X size={16} weight="bold" aria-hidden="true" /></button>
    </header>
    <nav ref={scrollerRef} className={styles.index} aria-label="Partes desta tela">
      {screen.tabs.length ? <section aria-labelledby={`${titleId}-tabs`}>
        <h3 id={`${titleId}-tabs`}><SquaresFour size={12} weight="bold" aria-hidden="true" />Abas</h3>
        <ul className={styles.tabs}>{screen.tabs.map((entry) => <li key={entry.id}>
          <button type="button" aria-current={entry.id === screen.activeTab ? "true" : undefined} onClick={() => onTab(entry)}>{entry.label}</button>
        </li>)}</ul>
      </section> : null}
      {screen.sections.length ? <section aria-labelledby={`${titleId}-sections`}>
        <h3 id={`${titleId}-sections`}><ListNumbers size={12} weight="bold" aria-hidden="true" />Seções
          {position >= 0 ? <span className={styles.position} aria-hidden="true">{position + 1}/{screen.sections.length}</span> : null}
        </h3>
        <ol ref={listRef} className={styles.toc}>{screen.sections.map((entry) => <li key={entry.id}>
          <button type="button" aria-current={entry.id === current ? "true" : undefined} onClick={() => onSection(entry)}>{entry.label}</button>
        </li>)}</ol>
      </section> : null}
      {extras.length ? <section aria-labelledby={`${titleId}-extras`}>
        <h3 id={`${titleId}-extras`}><Lightning size={12} weight="bold" aria-hidden="true" />Atalhos</h3>
        <ul className={styles.extras}>{extras.map((extra) => <li key={extra.id}>
          <button type="button" onClick={() => onExtra(extra)}>
            {extra.icon ? <span className={styles.extraIcon} aria-hidden="true">{extra.icon}</span> : null}
            {extra.label}
            <CaretRight className={styles.extraCaret} size={14} weight="bold" aria-hidden="true" />
          </button>
        </li>)}</ul>
      </section> : null}
    </nav>
  </div>;
}

/**
 * Índice da tela para o celular: uma alça fina de vidro na borda direita abre um cartão flutuante com as
 * partes da tela atual. Tocar numa parte rola até ela, destaca por um instante e fecha. Na Jornada, as
 * abas também ficam aqui. Mostra quem está à vista (scroll-spy) e quanto da tela já foi lido.
 */
export function SectionDrawer({ mainRef, routeKey, extras = [], topOffsetPx = 88 }: SectionDrawerProps) {
  const [phase, setPhase] = useState<Phase>("closed");
  const [screen, setScreen] = useState<Screen>({ sections: [], tabs: [] });
  const [current, setCurrent] = useState<string>();
  const handleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const exitTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const rescan = useCallback(() => {
    const main = mainRef.current;
    if (main) setScreen(scanScreen(main));
  }, [mainRef]);

  useEffect(() => () => clearTimeout(exitTimer.current), []);

  // Conteúdo chega aos poucos (telas carregam por partes): relê a cada mudança, sem pesar.
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return undefined;
    clearTimeout(exitTimer.current);
    setPhase("closed");
    rescan();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(rescan, 150); });
    observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "aria-selected"] });
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, [mainRef, rescan, routeKey]);

  // Scroll-spy: a última seção cujo título já passou da barra do topo. O progresso de leitura vai direto
  // para uma variável CSS (alça e cartão), sem renderizar de novo a cada quadro.
  useEffect(() => {
    let frame = 0;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      frame = 0;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      progressRef.current = progress;
      handleRef.current?.style.setProperty("--read", String(progress));
      panelRef.current?.style.setProperty("--read", String(progress));
      if (screen.sections.length === 0) { setCurrent(undefined); return; }
      let active: string | undefined;
      for (const entry of screen.sections) if (entry.element.getBoundingClientRect().top <= topOffsetPx + 24) active = entry.id;
      setCurrent(active ?? screen.sections[0]?.id);
    };
    // A alça se recolhe quando a página para e volta inteira enquanto a pessoa rola.
    const wake = () => {
      handleRef.current?.removeAttribute("data-rest");
      clearTimeout(rest);
      rest = setTimeout(() => handleRef.current?.setAttribute("data-rest", ""), REST_MS);
    };
    const onScroll = () => { wake(); if (!frame) frame = requestAnimationFrame(update); };
    update();
    wake();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); if (frame) cancelAnimationFrame(frame); clearTimeout(rest); };
  }, [screen.sections, topOffsetPx]);

  /** Fecha na hora (a página já vai rolar) ou com a saída animada (Esc, fundo, botão). */
  const close = useCallback((animated: boolean) => {
    clearTimeout(exitTimer.current);
    const focusHandle = () => requestAnimationFrame(() => handleRef.current?.focus({ preventScroll: true }));
    if (!animated || prefersReducedMotion()) { setPhase("closed"); focusHandle(); return; }
    setPhase("closing");
    focusHandle();
    exitTimer.current = setTimeout(() => setPhase("closed"), EXIT_MS);
  }, []);
  const dismiss = useCallback(() => close(true), [close]);

  const openPanel = () => { clearTimeout(exitTimer.current); setPhase("open"); };

  const goTo = (entry: ScreenEntry) => {
    close(false);
    const reduced = prefersReducedMotion();
    requestAnimationFrame(() => {
      const element = entry.element;
      element.style.scrollMarginTop = `${topOffsetPx}px`;
      element.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      if (!reduced) element.animate?.([{ backgroundColor: "color-mix(in srgb, var(--color-secondary) 28%, transparent)" }, { backgroundColor: "transparent" }], { duration: 1200, easing: "ease-out" });
    });
  };
  const goToTab = (entry: ScreenEntry) => { close(false); entry.element.click(); };
  const runExtra = (extra: SectionDrawerExtra) => { close(false); extra.onSelect(); };

  const total = screen.sections.length + screen.tabs.length + extras.length;
  if (screen.sections.length + screen.tabs.length < MIN_SECTIONS && extras.length === 0) return null;
  if (typeof document === "undefined") return null;
  const expanded = phase === "open";
  // Vai para o body: assim o posicionamento fixo não depende de quem monta o índice.
  return createPortal(<>
    <button
      ref={handleRef}
      type="button"
      className={`${glassStyles.glass} ${styles.handle}`}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      aria-label={`Abrir índice desta tela, ${total} partes`}
      tabIndex={expanded ? -1 : undefined}
      onClick={openPanel}
    >
      <span className={styles.handleCount} aria-hidden="true">{total}</span>
      <span className={styles.handleTrack} aria-hidden="true" />
    </button>
    {phase !== "closed" ? <>
      <div className={styles.scrim} data-state={phase} aria-hidden="true" onClick={dismiss} />
      <IndexPanel
        panelRef={panelRef}
        phase={phase}
        screen={screen}
        current={current}
        progress={progressRef.current}
        extras={extras}
        onClose={dismiss}
        onSection={goTo}
        onTab={goToTab}
        onExtra={runExtra}
      />
    </> : null}
  </>, document.body);
}
