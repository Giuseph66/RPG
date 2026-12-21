import { useState } from "react";

import { Button, InlineStatus } from "@components/ui";
import { Compass, DownloadSimple, PencilSimple, Plus, Trash } from "@phosphor-icons/react";

import { CreateCampaignDialog, DeleteCampaignDialog, EditCampaignDialog } from "./CampaignDialogs";
import type { CampaignIntent, CampaignPanelProps, JourneySectionId } from "./types";
import styles from "./campaign.module.css";

function send(onIntent: CampaignPanelProps["onIntent"], intent: CampaignIntent): void { onIntent?.(intent); }

const SECTION_LINKS: Readonly<Record<JourneySectionId, { readonly label: string; readonly action: string; readonly stat: keyof NonNullable<CampaignPanelProps["activityStats"]> }>> = {
  map: { label: "Mapas", action: "Abrir atlas →", stat: "maps" },
  journal: { label: "Diário", action: "Ler registros →", stat: "journalEntries" },
  sessions: { label: "Sessões", action: "Acompanhar mesa →", stat: "sessions" },
  npcs: { label: "Elenco", action: "Ver criaturas →", stat: "creatures" },
};

export function CampaignPanel({ campaigns, activeCampaignId, activeCampaignName, overviewStats, activityStats, onOpenSection, metrics, sectionLinks = ["map", "journal", "sessions"], canDelete = true, canEdit = canDelete, backup, eyebrow = "Jornada · visão geral", draftPending = false, status = "idle", error, onIntent, className }: CampaignPanelProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string>();
  const [exportNote, setExportNote] = useState<{ readonly tone: "done" | "error"; readonly text: string }>();
  const deleteTarget = campaigns.find((campaign) => campaign.id === deleteId);
  const activeCampaign = campaigns.find((campaign) => campaign.id === activeCampaignId);
  const disabled = !onIntent || status === "saving";
  const requestSelect = (campaignId: string) => send(onIntent, draftPending ? { kind: "switch-campaign", campaignId } : { kind: "select-campaign", campaignId });
  const exportActive = async () => {
    if (!backup || !activeCampaign) return;
    setExportNote(undefined);
    const result = await backup.exportCampaign(activeCampaign.id);
    setExportNote(result.ok ? { tone: "done", text: "Backup baixado. Para usar de novo, importe ao criar uma campanha." } : { tone: "error", text: result.message });
  };

  return (
    <section className={[styles.panel, className ?? ""].filter(Boolean).join(" ")} aria-labelledby="campaign-panel-title">
      <div className={styles.heading}>
        <div className={styles.titleBlock}><span className={styles.titleIcon} aria-hidden="true"><Compass size={22} weight="duotone" /></span><div><p className={styles.eyebrow}>{eyebrow}</p><h1 id="campaign-panel-title">{activeCampaignName || activeCampaign?.name || "Sua campanha começa aqui"}</h1><p className={styles.campaignDescription}>{activeCampaign?.description || (activeCampaignId ? "Acompanhe o que está acontecendo nesta campanha." : "Escolha uma campanha ou crie a próxima história da mesa.")}</p></div></div>
        <div className={styles.campaignControls}>
          {campaigns.length > 0 ? <label className={styles.campaignSelector}><span>Campanha ativa</span><select aria-label="Campanha ativa" value={activeCampaignId ?? ""} onChange={(event) => requestSelect(event.currentTarget.value)}><option value="" disabled>Escolha uma campanha</option>{campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}</select></label> : null}
          <Button onClick={() => setCreateOpen(true)} disabled={!onIntent}><Plus size={18} aria-hidden="true" /> Nova campanha</Button>
        </div>
      </div>
      {status === "loading" ? <InlineStatus tone="info">Carregando campanhas locais…</InlineStatus> : null}
      {status === "error" ? <InlineStatus tone="error" assertive>{error ?? "Não foi possível carregar as campanhas."}</InlineStatus> : null}
      {draftPending ? <InlineStatus tone="warning">Há alterações pendentes. Trocar de campanha pedirá confirmação ao coordenador.</InlineStatus> : null}
      {activeCampaignId ? <>
        <div className={styles.overviewMetrics} aria-label="Resumo da campanha">
          {(metrics ?? [
            { label: "Objetivos", value: overviewStats?.objectives ?? 0 },
            { label: "Missões em andamento", value: overviewStats?.activeQuests ?? 0 },
            { label: "NPCs", value: overviewStats?.npcs ?? 0 },
            { label: "Ameaças", value: overviewStats?.enemies ?? 0 },
          ]).map((metric) => <div key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong></div>)}
        </div>
        <div className={styles.activityLinks} aria-label="Conteúdo da campanha">{sectionLinks.map((id) => { const link = SECTION_LINKS[id]; return <button key={id} type="button" onClick={() => onOpenSection?.(id)}><span>{link.label}</span><strong>{activityStats?.[link.stat] ?? "—"}</strong><small>{link.action}</small></button>; })}</div>
        <div className={styles.campaignFooter}><span>Campanha selecionada · {campaigns.length} {campaigns.length === 1 ? "campanha na mesa" : "campanhas na mesa"}</span>{activeCampaign ? <span className={styles.campaignFooterActions}>
          {backup && canEdit ? <Button size="sm" variant="ghost" onClick={() => void exportActive()}><DownloadSimple size={16} aria-hidden="true" /> Exportar</Button> : null}
          {canEdit ? <Button size="sm" variant="ghost" onClick={() => setEditOpen(true)} disabled={!onIntent}><PencilSimple size={16} aria-hidden="true" /> Editar campanha</Button> : null}
          {canDelete ? <Button size="sm" variant="ghost" onClick={() => setDeleteId(activeCampaign.id)}><Trash size={16} aria-hidden="true" /> Excluir campanha</Button> : null}
        </span> : null}</div>
        {exportNote ? <InlineStatus tone={exportNote.tone === "done" ? "info" : "error"} assertive={exportNote.tone === "error"}>{exportNote.text}</InlineStatus> : null}
      </> : <div className={styles.emptyCampaign}><Compass size={28} weight="duotone" aria-hidden="true" /><p><strong>Nenhuma campanha selecionada</strong><span>Crie uma campanha para reunir mapas, pessoas, sessões e memórias.</span></p></div>}
      <CreateCampaignDialog open={createOpen} disabled={disabled} backup={backup} onClose={() => setCreateOpen(false)}
        onCreate={(name, description) => { send(onIntent, { kind: "create-campaign", name, description }); setCreateOpen(false); }}
        onImported={(campaignId) => { setCreateOpen(false); send(onIntent, { kind: "select-campaign", campaignId }); }} />
      <EditCampaignDialog open={editOpen} disabled={disabled} campaign={activeCampaign} onClose={() => setEditOpen(false)}
        onSave={(name, description) => { if (activeCampaign) send(onIntent, { kind: "update-campaign", campaignId: activeCampaign.id, name, description }); setEditOpen(false); }} />
      <DeleteCampaignDialog open={deleteTarget !== undefined} campaignId={deleteTarget?.id} campaignName={deleteTarget?.name} backup={backup} onClose={() => setDeleteId(undefined)}
        onConfirm={(scope) => { if (deleteId) send(onIntent, { kind: "delete-campaign", campaignId: deleteId, scope, backupConfirmed: true }); setDeleteId(undefined); }} />
    </section>
  );
}
