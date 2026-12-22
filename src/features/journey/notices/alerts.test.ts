import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ALERT_PREFS_KEY, DEFAULT_ALERT_PREFS, SOUND_OPTIONS, deliverAlert, mergeAlert, parseAlertPrefs, playSound, readAlertPrefs, writeAlertPrefs,
  type AlertEnvironment, type AlertPermission, type AlertPrefs,
} from "./alerts";

const message = { title: "Lobo atroz", body: "Nova criatura: Nome", tag: "reveal-1", url: "/journey/notices", data: { creatureId: "1" } };

function environment(over: { visible?: boolean; permission?: AlertPermission } = {}) {
  const env = {
    visible: () => over.visible ?? true,
    permission: () => over.permission ?? "granted",
    playSound: vi.fn(async () => true),
    vibrate: vi.fn(() => true),
    show: vi.fn(async (..._args: Parameters<AlertEnvironment["show"]>) => true),
  } satisfies AlertEnvironment;
  return env;
}
const prefs = (patch: Partial<AlertPrefs> = {}): AlertPrefs => ({ ...DEFAULT_ALERT_PREFS, ...patch });

describe("preferências de alerta", () => {
  it("valida campo a campo e cai no padrão para o que for desconhecido", () => {
    expect(parseAlertPrefs({ sound: "horn", vibration: "double", system: false, invited: true })).toEqual({ sound: "horn", vibration: "double", system: false, invited: true });
    expect(parseAlertPrefs({ sound: "trombeta", vibration: 3, system: "sim" })).toEqual(DEFAULT_ALERT_PREFS);
    expect(parseAlertPrefs(null)).toEqual(DEFAULT_ALERT_PREFS);
  });

  it("guarda e relê do armazenamento do aparelho, sobrevivendo a JSON quebrado", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); } };
    writeAlertPrefs(prefs({ sound: "coin", vibration: "off" }), storage);
    expect(readAlertPrefs(storage)).toMatchObject({ sound: "coin", vibration: "off" });
    store.set(ALERT_PREFS_KEY, "{quebrado");
    expect(readAlertPrefs(storage)).toEqual(DEFAULT_ALERT_PREFS);
  });
});

describe("entrega do alerta", () => {
  it("com o app à vista toca o som e vibra; o aviso do sistema vai sem som para não duplicar", async () => {
    const env = environment({ visible: true });
    const result = await deliverAlert(message, prefs({ sound: "crystal", vibration: "double" }), env);
    expect(env.playSound).toHaveBeenCalledWith("crystal");
    expect(env.vibrate).toHaveBeenCalledWith("double");
    expect(env.show).toHaveBeenCalledWith("Lobo atroz", expect.objectContaining({ body: message.body, tag: "reveal-1", silent: true, data: { url: "/journey/notices", creatureId: "1" } }));
    expect(result).toEqual({ sound: true, vibration: true, system: true });
  });

  it("com a tela apagada só o aviso do sistema sai, com o som do aparelho e a vibração escolhida", async () => {
    const env = environment({ visible: false });
    await deliverAlert(message, prefs({ sound: "bell", vibration: "long" }), env);
    expect(env.playSound).not.toHaveBeenCalled();
    expect(env.vibrate).not.toHaveBeenCalled();
    expect(env.show).toHaveBeenCalledWith("Lobo atroz", expect.objectContaining({ silent: false, vibrate: [650] }));
  });

  it("sem som e sem vibração o aviso do sistema fica totalmente silencioso; sem som, mas com vibração, vibra", async () => {
    const quiet = environment({ visible: false });
    await deliverAlert(message, prefs({ sound: "none", vibration: "off" }), quiet);
    expect(quiet.show.mock.calls[0]![1]).toMatchObject({ silent: true });
    expect(quiet.show.mock.calls[0]![1]).not.toHaveProperty("vibrate");
    const buzz = environment({ visible: false });
    await deliverAlert(message, prefs({ sound: "none", vibration: "short" }), buzz);
    expect(buzz.show.mock.calls[0]![1]).toMatchObject({ silent: false, vibrate: [220] });
  });

  it("não mostra aviso do sistema sem permissão ou quando a pessoa desligou, mas o som e a vibração continuam", async () => {
    for (const [permission, system] of [["default", true], ["denied", true], ["unsupported", true], ["granted", false]] as const) {
      const env = environment({ permission });
      const result = await deliverAlert(message, prefs({ system }), env);
      expect(env.show).not.toHaveBeenCalled();
      expect(result).toEqual({ sound: true, vibration: true, system: false });
    }
  });
});

