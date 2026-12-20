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
  /** Mesma tag substitui a notificação anterior em vez de empilhar. */
  readonly tag: string;
  /** Para onde o toque na notificação leva. */
  readonly url: string;
  readonly data?: Readonly<Record<string, string>>;
}

type SystemOptions = NotificationOptions & { vibrate?: number[]; renotify?: boolean };

export interface AlertEnvironment {
  readonly visible: () => boolean;
  readonly permission: () => AlertPermission;
  readonly playSound: (id: SoundId) => Promise<boolean>;
  readonly vibrate: (id: VibrationId) => boolean;
  readonly show: (title: string, options: SystemOptions) => Promise<boolean>;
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
};

const ICON = "/icons/icon-192.png";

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
    system = await env.show(message.title, {
      body: message.body,
      tag: message.tag,
      icon: ICON,
      badge: ICON,
      lang: "pt-BR",
      renotify: true,
      silent,
      ...(!silent && pattern.length ? { vibrate: [...pattern] } : {}),
      data: { url: message.url, ...message.data },
    });
  }
  return { sound, vibration, system };
}
