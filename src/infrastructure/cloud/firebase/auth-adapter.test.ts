import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = { currentUser: null as { uid: string; email: string | null } | null };
const getAuth = vi.fn((..._args: unknown[]) => mockAuth);
const createUserWithEmailAndPassword = vi.fn();
const signInWithEmailAndPassword = vi.fn();
const signOut = vi.fn();
const onAuthStateChanged = vi.fn();

vi.mock("firebase/auth", () => ({
  getAuth: (...args: unknown[]) => getAuth(...args),
  createUserWithEmailAndPassword: (...args: unknown[]) => createUserWithEmailAndPassword(...args),
  signInWithEmailAndPassword: (...args: unknown[]) => signInWithEmailAndPassword(...args),
  signOut: (...args: unknown[]) => signOut(...args),
  onAuthStateChanged: (...args: unknown[]) => onAuthStateChanged(...args),
  initializeAuth: vi.fn(),
  updateCurrentUser: vi.fn(),
  browserLocalPersistence: {},
}));

import type { AuthSession } from "@application/ports/auth-port";
import { FirebaseAuthAdapter } from "./auth-adapter";

const fakeApp = {} as never;
const fakeKeeper = (saved: AuthSession | null) => {
  const listeners = new Set<() => void>();
  return {
    remember: vi.fn(), forget: vi.fn(), recover: vi.fn(), savedSession: vi.fn((): AuthSession | null => saved),
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    notify: () => { for (const listener of listeners) listener(); },
  };
};

