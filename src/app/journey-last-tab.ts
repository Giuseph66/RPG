/**
 * Última aba da Jornada aberta neste aparelho (ex.: Sessões). Ao sair para outra tela e voltar pela navegação
 * principal, a Jornada reabre nela em vez da Visão geral.
 */
const STORAGE_KEY = "rpg.journey.lastTab";

/** Abas que valem lembrar. Visão geral é o padrão: escolhê-la só limpa a memória. */
const REMEMBERED_TABS: ReadonlySet<string> = new Set(["map", "journal", "npcs", "items", "sessions", "participants"]);

type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): TabStorage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function isJourneyPath(path: string): boolean {
  return path === "/journey" || path.startsWith("/journey/");
}

/** Chame a cada mudança de rota: aba conhecida grava, Visão geral limpa, o resto (avisos, outras telas) não mexe. */
export function rememberJourneyPath(path: string, storage: TabStorage | undefined = defaultStorage()): void {
  if (!storage || !isJourneyPath(path)) return;
  const tab = path.split("/")[2];
  try {
    if (!tab) storage.removeItem(STORAGE_KEY);
    else if (REMEMBERED_TABS.has(tab)) storage.setItem(STORAGE_KEY, tab);
  } catch {
    // Sem armazenamento disponível: a Jornada só volta na Visão geral.
  }
}

/**
 * Destino de uma navegação. Ir à Jornada vindo de fora dela (ficha, ações…) abre a última aba; já dentro da
 * Jornada, "/journey" continua sendo a Visão geral (é o que a aba Visão geral pede).
 */
export function resolveJourneyTarget(to: string, currentPath: string, storage: TabStorage | undefined = defaultStorage()): string {
  if (to !== "/journey" || isJourneyPath(currentPath) || !storage) return to;
  try {
    const tab = storage.getItem(STORAGE_KEY);
    return tab && REMEMBERED_TABS.has(tab) ? `/journey/${tab}` : to;
  } catch {
    return to;
  }
}
