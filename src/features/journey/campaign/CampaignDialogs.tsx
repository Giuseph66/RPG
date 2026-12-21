import { useId, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";

import { AppModal, Button, Input } from "@components/ui";
import { DownloadSimple, FileArrowUp, PencilSimple, Plus, Trash, UploadSimple, Warning } from "@phosphor-icons/react";

import type { CampaignBackupPort, CampaignBackupSummary } from "./types";
import styles from "./campaign-dialogs.module.css";

const COUNT_LABELS: ReadonlyArray<readonly [string, string, string]> = [
  ["characters", "personagem", "personagens"],
  ["sessions", "sessão", "sessões"],
  ["journalEntries", "registro de diário", "registros de diário"],
  ["maps", "mapa", "mapas"],
  ["creatures", "criatura", "criaturas"],
  ["campaignItems", "item", "itens"],
  ["assets", "imagem", "imagens"],
];

function countChips(counts: Readonly<Record<string, number>>): readonly string[] {
  return COUNT_LABELS.flatMap(([key, one, many]) => { const value = counts[key] ?? 0; return value > 0 ? [`${value} ${value === 1 ? one : many}`] : []; });
}

function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Não foi possível ler o arquivo."));
    reader.readAsText(file);
  });
}

function Heading({ icon, children }: { readonly icon: ReactNode; readonly children: ReactNode }) {
  return <p className={styles.lead}><span className={styles.leadIcon} aria-hidden="true">{icon}</span><span>{children}</span></p>;
}

/* ───────────── Nova campanha (do zero ou a partir de um backup) ───────────── */

export interface CreateCampaignDialogProps {
  readonly open: boolean;
  readonly disabled: boolean;
  readonly backup?: CampaignBackupPort;
  readonly onClose: () => void;
  readonly onCreate: (name: string, description: string) => void;
  /** A campanha do arquivo já foi criada: abrir ela. */
  readonly onImported: (campaignId: string) => void;
}

function CreateBody({ disabled, backup, onClose, onCreate, onImported }: Omit<CreateCampaignDialogProps, "open">) {
  const [mode, setMode] = useState<"new" | "import">("new");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState("");
  const [summary, setSummary] = useState<CampaignBackupSummary>();
  const [fileName, setFileName] = useState("");
  const [importError, setImportError] = useState("");
  const [working, setWorking] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const descriptionId = useId();

  const submitNew = () => {
    if (!name.trim()) { setFormError("Informe um nome para a campanha."); return; }
    setFormError("");
    onCreate(name.trim(), description);
  };
  const pickFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !backup) return;
    setWorking(true); setImportError(""); setSummary(undefined); setFileName(file.name);
    try {
      const result = await backup.inspect(await readFileText(file));
      if (result.ok) setSummary(result.value); else setImportError(result.message);
    } catch (cause) {
      setImportError(cause instanceof Error ? cause.message : "Não foi possível ler o arquivo.");
    } finally { setWorking(false); }
  };
  const submitImport = async () => {
    if (!backup || !summary) return;
    setWorking(true); setImportError("");
    const result = await backup.importInspected();
    setWorking(false);
    if (result.ok) onImported(result.value.campaignId); else setImportError(result.message);
  };

  return <div className={styles.dialog}>
    {backup ? <div className={styles.modeSwitch} role="group" aria-label="Como criar a campanha">
      <button type="button" aria-pressed={mode === "new"} onClick={() => setMode("new")}><Plus size={16} aria-hidden="true" /> Do zero</button>
      <button type="button" aria-pressed={mode === "import"} onClick={() => setMode("import")}><UploadSimple size={16} aria-hidden="true" /> Importar backup</button>
    </div> : null}

    {mode === "new" ? <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); submitNew(); }}>
      <p className={styles.hint}>Dê um nome à mesa. Você organiza o resto durante a jornada.</p>
      <Input label="Nome da campanha" required autoFocus value={name} error={formError || undefined} disabled={disabled} onChange={(event) => { setName(event.currentTarget.value); if (formError) setFormError(""); }} />
      <div className={styles.field}>
        <label htmlFor={descriptionId}>Descrição (opcional)</label>
        <textarea id={descriptionId} value={description} disabled={disabled} rows={3} onChange={(event) => setDescription(event.currentTarget.value)} />
      </div>
      <div className={styles.actions}><Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={disabled}>Criar campanha</Button></div>
    </form> : <div className={styles.dialog}>
      <p className={styles.hint}>Escolha o arquivo JSON de um backup. Cria uma campanha nova, com tudo o que estava nela, sem mexer nas que você já tem.</p>
      <input ref={fileInput} className={styles.fileInput} type="file" accept=".json,application/json" aria-label="Arquivo de backup da campanha" onChange={(event) => void pickFile(event)} />
      <button type="button" className={styles.dropzone} data-filled={summary ? true : undefined} disabled={working || disabled} onClick={() => fileInput.current?.click()}>
        <FileArrowUp size={26} weight="duotone" aria-hidden="true" />
        <span><strong>{fileName || "Escolher arquivo de backup"}</strong><small>{working && !summary ? "Lendo o arquivo…" : fileName ? "Toque para escolher outro" : "Arquivo .json exportado de uma campanha"}</small></span>
      </button>
      {importError ? <p className={styles.problem} role="alert"><Warning size={16} aria-hidden="true" /> {importError}</p> : null}
      {summary ? <div className={styles.summary} aria-label="Conteúdo do arquivo">
        <strong>{summary.name}</strong>
        <ul>{countChips(summary.counts).map((chip) => <li key={chip}>{chip}</li>)}</ul>
        {summary.warnings.map((warning) => <small key={warning}>{warning}</small>)}
      </div> : null}
      <div className={styles.actions}><Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button><Button type="button" busy={working && Boolean(summary)} disabled={!summary || working || disabled} onClick={() => void submitImport()}>Criar a partir do arquivo</Button></div>
    </div>}
  </div>;
}

