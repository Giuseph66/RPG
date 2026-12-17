// Página TEMPORÁRIA de demonstração (não faz parte do app). Apagar depois.
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@styles/index.css";
import { CREATURE_SCHEMA_VERSION, type CreatureRecord } from "@domain/campaign/creatures";
import { ok } from "@domain/contracts/errors";
import { asAccountId, asEntityId, asIsoTimestamp, asRulesetId, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { asCentimeters } from "@domain/contracts/primitives";
import type { CreatureStatBlock } from "@domain/creatures";
import { CreatureBoard } from "@features/journey/creatures";

const at = asIsoTimestamp("2026-09-28T12:00:00.000Z");
const players = [{ accountId: asAccountId("player-ana"), name: "Ana" }];
const block = {
  id: asEntityId("assassino"), name: "Assassino", creatureType: "humanoid", size: "medium", armorClass: 15, alignment: "neutro e mau",
  hitPoints: { average: 78, hitDice: "12d8 + 24" }, speeds: { walkCm: asCentimeters(900) }, proficiencyBonus: 3, experiencePoints: 3900,
  abilityScores: { str: 11, dex: 16, con: 14, int: 13, wis: 11, cha: 10 }, challengeRating: { numerator: 8, denominator: 1 },
  savingThrows: { dex: 6, int: 4 }, skills: { acrobatics: 6, deception: 3, perception: 3, stealth: 9 }, passivePerception: 13,
  languages: ["Comum", "Gíria de ladrão"],
  sourceRefs: [{ sourceId: asRulesetId("manual-campaign"), chapter: "Exemplo" }],
  traits: [{ id: "assassinar", name: "Assassinar", description: "Durante seu primeiro turno, tem vantagem em ataques contra criaturas que ainda não agiram." }],
} as unknown as CreatureStatBlock;
const creature = {
  id: asUuid("00000000-0000-4000-8000-00000000c002"), campaignId: asUuid("00000000-0000-4000-8000-00000000ca01"),
  schemaVersion: CREATURE_SCHEMA_VERSION, revision: asRevision(1), kind: "enemy", name: "Assassino", appearance: "Capuz escuro, adagas na cintura",
  race: "Humano", description: "", hitPoints: "78", armorClass: "15", abilities: "", notes: "Trabalha para a guilda", reveals: [], statBlock: block, createdAt: at, updatedAt: at,
} as unknown as CreatureRecord;

const STEPS = [
  { selector: '[aria-label="Atributos e testes de resistência"] tbody tr:first-child', title: "Valor e modificador", text: "Número grande = valor do atributo. O pequeno embaixo = modificador, que vale para qualquer teste daquele atributo." },
  { selector: '[aria-label="Atributos e testes de resistência"] tbody tr:last-child', title: "Testes de resistência", text: "Bônus final de cada teste de resistência, já somado. Ex.: magia pede resistência de DES → role d20 +6." },
  { selector: '[aria-label="Perícias"] > p', title: "Dourado = proficiente", text: "Fundo dourado: a criatura é treinada (valor do livro, já com proficiência). Sem dourado: só o modificador do atributo." },
  { selector: '[aria-label="Perícias"] ul', title: "Todas as perícias", text: "As 18 perícias com o bônus pronto. A sigla pequena (DES, SAB…) mostra de qual atributo ela vem. Ex.: Furtividade +9." },
  { selector: "STATBLOCK_EYE", title: "Revelar aos jogadores", text: "Este olho revela o bloco ao jogador. Ele vê no formato do livro: sem a linha Resist. e sem a grade completa, que são só do mestre." },
];

function find(selector: string): Element | null {
  if (selector === "STATBLOCK_EYE") return document.querySelector('article[aria-label^="Bloco estatístico"]')?.closest("li")?.querySelector(":scope > button") ?? null;
  return document.querySelector(selector);
}

function Tutorial() {
  const [rects, setRects] = useState<(DOMRect | null)[]>([]);
  useEffect(() => {
    let frame = 0;
    const tick = () => { setRects(STEPS.map((step) => find(step.selector)?.getBoundingClientRect() ?? null)); frame = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(frame);
  }, []);
  return <>
    {rects.map((rect, index) => rect && rect.bottom > 70 && rect.top < window.innerHeight ? <div key={index} style={{ position: "fixed", left: rect.left - 6, top: rect.top - 4, width: rect.width + 12, height: rect.height + 8, border: "2px dashed #7fd1ff", borderRadius: 8, pointerEvents: "none", zIndex: 99999 }}>
      <span style={{ position: "absolute", left: -14, top: -14, display: "grid", placeItems: "center", width: 26, height: 26, borderRadius: "50%", background: "#7fd1ff", color: "#06202e", font: "700 14px system-ui", boxShadow: "0 2px 8px rgba(0,0,0,.6)" }}>{index + 1}</span>
    </div> : null)}
    <aside style={{ position: "fixed", left: 16, top: 16, bottom: 16, width: 300, overflow: "auto", padding: "14px 16px", zIndex: 99999, background: "rgba(6,22,32,.96)", border: "1px solid #7fd1ff", borderRadius: 12, color: "#e8f6ff", font: "14px/1.45 system-ui", boxShadow: "0 10px 30px rgba(0,0,0,.6)" }}>
      <strong style={{ display: "block", marginBottom: 4, fontSize: 16 }}>Visão do mestre: bônus da criatura</strong>
      <p style={{ margin: "0 0 12px", color: "#a9cfe3", fontSize: 12.5 }}>Jornada → Elenco → toque na carta da criatura → role até "Bloco de estatísticas". Role a ficha: os números acompanham.</p>
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 10 }}>
        {STEPS.map((step, index) => <li key={index} style={{ display: "grid", gridTemplateColumns: "26px 1fr", gap: 8 }}>
          <span style={{ display: "grid", placeItems: "center", width: 24, height: 24, borderRadius: "50%", background: "#7fd1ff", color: "#06202e", fontWeight: 700 }}>{index + 1}</span>
          <span><strong>{step.title}</strong><br />{step.text}</span>
        </li>)}
      </ol>
      <p style={{ margin: "14px 0 0", color: "#a9cfe3", fontSize: 12 }}>Exemplo fictício (Assassino). Janela só de demonstração, fora do app.</p>
    </aside>
  </>;
}

function Demo() {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      (document.querySelector("button[data-kind]") as HTMLButtonElement | null)?.click();
      window.setTimeout(() => document.querySelector('[aria-label="Atributos e testes de resistência"]')?.scrollIntoView({ block: "center" }), 400);
    }, 300);
    return () => window.clearTimeout(timer);
  }, []);
  return <><CreatureBoard creatures={[creature]} players={players} onSave={async (next) => ok(next)} /><Tutorial /></>;
}

createRoot(document.getElementById("root")!).render(<Demo />);
