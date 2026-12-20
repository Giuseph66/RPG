import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import { fireEvent, mount } from "@components/ui/testUtils";
import type { AuthError, AuthPort, AuthSession } from "@application/ports/auth-port";
import { err, ok } from "@domain/contracts/errors";
import { asUuid } from "@domain/contracts/ids";
import { AccountPanel } from "./AccountPanel";

function fakeAuth(initial: AuthSession | null = null) {
  let session = initial;
  const listeners = new Set<(value: AuthSession | null) => void>();
  const auth: AuthPort = {
    currentSession: () => session,
    observeSession: (listener) => { listeners.add(listener); queueMicrotask(() => listener(session)); return () => listeners.delete(listener); },
    registerWithEmailAndPassword: vi.fn(async (email: string) => {
      session = { uid: "new-user", email };
      for (const listener of listeners) listener(session);
      return ok(session);
    }),
    signInWithEmailAndPassword: vi.fn(async (email: string) => {
      session = { uid: "user-1", email };
      for (const listener of listeners) listener(session);
      return ok(session);
    }),
    signOut: vi.fn(async () => {
      session = null;
      for (const listener of listeners) listener(null);
      return ok(undefined);
    }),
  };
  return auth;
}

async function input(container: HTMLElement, type: string, value: string) {
  const field = container.querySelector(`input[type="${type}"]`) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setter?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return field;
}

