import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { CaretRight, Lightning, ListNumbers, SquaresFour } from "@phosphor-icons/react";

import { GlassSheet } from "@components/ui/Glass/GlassSheet";
import glassStyles from "@components/ui/Glass/Glass.module.css";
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

const MIN_SECTIONS = 2;
/** Faixa da borda direita onde o arrasto começa; fora dos ~24px que o gesto de voltar do Android costuma reservar. */
const EDGE_SWIPE_PX = 64;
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

interface IndexContentProps {
  readonly screen: Screen;
  readonly current?: string;
  readonly extras: readonly SectionDrawerExtra[];
  readonly scrollerRef: RefObject<HTMLDivElement | null>;
  readonly onSection: (entry: ScreenEntry) => void;
  readonly onTab: (entry: ScreenEntry) => void;
  readonly onExtra: (extra: SectionDrawerExtra) => void;
}

/** A lista dentro do cartão: abas, seções numeradas com trilho de leitura e atalhos. */
function IndexContent({ screen, current, extras, scrollerRef, onSection, onTab, onExtra }: IndexContentProps) {
  const idBase = useId();
  const listRef = useRef<HTMLOListElement>(null);

  // Ao abrir: a seção atual já aparece no meio da lista.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const target = scroller?.querySelector<HTMLButtonElement>("button[aria-current='true']");
    if (!scroller || !target) return;
    const offset = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTop = Math.max(0, scroller.scrollTop + offset - scroller.clientHeight / 2 + target.offsetHeight / 2);
  }, [scrollerRef]);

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
  return <nav className={styles.index} aria-label="Partes desta tela">
    {screen.tabs.length ? <section aria-labelledby={`${idBase}-tabs`}>
      <h3 id={`${idBase}-tabs`}><SquaresFour size={12} weight="bold" aria-hidden="true" />Abas</h3>
      <ul className={styles.tabs}>{screen.tabs.map((entry) => <li key={entry.id}>
        <button type="button" aria-current={entry.id === screen.activeTab ? "true" : undefined} onClick={() => onTab(entry)}>{entry.label}</button>
      </li>)}</ul>
    </section> : null}
    {screen.sections.length ? <section aria-labelledby={`${idBase}-sections`}>
      <h3 id={`${idBase}-sections`}><ListNumbers size={12} weight="bold" aria-hidden="true" />Seções
        {position >= 0 ? <span className={styles.position} aria-hidden="true">{position + 1}/{screen.sections.length}</span> : null}
      </h3>
      <ol ref={listRef} className={styles.toc}>{screen.sections.map((entry) => <li key={entry.id}>
        <button type="button" aria-current={entry.id === current ? "true" : undefined} onClick={() => onSection(entry)}>{entry.label}</button>
      </li>)}</ol>
    </section> : null}
    {extras.length ? <section aria-labelledby={`${idBase}-extras`}>
      <h3 id={`${idBase}-extras`}><Lightning size={12} weight="bold" aria-hidden="true" />Atalhos</h3>
      <ul className={styles.extras}>{extras.map((extra) => <li key={extra.id}>
        <button type="button" onClick={() => onExtra(extra)}>
          {extra.icon ? <span className={styles.extraIcon} aria-hidden="true">{extra.icon}</span> : null}
          {extra.label}
          <CaretRight className={styles.extraCaret} size={14} weight="bold" aria-hidden="true" />
        </button>
      </li>)}</ul>
    </section> : null}
  </nav>;
}

/**
 * Índice da tela para o celular: uma alça fina de vidro na borda direita abre um cartão flutuante
 * (GlassSheet) com as partes da tela atual. Tocar numa parte rola até ela, destaca por um instante e fecha.
 * Mostra quem está à vista (scroll-spy) e quanto da tela já foi lido.
 */
