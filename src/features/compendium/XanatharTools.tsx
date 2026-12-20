import { useState } from "react";
import { Button } from "@components/ui";
import { mundaneCraft, pitFightingReward, rollOpposition, training } from "./xanathar-tools";
import styles from "./compendium.module.css";

const supported = new Set(["xan-crafting-items", "xan-training", "xan-pit-fighting", "xan-gambling"]);
export function XanatharTools({ id }: { readonly id: string }) {
  const [price, setPrice] = useState("50");
  const [workers, setWorkers] = useState("1");
  const [modifier, setModifier] = useState("0");
  const [successes, setSuccesses] = useState("0");
  const [dcs, setDcs] = useState<readonly number[]>();
  if (!supported.has(id)) return null;
  const craft = price && workers ? mundaneCraft(Number(price), Number(workers)) : undefined;
  const course = modifier !== "" ? training(Number(modifier)) : undefined;
  return <section className={styles.spellDetails} aria-label="Ferramenta de tempo de inatividade">
    <h3>Calcular na mesa</h3>
    {id === "xan-crafting-items" ? <>
      <label htmlFor="xan-price">Preço do item não mágico (po)</label><input id="xan-price" type="number" min="0.01" value={price} onChange={(event) => setPrice(event.target.value)} />
      <label htmlFor="xan-workers">Número de trabalhadores</label><input id="xan-workers" type="number" min="1" step="1" value={workers} onChange={(event) => setWorkers(event.target.value)} />
      <p aria-live="polite">{craft ? `Materiais: ${craft.materials} po · tempo: ${craft.weeks} semana(s) de trabalho.` : "Informe um preço positivo e um número inteiro de trabalhadores."}</p>
      <p>Itens até 50 po podem ser feitos em uma semana; o Mestre decide quantos personagens podem colaborar.</p>
    </> : null}
    {id === "xan-training" ? <>
      <label htmlFor="xan-int">Modificador de Inteligência</label><input id="xan-int" type="number" min="-5" max="10" step="1" value={modifier} onChange={(event) => setModifier(event.target.value)} />
      <p aria-live="polite">{course ? `${course.weeks} semana(s) de trabalho · ${course.cost} po.` : "Informe um modificador inteiro entre -5 e 10."}</p>
    </> : null}
    {id === "xan-pit-fighting" || id === "xan-gambling" ? <>
      <Button type="button" onClick={() => setDcs(rollOpposition())}>Rolar CDs dos três testes</Button>
      {dcs ? <p aria-live="polite">CDs: {dcs.join(" · ")}</p> : null}
      {id === "xan-pit-fighting" ? <><label htmlFor="xan-success">Testes bem-sucedidos</label><select id="xan-success" value={successes} onChange={(event) => setSuccesses(event.target.value)}>{[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</select><p>Prêmio: {pitFightingReward(Number(successes))} po.</p></> : null}
    </> : null}
  </section>;
}
