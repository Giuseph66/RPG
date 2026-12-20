import { useEffect, useReducer, useRef } from "react";

import { defaultSessionTitle, type CampaignSession, type SessionAttendance } from "@domain/session";
import type { AppError, Result } from "@domain/contracts/errors";
import type { AccountId } from "@domain/contracts/ids";
import type { SessionDetailsPatch, SessionService, SessionTextBase } from "@application/session";

import type { SessionCharacterOption } from "./types";

/** Espera depois da última tecla; e o máximo que um texto em digitação contínua fica sem gravar. */
const IDLE_MS = 800;
const MAX_WAIT_MS = 5_000;

export type AutosaveState = "idle" | "saving" | "saved" | "error";
export type TextField = "notes" | "summary";
const TEXT_FIELDS: readonly TextField[] = ["notes", "summary"];

interface Drafts {
  /** `base` é o texto de onde a edição partiu; serve para perceber que outro aparelho mudou o texto. */
  text: Partial<Record<TextField, { readonly base: string; readonly text: string }>>;
  title?: string;
  number?: string;
  readonly presence: Map<string, boolean>;
}

/** Uma gravação por vez: todas mexem no mesmo registro, e duas juntas disputariam a revisão. */
export type SessionWriteQueue = <T>(write: () => Promise<T>) => Promise<T>;

export interface SessionAutosaveOptions {
  readonly item: CampaignSession;
  readonly service: SessionService;
  readonly accountId: AccountId;
  readonly characters: readonly SessionCharacterOption[];
  readonly queue: SessionWriteQueue;
  /** Entrega a versão gravada para a lista, sem esperar a próxima leitura. */
  readonly onSaved: (session: CampaignSession) => void;
}

export function customTitle(item: Pick<CampaignSession, "number" | "title">): string {
  return item.title === defaultSessionTitle(item.number) ? "" : item.title;
}

function parseNumber(value: string): number | undefined {
  const parsed = Number(value);
  return value.trim() !== "" && Number.isInteger(parsed) && parsed >= 1 ? parsed : undefined;
}

function wasPresent(item: CampaignSession, characterId: string): boolean {
  return item.attendance.some((entry) => String(entry.characterId) === characterId && entry.present);
}

/**
 * Rascunhos e salvamento automático de uma sessão. Os rascunhos vivem numa ref porque a gravação continua
 * depois do `await`, quando a pessoa já pode ter digitado mais; o estado do React só manda redesenhar.
 */
