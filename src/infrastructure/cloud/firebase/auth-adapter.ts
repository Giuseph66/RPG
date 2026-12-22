/**
 * Adaptador de AuthPort sobre Firebase Authentication (email/senha). Autoridade: ADR-0007
 * ("Firebase Authentication começa com email e senha"; "nenhuma chave de cliente é tratada
 * como segredo").
 *
 * Traduz erros do SDK para AuthError normalizado; nenhum tipo do `firebase/auth` escapa deste
 * módulo através do AuthPort.
 */

import {
  type Auth,
  type User,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword as firebaseSignIn,
  signOut as firebaseSignOut,
} from "firebase/auth";

import { type AuthError, type AuthPort, type AuthSession } from "@application/ports/auth-port";
import { type Result, err, ok } from "@domain/contracts/errors";

import { type FirebaseApp } from "firebase/app";

import { FirebaseSessionKeeper, type SessionKeeper } from "./session-keeper";

function toSession(user: User): AuthSession {
  return { uid: user.uid, email: user.email };
}

/** Mapeia códigos do Firebase (ex.: "auth/email-already-in-use") para um motivo normalizado. */
function toAuthError(error: unknown): AuthError {
  const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "unknown";
  const message = error instanceof Error ? error.message : "Falha de autenticação desconhecida.";
  const reason = code.startsWith("auth/") ? code.slice("auth/".length) : code;
  return { code: "auth-credentials-error", message, reason };
}

export class FirebaseAuthAdapter implements AuthPort {
  private readonly auth: Auth;
  private readonly keeper: SessionKeeper;
  private readonly unconfirmed = new Set<() => void>();

  constructor(app: FirebaseApp, keeper?: SessionKeeper) {
    this.auth = getAuth(app);
    this.keeper = keeper ?? new FirebaseSessionKeeper(app, this.auth);
  }

  async registerWithEmailAndPassword(email: string, password: string): Promise<Result<AuthSession, AuthError>> {
    try {
      const credential = await createUserWithEmailAndPassword(this.auth, email, password);
      return ok(toSession(credential.user));
    } catch (error) {
      return err(toAuthError(error));
    }
  }

  async signInWithEmailAndPassword(email: string, password: string): Promise<Result<AuthSession, AuthError>> {
    try {
      const credential = await firebaseSignIn(this.auth, email, password);
      return ok(toSession(credential.user));
    } catch (error) {
      return err(toAuthError(error));
    }
  }

  async signOut(): Promise<Result<void, AuthError>> {
    const user = this.auth.currentUser;
    try {
      // Antes de sair: o aviso de "sem conta" não pode encontrar uma sessão para devolver.
      this.keeper.forget();
      await firebaseSignOut(this.auth);
      // Conta ainda não confirmada: para o SDK nada mudou, então ele não avisa ninguém.
      if (!user) for (const refresh of this.unconfirmed) refresh();
      return ok(undefined);
    } catch (error) {
      if (user) this.keeper.remember(user);
      return err(toAuthError(error));
    }
  }

  currentSession(): AuthSession | null {
    return this.auth.currentUser ? toSession(this.auth.currentUser) : this.keeper.savedSession();
  }

  observeSession(listener: (session: AuthSession | null) => void): () => void {
    const refresh = () => { if (!this.auth.currentUser) listener(this.currentSession()); };
    this.unconfirmed.add(refresh);
    const unsubscribeKeeper = this.keeper.subscribe(refresh);
    const unsubscribe = onAuthStateChanged(this.auth, (user) => {
      if (user) {
        this.keeper.remember(user);
        listener(toSession(user));
        return;
      }
      // Ninguém saiu: a pessoa continua na própria conta enquanto a sessão é recuperada.
      if (this.keeper.savedSession()) this.keeper.recover();
      listener(this.keeper.savedSession());
    });
    return () => {
      this.unconfirmed.delete(refresh);
      unsubscribeKeeper();
      unsubscribe();
    };
  }
}
