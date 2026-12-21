/**
 * Alertas do aparelho: som, vibração e notificação do sistema.
 *
 * Limites do navegador, que a tela de ajustes explica à pessoa:
 * - o som escolhido toca com o app aberto; com a tela apagada quem toca é o som do próprio aparelho;
 * - vibração pelo navegador existe só no Android (o iPhone não oferece);
 * - a notificação do sistema precisa de permissão dada por um toque e do app instalado no iPhone.
 */

export type SoundId = "bell" | "crystal" | "horn" | "coin" | "none";
export type VibrationId = "off" | "short" | "double" | "long";

export interface AlertPrefs {
  readonly sound: SoundId;
  readonly vibration: VibrationId;
  /** A pessoa quer avisos do sistema (ainda depende da permissão do navegador). */
  readonly system: boolean;
  /** O convite para ativar os avisos do celular já foi mostrado. */
  readonly invited: boolean;
}

export const DEFAULT_ALERT_PREFS: AlertPrefs = { sound: "bell", vibration: "short", system: true, invited: false };

export const SOUND_OPTIONS: readonly { readonly value: SoundId; readonly label: string }[] = [
  { value: "bell", label: "Sino" },
  { value: "crystal", label: "Cristal" },
  { value: "horn", label: "Corneta" },
  { value: "coin", label: "Moeda" },
  { value: "none", label: "Sem som" },
];

export const VIBRATION_OPTIONS: readonly { readonly value: VibrationId; readonly label: string }[] = [
  { value: "short", label: "Curta" },
  { value: "double", label: "Dupla" },
  { value: "long", label: "Longa" },
  { value: "off", label: "Sem vibração" },
];

export const VIBRATION_PATTERNS: Readonly<Record<VibrationId, readonly number[]>> = {
  off: [],
  short: [220],
  double: [160, 110, 160],
  long: [650],
};

export const ALERT_PREFS_KEY = "rpg-companion.alert-prefs";

const isSound = (value: unknown): value is SoundId => SOUND_OPTIONS.some((option) => option.value === value);
const isVibration = (value: unknown): value is VibrationId => VIBRATION_OPTIONS.some((option) => option.value === value);

/** Aceita só valores conhecidos; o resto cai no padrão, campo a campo. */
export function parseAlertPrefs(raw: unknown): AlertPrefs {
  const value = typeof raw === "object" && raw !== null ? raw as Record<string, unknown> : {};
  return {
    sound: isSound(value.sound) ? value.sound : DEFAULT_ALERT_PREFS.sound,
    vibration: isVibration(value.vibration) ? value.vibration : DEFAULT_ALERT_PREFS.vibration,
    system: typeof value.system === "boolean" ? value.system : DEFAULT_ALERT_PREFS.system,
    invited: typeof value.invited === "boolean" ? value.invited : DEFAULT_ALERT_PREFS.invited,
  };
}

export function readAlertPrefs(storage: Pick<Storage, "getItem"> | undefined = safeStorage()): AlertPrefs {
  try {
    const raw = storage?.getItem(ALERT_PREFS_KEY);
    return parseAlertPrefs(raw ? JSON.parse(raw) : undefined);
  } catch {
    return DEFAULT_ALERT_PREFS;
  }
}

