import { useMemo, useState } from "react";
import { Check, DownloadSimple, FileCode, FilePdf } from "@phosphor-icons/react";

import { AppModal, Button, InlineStatus } from "@components/ui";

import type { CharacterPdfData } from "./export-character-pdf";
import { ALL_GROUPS, EXPORT_GROUPS, previewBlocks, type ExportGroup } from "./export-groups";
import styles from "./export-sheet.module.css";

const STORE_KEY = "rpg.sheet-export-groups";
type Format = "pdf" | "json";

function readGroups(): Set<ExportGroup> {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? "null") as unknown;
    if (Array.isArray(saved)) return new Set(saved.filter((id): id is ExportGroup => ALL_GROUPS.has(id as ExportGroup)));
  } catch { /* sem preferência guardada */ }
  return new Set(ALL_GROUPS);
}

export interface ExportSheetModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** Os mesmos dados que vão para o PDF; montados só quando o modal abre. */
  readonly buildData: () => CharacterPdfData;
  readonly onExportPdf: (groups: ReadonlySet<ExportGroup>) => Promise<boolean>;
  /** Ficha completa em JSON, para importar ao criar um personagem. Sem isto, só PDF. */
  readonly onExportJson?: () => Promise<string | undefined>;
}

/** Exportar ficha: escolha do formato e, no PDF, uma prévia em que cada parte liga e desliga com um toque. */
export function ExportSheetModal({ open, onClose, ...rest }: ExportSheetModalProps) {
  return <AppModal open={open} title="Exportar ficha" onClose={onClose} className={styles.modal}>{open ? <ExportBody {...rest} onClose={onClose} /> : null}</AppModal>;
}

function ExportBody({ buildData, onExportPdf, onExportJson, onClose }: Omit<ExportSheetModalProps, "open">) {
  const data = useMemo(buildData, [buildData]);
  const blocks = useMemo(() => previewBlocks(data), [data]);
  const [format, setFormat] = useState<Format>("pdf");
  const [groups, setGroups] = useState<Set<ExportGroup>>(readGroups);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const remember = (next: Set<ExportGroup>) => { setGroups(next); try { window.localStorage.setItem(STORE_KEY, JSON.stringify([...next])); } catch { /* fica só nesta vez */ } };
  const toggle = (id: ExportGroup) => { const next = new Set(groups); if (next.has(id)) next.delete(id); else next.add(id); remember(next); };
  const identity = blocks.find((block) => block.id === "identity");
  const subtitle = identity && groups.has("identity") ? identity.rows.filter(([label]) => label === "Classe" || label === "Raça").map(([, value]) => value).join(" · ") : "";

  const run = async () => {
    setWorking(true); setProblem("");
    try {
      if (format === "json") {
        const failure = await onExportJson?.();
        if (failure) { setProblem(failure); return; }
      } else if (!(await onExportPdf(groups))) { setProblem("Não foi possível gerar o PDF. Tente novamente."); return; }
      onClose();
    } finally { setWorking(false); }
  };

  return <div className={styles.body}>
    <div className={styles.formats} role="radiogroup" aria-label="Formato">
      <label className={styles.format} data-on={format === "pdf" || undefined}>
        <input type="radio" name="sheet-export-format" checked={format === "pdf"} onChange={() => setFormat("pdf")} />
        <FilePdf size={26} weight="duotone" aria-hidden="true" />
        <span><strong>PDF</strong><small>Para imprimir ou mandar. Você escolhe o que vai.</small></span>
      </label>
      <label className={styles.format} data-on={format === "json" || undefined} aria-disabled={!onExportJson || undefined}>
        <input type="radio" name="sheet-export-format" checked={format === "json"} disabled={!onExportJson} onChange={() => setFormat("json")} />
        <FileCode size={26} weight="duotone" aria-hidden="true" />
        <span><strong>Arquivo JSON</strong><small>A ficha inteira, para importar ao criar um personagem.</small></span>
      </label>
    </div>

    {format === "pdf" ? <>
      <div className={styles.toolbar}>
        <span>Toque numa parte para tirar ou pôr no PDF · <strong>{groups.size} de {EXPORT_GROUPS.length}</strong></span>
        <span className={styles.toolbarActions}>
          <button type="button" onClick={() => remember(new Set(ALL_GROUPS))}>Tudo</button>
          <button type="button" onClick={() => remember(new Set())}>Nada</button>
        </span>
      </div>
      <div className={styles.paper} aria-label="Prévia da ficha">
        <header className={styles.paperHead}>
          {data.portraitUrl && groups.has("portrait") ? <img src={data.portraitUrl} alt="" /> : null}
          <div><h3>{data.name}</h3>{subtitle ? <p>{subtitle}</p> : null}</div>
        </header>
        <div className={styles.blocks}>
          {blocks.map((block) => {
            const on = groups.has(block.id);
            return <label key={block.id} className={styles.block} data-on={on || undefined} data-wide={block.id === "abilities" || block.id === "story" || undefined}>
              <input type="checkbox" checked={on} onChange={() => toggle(block.id)} />
              <span className={styles.blockHead}><strong>{block.label}</strong><span className={styles.tick} aria-hidden="true">{on ? <Check size={12} weight="bold" /> : null}</span></span>
              {!on ? <span className={styles.off}>Não vai no PDF</span>
                : block.empty ? <span className={styles.off}>Nada preenchido ainda</span>
                : <span className={styles.content}>
                  {block.abilities ? <span className={styles.abilities}>{block.abilities.map((entry) => <span key={entry.short}><small>{entry.short}</small><b>{entry.score}</b><small>{entry.mod}</small></span>)}</span> : null}
                  {block.id === "portrait" ? <span>Retrato na primeira página.</span> : null}
                  {block.rows.map(([label, value], index) => <span key={`${label}-${index}`} className={styles.row}>{label ? <em>{label}</em> : null}<span>{value}</span></span>)}
                </span>}
            </label>;
          })}
        </div>
      </div>
    </> : <div className={styles.json}>
      <FileCode size={34} weight="duotone" aria-hidden="true" />
      <div>
        <strong>Vai tudo, sem escolher partes</strong>
        <p>Atributos, perícias, inventário, moedas, magias e espaços, recursos de classe, condições, história, anotações e o retrato. Para usar, abra Criar personagem e toque em <b>Importar ficha</b>: nasce um personagem novo, e esta ficha não muda.</p>
      </div>
    </div>}

    {problem ? <InlineStatus tone="error" assertive>{problem}</InlineStatus> : null}
    <div className={styles.actions}>
      <Button variant="ghost" disabled={working} onClick={onClose}>Cancelar</Button>
      <Button busy={working} disabled={working || (format === "pdf" && groups.size === 0)} onClick={() => void run()}><DownloadSimple size={16} aria-hidden="true" /> {format === "pdf" ? "Baixar PDF" : "Baixar JSON"}</Button>
    </div>
  </div>;
}
