import { useRef, useState, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, FileArrowUp, Minus, UploadSimple, Warning } from "@phosphor-icons/react";

import { AppModal, Button, SkeletonLines } from "@components/ui";
import type { Character } from "@domain/contracts/character";

import { artworkForClass } from "../../../assets/art/fantasy";
import type { CharacterImportPort, CharacterImportSummary } from "./types";
import styles from "./import-character.module.css";

const INCLUDED = ["Raça", "Classe", "Antecedente", "Atributos", "Escolhas", "Complementos", "História"];
const LEFT_OUT = ["Inventário", "PV", "Recursos", "Retrato"];

function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Não foi possível ler o arquivo."));
    reader.readAsText(file);
  });
}

/** "Importar ficha": lê o JSON exportado de uma ficha, mostra quem é e preenche a criação para conferir. */
export function ImportCharacterButton({ importer, onLoad }: { readonly importer: CharacterImportPort; readonly onLoad: (character: Character) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState<CharacterImportSummary>();
  const [fileName, setFileName] = useState("");
  const [problem, setProblem] = useState("");
  const [working, setWorking] = useState(false);

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setOpen(true); setWorking(true); setProblem(""); setSummary(undefined); setFileName(file.name);
    try {
      const result = await importer.inspect(await readFileText(file));
      if (result.ok) setSummary(result.value); else setProblem(result.message);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Não foi possível ler o arquivo.");
    } finally { setWorking(false); }
  };
  const confirm = async () => {
    setWorking(true); setProblem("");
    const result = await importer.importInspected();
    setWorking(false);
    if (!result.ok) { setProblem(result.message); return; }
    onLoad(result.value.character);
    setOpen(false);
  };
  const art = summary ? artworkForClass(summary.classId) : undefined;

  return <>
    <input ref={input} className={styles.file} type="file" accept=".json,application/json" aria-label="Arquivo da ficha" onChange={(event) => void pick(event)} />
    <Button variant="secondary" onClick={() => input.current?.click()}><UploadSimple size={16} aria-hidden="true" /> Importar ficha</Button>
    {/* No body: dentro do cabeçalho da criação o modal ficaria por baixo da barra de etapas fixa. */}
    {typeof document === "undefined" ? null : createPortal(<AppModal open={open} title="Importar ficha" closeClassName={styles.close} onClose={() => { if (!working) setOpen(false); }}>
      <div className={styles.body}>
        {working && !summary ? <SkeletonLines label="Lendo a ficha" count={4} /> : null}
        {problem ? <p className={styles.problem} role="alert"><Warning size={18} weight="fill" aria-hidden="true" /> <span>{problem}</span></p> : null}

        {summary ? <>
          <div className={styles.hero}>
            {art ? <img src={art.src} alt="" /> : null}
            <div className={styles.heroCopy}>
              <h3>{summary.name}</h3>
              {summary.detail ? <p>{summary.detail}</p> : null}
            </div>
          </div>

          <section className={styles.group} aria-label="Vem para conferir">
            <h4>Vem para conferir</h4>
            <ul className={styles.chips}>{INCLUDED.map((label) => <li key={label}><Check size={12} weight="bold" aria-hidden="true" />{label}</li>)}</ul>
          </section>
          <section className={styles.group} aria-label="Fica de fora">
            <h4>Fica de fora</h4>
            <ul className={[styles.chips, styles.chipsOut].join(" ")}>{LEFT_OUT.map((label) => <li key={label}><Minus size={12} weight="bold" aria-hidden="true" />{label}</li>)}</ul>
          </section>

          {summary.level && summary.level > 1 ? <p className={styles.note}>Ficha de nível {summary.level}: a criação monta o 1º nível; os outros você refaz em “Subir de nível”.</p> : null}
          <p className={styles.hint}>Nada é criado até você confirmar na Revisão. A ficha original não muda.</p>
        </> : null}

        <button type="button" className={styles.fileRow} disabled={working} onClick={() => input.current?.click()}>
          <FileArrowUp size={20} weight="duotone" aria-hidden="true" />
          <span>{fileName || "Escolher arquivo"}</span>
          <strong>Trocar</strong>
        </button>

        <div className={styles.actions}>
          {summary ? <Button busy={working} disabled={working} onClick={() => void confirm()}>Conferir na criação <ArrowRight size={16} weight="bold" aria-hidden="true" /></Button> : null}
          <Button variant="ghost" disabled={working} onClick={() => setOpen(false)}>Cancelar</Button>
        </div>
      </div>
    </AppModal>, document.body)}
  </>;
}
