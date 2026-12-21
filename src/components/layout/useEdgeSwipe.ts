import { useEffect, useRef } from "react";

/** Faixa da borda direita onde o arrasto começa; fora dos ~24px que o gesto de voltar do Android costuma reservar. */
const EDGE_SWIPE_PX = 64;

/**
 * Arrastar da borda direita para a esquerda (ou puxar a alça marcada com `data-section-handle`) abre um painel.
 * Só no celular; campos de texto e listas que rolam de lado ficam de fora.
 */
export function useEdgeSwipe(enabled: boolean, onOpen: () => void): void {
  const open = useRef(onOpen);
  open.current = onOpen;
  useEffect(() => {
    if (!enabled || !window.matchMedia?.("(max-width: 767px)").matches) return undefined;
    let start: { readonly x: number; readonly y: number } | undefined;
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      const target = event.target as Element | null;
      const inEdge = touch !== undefined && touch.clientX >= window.innerWidth - EDGE_SWIPE_PX;
      const onHandle = Boolean(target?.closest?.("[data-section-handle]"));
      const blocked = Boolean(target?.closest?.("input, textarea, select, [role='tablist'], [role='slider'], [data-swipe-ignore]"));
      start = touch && event.touches.length === 1 && (inEdge || onHandle) && !blocked ? { x: touch.clientX, y: touch.clientY } : undefined;
    };
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch) return;
      const dx = start.x - touch.clientX;
      const dy = Math.abs(touch.clientY - start.y);
      if (dy > 36 && dy > dx) { start = undefined; return; }
      if (dx > 40) { start = undefined; open.current(); }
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
  }, [enabled]);
}