export function writeAlertPrefs(prefs: AlertPrefs, storage: Pick<Storage, "setItem"> | undefined = safeStorage()): void {
  try {
    storage?.setItem(ALERT_PREFS_KEY, JSON.stringify(prefs));
  } catch { /* armazenamento cheio ou bloqueado: vale só nesta execução */ }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------------------------
// Som: sintetizado na hora (sem arquivos), para funcionar offline e não pesar no app.

interface Tone {
  readonly at: number;
  readonly freq: number;
  readonly to?: number;
  readonly duration: number;
  readonly type: OscillatorType;
  readonly gain: number;
}

export const SOUND_TONES: Readonly<Record<Exclude<SoundId, "none">, readonly Tone[]>> = {
  bell: [
    { at: 0, freq: 880, duration: 1.3, type: "sine", gain: 0.5 },
    { at: 0, freq: 1760, duration: 0.7, type: "sine", gain: 0.18 },
    { at: 0, freq: 2637, duration: 0.35, type: "sine", gain: 0.08 },
  ],
  crystal: [
    { at: 0, freq: 1318, duration: 0.35, type: "triangle", gain: 0.35 },
    { at: 0.13, freq: 1760, duration: 0.35, type: "triangle", gain: 0.35 },
    { at: 0.26, freq: 2349, duration: 0.7, type: "triangle", gain: 0.35 },
  ],
  horn: [
    { at: 0, freq: 330, to: 392, duration: 0.45, type: "sawtooth", gain: 0.22 },
    { at: 0.32, freq: 392, to: 523, duration: 0.7, type: "sawtooth", gain: 0.22 },
  ],
  coin: [
    { at: 0, freq: 988, duration: 0.09, type: "square", gain: 0.16 },
    { at: 0.085, freq: 1319, duration: 0.6, type: "square", gain: 0.16 },
  ],
};

let sharedContext: AudioContext | undefined;

function audioContext(): AudioContext | undefined {
  try {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return undefined;
    sharedContext ??= new Context();
    return sharedContext;
  } catch {
    return undefined;
  }
}

/** Toca o som. Devolve false quando não há som a tocar ou o aparelho não deixa. */
export async function playSound(id: SoundId): Promise<boolean> {
  if (id === "none") return false;
  const context = audioContext();
  if (!context) return false;
  try {
    if (context.state === "suspended") await context.resume();
    const start = context.currentTime + 0.02;
    const master = context.createGain();
    master.gain.value = 0.9;
    master.connect(context.destination);
    for (const tone of SOUND_TONES[id]) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const from = start + tone.at;
      oscillator.type = tone.type;
      oscillator.frequency.setValueAtTime(tone.freq, from);
      if (tone.to) oscillator.frequency.linearRampToValueAtTime(tone.to, from + tone.duration);
      envelope.gain.setValueAtTime(0.0001, from);
      envelope.gain.exponentialRampToValueAtTime(tone.gain, from + 0.015);
      envelope.gain.exponentialRampToValueAtTime(0.0001, from + tone.duration);
      oscillator.connect(envelope);
      envelope.connect(master);
      oscillator.start(from);
      oscillator.stop(from + tone.duration + 0.05);
    }
    return true;
  } catch {
    return false;
  }
}

