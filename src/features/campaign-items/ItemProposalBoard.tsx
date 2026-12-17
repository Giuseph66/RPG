import { useId, useMemo, useState } from "react";
import { Plus } from "@phosphor-icons/react";

import { AppModal, Badge, Button, ConfirmModal, InlineStatus } from "@components/ui";
import type { AppError, Result } from "@domain/contracts/errors";
import { ITEM_LIMITS, validateItemDraft, type CampaignItem, type ItemDraft, type ItemProposal, type ItemProposalStatus } from "@domain/campaign/items";

import { ItemDraftDetails } from "./ItemDraftDetails";
import { ItemDraftForm } from "./ItemDraftForm";
import { ItemDraftModal } from "./ItemDraftModal";
import { describeDraft, formatCopper, formatKilograms } from "./labels";
import styles from "./campaign-items.module.css";

const STATUS: Readonly<Record<ItemProposalStatus, { readonly label: string; readonly tone: "warning" | "xp" | "danger" }>> = {
  pending: { label: "Aguardando", tone: "warning" },
  approved: { label: "Aprovada", tone: "xp" },
  rejected: { label: "Recusada", tone: "danger" },
};

export interface ItemProposalBoardProps {
  readonly proposals: readonly ItemProposal[];
  readonly items: readonly CampaignItem[];
  /** Nome que o mestre reconhece para a conta que sugeriu. */
  readonly authorName: (accountId: string) => string;
  readonly onReview: (input: { readonly proposal: ItemProposal; readonly decision: "approve" | "reject"; readonly reviewedDraft?: ItemDraft; readonly reviewNote: string }) => Promise<Result<unknown, AppError>>;
  readonly onCreate: (draft: ItemDraft) => Promise<Result<unknown, AppError>>;
  readonly onUpdate: (item: CampaignItem, draft: ItemDraft) => Promise<Result<unknown, AppError>>;
  readonly onSetDisabled: (item: CampaignItem, disabled: boolean) => Promise<Result<unknown, AppError>>;
  readonly onDelete: (item: CampaignItem) => Promise<Result<unknown, AppError>>;
  /** Erro ao carregar a lista (ex.: regras do Firebase ainda não publicadas). */
  readonly loadError?: string;
}

function formatDay(value: string): string {
  const time = Date.parse(value);
  return Number.isNaN(time) ? "" : new Date(time).toLocaleDateString("pt-BR");
}