export function SectionDrawer({ mainRef, routeKey, extras = [], topOffsetPx = 88 }: SectionDrawerProps) {
  const [open, setOpen] = useState(false);
  const [screen, setScreen] = useState<Screen>({ sections: [], tabs: [] });
  const [current, setCurrent] = useState<string>();
  const handleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const paintedProgress = useRef(-1);

  const rescan = useCallback(() => {
    const main = mainRef.current;
    if (main) setScreen(scanScreen(main));
  }, [mainRef]);

  // Conteúdo chega aos poucos (telas carregam por partes): relê a cada mudança, sem pesar.
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return undefined;
    setOpen(false);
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
      // Só escreve quando o progresso muda de fato: cada escrita refaz o estilo da alça durante a rolagem.
      if (progress !== paintedProgress.current && (Math.abs(progress - paintedProgress.current) >= 0.01 || progress === 0 || progress === 1)) {
        paintedProgress.current = progress;
        handleRef.current?.style.setProperty("--read", String(progress));
        panelRef.current?.style.setProperty("--read", String(progress));
      }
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

  // Escolher algo fecha na hora (a página vai rolar); Esc, fundo e X fecham com a saída animada.
  const [animateExit, setAnimateExit] = useState(true);
  const close = useCallback(() => { setAnimateExit(false); setOpen(false); }, []);

  // Arrastar da borda direita para a esquerda abre o índice. Só no celular e só com algo para mostrar.
  const hasIndex = screen.sections.length + screen.tabs.length >= MIN_SECTIONS || extras.length > 0;
  useEffect(() => {
    if (open || !hasIndex || !window.matchMedia?.("(max-width: 767px)").matches) return undefined;
    let start: { readonly x: number; readonly y: number } | undefined;
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      const target = event.target as Element | null;
      // Começa na faixa da borda direita ou na própria alça; campos de texto e listas que rolam de lado ficam de fora.
      const inEdge = touch !== undefined && touch.clientX >= window.innerWidth - EDGE_SWIPE_PX;
      const onHandle = Boolean(target?.closest?.("[data-section-handle]"));
      const blocked = Boolean(target?.closest?.("input, textarea, select, [role='tablist'], [role='slider']"));
      start = touch && event.touches.length === 1 && (inEdge || onHandle) && !blocked ? { x: touch.clientX, y: touch.clientY } : undefined;
    };
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch) return;
      const dx = start.x - touch.clientX;
      const dy = Math.abs(touch.clientY - start.y);
      if (dy > 36 && dy > dx) { start = undefined; return; }
      if (dx > 40) { start = undefined; setAnimateExit(true); setOpen(true); }
    };
    const onEnd = () => { start = undefined; };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [open, hasIndex]);
  const dismiss = useCallback(() => { setAnimateExit(true); setOpen(false); }, []);

  const goTo = (entry: ScreenEntry) => {
    close();
    const reduced = prefersReducedMotion();
    requestAnimationFrame(() => {
      const element = entry.element;
      element.style.scrollMarginTop = `${topOffsetPx}px`;
      // Rolar suave por várias telas de uma ficha longa pesa e parece travado: acima de ~2 telas, pula direto.
      const far = Math.abs(element.getBoundingClientRect().top - topOffsetPx) > window.innerHeight * 2;
      element.scrollIntoView({ behavior: reduced || far ? "auto" : "smooth", block: "start" });
      if (!reduced) element.animate?.([{ backgroundColor: "color-mix(in srgb, var(--color-secondary) 28%, transparent)" }, { backgroundColor: "transparent" }], { duration: 1200, easing: "ease-out" });
    });
  };
  const goToTab = (entry: ScreenEntry) => { close(); entry.element.click(); };
  const runExtra = (extra: SectionDrawerExtra) => { close(); extra.onSelect(); };

  const total = screen.sections.length + screen.tabs.length + extras.length;
  if (screen.sections.length + screen.tabs.length < MIN_SECTIONS && extras.length === 0) return null;
  if (typeof document === "undefined") return null;
  // Vai para o body: assim o posicionamento fixo não depende de quem monta o índice.
  return <>
    {createPortal(<button
      ref={handleRef}
      type="button"
      data-section-handle=""
      className={`${glassStyles.glass} ${styles.handle}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={`Abrir índice desta tela, ${total} partes`}
      tabIndex={open ? -1 : undefined}
      onClick={() => setOpen(true)}
    >
      <span className={styles.handleCount} aria-hidden="true">{total}</span>
      <span className={styles.handleTrack} aria-hidden="true" />
    </button>, document.body)}
    <GlassSheet open={open} onClose={dismiss} animateExit={animateExit} eyebrow="Nesta tela" title={screen.title} closeLabel="Fechar índice" returnFocusRef={handleRef} panelRef={panelRef} bodyRef={bodyRef} style={{ "--read": progressRef.current } as CSSProperties}>
      <IndexContent screen={screen} current={current} extras={extras} scrollerRef={bodyRef} onSection={goTo} onTab={goToTab} onExtra={runExtra} />
    </GlassSheet>
  </>;
}
