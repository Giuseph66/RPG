import { useState } from "react";
import { Button } from "@components/ui";
import { drawXanatharName, XANATHAR_NAME_GROUPS } from "@data/compendium";
import styles from "./compendium.module.css";

export function XanatharNameGenerator() {
  const [group, setGroup] = useState(XANATHAR_NAME_GROUPS[0] ?? "");
  const [result, setResult] = useState<{ readonly roll: number; readonly name?: string }>();
  const generate = () => {
    const roll = Math.floor(Math.random() * 100) + 1;
    setResult({ roll, name: drawXanatharName(group, roll) });
  };

  return <section className={styles.spellDetails} aria-labelledby="xanathar-name-generator-title">
    <h3 id="xanathar-name-generator-title">Gerador de nomes · d100</h3>
    <label htmlFor="xanathar-name-group">Tabela</label>
    <select id="xanathar-name-group" value={group} onChange={(event) => { setGroup(event.target.value); setResult(undefined); }}>
      {XANATHAR_NAME_GROUPS.map((name) => <option key={name} value={name}>{name}</option>)}
    </select>
    <Button type="button" onClick={generate}>Sortear nome</Button>
    {result ? <p aria-live="polite">d100: {result.roll} · {result.name ?? "faixa ausente na extração; confira a fonte impressa"}</p> : null}
    <p>Extração assistida por OCR; confira a grafia na tabela impressa antes de publicar.</p>
  </section>;
}
