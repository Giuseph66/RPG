import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { fireEvent, mount } from "@components/ui/testUtils";
import { asAccountId, asUuid } from "@domain/contracts/ids";
import { appError, err, ok } from "@domain/contracts/errors";
import { asRevision } from "@domain/contracts/versioning";
import type { SessionService } from "@application/session";
import { SessionPanel } from "./SessionPanel";

const campaignId = asUuid("00000000-0000-4000-8000-000000000001");
const accountId = asAccountId("master-1");
const authSession = { uid: String(accountId), email: "mestre@example.com" };

function fakeSession() {
  const list = vi.fn(async () => ok([] as const));
  const create = vi.fn(async (input: { number: number; campaignId: typeof campaignId; accountId: typeof accountId }) => ok({ id: asUuid("00000000-0000-4000-8000-000000000002"), campaignId: input.campaignId, schemaVersion: 1 as const, revision: 0, number: input.number, title: "Sessão teste", notes: "", summary: "", status: "planned" as const, attendance: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" }));
  return { list, create, start: vi.fn(), end: vi.fn(), updateNotes: vi.fn(), setAttendance: vi.fn(), get: vi.fn(), delete: vi.fn() } as unknown as SessionService;
}

function plannedSession() {
  return { id: asUuid("00000000-0000-4000-8000-000000000002"), campaignId, schemaVersion: 1 as const, revision: 0, number: 1, title: "Sessão teste", notes: "", summary: "", status: "planned" as const, attendance: [{ characterId: asUuid("00000000-0000-4000-8000-000000000003"), playerId: accountId, present: true }], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" };
}

describe("SessionPanel", () => {
  it("mostra fallback quando a mesa não está composta", async () => {
    const mounted = await mount(<SessionPanel />);
    expect(mounted.container.textContent).toContain("Entre em uma conta");
    await mounted.unmount();
  });

  it("cria uma sessão com número e título", async () => {
    const service = fakeSession();
    const mounted = await mount(<SessionPanel session={service} authSession={authSession} campaignId={campaignId} canManage />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Nova sessão"))!, new MouseEvent("click", { bubbles: true }));
    const inputs = [...mounted.container.querySelectorAll("input")];
    const setValue = (element: HTMLInputElement, value: string) => { const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set; setter?.call(element, value); element.dispatchEvent(new Event("input", { bubbles: true })); };
    setValue(inputs[0], "4"); setValue(inputs[1], "A ponte");
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Criar sessão"))!, new MouseEvent("click", { bubbles: true }));
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ campaignId, accountId, number: 4, title: "A ponte" }));
    await mounted.unmount();
  });

  it("cria sessão offline com identidade local, sem authSession", async () => {
    const service = fakeSession();
    Object.assign(service, { localActor: () => ({ source: "local" as const, accountId, email: null, displayName: "Jogador local" }) });
    const mounted = await mount(<SessionPanel session={service} campaignId={campaignId} canManage />);
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Nova sessão"))!, new MouseEvent("click", { bubbles: true }));
    const inputs = [...mounted.container.querySelectorAll("input")];
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(inputs[0], "5"); inputs[0].dispatchEvent(new Event("input", { bubbles: true }));
    await fireEvent([...mounted.container.querySelectorAll("button")].find((item) => item.textContent?.includes("Criar sessão"))!, new MouseEvent("click", { bubbles: true }));
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ campaignId, accountId, number: 5 }));
    expect(mounted.container.textContent).toContain("Salvo só neste aparelho");
    await mounted.unmount();
  });

  it("mostra erro remoto da sessão e permite tentar novamente", async () => {
    const service = fakeSession();
    const onRefreshSync = vi.fn(async () => undefined);
    const mounted = await mount(<SessionPanel session={service} authSession={authSession} campaignId={campaignId} syncState="error" syncMessage="A sessão continua neste aparelho." onRefreshSync={onRefreshSync} />);

    expect(mounted.container.textContent).toContain("ainda não chegou à mesa");
    expect(mounted.container.textContent).toContain("A sessão continua neste aparelho.");
    const retry = [...mounted.container.querySelectorAll("button")].find((button) => button.textContent?.includes("Tentar enviar de novo"));
    expect(retry).toBeDefined();
    await fireEvent(retry!, new MouseEvent("click", { bubbles: true }));
    expect(onRefreshSync).toHaveBeenCalledOnce();
    await mounted.unmount();
  });

  it("recarrega sessões quando chega um snapshot remoto", async () => {
    const service = fakeSession();
    const item = plannedSession();
    const list = vi.fn()
      .mockResolvedValueOnce(ok([] as const))
      .mockResolvedValueOnce(ok([item] as const));
    Object.assign(service, { list });
    const mounted = await mount(<SessionPanel session={service} authSession={authSession} campaignId={campaignId} syncHydration={{ revision: 1 }} />);
    expect(mounted.container.textContent).toContain("Nenhuma sessão ainda");

    await mounted.rerender(<SessionPanel session={service} authSession={authSession} campaignId={campaignId} syncHydration={{ revision: 2 }} />);
    expect(list).toHaveBeenCalledTimes(2);
    expect(mounted.container.textContent).toContain("Sessão 1 · Sessão teste");
    await mounted.unmount();
  });

  it("mantém a leitura para jogador e esconde comandos do mestre", async () => {
    const service = fakeSession();
    const item = { ...plannedSession(), status: "active" as const, notes: "Segredo do mestre", summary: "Resumo compartilhado", encounter: { round: 2, activeCombatantKey: "character:" + plannedSession().attendance[0].characterId, combatants: [{ entityType: "character" as const, entityId: plannedSession().attendance[0].characterId, initiative: 15 }] } };
    Object.assign(service, { list: vi.fn(async () => ok([item] as const)) });
    const mounted = await mount(<SessionPanel session={service} authSession={{ uid: "player-1", email: "jogador@example.com" }} campaignId={campaignId} canManage={false} characters={[{ id: item.attendance[0].characterId, name: "Artemis", playerId: accountId, hitPoints: { current: 7, maximum: 10 } }]} />);

    expect(mounted.container.textContent).toContain("Sessão 1 · Sessão teste");
    expect(mounted.container.textContent).toContain("Resumo compartilhado");
    expect(mounted.container.textContent).not.toContain("Segredo do mestre");
    expect(mounted.container.textContent).not.toContain("Nova sessão");
    expect(mounted.container.textContent).not.toContain("Encerrar sessão");
    expect(mounted.container.textContent).not.toContain("Salvar notas");
    // Combate oculto: o jogador não vê a luta nem o nome dela enquanto o mestre não liberar.
    expect(mounted.container.textContent).not.toContain("Combate 1");
    expect(mounted.container.textContent).not.toContain("PV 7/10");
    // Jogador não vê o combate enquanto o mestre não liberar (ver o teste de visibilidade).
    expect(mounted.container.textContent).not.toContain("Em turno");
    expect(mounted.container.textContent).not.toContain("Próximo turno");
    expect(mounted.container.textContent).not.toContain("combate novo");
    expect(mounted.container.textContent).not.toContain("Encerrar combate");
    expect(mounted.container.querySelector("select")).toBeNull();
    expect(mounted.container.querySelector("textarea")).toBeNull();
    expect(mounted.container.querySelector("input")).toBeNull();
    await mounted.unmount();
  });

  type Item = Omit<ReturnType<typeof plannedSession>, "notes" | "title" | "status"> & { notes: string; title: string; status: "planned" | "active" | "ended" };
  /** Serviço com memória: grava, sobe a revisão e devolve conflito como o real. */
  function liveSession(...initial: Item[]) {
    const items = new Map(initial.map((item) => [String(item.id), item]));
    const order: string[] = [];
    const change = (name: string, id: unknown, patch: object) => { order.push(name); const next = { ...items.get(String(id))!, ...patch, revision: items.get(String(id))!.revision + 1 } as Item; items.set(String(id), next); return ok(next); };
    const service = fakeSession();
    const updateDetails = vi.fn(async (id: unknown, _account: unknown, patch: { notes?: string; summary?: string; title?: string; number?: number }, base?: { notes?: string; summary?: string }) => {
      const current = items.get(String(id))!;
      if ((patch.notes !== undefined && base?.notes !== undefined && current.notes !== base.notes) || (patch.summary !== undefined && base?.summary !== undefined && current.summary !== base.summary)) return err(appError.conflict(asRevision(current.revision), asRevision(current.revision)));
      return change("salvar", id, patch);
    });
    Object.assign(service, {
      list: vi.fn(async () => ok([...items.values()])), get: vi.fn(async (id: unknown) => ok(items.get(String(id))!)), updateDetails,
      setAttendance: vi.fn(async (id: unknown, _account: unknown, attendance: unknown) => change("presença", id, { attendance })),
      end: vi.fn(async (id: unknown, _account: unknown, summary?: string) => change("encerrar", id, { status: "ended", ...(summary === undefined ? {} : { summary }) })),
      reopen: vi.fn(async (id: unknown) => change("reabrir", id, { status: "active" })),
      delete: vi.fn(async (id: unknown) => { order.push("excluir"); items.delete(String(id)); return ok(undefined); }),
      setEncounter: vi.fn(async (id: unknown, _account: unknown, encounter: unknown) => change("combate", id, { encounter })),
      finishCombat: vi.fn(async (id: unknown) => { const { encounter, combats = [] } = items.get(String(id)) as unknown as { encounter: object; combats?: object[] }; return change("fim do combate", id, { encounter: undefined, combats: [...combats, { ...encounter, id: `c${combats.length}`, endedAt: "2026-01-01T00:00:00Z" }] }); }),
    });
    return { service, items, order, updateDetails, remote: (id: unknown, patch: object) => { change("remoto", id, patch); } };
  }
  const field = (container: HTMLElement, label: string) => {
    const owner = [...container.querySelectorAll("label")].find((item) => item.textContent?.startsWith(label))!;
    return container.ownerDocument.getElementById(owner.htmlFor) as HTMLInputElement | HTMLTextAreaElement;
  };
  async function type(element: HTMLInputElement | HTMLTextAreaElement, text: string) {
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, text);
    await fireEvent(element, new Event("input", { bubbles: true }));
  }
  const leave = (element: HTMLElement) => fireEvent(element, new FocusEvent("focusout", { bubbles: true }));
  const pressDialog = (label: string) => fireEvent([...document.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent?.trim() === label)!, new MouseEvent("click", { bubbles: true }));
  const press = (container: HTMLElement, label: string) => fireEvent([...container.querySelectorAll("button")].find((button) => button.textContent?.includes(label))!, new MouseEvent("click", { bubbles: true }));
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const panel = (service: SessionService, extra: object = {}) => <SessionPanel session={service} authSession={authSession} campaignId={campaignId} canManage {...extra} />;

  describe("edição com salvamento automático", () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it("grava as anotações sozinho depois da pausa, uma vez só, e avisa que salvou", async () => {
      const item = plannedSession() as Item;
      const { service, updateDetails } = liveSession(item);
      const mounted = await mount(panel(service));
      expect([...mounted.container.querySelectorAll("button")].some((button) => button.textContent?.startsWith("Salvar"))).toBe(false);
      const notes = field(mounted.container, "Anotações");
      await type(notes, "A ponte"); await wait(300); await type(notes, "A ponte caiu");
      expect(updateDetails).not.toHaveBeenCalled();
      expect(mounted.container.textContent).toContain("Salvando…");
      await wait(1_000);
      expect(updateDetails).toHaveBeenCalledTimes(1);
      expect(updateDetails).toHaveBeenCalledWith(item.id, accountId, { notes: "A ponte caiu" }, { notes: "" });
      expect(mounted.container.textContent).toContain("Salvo");
      await mounted.unmount();
    });

    it("quem digita sem parar também é salvo, sem perder letra nem cair em falso conflito", async () => {
      const { service, items } = liveSession(plannedSession() as Item);
      const mounted = await mount(panel(service));
      const notes = field(mounted.container, "Anotações");
      let text = "";
      for (let index = 0; index < 24; index += 1) { text += "ab "; await type(notes, text); await wait(400); }
      expect([...items.values()][0]!.notes.length).toBeGreaterThan(0);
      expect(notes.value).toBe(text);
      expect(mounted.container.textContent).not.toContain("outro aparelho");
      await wait(1_000);
      expect([...items.values()][0]!.notes).toBe(text);
      await mounted.unmount();
    });

    it("edita número e nome; espaço no fim do nome não some enquanto a pessoa escreve", async () => {
      const item = plannedSession() as Item;
      const { service, items } = liveSession(item);
      const mounted = await mount(panel(service));
      const title = field(mounted.container, "Nome da sessão");
      await type(title, "A ponte "); await wait(1_000);
      expect(title.value).toBe("A ponte ");
      await type(title, "A ponte do troll"); await leave(title); await wait(0);
      const number = field(mounted.container, "Número");
      await type(number, "0"); await leave(number); await wait(0);
      expect(mounted.container.textContent).toContain("Use 1 ou mais");
      expect(items.get(String(item.id))!.number).toBe(1);
      await type(number, "12"); await leave(number); await wait(0);
      expect(items.get(String(item.id))).toMatchObject({ number: 12, title: "A ponte do troll" });
      expect(mounted.container.textContent).toContain("Sessão 12 · A ponte do troll");
      await mounted.unmount();
    });

    it("sair da tela ou recolher a sessão não perde o que foi digitado", async () => {
      const item = plannedSession() as Item;
      const { service, items } = liveSession(item);
      const mounted = await mount(panel(service));
      await type(field(mounted.container, "Anotações"), "Antes de trocar de aba");
      await mounted.unmount();
      await vi.advanceTimersByTimeAsync(0);
      expect(items.get(String(item.id))!.notes).toBe("Antes de trocar de aba");
    });

    it("anotação mudada em outro aparelho: não sobrescreve nada até a pessoa escolher", async () => {
      const item = plannedSession() as Item;
      for (const [choice, expected] of [["Ficar com o meu", "Meu texto"], ["Usar o do outro aparelho", "Texto do tablet"]] as const) {
        const { service, items, remote } = liveSession(item);
        const mounted = await mount(panel(service));
        await type(field(mounted.container, "Anotações"), "Meu texto");
        remote(item.id, { notes: "Texto do tablet" });
        await wait(1_000);
        expect(items.get(String(item.id))!.notes).toBe("Texto do tablet");
        expect(field(mounted.container, "Anotações").value).toBe("Meu texto");
        await press(mounted.container, choice); await wait(0);
        expect(field(mounted.container, "Anotações").value).toBe(expected);
        expect(items.get(String(item.id))!.notes).toBe(expected);
        await mounted.unmount();
      }
    });

    it("sem edição aberta, o texto novo vindo do sync aparece sozinho", async () => {
      const item = plannedSession() as Item;
      const { service, remote } = liveSession(item);
      const mounted = await mount(panel(service, { syncHydration: {} }));
      await type(field(mounted.container, "Anotações"), "Primeira"); await wait(1_000);
      remote(item.id, { notes: "Corrigida no tablet" });
      await mounted.rerender(panel(service, { syncHydration: {} }));
      expect(field(mounted.container, "Anotações").value).toBe("Corrigida no tablet");
      await mounted.unmount();
    });

    it("presença salva no toque, e quem já saiu da mesa continua no registro", async () => {
      const gone = { characterId: asUuid("00000000-0000-4000-8000-000000000009"), playerId: accountId, present: true };
      const base = plannedSession();
      const item = { ...base, attendance: [...base.attendance, gone] } as Item;
      const { service, items } = liveSession(item);
      const mounted = await mount(panel(service, { characters: [{ id: base.attendance[0]!.characterId, name: "Artemis", playerId: accountId }] }));
      const checkbox = mounted.container.querySelector<HTMLInputElement>(`input[type="checkbox"]`)!;
      expect(checkbox.checked).toBe(true);
      await act(async () => { checkbox.click(); }); await wait(0);
      expect(items.get(String(item.id))!.attendance).toEqual([gone, { characterId: base.attendance[0]!.characterId, playerId: accountId, present: false }]);
      await mounted.unmount();
    });

    it("Encerrar grava primeiro o texto que acabou de ser digitado, sem copiá-lo para o resumo dos jogadores", async () => {
      const item = { ...plannedSession(), status: "active" } as Item;
      const { service, items, order } = liveSession(item);
      const mounted = await mount(panel(service));
      await type(field(mounted.container, "Anotações"), "Fim da noite");
      await press(mounted.container, "Encerrar sessão"); await wait(0);
      expect(order).toEqual(["salvar", "encerrar"]);
      // As anotações do mestre nunca viram o resumo que os jogadores leem.
      expect(items.get(String(item.id))).toMatchObject({ status: "ended", notes: "Fim da noite", summary: "" });
      await mounted.unmount();
    });

    it("falha ao gravar mantém o texto e oferece tentar de novo", async () => {
      const item = plannedSession() as Item;
      const { service, items, updateDetails } = liveSession(item);
      updateDetails.mockResolvedValueOnce(err(appError.storageUnavailable("Sem espaço no aparelho.")) as never);
      const mounted = await mount(panel(service));
      await type(field(mounted.container, "Anotações"), "Não pode sumir"); await wait(1_000);
      expect(mounted.container.textContent).toContain("Sem espaço no aparelho.");
      expect(field(mounted.container, "Anotações").value).toBe("Não pode sumir");
      await press(mounted.container, "Tentar de novo"); await wait(0);
      expect(items.get(String(item.id))!.notes).toBe("Não pode sumir");
      await mounted.unmount();
    });

    it("empate na iniciativa: reordena só dentro do empate, e a vez segue a ordem escolhida", async () => {
      const npc = (suffix: string, name: string) => ({ id: asUuid(`00000000-0000-4000-8000-0000000000${suffix}`), kind: "enemy" as const, name, description: "", linkedEntityIds: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" });
      const npcs = [npc("b1", "Ana"), npc("b2", "Bia"), npc("b3", "Caio"), npc("b4", "Davi"), npc("b5", "Edu")];
      const score = (index: number, initiative: number) => ({ entityType: "npc" as const, entityId: npcs[index]!.id, initiative });
      // Lançados fora de ordem: 16, 20, 27, 20, 20.
      const item = { ...plannedSession(), status: "active", encounter: { round: 1, activeCombatantKey: `npc:${npcs[2]!.id}`, combatants: [score(4, 16), score(0, 20), score(2, 27), score(1, 20), score(3, 20)] } } as unknown as Item;
      const { service } = liveSession(item);
      const mounted = await mount(panel(service, { npcs }));
      const names = () => [...mounted.container.querySelectorAll("ol strong")].map((entry) => entry.textContent);
      const handles = () => [...mounted.container.querySelectorAll<HTMLButtonElement>("[data-handle]")];
      expect(names()).toEqual(["Caio", "Ana", "Bia", "Davi", "Edu"]);
      expect(handles()).toHaveLength(3);
      const key = async (index: number, name: string) => { await fireEvent(handles()[index]!, new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); await wait(0); };
      await key(2, "ArrowUp"); await key(1, "ArrowUp");
      expect(names()).toEqual(["Caio", "Davi", "Ana", "Bia", "Edu"]);
      expect(document.activeElement).toBe(handles()[0]);
      await key(0, "ArrowUp");
      expect(names()).toEqual(["Caio", "Davi", "Ana", "Bia", "Edu"]);
      await press(mounted.container, "Próximo turno"); await wait(0);
      expect(mounted.container.querySelector("ol li[data-active] strong")?.textContent).toBe("Davi");
      await mounted.unmount();
    });

    it("no celular a presença vira uma linha só, com lista ao tocar em Editar", async () => {
      const hero = (n: number) => ({ id: asUuid(`00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`), name: `Herói ${n}`, playerId: accountId });
      const characters = Array.from({ length: 11 }, (_, index) => hero(index + 1));
      const item = { ...plannedSession(), attendance: characters.slice(0, 3).map((character) => ({ characterId: character.id, playerId: accountId, present: true })) } as Item;
      const { service, items } = liveSession(item);
      const original = window.matchMedia;
      window.matchMedia = ((query: string) => ({ matches: true, media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as never;
      try {
        const mounted = await mount(panel(service, { characters }));
        expect(mounted.container.textContent).toContain("Presentes 3 de 11");
        expect(mounted.container.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
        await press(mounted.container, "Editar"); await wait(0);
        expect(mounted.container.querySelectorAll('input[type="checkbox"]')).toHaveLength(11);
        await act(async () => { mounted.container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[10]!.click(); }); await wait(0);
        expect((items.get(String(item.id)) as unknown as { attendance: unknown[] }).attendance).toHaveLength(11);
        await mounted.unmount();
      } finally { window.matchMedia = original; }
    });

    it("jogador: criatura liberada sem nome aparece como no Elenco, e personagens não mostram PV nem bônus", async () => {
      const hero = { id: asUuid("00000000-0000-4000-8000-0000000000c1"), name: "Artemis", playerId: accountId, initiative: 2, hitPoints: { current: 9, maximum: 10 } };
      const stranger = { id: asUuid("00000000-0000-4000-8000-0000000000b1"), kind: "animal" as const, name: "Presença desconhecida", description: "", linkedEntityIds: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" };
      const item = { ...plannedSession(), status: "active", encounter: { round: 1, visible: true, combatants: [{ entityType: "npc" as const, entityId: stranger.id, initiative: 14 }, { entityType: "character" as const, entityId: hero.id, initiative: 12 }] } } as unknown as Item;
      const { service } = liveSession(item);
      const mounted = await mount(panel(service, { canManage: false, characters: [hero], npcs: [stranger], npcLabels: { [stranger.id]: "Animal · seu palpite" } }));
      const rows = [...mounted.container.querySelectorAll("ol li")].map((row) => row.textContent ?? "");
      expect(rows[0]).toContain("Presença desconhecida");
      expect(rows[0]).toContain("Animal · seu palpite");
      expect(rows[1]).toContain("Artemis");
      expect(rows[1]).not.toMatch(/PV|bônus|Personagem/);
      await mounted.unmount();
    });

    it("encerrar deixa a sessão no lugar e dá para reabrir", async () => {
      const active = { ...plannedSession(), number: 4, title: "Agora", status: "active" } as Item;
      const other = { ...plannedSession(), id: asUuid("00000000-0000-4000-8000-0000000000a2"), number: 3, title: "Antes" } as Item;
      const { service, items } = liveSession(active, other);
      const mounted = await mount(panel(service));
      const order = () => [...mounted.container.querySelectorAll("button[aria-expanded]")].map((button) => [button.textContent?.includes("Agora"), button.getAttribute("aria-expanded")]);
      const before = order();
      await press(mounted.container, "Encerrar sessão"); await wait(0);
      expect(items.get(String(active.id))!.status).toBe("ended");
      expect(order()).toEqual(before);
      await press(mounted.container, "Reabrir sessão"); await wait(0);
      // Pede confirmação: cancelar não muda nada.
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Reabrir sessão");
      await pressDialog("Cancelar"); await wait(0);
      expect(items.get(String(active.id))!.status).toBe("ended");
      await press(mounted.container, "Reabrir sessão"); await wait(0);
      await pressDialog("Reabrir sessão"); await wait(0);
      expect(items.get(String(active.id))!.status).toBe("active");
      expect(mounted.container.textContent).toContain("Iniciar combate");
      await mounted.unmount();
    });

    it("excluir sessão pede confirmação, apaga só a escolhida e a outra continua na lista", async () => {
      const active = { ...plannedSession(), number: 4, title: "Agora", status: "active" } as Item;
      const other = { ...plannedSession(), id: asUuid("00000000-0000-4000-8000-0000000000a2"), number: 3, title: "Antes" } as Item;
      const { service, items } = liveSession(active, other);
      const mounted = await mount(panel(service));
      await press(mounted.container, "Excluir sessão"); await wait(0);
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Excluir sessão");
      // Cancelar não apaga nada.
      await pressDialog("Cancelar"); await wait(0);
      expect(items.size).toBe(2);
      await press(mounted.container, "Excluir sessão"); await wait(0);
      await pressDialog("Excluir sessão"); await wait(0);
      expect(service.delete).toHaveBeenCalledWith(active.id, accountId);
      expect(items.has(String(active.id))).toBe(false);
      expect(mounted.container.textContent).not.toContain("Agora");
      expect(mounted.container.textContent).toContain("Antes");
      await mounted.unmount();
    });

    it("vários combates: presentes entram sozinhos, iniciativa na linha, histórico e repetição com as mesmas criaturas", async () => {
      const hero = (suffix: string, name: string) => ({ id: asUuid(`00000000-0000-4000-8000-0000000000${suffix}`), name, playerId: accountId, initiative: 2 });
      const characters = [hero("c1", "Artemis"), hero("c2", "Boris"), hero("c3", "Ausente")];
      const wolf = { id: asUuid("00000000-0000-4000-8000-0000000000b1"), kind: "animal" as const, name: "Lobo", description: "", linkedEntityIds: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" };
      const item = { ...plannedSession(), status: "active", attendance: characters.map(({ id, playerId, name }) => ({ characterId: id, playerId, present: name !== "Ausente" })) } as Item;
      const { service, items } = liveSession(item);
      const mounted = await mount(panel(service, { characters, npcs: [wolf] }));
      const names = () => [...mounted.container.querySelectorAll("ol li[style], ol li strong")].map((entry) => entry.textContent);
      const score = (name: string) => mounted.container.querySelector<HTMLInputElement>(`input[aria-label="Iniciativa de ${name}"]`)!;
      const stored = () => items.get(String(item.id)) as unknown as { encounter?: { round: number; activeCombatantKey?: string; combatants: { entityId: string; initiative: number; waiting?: true }[] }; combats?: { combatants: unknown[] }[] };

      await press(mounted.container, "Iniciar combate"); await wait(0);
      expect(names()).toEqual(["Artemis", "Boris"]);
      expect(mounted.container.textContent).toContain("Faltam 2 iniciativas");
      expect(mounted.container.textContent).toContain("bônus +2");
      const select = mounted.container.querySelector("select")!;
      expect([...select.options].map((option) => option.text)).toEqual(["Personagem ou criatura", "Ausente · Personagem", "Lobo · Animal"]);
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, `npc:${wolf.id}`);
      await fireEvent(select, new Event("change", { bubbles: true })); await press(mounted.container, "Adicionar"); await wait(0);

      // Duas iniciativas seguidas, sem esperar a gravação da primeira.
      await type(score("Boris"), "20"); await leave(score("Boris")); await type(score("Lobo"), "14"); await leave(score("Lobo")); await wait(0);
      expect(names()).toEqual(["Boris", "Lobo", "Artemis"]);
      expect(stored().encounter!.combatants.map((entry) => [entry.initiative, entry.waiting])).toEqual(expect.arrayContaining([[20, undefined], [14, undefined], [0, true]]));
      // Quem ainda não disse a iniciativa não entra na vez.
      await press(mounted.container, "Começar turnos"); await press(mounted.container, "Próximo turno"); await press(mounted.container, "Próximo turno"); await wait(0);
      expect(stored().encounter).toMatchObject({ round: 2, activeCombatantKey: `character:${characters[1]!.id}` });

      await press(mounted.container, "Encerrar combate"); await wait(0);
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Ele vai para o histórico");
      await pressDialog("Cancelar"); await wait(0);
      expect(stored().encounter).toBeDefined();
      await press(mounted.container, "Encerrar combate"); await wait(0);
      await pressDialog("Encerrar combate"); await wait(0);
      expect(stored().encounter).toBeUndefined();
      expect(stored().combats).toHaveLength(1);
      expect(mounted.container.textContent).toContain("2 rodadas");
      expect(mounted.container.textContent).toContain("Contra Lobo");
      await press(mounted.container, "Novo combate com estas criaturas"); await wait(0);
      expect(mounted.container.querySelector<HTMLInputElement>('h4 input[aria-label="Nome do combate"]')!.value).toBe("Combate 2");
      expect(stored().encounter!.combatants).toHaveLength(3);
      expect(stored().encounter!.combatants.every((entry) => entry.waiting)).toBe(true);
      expect(stored().combats).toHaveLength(1);
      await mounted.unmount();
    });

    it("reabre um combate antigo: volta como o combate de agora, com a ordem como ficou", async () => {
      const hero = { id: asUuid("00000000-0000-4000-8000-0000000000c1"), name: "Artemis", playerId: accountId, initiative: 2 };
      const wolf = { id: asUuid("00000000-0000-4000-8000-0000000000b1"), kind: "animal" as const, name: "Lobo", description: "", linkedEntityIds: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" };
      const past = { id: asUuid("00000000-0000-4000-8000-0000000000d1"), round: 4, endedAt: "2026-01-01T00:00:00Z", combatants: [{ entityType: "npc" as const, entityId: wolf.id, initiative: 18 }, { entityType: "character" as const, entityId: hero.id, initiative: 12 }] };
      const item = { ...plannedSession(), status: "active", combats: [past] } as unknown as Item;
      const { service, items } = liveSession(item);
      Object.assign(service, { reopenCombat: vi.fn(async (id: unknown, _account: unknown, combatId: string) => {
        const current = items.get(String(id)) as unknown as { combats: { id: string }[] };
        const { endedAt: _ended, id: _id, ...fight } = current.combats.find((entry) => entry.id === combatId) as typeof past;
        const next = { ...items.get(String(id))!, encounter: fight, combats: [], revision: items.get(String(id))!.revision + 1 } as unknown as Item;
        items.set(String(id), next); return ok(next);
      }) });
      const mounted = await mount(panel(service, { characters: [hero], npcs: [wolf] }));
      const order = () => [...mounted.container.querySelectorAll("ol li strong")].map((entry) => entry.textContent);
      await act(async () => { [...mounted.container.querySelectorAll("summary")].find((entry) => entry.textContent?.includes("Combate 1"))!.click(); });
      expect(mounted.container.textContent).toContain("Contra Lobo");
      await press(mounted.container, "Reabrir combate"); await wait(0);
      expect((service as unknown as { reopenCombat: ReturnType<typeof vi.fn> }).reopenCombat).toHaveBeenCalledWith(item.id, accountId, past.id);
      expect(order()).toEqual(["Lobo", "Artemis"]);
      expect(mounted.container.textContent).toContain("Rodada 4");
      // Com um combate em curso, o antigo não pode ser reaberto por cima.
      expect(mounted.container.textContent).not.toContain("Reabrir combate");
      await mounted.unmount();
    });

    it("jogador só vê as criaturas que o mestre revelou a ele, e não as anotações", async () => {
      const hero = { id: asUuid("00000000-0000-4000-8000-0000000000c1"), name: "Artemis", playerId: accountId };
      const known = { id: asUuid("00000000-0000-4000-8000-0000000000b1"), kind: "animal" as const, name: "Lobo", description: "", linkedEntityIds: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" };
      const hidden = asUuid("00000000-0000-4000-8000-0000000000b2");
      const entry = (id: string, initiative: number, entityType: "npc" | "character" = "npc") => ({ entityType, entityId: asUuid(id), initiative });
      const item = { ...plannedSession(), status: "active", notes: "O dragão é o rei traidor", summary: "", encounter: { round: 1, visible: true, combatants: [entry(known.id, 15), entry(hidden, 20), entry(hero.id, 10, "character")] },
        combats: [{ id: asUuid("00000000-0000-4000-8000-0000000000d1"), round: 2, endedAt: "2026-01-01T00:00:00Z", combatants: [entry(hidden, 9)] }] } as unknown as Item;
      const { service } = liveSession(item);
      const mounted = await mount(panel(service, { canManage: false, characters: [hero], npcs: [known] }));
      const text = () => mounted.container.textContent ?? "";
      expect(mounted.container.querySelector("textarea")).toBeNull();
      expect(text()).not.toContain("rei traidor");
      // Combate liberado pelo mestre: o jogador vê só quem conhece.
      expect([...mounted.container.querySelectorAll("ol li strong")].map((node) => node.textContent)).toEqual(["Lobo", "Artemis"]);
      // O combate antigo só tinha uma criatura que o jogador não conhece: não há o que mostrar dele.
      expect(text()).not.toContain("Combates encerrados");
      expect(text()).not.toContain("Criatura removida");
      await mounted.unmount();
    });

    it("nome do combate: padrão \"Combate N\", editável no combate de agora e no histórico", async () => {
      const hero = { id: asUuid("00000000-0000-4000-8000-0000000000c1"), name: "Artemis", playerId: accountId, initiative: 2 };
      const past = { id: asUuid("00000000-0000-4000-8000-0000000000d1"), number: 1, round: 2, endedAt: "2026-01-01T00:00:00Z", combatants: [{ entityType: "character" as const, entityId: hero.id, initiative: 12 }] };
      const item = { ...plannedSession(), status: "active", combats: [past], encounter: { round: 1, number: 2, combatants: [{ entityType: "character" as const, entityId: hero.id, initiative: 0, waiting: true as const }] } } as unknown as Item;
      const { service, items } = liveSession(item);
      const renameCombat = vi.fn(async (id: unknown, _account: unknown, combatId: string, name: string) => {
        const current = items.get(String(id)) as unknown as { combats: { id: string; name?: string }[]; revision: number };
        const next = { ...current, revision: current.revision + 1, combats: current.combats.map((entry) => entry.id === combatId ? { ...entry, name } : entry) } as unknown as Item;
        items.set(String(id), next); return ok(next);
      });
      Object.assign(service, { renameCombat });
      const mounted = await mount(panel(service, { characters: [hero] }));
      const liveName = () => mounted.container.querySelector<HTMLInputElement>('h4 input[aria-label="Nome do combate"]')!;
      const pastName = () => mounted.container.querySelector<HTMLInputElement>('details input[aria-label="Nome do combate"]')!;
      const encounter = () => (items.get(String(item.id)) as unknown as { encounter: { name?: string; number: number } }).encounter;
      expect(liveName().value).toBe("Combate 2");
      expect(mounted.container.querySelector('[role="switch"]')?.getAttribute("aria-checked")).toBe("false");

      await type(liveName(), "Chefão da torre"); await leave(liveName()); await wait(0);
      expect(encounter()).toMatchObject({ name: "Chefão da torre", number: 2 });
      expect(liveName().value).toBe("Chefão da torre");
      // Escrever o nome padrão de volta é o mesmo que não ter nome.
      await type(liveName(), "Combate 2"); await leave(liveName()); await wait(0);
      expect(encounter()).not.toHaveProperty("name");
      expect(liveName().value).toBe("Combate 2");

      // Combate encerrado vira texto: o nome só se edita no combate de agora ou no novo.
      await act(async () => { [...mounted.container.querySelectorAll("summary")].find((entry) => entry.textContent?.includes("Combate 1"))!.click(); });
      expect(mounted.container.querySelector('details input[aria-label="Nome do combate"]')).toBeNull();
      expect([...mounted.container.querySelectorAll("summary strong")].map((entry) => entry.textContent)).toEqual(["Combate 1"]);
      expect(renameCombat).not.toHaveBeenCalled();
      await mounted.unmount();
    });

    it("já abre a sessão em andamento e mostra uma por vez", async () => {
      const planned = { ...plannedSession(), number: 3, title: "Próxima" } as Item;
      const active = { ...plannedSession(), id: asUuid("00000000-0000-4000-8000-0000000000a2"), number: 2, title: "Agora", status: "active" } as Item;
      const { service } = liveSession(planned, active);
      const mounted = await mount(panel(service));
      const toggles = () => [...mounted.container.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")];
      expect(toggles().map((button) => [button.textContent?.includes("Agora"), button.getAttribute("aria-expanded")])).toEqual([[false, "false"], [true, "true"]]);
      await fireEvent(toggles()[0]!, new MouseEvent("click", { bubbles: true }));
      expect(toggles().map((button) => button.getAttribute("aria-expanded"))).toEqual(["true", "false"]);
      await mounted.unmount();
    });
  });
});
