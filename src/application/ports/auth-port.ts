/**
 * AuthPort. Autoridade: docs/criacao/decisoes/ADR-0007-cloud-sync.md ("Firebase Authentication
 * começa com email e senha"; "sessão autenticada identifica o usuário; nenhuma chave de cliente
 * é tratada como segredo").
 *
 * Isola o domínio/aplicação do SDK de autenticação concreto. Nenhum tipo do Firebase (ou de
 * qualquer outro provedor) atravessa esta fronteira.
 */

import { type Result } from "@domain/contracts/errors";

export interface AuthSession {
  readonly uid: string;
  readonly email: string | null;
  /**
   * Ausente quando o servidor confirmou a conta. Com a conta salva no aparelho e ainda não confirmada:
   * "checking" ao abrir o app, "recovering" enquanto o servidor falha, "rejected" se ele exigir novo login.
   * A identidade vale para os dados locais; nada é enviado à nuvem até a confirmação.
   */
  readonly access?: "checking" | "recovering" | "rejected";
}

export interface AuthUnavailableError {
  readonly code: "auth-unavailable";
  readonly message: string;
  readonly cause?: string;
}

export interface AuthCredentialsError {
  readonly code: "auth-credentials-error";
  readonly message: string;
  /** Motivo normalizado, independente do provedor (ex.: "email-in-use", "invalid-credential"). */
  readonly reason: string;
}

/** União fechada de erros de autenticação; distinta de AppError (contratos de domínio local). */
export type AuthError = AuthUnavailableError | AuthCredentialsError;

export interface AuthPort {
  registerWithEmailAndPassword(email: string, password: string): Promise<Result<AuthSession, AuthError>>;
  signInWithEmailAndPassword(email: string, password: string): Promise<Result<AuthSession, AuthError>>;
  signOut(): Promise<Result<void, AuthError>>;
  /** Sessão atual, inclusive a salva no aparelho e ainda não confirmada (`access`); null sem conta. */
  currentSession(): AuthSession | null;
  /** Observa mudanças de sessão (login, logout, expiração). Retorna função de cancelamento. */
  observeSession(listener: (session: AuthSession | null) => void): () => void;
}