describe("som", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("sem som não mexe no áudio; cada som escolhido monta os seus tons", async () => {
    const starts = vi.fn();
    class FakeContext {
      state = "suspended"; currentTime = 0; destination = {};
      resume = vi.fn(async () => { this.state = "running"; });
      createGain() { return { gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() }; }
      createOscillator() { return { type: "", frequency: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }, connect: vi.fn(), start: starts, stop: vi.fn() }; }
    }
    vi.stubGlobal("AudioContext", FakeContext);
    expect(await playSound("none")).toBe(false);
    expect(starts).not.toHaveBeenCalled();
    for (const option of SOUND_OPTIONS.filter((item) => item.value !== "none")) {
      starts.mockClear();
      expect(await playSound(option.value), option.label).toBe(true);
      expect(starts.mock.calls.length, option.label).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("notificações do sistema: ícone e junção", () => {
  const stored = (title: string, body: string, data?: unknown) => ({ title, body, data });

  it("o ícone pequeno da barra é o badge monocromático, não o ícone colorido", async () => {
    const env = environment({ visible: false });
    await deliverAlert(message, prefs(), env);
    expect(env.show.mock.calls[0]![1]).toMatchObject({ icon: "/icons/icon-192.png", badge: "/icons/badge-96.png" });
  });

  it("aviso sozinho é a notificação simples; com outro já aberto, soma na mesma notificação", () => {
    const solo = mergeAlert({ ...message, tag: "rpg-reveal" });
    expect(solo).toMatchObject({ title: "Lobo atroz", body: "Nova criatura: Nome", data: { url: "/journey/notices", creatureId: "1" } });

    const second = mergeAlert({ title: "Bruxa", body: "Novo: aparência", tag: "rpg-reveal", url: "/journey/notices", data: { creatureId: "2" }, groupTitle: (n) => `${n} novidades do mestre` }, stored(solo.title, solo.body, solo.data));
    expect(second.title).toBe("2 novidades do mestre");
    expect(second.body).toBe("Bruxa · Novo: aparência\nLobo atroz · Nova criatura: Nome");
    // Com várias, o toque leva à lista: nada de apontar para uma criatura só.
    expect(second.data).toEqual({ url: "/journey/notices", count: 2, lines: ["Bruxa · Novo: aparência", "Lobo atroz · Nova criatura: Nome"] });
  });

  it("junta uma entrega em lote e limita as linhas, contando o resto", () => {
    const lines = Array.from({ length: 4 }, (_, index) => `Criatura ${index + 1} · Novo`);
    const first = mergeAlert({ title: "Criatura 1", body: "Novo", tag: "rpg-reveal", url: "/journey/notices", count: 4, lines });
    expect(first.title).toBe("4 novidades");
    const more = mergeAlert({ title: "Criatura 5", body: "Novo", tag: "rpg-reveal", url: "/journey/notices", count: 3, lines: ["A · x", "B · x", "C · x"] }, stored(first.title, first.body, first.data));
    expect(more.body.split("\n")).toHaveLength(6);
    expect(more.body.endsWith("… e mais 2")).toBe(true);
    expect(more.data).toMatchObject({ count: 7 });
  });

  it("deliverAlert usa a notificação aberta com a mesma tag para somar o aviso", async () => {
    const env = { ...environment({ visible: false }), existing: vi.fn(async () => stored("Lobo atroz", "Nova criatura: Nome")) };
    await deliverAlert({ ...message, title: "Bruxa", body: "Novo: raça", tag: "rpg-reveal" }, prefs(), env);
    expect(env.existing).toHaveBeenCalledWith("rpg-reveal");
    expect(env.show.mock.calls[0]![0]).toBe("2 novidades");
    expect(env.show.mock.calls[0]![1]).toMatchObject({ tag: "rpg-reveal", renotify: true });
  });
});
