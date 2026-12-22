/**
 * Mantém o login até a pessoa tocar em "Sair".
 *
 * O token de renovação do Firebase não expira por tempo, mas o SDK apaga a sessão salva quando a
 * conferência feita ao abrir o app falha por qualquer motivo que não seja falta de rede (servidor
 * instável, limite de requisições) ou quando o IndexedDB não responde. Aqui fica uma cópia da sessão;
 * se o SDK disser "sem conta" sem que alguém tenha saído, a pessoa segue na própria conta com os dados
 * do aparelho enquanto a cópia é conferida de novo. Conta desativada, excluída ou com a senha trocada é
 * recusada pelo servidor e pede novo login, sem tirar a pessoa dos dados locais.
 */

import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { type AuthSession } from "@application/ports/auth-port";
import { browserLocalPersistence, initializeAuth, updateCurrentUser, type Auth, type User } from "firebase/auth";

const RESTORE_APP = "session-restore";
/** Depois da última, repete sempre no mesmo intervalo. */
const RETRY_DELAYS_MS: readonly number[] = [2_000, 10_000, 30_000, 120_000];
/** Respostas em que insistir não adianta: só um novo login resolve. */
const REJECTED = /^(TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN)/;

function browserStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export interface SessionKeeper {
  /** Guarda a sessão confirmada. */
  remember(user: User): void;
  /** Saída pedida pela pessoa: nada deve trazer a conta de volta. */
  forget(): void;
  /** Conta que ninguém encerrou, com o andamento da confirmação. */
  savedSession(): AuthSession | null;
  /** O SDK perdeu a sessão: tenta devolvê-la até conseguir ou o servidor recusar. */
  recover(): void;
  /** Avisa quando o andamento muda. A sessão devolvida chega pelo próprio SDK. */
  subscribe(listener: () => void): () => void;
}

interface SavedUser {
  readonly uid: string;
  readonly email?: string | null;
  readonly stsTokenManager?: { readonly refreshToken?: string };
}

export class FirebaseSessionKeeper implements SessionKeeper {
  private readonly key: string;
  private readonly listeners = new Set<() => void>();
  private access: NonNullable<AuthSession["access"]> = "checking";
  private attempts = 0;
  private running = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly app: FirebaseApp,
    private readonly auth: Auth,
    private readonly storage: Storage | undefined = browserStorage(),
  ) {
    this.key = `rpg-companion.session.${app.options?.projectId ?? "default"}`;
    // Voltou a rede ou a pessoa voltou ao app: não espera o próximo intervalo.
    const retryNow = () => { if (this.timer !== undefined && document.visibilityState === "visible") void this.attempt(); };
    if (typeof window !== "undefined") {
      window.addEventListener("online", retryNow);
      document.addEventListener("visibilitychange", retryNow);
    }
  }

  remember(user: User): void {
    this.reset();
    try {
      this.storage?.setItem(this.key, JSON.stringify(user.toJSON()));
    } catch { /* armazenamento cheio ou bloqueado: vale só a cópia do SDK */ }
    // Pede ao navegador para não descartar os dados do app quando faltar espaço.
    if (typeof navigator !== "undefined") void navigator.storage?.persist?.().catch(() => undefined);
  }

  forget(): void {
    this.reset();
    try {
      this.storage?.removeItem(this.key);
    } catch { /* idem */ }
  }

  savedSession(): AuthSession | null {
    const user = this.user();
    return user ? { uid: user.uid, email: user.email ?? null, access: this.access } : null;
  }

  recover(): void {
    if (this.running || this.timer !== undefined || this.access === "rejected") return;
    this.access = "recovering";
    void this.attempt();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private read(): string | null {
    try {
      return this.storage?.getItem(this.key) ?? null;
    } catch {
      return null;
    }
  }

  private user(): SavedUser | undefined {
    try {
      const value = JSON.parse(this.read() ?? "null") as SavedUser | null;
      return typeof value?.uid === "string" ? value : undefined;
    } catch {
      return undefined;
    }
  }

  private reset(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.attempts = 0;
    this.access = "checking";
  }

  private async attempt(): Promise<void> {
    if (this.running) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.running = true;
    const saved = this.read();
    const restored = await this.restore().catch(() => false);
    const rejected = !restored && saved !== null && await this.isRejected();
    this.running = false;
    if (restored || this.auth.currentUser) return;
    // Outra aba saiu da conta, ou a pessoa saiu, enquanto conferia.
    if (this.read() === null) return this.notify();
    if (rejected && this.read() === saved) {
      this.access = "rejected";
      return this.notify();
    }
    this.timer = setTimeout(() => void this.attempt(), RETRY_DELAYS_MS[Math.min(this.attempts, RETRY_DELAYS_MS.length - 1)]);
    this.attempts += 1;
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  /** O SDK não diz por que descartou a sessão; a renovação do token diz. */
  private async isRejected(): Promise<boolean> {
    const refreshToken = this.user()?.stsTokenManager?.refreshToken;
    if (!refreshToken) return true;
    try {
      const response = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(this.app.options.apiKey ?? "")}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
      });
      if (response.ok) return false;
      const body = await response.json() as { readonly error?: { readonly message?: string } };
      return REJECTED.test(body.error?.message ?? "");
    } catch {
      return false;
    }
  }

  /** Um Auth temporário lê a cópia e a confere no servidor; só então ela vira a sessão do app. */
  private async restore(): Promise<boolean> {
    const saved = this.read();
    if (!saved || !this.storage) return false;
    const temporaryKey = `firebase:authUser:${this.app.options.apiKey}:${RESTORE_APP}`;
    this.storage.setItem(temporaryKey, saved);
    const temporaryApp = initializeApp(this.app.options, RESTORE_APP);
    try {
      const temporary = initializeAuth(temporaryApp, { persistence: browserLocalPersistence });
      await temporary.authStateReady();
      // Enquanto conferia, a pessoa pode ter saído ou entrado com outra conta.
      if (this.read() !== saved || this.auth.currentUser || !temporary.currentUser) return false;
      await updateCurrentUser(this.auth, temporary.currentUser);
      return true;
    } finally {
      this.storage.removeItem(temporaryKey);
      await deleteApp(temporaryApp).catch(() => undefined);
    }
  }
}
