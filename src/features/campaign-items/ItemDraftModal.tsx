import { useEffect, useId, useState } from "react";

import { AppModal, Button, InlineStatus } from "@components/ui";
import type { AppError, Result } from "@domain/contracts/errors";
import { ITEM_LIMITS, emptyItemDraft, validateItemDraft, type ItemDraft } from "@domain/campaign/items";

import { ItemDraftForm } from "./ItemDraftForm";
import styles from "./campaign-items.module.css";

/** `propose`: jogador sugere ao mestre. `create`: mestre cadastra já aprovado. `edit`: mestre ajusta um item da campanha. */
export type ItemModalMode = "propose" | "create" | "edit";

const COPY: Readonly<Record<ItemModalMode, { readonly title: string; readonly heading: string; readonly text: string; readonly submit: string }>> = {
  propose: {
    title: "Cadastrar item avulso",
    heading: "Você está criando um novo item",
    text: "Isto é apenas uma sugestão. O mestre precisa aprová-la antes de o item aparecer no catálogo da campanha e na sua ficha. Ele pode ajustar os detalhes.",
    submit: "Enviar sugestão ao mestre",
  },
  create: {
    title: "Cadastrar item avulso",
    heading: "Novo item da campanha",
    text: "Como mestre, o item já nasce aprovado e fica disponível no catálogo de todos os participantes.",
    submit: "Cadastrar item",
  },
  edit: {
    title: "Editar item da campanha",
    heading: "Ajustar item aprovado",
    text: "As fichas que já usam este item passam a ver a versão nova assim que sincronizarem.",
    submit: "Salvar alterações",
  },
};

export interface ItemDraftModalProps {
  readonly open: boolean;
  readonly mode: ItemModalMode;
  readonly onClose: () => void;
  /** Recebe o rascunho já validado e a observação ao mestre (vazia fora do modo `propose`). */
  readonly onSubmit: (draft: ItemDraft, note: string) => Promise<Result<unknown, AppError>>;
  readonly initial?: ItemDraft;
  /** Nome digitado na busca: vira o nome inicial do item. */
  readonly initialName?: string;
}

export function ItemDraftModal({ open, mode, onClose, onSubmit, initial, initialName }: ItemDraftModalProps) {
  const copy = COPY[mode];
  const formId = useId();
  const [draft, setDraft] = useState<ItemDraft>(() => initial ?? { ...emptyItemDraft(), name: initialName ?? "" });
  const [note, setNote] = useState("");
  const [error, setError] = useState<{ readonly field: string; readonly message: string }>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(initial ?? { ...emptyItemDraft(), name: initialName ?? "" });
    setNote("");
    setError(undefined);
    setBusy(false);
    // Só reinicia ao abrir: editar o rascunho não deve ser desfeito por uma nova referência de `initial`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function submit() {
    const valid = validateItemDraft(draft);
    if (!valid.ok) {
      setError({ field: valid.error.code === "validation-error" ? valid.error.field : "", message: valid.error.message });
      return;
    }
    setBusy(true);
    setError(undefined);
    const result = await onSubmit(valid.value, mode === "propose" ? note.trim() : "");
    setBusy(false);
    if (!result.ok) {
      setError({ field: result.error.code === "validation-error" ? result.error.field : "", message: result.error.message });
      return;
    }
    onClose();
  }

  return (
    <AppModal
      open={open}
      title={copy.title}
      onClose={busy ? () => undefined : onClose}
      fullScreen
      className={styles.modal}
      footer={(
        <div className={styles.footerActions}>
          <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancelar</Button>
          <Button type="button" busy={busy} disabled={busy} onClick={() => void submit()}>{copy.submit}</Button>
        </div>
      )}
    >
      <div className={styles.notice} role="note">
        <strong>{copy.heading}</strong>
        <p>{copy.text}</p>
      </div>
      <ItemDraftForm value={draft} onChange={setDraft} idPrefix={formId} disabled={busy} {...(error?.field === "name" ? { nameError: error.message } : {})} />
      {mode === "propose" ? (
        <div className={styles.field} style={{ marginTop: "var(--spacing-md)" }}>
          <label htmlFor={`${formId}-note`} className={styles.label}>Recado para o mestre (opcional)</label>
          <textarea id={`${formId}-note`} className={styles.textarea} rows={2} maxLength={ITEM_LIMITS.note} value={note} disabled={busy} placeholder="Onde o item foi encontrado, por que ele existe…" onChange={(event) => setNote(event.currentTarget.value)} />
        </div>
      ) : null}
      {error && error.field !== "name" ? <div className={styles.error}><InlineStatus tone="error" assertive>{error.message}</InlineStatus></div> : null}
    </AppModal>
  );
}
