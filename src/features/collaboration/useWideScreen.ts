import { useEffect, useState } from "react";

/** Tela larga o bastante para os cards de explicação ao lado do diálogo (desktop). */
export const WIDE_SCREEN_QUERY = "(min-width: 1024px)";

export function useWideScreen(): boolean {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.(WIDE_SCREEN_QUERY).matches));
  useEffect(() => {
    const query = window.matchMedia?.(WIDE_SCREEN_QUERY);
    if (!query) return;
    const update = () => setWide(query.matches);
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);
  return wide;
}