export function useSessionAutosave(options: SessionAutosaveOptions) {
  const [, redraw] = useReducer((value: number) => value + 1, 0);
  const latest = useRef(options);
  latest.current = options;
  const drafts = useRef<Drafts>({ text: {}, presence: new Map() }).current;
  const saved = useRef(options.item);
  if (options.item.revision >= saved.current.revision) saved.current = options.item;
  const status = useRef<{ state: AutosaveState; error?: string }>({ state: "idle" });
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const maxTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stale = (field: TextField) => { const draft = drafts.text[field]; return draft !== undefined && draft.base !== saved.current[field] && draft.text !== saved.current[field]; };

  function pendingDetails(): SessionDetailsPatch | undefined {
    const current = saved.current;
    const number = drafts.number === undefined ? undefined : parseNumber(drafts.number);
    const patch: { -readonly [K in keyof SessionDetailsPatch]: SessionDetailsPatch[K] } = {
      ...(number !== undefined && number !== current.number ? { number } : {}),
      ...(drafts.title !== undefined && drafts.title.trim() !== customTitle(current) ? { title: drafts.title } : {}),
    };
    for (const field of TEXT_FIELDS) {
      const draft = drafts.text[field];
      // Com o texto em disputa, só a escolha da pessoa volta a gravá-lo.
      if (draft && draft.text !== current[field] && !stale(field)) patch[field] = draft.text;
    }
    return Object.keys(patch).length ? patch : undefined;
  }

  function pendingAttendance(): readonly SessionAttendance[] | undefined {
    const current = saved.current;
    if (![...drafts.presence].some(([id, present]) => wasPresent(current, id) !== present)) return undefined;
    const characters = latest.current.characters;
    const listed = new Set(characters.map((character) => String(character.id)));
    return [
      // Quem já saiu da mesa continua no registro da noite em que jogou.
      ...current.attendance.filter((entry) => !listed.has(String(entry.characterId))),
      ...characters.map((character) => ({ characterId: character.id, playerId: character.playerId, present: drafts.presence.get(String(character.id)) ?? wasPresent(current, String(character.id)) })),
    ];
  }

  function accept(session: CampaignSession) {
    saved.current = session;
    latest.current.onSaved(session);
  }

  async function write(): Promise<boolean> {
    const { service, accountId } = latest.current;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const patch = pendingDetails();
      const attendance = patch ? undefined : pendingAttendance();
      if (!patch && !attendance) break;
      status.current = { state: "saving" };
      redraw();
      let result: Result<CampaignSession, AppError>;
      try {
        const base: { -readonly [K in keyof SessionTextBase]: SessionTextBase[K] } = {};
        for (const field of TEXT_FIELDS) if (patch?.[field] !== undefined && drafts.text[field]) base[field] = drafts.text[field]!.base;
        result = patch
          ? await service.updateDetails(saved.current.id, accountId, patch, base)
          : await service.setAttendance(saved.current.id, accountId, attendance!);
      } catch (cause) {
        result = { ok: false, error: { code: "storage-unavailable", message: cause instanceof Error ? cause.message : "Falha ao gravar." } };
      }
      if (result.ok) {
        accept(result.value);
        for (const field of TEXT_FIELDS) {
          const draft = drafts.text[field];
          if (patch?.[field] !== undefined && draft) drafts.text[field] = draft.text === patch[field] ? undefined : { base: patch[field]!, text: draft.text };
        }
        for (const entry of attendance ?? []) if (drafts.presence.get(String(entry.characterId)) === entry.present) drafts.presence.delete(String(entry.characterId));
        status.current = { state: "saved" };
        continue;
      }
      // O sync gravou por baixo: relê e tenta de novo; se foi um texto que mudou, a tela pergunta.
      const fresh = result.error.code === "conflict" ? await service.get(saved.current.id) : undefined;
      if (fresh?.ok) { accept(fresh.value); status.current = { state: "idle" }; continue; }
      status.current = { state: "error", error: result.error.message };
      redraw();
      return false;
    }
    redraw();
    return true;
  }

  function flush(): Promise<boolean> {
    clearTimeout(idleTimer.current);
    clearTimeout(maxTimer.current);
    maxTimer.current = undefined;
    if (!pendingDetails() && !pendingAttendance()) return latest.current.queue(async () => status.current.state !== "error");
    return latest.current.queue(write);
  }

  function touched() {
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => void flush(), IDLE_MS);
    maxTimer.current ??= setTimeout(() => void flush(), MAX_WAIT_MS);
    redraw();
  }

  // Trocar de aba, fechar o app ou apagar a tela do celular não pode levar o texto junto.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") void flushRef.current(); };
    const onLeave = () => void flushRef.current();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
      void flushRef.current();
    };
  }, []);

  const current = saved.current;
  const dirty = pendingDetails() !== undefined || pendingAttendance() !== undefined;
  return {
    /** Gravado agora (não o do último desenho da tela). */
    saved: () => saved.current,
    text: (field: TextField) => drafts.text[field]?.text ?? current[field],
    textStale: stale,
    title: drafts.title ?? customTitle(current),
    number: drafts.number ?? String(current.number),
    numberInvalid: drafts.number !== undefined && parseNumber(drafts.number) === undefined,
    isPresent: (characterId: string) => drafts.presence.get(characterId) ?? wasPresent(current, characterId),
    state: (status.current.state === "error" ? "error" : dirty ? "saving" : status.current.state) as AutosaveState,
    error: status.current.error,
    setText(field: TextField, text: string) { drafts.text[field] = { base: drafts.text[field]?.base ?? saved.current[field], text }; touched(); },
    setTitle(text: string) { drafts.title = text; touched(); },
    /** Só grava ao sair do campo: cada dígito mudaria a posição da sessão na lista. */
    setNumber(text: string) { drafts.number = text; redraw(); },
    /** Saiu do campo: grava já, e o campo volta a mostrar o que está gravado (salvo número inválido). */
    leaveField() {
      void flush().then((ok) => {
        if (!ok) return;
        if (drafts.title !== undefined && drafts.title.trim() === customTitle(saved.current)) drafts.title = undefined;
        if (drafts.number !== undefined && parseNumber(drafts.number) === saved.current.number) drafts.number = undefined;
        redraw();
      });
    },
    setPresent(characterId: string, present: boolean) { drafts.presence.set(characterId, present); redraw(); void flush(); },
    keepMine(field: TextField) { const draft = drafts.text[field]; if (draft) drafts.text[field] = { base: saved.current[field], text: draft.text }; redraw(); void flush(); },
    useOther(field: TextField) { drafts.text[field] = undefined; redraw(); },
    flush,
  };
}