export function canVibrate(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

export function vibrate(id: VibrationId): boolean {
  const pattern = VIBRATION_PATTERNS[id];
  if (pattern.length === 0 || !canVibrate()) return false;
  try {
    return navigator.vibrate([...pattern]);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------------
// Notificação do sistema

export type AlertPermission = NotificationPermission | "unsupported";

export function notificationPermission(): AlertPermission {
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission;
}

/** Precisa ser chamado a partir de um toque, senão o navegador recusa sem perguntar. */
export async function requestNotificationPermission(): Promise<AlertPermission> {
  if (typeof Notification === "undefined") return "unsupported";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export interface AlertMessage {
  readonly title: string;
  readonly body: string;
  /**
   * Mesma tag substitui a notificação anterior em vez de empilhar: use uma tag fixa por tipo de aviso e o
   * conteúdo novo é somado ao que ainda está na barra (como o WhatsApp faz com as conversas).
   */
  readonly tag: string;
  /** Para onde o toque na notificação leva. */
  readonly url: string;
  readonly data?: Readonly<Record<string, string>>;
  /** Quantas novidades esta entrega traz; padrão 1. */
  readonly count?: number;
  /** Uma linha por novidade desta entrega; padrão "título · resumo". */
  readonly lines?: readonly string[];
  /** Título quando há mais de uma novidade na barra; padrão "N novidades". */
  readonly groupTitle?: (count: number) => string;
}

/** O que a notificação já aberta com a mesma tag guardou. */
export interface StoredAlert {
  readonly title: string;
  readonly body: string;
  readonly data?: unknown;
}

const MAX_ALERT_LINES = 5;
const alertLine = (title: string, body: string): string => body ? `${title} · ${body}` : title;

function readStored(previous: StoredAlert | undefined): { readonly count: number; readonly lines: readonly string[] } {
  if (!previous) return { count: 0, lines: [] };
  const data = (typeof previous.data === "object" && previous.data !== null ? previous.data : {}) as { count?: unknown; lines?: unknown };
  const lines = Array.isArray(data.lines) ? data.lines.filter((line): line is string => typeof line === "string") : [alertLine(previous.title, previous.body)];
  return { count: typeof data.count === "number" && data.count >= 1 ? data.count : 1, lines };
}

/**
 * Junta o aviso novo ao que já está na barra com a mesma tag. Sozinho, é a notificação simples; com outros,
 * vira "N novidades" com as últimas linhas, e o toque leva para a lista (sem apontar para uma criatura só).
 */
export function mergeAlert(message: AlertMessage, previous?: StoredAlert): { readonly title: string; readonly body: string; readonly data: Readonly<Record<string, unknown>> } {
  const before = readStored(previous);
  const count = before.count + Math.max(1, message.count ?? 1);
  if (count === 1) return { title: message.title, body: message.body, data: { url: message.url, ...message.data } };
  const own = message.lines ?? [alertLine(message.title, message.body)];
  const lines = [...own, ...before.lines].slice(0, MAX_ALERT_LINES);
  const rest = count - lines.length;
  return {
    title: (message.groupTitle ?? ((total: number) => `${total} novidades`))(count),
    body: lines.join("\n") + (rest > 0 ? `\n… e mais ${rest}` : ""),
    data: { url: message.url, count, lines },
  };
}

type SystemOptions = NotificationOptions & { vibrate?: number[]; renotify?: boolean };

export interface AlertEnvironment {
  readonly visible: () => boolean;
  readonly permission: () => AlertPermission;
  readonly playSound: (id: SoundId) => Promise<boolean>;
  readonly vibrate: (id: VibrationId) => boolean;
  readonly show: (title: string, options: SystemOptions) => Promise<boolean>;
  /** Notificação já aberta com esta tag, se houver. */
  readonly existing?: (tag: string) => Promise<StoredAlert | undefined>;
}

async function existingNotification(tag: string): Promise<StoredAlert | undefined> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration?.();
    const open = await registration?.getNotifications?.({ tag });
    const found = open?.[0];
    return found ? { title: found.title, body: found.body, data: found.data } : undefined;
  } catch {
    return undefined;
  }
}

async function showSystemNotification(title: string, options: SystemOptions): Promise<boolean> {
  try {
    // O worker é quem atende o toque na notificação; sem ele, cai na notificação simples (desktop).
    const registration = await navigator.serviceWorker?.getRegistration?.();
    if (registration) {
      await registration.showNotification(title, options);
      return true;
    }
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export const browserAlertEnvironment: AlertEnvironment = {
  visible: () => typeof document === "undefined" || document.visibilityState !== "hidden",
  permission: notificationPermission,
  playSound,
  vibrate,
  show: showSystemNotification,
  existing: existingNotification,
};

const ICON = "/icons/icon-192.png";
/** Ícone pequeno da barra de status: o Android usa só a transparência, então precisa ser branco sobre fundo transparente. */
const BADGE = "/icons/badge-96.png";

/**
 * Entrega um alerta.
 * - App à vista: som e vibração escolhidos aqui; o aviso do sistema vem sem som para não duplicar.
 * - Tela apagada ou app em segundo plano: o aviso do sistema leva a vibração escolhida; o som é o do aparelho
 *   (o navegador não deixa trocar). "Sem som" e "Sem vibração" juntos viram um aviso totalmente silencioso.
 */
export async function deliverAlert(message: AlertMessage, prefs: AlertPrefs, env: AlertEnvironment = browserAlertEnvironment): Promise<{ readonly sound: boolean; readonly vibration: boolean; readonly system: boolean }> {
  const visible = env.visible();
  const sound = visible ? await env.playSound(prefs.sound) : false;
  const vibration = visible ? env.vibrate(prefs.vibration) : false;
  let system = false;
  if (prefs.system && env.permission() === "granted") {
    const pattern = VIBRATION_PATTERNS[prefs.vibration];
    const silent = visible || (prefs.sound === "none" && pattern.length === 0);
    const merged = mergeAlert(message, await env.existing?.(message.tag));
    system = await env.show(merged.title, {
      body: merged.body,
      tag: message.tag,
      icon: ICON,
      badge: BADGE,
      lang: "pt-BR",
      renotify: true,
      silent,
      ...(!silent && pattern.length ? { vibrate: [...pattern] } : {}),
      data: merged.data,
    });
  }
  return { sound, vibration, system };
}