function sameDraft(left: ItemDraft, right: ItemDraft): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function ReviewModal({ proposal, authorName, onClose, onReview }: {
  readonly proposal: ItemProposal | undefined;
  readonly authorName: string;
  readonly onClose: () => void;
  readonly onReview: ItemProposalBoardProps["onReview"];
}) {
  const formId = useId();
  const [draft, setDraft] = useState<ItemDraft>();
  const [note, setNote] = useState("");
  const [error, setError] = useState<{ readonly field: string; readonly message: string }>();
  const [busy, setBusy] = useState<"approve" | "reject">();
  const [openedFor, setOpenedFor] = useState<string>();

  // Reinicia o formulário quando outra sugestão é aberta.
  if (proposal && openedFor !== proposal.id) {
    setOpenedFor(proposal.id);
    setDraft(proposal.reviewedDraft ?? proposal.draft);
    setNote("");
    setError(undefined);
    setBusy(undefined);
  }
  if (!proposal && openedFor !== undefined) setOpenedFor(undefined);

  async function decide(decision: "approve" | "reject") {
    if (!proposal || !draft) return;
    let reviewedDraft: ItemDraft | undefined;
    if (decision === "approve") {
      const valid = validateItemDraft(draft);
      if (!valid.ok) {
        setError({ field: valid.error.code === "validation-error" ? valid.error.field : "", message: valid.error.message });
        return;
      }
      if (!sameDraft(valid.value, proposal.draft)) reviewedDraft = valid.value;
    }
    setBusy(decision);
    setError(undefined);
    const result = await onReview({ proposal, decision, ...(reviewedDraft ? { reviewedDraft } : {}), reviewNote: note.trim() });
    setBusy(undefined);
    if (!result.ok) {
      setError({ field: result.error.code === "validation-error" ? result.error.field : "", message: result.error.message });
      return;
    }
    onClose();
  }

  return (
    <AppModal
      open={Boolean(proposal)}
      title="Revisar sugestão de item"
      onClose={busy ? () => undefined : onClose}
      fullScreen
      className={styles.modal}
      footer={(
        <div className={styles.footerActions}>
          <Button type="button" variant="ghost" disabled={Boolean(busy)} onClick={onClose}>Fechar</Button>
          <Button type="button" variant="danger" busy={busy === "reject"} disabled={Boolean(busy)} onClick={() => void decide("reject")}>Recusar</Button>
          <Button type="button" busy={busy === "approve"} disabled={Boolean(busy)} onClick={() => void decide("approve")}>Aprovar e criar item</Button>
        </div>
      )}
    >
      {proposal && draft ? (
        <>
          <div className={styles.reviewMeta}>
            <p><strong>{authorName}</strong> sugeriu este item. Ajuste o que quiser antes de aprovar: o jogador receberá a versão que você aprovar.</p>
            {proposal.note ? <p className={styles.quote}>“{proposal.note}”</p> : null}
          </div>
          <ItemDraftForm value={draft} onChange={setDraft} idPrefix={formId} disabled={Boolean(busy)} {...(error?.field === "name" ? { nameError: error.message } : {})} />
          <div className={styles.field} style={{ marginTop: "var(--spacing-md)" }}>
            <label htmlFor={`${formId}-note`} className={styles.label}>Recado ao jogador (opcional)</label>
            <textarea id={`${formId}-note`} className={styles.textarea} rows={2} maxLength={ITEM_LIMITS.note} value={note} disabled={Boolean(busy)} placeholder="Explique um ajuste ou o motivo de recusar." onChange={(event) => setNote(event.currentTarget.value)} />
          </div>
          {error && error.field !== "name" ? <div className={styles.error}><InlineStatus tone="error" assertive>{error.message}</InlineStatus></div> : null}
        </>
      ) : null}
    </AppModal>
  );
}

function DetailModal({ proposal, item, authorName, onClose, onReview, onEdit }: {
  readonly proposal: ItemProposal | undefined;
  readonly item: CampaignItem | undefined;
  readonly authorName: string;
  readonly onClose: () => void;
  readonly onReview?: (() => void) | undefined;
  readonly onEdit?: (() => void) | undefined;
}) {
  const draft = proposal ? proposal.reviewedDraft ?? proposal.draft : item?.draft;
  const changed = Boolean(proposal?.reviewedDraft);
  return (
    <AppModal
      open={Boolean(draft)}
      title={proposal ? "Sugestão de item" : "Item da campanha"}
      onClose={onClose}
      fullScreen
      className={styles.modal}
      footer={(
        <div className={styles.footerActions}>
          <Button type="button" variant="ghost" onClick={onClose}>Fechar</Button>
          {onReview ? <Button type="button" onClick={onReview}>Revisar e decidir</Button> : null}
          {onEdit ? <Button type="button" onClick={onEdit}>Editar item</Button> : null}
        </div>
      )}
    >
      {draft ? (
        <>
          <h3 className={styles.detailTitle}>{draft.name}</h3>
          {proposal ? (
            <div className={styles.decisionBox}>
              <p><Badge tone={STATUS[proposal.status].tone}>{STATUS[proposal.status].label}</Badge></p>
              <p className={styles.cardMeta}>Sugerido por <strong>{authorName}</strong>{formatDay(proposal.createdAt) ? ` em ${formatDay(proposal.createdAt)}` : ""}</p>
              {proposal.note ? <p className={styles.quote}>“{proposal.note}”</p> : null}
              {proposal.status !== "pending" ? <p className={styles.cardMeta}>{proposal.status === "approved" ? "Aprovada" : "Recusada"}{proposal.reviewedAt && formatDay(proposal.reviewedAt) ? ` em ${formatDay(proposal.reviewedAt)}` : ""}{changed ? " com ajustes do mestre (abaixo, a versão final)" : ""}.</p> : null}
              {proposal.reviewNote ? <p className={styles.quote}>Recado do mestre: “{proposal.reviewNote}”</p> : null}
            </div>
          ) : null}
          <ItemDraftDetails draft={draft} />
        </>
      ) : null}
    </AppModal>
  );
}

