import { useId, useLayoutEffect, useState, type CSSProperties, type ReactNode, type RefObject } from "react";

import styles from "./Glass.module.css";

/** Largura da borda que entorta o fundo e força do desvio, em px. */
const EDGE = 14;
const STRENGTH = 46;

/**
 * A refração usa `backdrop-filter: url()`, que só o Chromium desenha. O Safari aceita a regra e não
 * mostra nada (nem o desfoque), então `@supports` não serve: é preciso reconhecer o motor. No iPhone
 * todo navegador é WebKit e se identifica sem "Chrome/" (CriOS, EdgiOS, FxiOS).
 */
export function supportsRefraction(userAgent: string): boolean {
  return /\bChrom(e|ium)\/\d/.test(userAgent);
}

/** Vermelho desloca na horizontal, verde na vertical; o miolo cinza não mexe e mantém o texto legível. */
function displacementMap(width: number, height: number, radius: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="x"><stop stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient><linearGradient id="y" x2="0" y2="1"><stop stop-color="#000"/><stop offset="1" stop-color="#0f0"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="${EDGE / 2}"/></filter></defs><rect width="100%" height="100%"/><rect width="100%" height="100%" fill="url(#x)"/><rect width="100%" height="100%" fill="url(#y)" style="mix-blend-mode:screen"/><rect x="${EDGE}" y="${EDGE}" width="${Math.max(width - 2 * EDGE, 0)}" height="${Math.max(height - 2 * EDGE, 0)}" rx="${Math.max(radius - EDGE / 2, 0)}" fill="#808080" filter="url(#b)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export interface LiquidGlass {
  readonly className: string;
  readonly style: CSSProperties;
  /** Precisa ser renderizado dentro da superfície; vazio onde a refração não funciona. */
  readonly filter: ReactNode;
}

/** Superfície de vidro líquido: vidro fosco em qualquer aparelho, com refração na borda onde o navegador permite. */
/** Tela de toque: a refração pesa demais no celular (a página parece travar); lá fica só o vidro fosco. */
export function isTouchDevice(): boolean {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(pointer: coarse)").matches);
}

export function useLiquidGlass(ref: RefObject<HTMLElement | null>, radius = 20, options: { readonly refraction?: boolean } = {}): LiquidGlass {
  const refraction = options.refraction ?? true;
  const id = `glass-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [size, setSize] = useState<{ readonly width: number; readonly height: number }>();
  useLayoutEffect(() => {
    const element = ref.current;
    if (!refraction || !element || typeof ResizeObserver === "undefined" || !supportsRefraction(navigator.userAgent)) return undefined;
    const measure = () => {
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      setSize((current) => current?.width === width && current.height === height ? current : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, refraction]);
  if (!refraction || !size?.width || !size.height) return { className: styles.glass!, style: {}, filter: null };
  return {
    className: styles.glass!,
    style: { backdropFilter: `url(#${id}) blur(5px) saturate(1.7) brightness(.62)` },
    filter: <svg className={styles.filter} aria-hidden="true" focusable="false"><filter id={id} filterUnits="userSpaceOnUse" x="0" y="0" width={size.width} height={size.height} colorInterpolationFilters="sRGB">
      <feImage href={displacementMap(size.width, size.height, radius)} x="0" y="0" width={size.width} height={size.height} preserveAspectRatio="none" result="map" />
      <feDisplacementMap in="SourceGraphic" in2="map" scale={-STRENGTH} xChannelSelector="R" yChannelSelector="G" />
    </filter></svg>,
  };
}
