import { act } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { ChatService } from "@application/chat/service";
import type { ChatMessage } from "@application/ports/chat";
import { DEFAULT_CHAT_SCOPE } from "@application/ports/chat-agent";
import { click, fireEvent, mount, type Mounted } from "@components/ui/testUtils";
import { ChatScreen } from "./ChatScreen";

let view: Mounted;
afterEach(() => view.unmount());

async function setup() {
  let publish: (messages: readonly ChatMessage[]) => void = () => {};
  let finish: (error?: Error) => void = () => {};
  let turnId = "";
  let persisted: () => void = () => {};
  const send = vi.fn((_uid: string, _id: string, _content: string, options: { turnId: string; onPersisted: () => void }) => {
    turnId = options.turnId;
    persisted = options.onPersisted;
    return new Promise<void>((resolve, reject) => { finish = (error) => error ? reject(error) : resolve(); });
  });
  const service = {
    send,
    createConversation: async () => "c1",
    agent: { options: async () => ({ defaults: DEFAULT_CHAT_SCOPE, characters: [], campaigns: [] }) },
    repository: {
      watchConversations: () => (next: (value: unknown[]) => void) => { next([]); return () => {}; },
      watchMessages: () => (next: typeof publish) => { publish = next; next([]); return () => {}; },
      watchActions: () => () => () => {},
    },
  } as unknown as ChatService;
  view = await mount(<ChatScreen service={service} uid="u1" />);
  return {
    send,
    persist: () => act(async () => persisted()),
    message: (role: "user" | "assistant", content: string): ChatMessage => ({ id: role === "user" ? turnId : `${turnId}-answer`, role, content, createdAt: Date.now() }),
    publish: (messages: ChatMessage[]) => act(async () => publish(messages)),
    finish: (error?: Error) => act(async () => finish(error)),
  };
}

async function submit(text: string) {
  const field = view.container.querySelector<HTMLTextAreaElement>("#chat-message")!;
  // React tracks the value through the native setter.
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
  await fireEvent(field, new Event("input", { bubbles: true }));
  await click(view.container.querySelector("button[aria-label='Enviar mensagem']")!);
  return field;
}

const userBubbles = () => view.container.querySelectorAll("article[aria-label^='Você']");

it("shows the sent message at once and only once while the answer is written", async () => {
  const chat = await setup();
  const field = await submit("Como funciona a vantagem?");
  expect(field.value).toBe("");
  expect(userBubbles()).toHaveLength(1);
  await vi.waitFor(() => expect(chat.send).toHaveBeenCalled());
  expect(userBubbles()).toHaveLength(1);
  await chat.publish([chat.message("user", "Como funciona a vantagem?")]);
  expect(userBubbles()).toHaveLength(1);
  // The saved answer arrives before send resolves: the placeholder must give way to it.
  await chat.publish([chat.message("user", "Como funciona a vantagem?"), chat.message("assistant", "Role dois d20.")]);
  expect(view.container.textContent).not.toContain("Preparando resposta…");
  await chat.finish();
  expect(userBubbles()).toHaveLength(1);
});

it("keeps the message when the server copy is late", async () => {
  const chat = await setup();
  await submit("Oi");
  await vi.waitFor(() => expect(chat.send).toHaveBeenCalled());
  await chat.finish();
  expect(userBubbles()).toHaveLength(1);
  await chat.publish([chat.message("user", "Oi")]);
  expect(userBubbles()).toHaveLength(1);
});

it("returns the text to the field when it was never saved", async () => {
  const chat = await setup();
  const field = await submit("Oi");
  await vi.waitFor(() => expect(chat.send).toHaveBeenCalled());
  await chat.finish(new Error("sem rede"));
  expect(userBubbles()).toHaveLength(0);
  expect(field.value).toBe("Oi");
});

it("keeps the answer on screen until the saved one arrives", async () => {
  const chat = await setup();
  await submit("Oi");
  await vi.waitFor(() => expect(chat.send).toHaveBeenCalled());
  await chat.publish([chat.message("user", "Oi")]);
  await chat.finish();
  expect(view.container.textContent).toContain("Preparando resposta…");
  expect(view.container.textContent).not.toContain("Tentar responder novamente");
  await chat.publish([chat.message("user", "Oi"), chat.message("assistant", "Olá.")]);
  expect(view.container.textContent).not.toContain("Preparando resposta…");
  expect(view.container.textContent).toContain("Olá.");
});

it("does not repeat a saved message when the answer fails", async () => {
  const chat = await setup();
  const field = await submit("Oi");
  await vi.waitFor(() => expect(chat.send).toHaveBeenCalled());
  await chat.persist();
  await chat.finish(new Error("Sua mensagem foi guardada."));
  expect(userBubbles()).toHaveLength(1);
  expect(field.value).toBe("");
  expect(view.container.textContent).not.toContain("Preparando resposta…");
  await chat.publish([chat.message("user", "Oi")]);
  expect(userBubbles()).toHaveLength(1);
  expect(view.container.textContent).toContain("Tentar responder novamente");
});
