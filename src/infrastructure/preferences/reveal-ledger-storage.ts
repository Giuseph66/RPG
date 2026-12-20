import { isRevealLedger, type RevealLedger } from "@domain/campaign/creatures/reveal-notices";

const PREFIX = "rpg-companion.reveal-notices";

/** Um registro por conta e campanha: duas pessoas no mesmo aparelho não dividem avisos. */
export const revealLedgerKey = (accountId: string, campaignId: string): string => `${PREFIX}.${accountId}.${campaignId}`;

/** Sem localStorage (modo privado, cota cheia), vale a memória desta execução. */
const memory = new Map<string, RevealLedger>();

export function readRevealLedger(key: string): RevealLedger | undefined {
  if (memory.has(key)) return memory.get(key);
  try {
    const raw = localStorage.getItem(key);
    const value: unknown = raw ? JSON.parse(raw) : undefined;
    return isRevealLedger(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function writeRevealLedger(key: string, ledger: RevealLedger): void {
  try {
    localStorage.setItem(key, JSON.stringify(ledger));
    memory.delete(key);
  } catch {
    memory.set(key, ledger);
  }
}
