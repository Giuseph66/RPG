import { useState } from "react";
import { Button } from "@components/ui";
import { drawXanatharEncounter, encounterCoverage, XANATHAR_ENCOUNTER_TABLES, XANATHAR_EXTRACTED_ENCOUNTER_TABLES } from "@data/compendium/xanathar-encounters";
import styles from "./compendium.module.css";

const tables = [...XANATHAR_ENCOUNTER_TABLES, ...XANATHAR_EXTRACTED_ENCOUNTER_TABLES];

export function XanatharEncounters() {
  const [id, setId] = useState(XANATHAR_ENCOUNTER_TABLES[0]!.id);
  const [roll, setRoll] = useState<number>();
  const table = tables.find((candidate) => candidate.id === id)!;
  const coverage = encounterCoverage(table);
  const complete = coverage.missing.length === 0 && coverage.overlapping.length === 0;
  return <section className={styles.spellDetails} aria-labelledby="xan-encounters-title">
    <h3 id="xan-encounters-title">Sortear encontro · d100</h3>
    <label htmlFor="xan-encounter-table">Ambiente e níveis</label>
    <select id="xan-encounter-table" value={id} onChange={(event) => { setId(event.target.value); setRoll(undefined); }}>
      {tables.map((option) => <option key={option.id} value={option.id}>{option.environment} · níveis {option.levels}</option>)}
    </select>
    {complete ? <Button type="button" onClick={() => setRoll(Math.floor(Math.random() * 100) + 1)}>Sortear encontro</Button> : <p>Sorteio indisponível: a tabela tem faixas ausentes ou sobrepostas na extração.</p>}
    {roll !== undefined ? <p aria-live="polite">d100: {roll} · {drawXanatharEncounter(table, roll) ?? "Faixa indisponível; consulte a fonte."}</p> : null}
    <p>Guia de Xanathar, p. {table.pages}. {table.preliminary ? "Texto extraído por OCR, com revisão pendente: confira na fonte antes de usar." : "Tabela revisada."}</p>
    {coverage.missing.length ? <p>Resultados ausentes: {coverage.missing.join(", ")}.</p> : null}
    {table.id === "extracted-0" ? <p>Entradas sem numeração na página 92 para consulta do mestre — 1 coruja, 2d4 falcões de sangue e 1d6 bandidos.</p> : null}
    {coverage.overlapping.length ? <p>Resultados sobrepostos: {coverage.overlapping.join(", ")}.</p> : null}
    <details><summary>Consultar entradas da tabela</summary><ul>{table.rows.map(([from, to, description], index) => <li key={`${from}-${to}-${index}`}>{from === to ? from : `${from}–${to}`} · {description}</li>)}</ul></details>
  </section>;
}