export function CreateCampaignDialog({ open, onClose, ...rest }: CreateCampaignDialogProps) {
  return <AppModal open={open} title="Nova campanha" onClose={onClose}>{open ? <CreateBody {...rest} onClose={onClose} /> : null}</AppModal>;
}

/* ───────────── Editar nome e descrição ───────────── */

export interface EditCampaignDialogProps {
  readonly open: boolean;
  readonly disabled: boolean;
  readonly campaign?: { readonly name: string; readonly description?: string };
  readonly onClose: () => void;
  readonly onSave: (name: string, description: string) => void;
}

function EditBody({ campaign, disabled, onClose, onSave }: Omit<EditCampaignDialogProps, "open">) {
  const [name, setName] = useState(campaign?.name ?? "");
  const [description, setDescription] = useState(campaign?.description ?? "");
  const [error, setError] = useState("");
  const descriptionId = useId();
  const changed = name.trim() !== (campaign?.name ?? "") || description !== (campaign?.description ?? "");
  return <form className={styles.dialog} onSubmit={(event) => { event.preventDefault(); if (!name.trim()) { setError("Informe um nome para a campanha."); return; } onSave(name.trim(), description); }}>
    <Heading icon={<PencilSimple size={18} />}>Mude como a mesa aparece para você e para os jogadores.</Heading>
    <Input label="Nome da campanha" required autoFocus value={name} error={error || undefined} disabled={disabled} onChange={(event) => { setName(event.currentTarget.value); if (error) setError(""); }} />
    <div className={styles.field}>
      <label htmlFor={descriptionId}>Descrição (opcional)</label>
      <textarea id={descriptionId} value={description} rows={4} disabled={disabled} placeholder="Do que trata esta mesa? Um resumo curto ajuda os jogadores." onChange={(event) => setDescription(event.currentTarget.value)} />
    </div>
    <div className={styles.actions}><Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={disabled || !changed}>Salvar campanha</Button></div>
  </form>;
}