/** Painel do mestre: sugestões dos jogadores, itens aprovados e cadastro direto. Tudo abre em modal. */
export function ItemProposalBoard({ proposals, items, authorName, onReview, onCreate, onUpdate, onSetDisabled, onDelete, loadError }: ItemProposalBoardProps) {
  const [reviewing, setReviewing] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string>();
  const [viewing, setViewing] = useState<{ readonly kind: "proposal" | "item"; readonly id: string }>();
  const [message, setMessage] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [deleting, setDeleting] = useState<string>();
  const deletedItem = items.find((item) => item.id === deleting);
  async function toggle(item: CampaignItem) {
    setActionError(undefined);
    const result = await onSetDisabled(item, !item.disabled);
    if (!result.ok) { setActionError(result.error.message); return; }
    setMessage(item.disabled ? `${item.draft.name} foi reativado e volta a aparecer na busca.` : `${item.draft.name} foi desativado: não aparece mais na busca; quem já tem continua usando.`);
  }
  async function confirmDelete() {
    const item = deletedItem;
    setDeleting(undefined);
    if (!item) return;
    setActionError(undefined);
    const result = await onDelete(item);
    if (!result.ok) { setActionError(result.error.message); return; }
    setMessage(`${item.draft.name} foi excluído da campanha.`);
  }
  const pending = useMemo(() => proposals.filter((proposal) => proposal.status === "pending").sort((left, right) => String(left.createdAt).localeCompare(String(right.createdAt))), [proposals]);
  const decided = useMemo(() => proposals.filter((proposal) => proposal.status !== "pending").sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt))).slice(0, 10), [proposals]);
  const reviewedProposal = proposals.find((proposal) => proposal.id === reviewing);
  const editedItem = items.find((item) => item.id === editing);
  const viewedProposal = viewing?.kind === "proposal" ? proposals.find((proposal) => proposal.id === viewing.id) : undefined;
  const viewedItem = viewing?.kind === "item" ? items.find((item) => item.id === viewing.id) : undefined;

  return (
    <section className={styles.board} aria-labelledby="campaign-items-title">
      <div className={styles.boardHeader}>
        <div>
          <h3 id="campaign-items-title">Itens da campanha</h3>
          <p>Sugestões dos jogadores aguardando você e o catálogo de itens avulsos desta mesa.</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden="true" /> Cadastrar item</Button>
      </div>
      {loadError ? <InlineStatus tone="warning">{loadError}</InlineStatus> : null}
      {message ? <InlineStatus tone="success">{message}</InlineStatus> : null}
      {actionError ? <InlineStatus tone="error" assertive>{actionError}</InlineStatus> : null}

      <div>
        <h4 className={styles.sectionTitle}>Aguardando você ({pending.length})</h4>
        {pending.length === 0 ? <p className={styles.empty}>Nenhuma sugestão pendente.</p> : (
          <ul className={styles.list}>
            {pending.map((proposal) => (
              <li key={proposal.id} className={styles.card} data-status="pending">
                <div className={styles.cardBody}>
                  <button type="button" className={styles.cardTitle} aria-haspopup="dialog" onClick={() => setViewing({ kind: "proposal", id: proposal.id })}>{proposal.draft.name}</button>
                  <span className={styles.cardMeta}>{describeDraft(proposal.draft)} · {formatKilograms(proposal.draft.weightGrams)} · {formatCopper(proposal.draft.valueCp)}</span>
                  <span className={styles.cardMeta}>Sugerido por <strong>{authorName(proposal.proposedBy)}</strong>{formatDay(proposal.createdAt) ? ` · ${formatDay(proposal.createdAt)}` : ""}</span>
                  {proposal.note ? <p className={styles.cardNote}>“{proposal.note}”</p> : null}
                </div>
                <div className={styles.cardActions}>
                  <Badge tone="warning">Aguardando</Badge>
                  <Button size="sm" variant="secondary" onClick={() => setViewing({ kind: "proposal", id: proposal.id })}>Ver</Button>
                  <Button size="sm" onClick={() => setReviewing(proposal.id)}>Revisar</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h4 className={styles.sectionTitle}>Itens aprovados ({items.length})</h4>
        {items.length === 0 ? <p className={styles.empty}>Nenhum item avulso ainda. Aprove uma sugestão ou cadastre um item.</p> : (
          <ul className={styles.list}>
            {items.map((item) => (
              <li key={item.id} className={styles.card}>
                <div className={styles.cardBody}>
                  <button type="button" className={styles.cardTitle} aria-haspopup="dialog" onClick={() => setViewing({ kind: "item", id: item.id })}>{item.draft.name}</button>
                  <span className={styles.cardMeta}>{describeDraft(item.draft)} · {formatKilograms(item.draft.weightGrams)} · {formatCopper(item.draft.valueCp)}</span>
                </div>
                <div className={styles.cardActions}>
                  {item.disabled ? <Badge tone="warning">Desativado</Badge> : null}
                  <Button size="sm" variant="ghost" onClick={() => setViewing({ kind: "item", id: item.id })}>Ver</Button>
                  <Button size="sm" variant="secondary" onClick={() => setEditing(item.id)}>Editar</Button>
                  <Button size="sm" variant="secondary" onClick={() => void toggle(item)}>{item.disabled ? "Reativar" : "Desativar"}</Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleting(item.id)}>Excluir</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {decided.length > 0 ? (
        <div>
          <h4 className={styles.sectionTitle}>Decididas recentemente</h4>
          <ul className={styles.list}>
            {decided.map((proposal) => (
              <li key={proposal.id} className={styles.card} data-status={proposal.status}>
                <div className={styles.cardBody}>
                  <button type="button" className={styles.cardTitle} aria-haspopup="dialog" onClick={() => setViewing({ kind: "proposal", id: proposal.id })}>{(proposal.reviewedDraft ?? proposal.draft).name}</button>
                  <span className={styles.cardMeta}>Sugerido por {authorName(proposal.proposedBy)}</span>
                  {proposal.reviewNote ? <p className={styles.cardNote}>“{proposal.reviewNote}”</p> : null}
                </div>
                <div className={styles.cardActions}>
                  <Badge tone={STATUS[proposal.status].tone}>{STATUS[proposal.status].label}</Badge>
                  <Button size="sm" variant="ghost" onClick={() => setViewing({ kind: "proposal", id: proposal.id })}>Ver</Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <DetailModal
        proposal={viewedProposal}
        item={viewedItem}
        authorName={viewedProposal ? authorName(viewedProposal.proposedBy) : ""}
        onClose={() => setViewing(undefined)}
        onReview={viewedProposal && viewedProposal.status === "pending" ? () => { setViewing(undefined); setReviewing(viewedProposal.id); } : undefined}
        onEdit={viewedItem ? () => { setViewing(undefined); setEditing(viewedItem.id); } : undefined}
      />
      <ConfirmModal
        open={Boolean(deletedItem)}
        title="Excluir item"
        targetName={deletedItem?.draft.name ?? ""}
        description="O item sai da campanha de vez. Fichas que já o têm passam a mostrá-lo como indisponível, sem bônus nem peso. Para só esconder da busca, use Desativar."
        confirmLabel="Excluir item"
        destructive
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleting(undefined)}
      />
      <ReviewModal
        proposal={reviewedProposal}
        authorName={reviewedProposal ? authorName(reviewedProposal.proposedBy) : ""}
        onClose={() => setReviewing(undefined)}
        onReview={async (input) => {
          const result = await onReview(input);
          if (result.ok) setMessage(input.decision === "approve" ? `${(input.reviewedDraft ?? input.proposal.draft).name} foi aprovado e já está no catálogo da campanha.` : `Sugestão de ${input.proposal.draft.name} recusada.`);
          return result;
        }}
      />
      <ItemDraftModal
        open={creating}
        mode="create"
        onClose={() => setCreating(false)}
        onSubmit={async (draft) => {
          const result = await onCreate(draft);
          if (result.ok) setMessage(`${draft.name} foi cadastrado no catálogo da campanha.`);
          return result;
        }}
      />
      <ItemDraftModal
        open={Boolean(editedItem)}
        mode="edit"
        onClose={() => setEditing(undefined)}
        {...(editedItem ? { initial: editedItem.draft } : {})}
        onSubmit={async (draft) => {
          if (!editedItem) return { ok: true, value: undefined };
          const result = await onUpdate(editedItem, draft);
          if (result.ok) setMessage(`${draft.name} foi atualizado.`);
          return result;
        }}
      />
    </section>
  );
}