describe("FirebaseAuthAdapter", () => {
  beforeEach(() => {
    mockAuth.currentUser = null;
    getAuth.mockClear();
    createUserWithEmailAndPassword.mockReset();
    signInWithEmailAndPassword.mockReset();
    signOut.mockReset();
    onAuthStateChanged.mockReset();
  });

  it("registra usuário e retorna sessão normalizada em sucesso", async () => {
    createUserWithEmailAndPassword.mockResolvedValueOnce({ user: { uid: "u1", email: "a@b.com" } });
    const adapter = new FirebaseAuthAdapter(fakeApp);

    const result = await adapter.registerWithEmailAndPassword("a@b.com", "secret123");

    expect(result).toEqual({ ok: true, value: { uid: "u1", email: "a@b.com" } });
  });

  it("normaliza erro do SDK ao registrar com email já em uso", async () => {
    createUserWithEmailAndPassword.mockRejectedValueOnce(
      Object.assign(new Error("The email address is already in use."), { code: "auth/email-already-in-use" }),
    );
    const adapter = new FirebaseAuthAdapter(fakeApp);

    const result = await adapter.registerWithEmailAndPassword("a@b.com", "secret123");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toEqual({
        code: "auth-credentials-error",
        message: "The email address is already in use.",
        reason: "email-already-in-use",
      });
    }
  });

  it("entra com email/senha e retorna sessão", async () => {
    signInWithEmailAndPassword.mockResolvedValueOnce({ user: { uid: "u2", email: "c@d.com" } });
    const adapter = new FirebaseAuthAdapter(fakeApp);

    const result = await adapter.signInWithEmailAndPassword("c@d.com", "secret123");

    expect(result).toEqual({ ok: true, value: { uid: "u2", email: "c@d.com" } });
  });

  it("normaliza credencial inválida ao entrar", async () => {
    signInWithEmailAndPassword.mockRejectedValueOnce(
      Object.assign(new Error("Invalid credential"), { code: "auth/invalid-credential" }),
    );
    const adapter = new FirebaseAuthAdapter(fakeApp);

    const result = await adapter.signInWithEmailAndPassword("c@d.com", "wrong");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("auth-credentials-error");
      if (result.error.code === "auth-credentials-error") {
        expect(result.error.reason).toBe("invalid-credential");
      }
    }
  });

  it("sai da sessão com sucesso", async () => {
    signOut.mockResolvedValueOnce(undefined);
    const adapter = new FirebaseAuthAdapter(fakeApp);

    const result = await adapter.signOut();

    expect(result).toEqual({ ok: true, value: undefined });
  });

  it("propaga falha de signOut como AuthError", async () => {
    signOut.mockRejectedValueOnce(new Error("network down"));
    const adapter = new FirebaseAuthAdapter(fakeApp);

    const result = await adapter.signOut();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("auth-credentials-error");
      if (result.error.code === "auth-credentials-error") {
        expect(result.error.reason).toBe("unknown");
      }
    }
  });

  it("currentSession reflete o usuário atual do SDK", () => {
    mockAuth.currentUser = { uid: "u3", email: "e@f.com" };
    const adapter = new FirebaseAuthAdapter(fakeApp);

    expect(adapter.currentSession()).toEqual({ uid: "u3", email: "e@f.com" });
  });

  it("currentSession retorna null sem usuário logado", () => {
    const adapter = new FirebaseAuthAdapter(fakeApp);

    expect(adapter.currentSession()).toBeNull();
  });

  it("observeSession repassa eventos do SDK traduzidos e retorna unsubscribe", () => {
    const unsubscribe = vi.fn();
    let capturedCallback: ((user: unknown) => void) | undefined;
    onAuthStateChanged.mockImplementationOnce((_auth: unknown, callback: (user: unknown) => void) => {
      capturedCallback = callback;
      return unsubscribe;
    });
    const adapter = new FirebaseAuthAdapter(fakeApp, fakeKeeper(null));
    const listener = vi.fn();

    const stop = adapter.observeSession(listener);
    capturedCallback?.({ uid: "u4", email: null });
    capturedCallback?.(null);
    stop();

    expect(listener).toHaveBeenNthCalledWith(1, { uid: "u4", email: null });
    expect(listener).toHaveBeenNthCalledWith(2, null);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("sessão que ninguém encerrou continua valendo enquanto é recuperada", () => {
    let emit: ((user: unknown) => void) | undefined;
    onAuthStateChanged.mockImplementation((_auth: unknown, callback: (user: unknown) => void) => { emit = callback; return vi.fn(); });
    const keeper = fakeKeeper({ uid: "u1", email: "a@b.com", access: "recovering" });
    const adapter = new FirebaseAuthAdapter(fakeApp, keeper);
    expect(adapter.currentSession()).toMatchObject({ uid: "u1", access: "recovering" });
    const listener = vi.fn();
    adapter.observeSession(listener);
    emit!(null);
    expect(keeper.recover).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenLastCalledWith({ uid: "u1", email: "a@b.com", access: "recovering" });
    keeper.savedSession.mockReturnValue({ uid: "u1", email: "a@b.com", access: "rejected" });
    keeper.notify();
    expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ access: "rejected" }));
    expect(listener).not.toHaveBeenCalledWith(null);
  });

  it("sair sem a conta confirmada avisa quem observa", async () => {
    onAuthStateChanged.mockImplementation(() => vi.fn());
    const keeper = fakeKeeper({ uid: "u1", email: null, access: "rejected" });
    keeper.forget.mockImplementation(() => { keeper.savedSession.mockReturnValue(null); });
    const adapter = new FirebaseAuthAdapter(fakeApp, keeper);
    const listener = vi.fn();
    adapter.observeSession(listener);
    await adapter.signOut();
    expect(listener).toHaveBeenLastCalledWith(null);
  });

  it("sair de propósito esquece a sessão antes de encerrar; se falhar, guarda de novo", async () => {
    const keeper = fakeKeeper(null);
    const adapter = new FirebaseAuthAdapter(fakeApp, keeper);
    signOut.mockImplementationOnce(async () => { expect(keeper.forget).toHaveBeenCalledOnce(); });
    await adapter.signOut();
    expect(keeper.remember).not.toHaveBeenCalled();
    mockAuth.currentUser = { uid: "u5", email: null };
    signOut.mockRejectedValueOnce(new Error("falhou"));
    await adapter.signOut();
    expect(keeper.remember).toHaveBeenCalledWith(mockAuth.currentUser);
  });
});