export function EditCampaignDialog({ open, onClose, ...rest }: EditCampaignDialogProps) {
  return <AppModal open={open} title="Editar campanha" onClose={onClose}>{open ? <EditBody {...rest} onClose={onClose} /> : null}</AppModal>;
}

/* ───────────── Excluir (com backup à mão e marcação obrigatória) ───────────── */

export type DeleteScope = "campaign-only" | "campaign-and-content";

export interface DeleteCampaignDialogProps {
  readonly open: boolean;
  readonly campaignId?: string;
  readonly campaignName?: string;
  readonly backup?: CampaignBackupPort;
  readonly onClose: () => void;
  readonly onConfirm: (scope: DeleteScope) => void;
}

const SCOPES: ReadonlyArray<{ readonly value: DeleteScope; readonly title: string; readonly detail: string }> = [
  { value: "campaign-and-content", title: "Campanha e todo o conteúdo", detail: "Diário, mapas, elenco, itens e sessões saem junto." },
  { value: "campaign-only", title: "Só a campanha", detail: "Guarda o que foi criado fora dela, como as fichas." },
];

function DeleteBody({ campaignId, campaignName, backup, onClose, onConfirm }: Omit<DeleteCampaignDialogProps, "open">) {
  const [scope, setScope] = useState<DeleteScope>("campaign-and-content");
  const [confirmed, setConfirmed] = useState(false);
  const [exportState, setExportState] = useState<"idle" | "working" | "done">("idle");
  const [exportError, setExportError] = useState("");
  const consentId = useId();
  const exportNow = async () => {
    if (!backup || !campaignId) return;
    setExportState("working"); setExportError("");
    const result = await backup.exportCampaign(campaignId);
    if (result.ok) setExportState("done"); else { setExportState("idle"); setExportError(result.message); }
  };
  return <div className={styles.dialog}>
    <Heading icon={<Warning size={18} weight="fill" />}><strong>{campaignName ?? "A campanha"}</strong> será removida deste aparelho. Não dá para desfazer.</Heading>

    {backup ? <section className={styles.backupCard} aria-label="Backup da campanha">
      <div><strong>Guarde uma cópia antes</strong><span>Baixa um arquivo JSON com tudo: diário, mapas, elenco, itens, fichas e sessões. Dá para importar depois, ao criar uma campanha.</span></div>
      <Button type="button" variant="secondary" busy={exportState === "working"} disabled={exportState === "working"} onClick={() => void exportNow()}><DownloadSimple size={16} aria-hidden="true" /> {exportState === "done" ? "Baixar de novo" : "Baixar backup"}</Button>
      {exportState === "done" ? <small className={styles.done}>Backup baixado.</small> : null}
      {exportError ? <small className={styles.problem} role="alert">{exportError}</small> : null}
    </section> : null}

    <fieldset className={styles.scopes}>
      <legend>O que excluir</legend>
      {SCOPES.map((option) => <label key={option.value} className={styles.scope} data-checked={scope === option.value || undefined}>
        <input type="radio" name="delete-scope" value={option.value} checked={scope === option.value} onChange={() => setScope(option.value)} />
        <span><strong>{option.title}</strong><small>{option.detail}</small></span>
      </label>)}
    </fieldset>

    <label className={styles.consent} data-checked={confirmed || undefined} htmlFor={consentId}>
      <input id={consentId} type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.currentTarget.checked)} />
      <span>Já guardei o backup, ou aceito excluir sem ele. Sei que não dá para desfazer.</span>
    </label>

    <div className={styles.actions}>
      <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
      <Button type="button" variant="danger" disabled={!confirmed} onClick={() => onConfirm(scope)}><Trash size={16} aria-hidden="true" /> Excluir campanha</Button>
    </div>
  </div>;
}

export function DeleteCampaignDialog({ open, onClose, ...rest }: DeleteCampaignDialogProps) {
  return <AppModal open={open} title="Excluir campanha" onClose={onClose}>{open ? <DeleteBody {...rest} onClose={onClose} /> : null}</AppModal>;
}