describe("AccountPanel", () => {
  it("explica o modo local quando Firebase não está configurado", async () => {
    const mounted = await mount(<AccountPanel availability={{ available: false, missingKeys: ["VITE_FIREBASE_API_KEY"] }} />);
    expect(mounted.container.textContent).toContain("Modo local");
    expect(mounted.container.textContent).toContain("Firebase Authentication ainda não está disponível");
    expect(mounted.container.querySelector("input")).toBeNull();
    await mounted.unmount();
  });

  it("não oferece uma sessão remota quando o adapter não inicializou", async () => {
    const mounted = await mount(<AccountPanel availability={{ available: true }} />);
    expect(mounted.container.textContent).toContain("Firebase Authentication ainda não está disponível");
    expect(mounted.container.querySelector("form")).toBeNull();
    await mounted.unmount();
  });

  it("entra com email/senha e observa a sessão", async () => {
    const auth = fakeAuth();
    const mounted = await mount(<AccountPanel auth={auth} availability={{ available: true }} />);
    await input(mounted.container, "email", "jogador@example.com");
    await input(mounted.container, "password", "senha-segura");
    const form = mounted.container.querySelector("form") as HTMLFormElement;
    await fireEvent(form, new SubmitEvent("submit", { bubbles: true, cancelable: true }));
    expect(auth.signInWithEmailAndPassword).toHaveBeenCalledWith("jogador@example.com", "senha-segura");
    expect(mounted.container.textContent).toContain("Sessão ativa");
    expect(mounted.container.textContent).toContain("jogador@example.com");
    expect((mounted.container.querySelector('input[type="password"]') as HTMLInputElement | null)?.value).toBeUndefined();
    await mounted.unmount();
  });

  it("permite criar conta e não retém a senha depois do sucesso", async () => {
    const auth = fakeAuth();
    const mounted = await mount(<AccountPanel auth={auth} availability={{ available: true }} />);
    const toggle = [...mounted.container.querySelectorAll("button")].find((button) => button.textContent?.includes("Criar uma conta"));
    await fireEvent(toggle!, new MouseEvent("click", { bubbles: true }));
    await input(mounted.container, "email", "novo@example.com");
    await input(mounted.container, "password", "senha-nova");
    await fireEvent(mounted.container.querySelector("form")!, new SubmitEvent("submit", { bubbles: true, cancelable: true }));
    expect(auth.registerWithEmailAndPassword).toHaveBeenCalledWith("novo@example.com", "senha-nova");
    expect(mounted.container.textContent).toContain("Sessão ativa");
    await mounted.unmount();
  });

  it("salva a preferência de mestre na criação da conta sem alterar o vínculo de campanha", async () => {
    const auth = fakeAuth();
    const membership = {
      localActor: () => undefined,
      ensureAccount: vi.fn(async (input: { readonly preferredCampaignRole?: "master" | "player" }) => ok({ preferredCampaignRole: input.preferredCampaignRole })),
    } as unknown as import("@application/membership").MembershipService;
    const mounted = await mount(<AccountPanel auth={auth} availability={{ available: true }} membership={membership} />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((button) => button.textContent?.includes("Criar uma conta"))!, new MouseEvent("click", { bubbles: true }));
    const masterChoice = mounted.container.querySelector('input[name="preferred-role"][value="master"]') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked")?.set?.call(masterChoice, true);
      masterChoice.dispatchEvent(new Event("click", { bubbles: true }));
    });
    await input(mounted.container, "email", "mestre@example.com");
    await input(mounted.container, "password", "senha-nova");
    await fireEvent(mounted.container.querySelector("form")!, new SubmitEvent("submit", { bubbles: true, cancelable: true }));

    expect(membership.ensureAccount).toHaveBeenCalledWith(expect.objectContaining({ preferredCampaignRole: "master", email: "mestre@example.com" }));
    expect(mounted.container.textContent).toContain("Painel do mestre");
    await mounted.unmount();
  });

  it("depois de criada a conta, o papel aparece só como texto e não tem opções para trocar", async () => {
    const auth = fakeAuth({ uid: "user-1", email: "mestre@example.com" });
    const membership = {
      localActor: () => undefined,
      ensureAccount: vi.fn(async () => ok({ displayName: "Mestre", preferredCampaignRole: "master" as const })),
    } as unknown as import("@application/membership").MembershipService;
    const mounted = await mount(<AccountPanel auth={auth} availability={{ available: true }} membership={membership} />);
    await act(async () => { await Promise.resolve(); });
    expect(mounted.container.querySelectorAll('input[type="radio"]')).toHaveLength(0);
    expect(mounted.container.textContent).toContain("Não pode ser alterado depois");
    expect(mounted.container.textContent).toContain("Mestre");
    await mounted.unmount();
  });

  it("mostra erro acionável e limpa a senha", async () => {
    const auth = fakeAuth();
    const credentialsError: AuthError = { code: "auth-credentials-error", reason: "wrong-password", message: "wrong" };
    auth.signInWithEmailAndPassword = vi.fn(async () => err(credentialsError));
    const mounted = await mount(<AccountPanel auth={auth} availability={{ available: true }} />);
    await input(mounted.container, "email", "jogador@example.com");
    const password = await input(mounted.container, "password", "errada");
    await fireEvent(mounted.container.querySelector("form")!, new SubmitEvent("submit", { bubbles: true, cancelable: true }));
    expect(mounted.container.textContent).toContain("Email ou senha não conferem");
    expect(password.value).toBe("");
    await mounted.unmount();
  });

  it("encerra a sessão", async () => {
    const auth = fakeAuth({ uid: "user-1", email: "mestre@example.com" });
    const mounted = await mount(<AccountPanel auth={auth} availability={{ available: true }} />);
    const signOut = [...mounted.container.querySelectorAll("button")].find((button) => button.textContent?.includes("Sair da conta"));
    await fireEvent(signOut!, new MouseEvent("click", { bubbles: true }));
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(mounted.container.textContent).toContain("Entrar");
    await mounted.unmount();
  });

  it("publica fichas locais quando o perfil autenticado é salvo", async () => {
    const auth = fakeAuth({ uid: "user-1", email: "mestre@example.com" });
    const membership = {
      localActor: () => undefined,
      ensureAccount: vi.fn(async () => ok({ displayName: "Mestre" })),
    } as unknown as import("@application/membership").MembershipService;
    const onPublishLocalCharacters = vi.fn(async () => ok(1));
    const mounted = await mount(<AccountPanel auth={auth} availability={{ available: true }} membership={membership} onPublishLocalCharacters={onPublishLocalCharacters} />);

    const save = [...mounted.container.querySelectorAll("button")].find((button) => button.textContent?.includes("Salvar perfil"));
    await fireEvent(save!, new MouseEvent("click", { bubbles: true }));

    expect(onPublishLocalCharacters).toHaveBeenCalledTimes(1);
    expect(mounted.container.textContent).toContain("1 ficha local entrou na fila de sincronização");
    await mounted.unmount();
  });

  it("exibe somente mesas fornecidas e abre a colaboração pelo callback real", async () => {
    const onOpenCollaboration = vi.fn();
    const onOpenSession = vi.fn();
    const mounted = await mount(<AccountPanel onOpenCollaboration={onOpenCollaboration} onOpenSession={onOpenSession} campaigns={[{ id: asUuid("00000000-0000-4000-8000-000000000021"), name: "Tumba Rubra", role: "master", participantCount: 3 }]} />);
    expect(mounted.container.textContent).toContain("Tumba Rubra");
    expect(mounted.container.textContent).not.toContain("Campanha de exemplo");
    const sessionButton = [...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Abrir mesa"));
    await fireEvent(sessionButton!, new MouseEvent("click", { bubbles: true }));
    expect(onOpenSession).toHaveBeenCalledTimes(1);
    const collaborationButton = [...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Abrir colaboração"));
    await fireEvent(collaborationButton!, new MouseEvent("click", { bubbles: true }));
    expect(onOpenCollaboration).toHaveBeenCalledTimes(1);
    await mounted.unmount();
  });

  it("conta salva nunca mostra o login enquanto é confirmada; recusada, pede para entrar de novo", async () => {
    const saved = await mount(<AccountPanel auth={fakeAuth({ uid: "u1", email: "a@b.com", access: "recovering" })} availability={{ available: true }} />);
    expect(saved.container.textContent).toContain("Sessão ativa");
    expect(saved.container.querySelector("form")).toBeNull();
    await saved.unmount();
    const rejected = await mount(<AccountPanel auth={fakeAuth({ uid: "u1", email: "a@b.com", access: "rejected" })} availability={{ available: true }} />);
    expect(rejected.container.textContent).toContain("Entrar novamente");
    expect((rejected.container.querySelector('input[type="email"]') as HTMLInputElement).value).toBe("a@b.com");
    expect([...rejected.container.querySelectorAll("button")].some((item) => item.textContent === "Sair da conta")).toBe(true);
    await rejected.unmount();
  });

  it("abre as configurações pelo atalho logo abaixo do perfil", async () => {
    const onOpenSettings = vi.fn();
    const mounted = await mount(<AccountPanel onOpenSettings={onOpenSettings} />);
    const entry = mounted.container.querySelector('[aria-labelledby="account-profile-title"] + button')!;
    expect(entry.textContent).toContain("Configurações");
    await fireEvent(entry, new MouseEvent("click", { bubbles: true }));
    expect(onOpenSettings).toHaveBeenCalledOnce();
    await mounted.unmount();
  });

  it("só mostra Offline quando o estado recebido é offline", async () => {
    const local = await mount(<AccountPanel />);
    expect(local.container.textContent).not.toContain("Offline");
    await local.unmount();
    const offline = await mount(<AccountPanel syncState="offline" />);
    expect(offline.container.textContent).toContain("Offline");
    await offline.unmount();
  });

  it("expõe falha de fila sem vazar o detalhe técnico na tela", async () => {
    const mounted = await mount(<AccountPanel syncState="error" syncMessage="Firestore recusou a escrita." />);
    expect(mounted.container.textContent).toContain("Não sincronizado");
    expect(mounted.container.textContent).toContain("Verifique o console do navegador");
    expect(mounted.container.textContent).not.toContain("Firestore recusou a escrita.");
    await mounted.unmount();
  });
});
