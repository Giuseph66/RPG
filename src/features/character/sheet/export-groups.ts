import type { CharacterPdfData } from "./export-character-pdf";
import { SKILL_LABELS } from "./mapping";

/** Partes da ficha que a pessoa liga ou desliga ao exportar em PDF. */
export type ExportGroup = "identity" | "abilities" | "combat" | "spells" | "equipment" | "proficiencies" | "features" | "story" | "portrait";

export const EXPORT_GROUPS: readonly { readonly id: ExportGroup; readonly label: string }[] = [
  { id: "identity", label: "Identidade" },
  { id: "abilities", label: "Atributos e perícias" },
  { id: "combat", label: "Combate" },
  { id: "spells", label: "Magias" },
  { id: "equipment", label: "Equipamento e moedas" },
  { id: "proficiencies", label: "Proficiências e idiomas" },
  { id: "features", label: "Características" },
  { id: "story", label: "Personalidade e história" },
  { id: "portrait", label: "Retrato" },
];

export const ALL_GROUPS: ReadonlySet<ExportGroup> = new Set(EXPORT_GROUPS.map((group) => group.id));

/** Nomes dos campos de perícia no formulário (o PDF usa rótulos próprios para três delas). */
const SKILL_FIELDS = new Set([...Object.values(SKILL_LABELS), "Acrobatics", "Lidar-com-Animais", "Blefar"]);
const ABILITY_FIELDS = /^(STR|DEX|CON|INT|WIS|CHA)(mod)?$/;

/** A que parte da ficha pertence cada campo do formulário. Campo desconhecido vai sempre. */
export function groupOfField(name: string): ExportGroup | undefined {
  if (["Classe e Nível", "Antecedente", "Nome do Jogador", "Raça", "Tendência", "Pontos de Experiência"].includes(name)) return "identity";
  if (ABILITY_FIELDS.test(name) || /^(Res-|RB-)/.test(name) || ["ProfBonus", "Passive", "Inspiration"].includes(name) || SKILL_FIELDS.has(name)) return "abilities";
  if (["AC", "Iniciativa", "Deslocamento", "PV", "PV TOTAL", "PV Temporários", "Dados de Vida", "Dados de Vida0", "Ataques e Magias"].includes(name)) return "combat";
  if (/^(Arma|Bônus|Dano \/ Tipo) \d$/.test(name) || /^Check Box [1-6]$/.test(name)) return "combat";
  if (["Classe de Conjurador", "SpellcastingAbility", "SpellSaveDC", "SpellAtkBonus"].includes(name)) return "spells";
  if (["Equipamento", "PC", "PP", "PE", "PO", "PL"].includes(name)) return "equipment";
  if (name === "Idiomas e outras Proficiências") return "proficiencies";
  if (name === "Caracteristicas e Habilidades" || name === "Outras Características e Habilidades") return "features";
  if (["Traços de Personalidade", "Ideais", "Ligações", "Defeitos", "História do Personagem"].includes(name)) return "story";
  return undefined;
}

/** Só o que a pessoa marcou vai para o PDF; o nome do personagem vai sempre. */
export function filterPdfData(data: CharacterPdfData, groups: ReadonlySet<ExportGroup>): CharacterPdfData {
  const fields = Object.fromEntries(Object.entries(data.fields).filter(([name]) => { const group = groupOfField(name); return !group || groups.has(group); }));
  const spells = groups.has("spells");
  return {
    name: data.name,
    fields,
    ...(spells && data.spells ? { spells: data.spells } : {}),
    ...(spells && data.slots ? { slots: data.slots } : {}),
    ...(spells && data.supplements ? { supplements: data.supplements } : {}),
    ...(groups.has("portrait") && data.portraitUrl ? { portraitUrl: data.portraitUrl } : {}),
  };
}

const text = (value: unknown): string => (value === undefined || value === null || value === false ? "" : String(value));
const lines = (value: unknown, max = 4): string[] => text(value).split("\n").map((line) => line.trim()).filter(Boolean).slice(0, max);
const ABILITIES: readonly (readonly [string, string])[] = [["STR", "FOR"], ["DEX", "DES"], ["CON", "CON"], ["INT", "INT"], ["WIS", "SAB"], ["CHA", "CAR"]];

export interface PreviewBlock {
  readonly id: ExportGroup;
  readonly label: string;
  /** Pares rótulo · valor (ou só texto) mostrados no cartão da prévia. */
  readonly rows: readonly (readonly [string, string])[];
  /** Grade dos seis atributos, só em "Atributos e perícias". */
  readonly abilities?: readonly { readonly short: string; readonly score: string; readonly mod: string }[];
  readonly empty: boolean;
}

/** O que cada parte mostra na prévia: os mesmos valores que vão para o PDF. */
export function previewBlocks(data: CharacterPdfData): readonly PreviewBlock[] {
  const f = data.fields;
  const rowsOf = (pairs: readonly (readonly [string, unknown])[]) => pairs.map(([label, value]) => [label, text(value)] as const).filter(([, value]) => value);
  const proficientSkills = Object.keys(f).filter((name) => name.startsWith("RB-") && f[name] === true && SKILL_FIELDS.has(name.slice(3))).map((name) => name.slice(3));
  const blocks: Record<ExportGroup, Omit<PreviewBlock, "id" | "label" | "empty">> = {
    identity: { rows: rowsOf([["Classe", f["Classe e Nível"]], ["Raça", f["Raça"]], ["Antecedente", f["Antecedente"]], ["Tendência", f["Tendência"]], ["Jogador", f["Nome do Jogador"]], ["XP", f["Pontos de Experiência"]]]) },
    abilities: {
      abilities: ABILITIES.map(([key, short]) => ({ short, score: text(f[key]) || "—", mod: text(f[`${key}mod`]) })),
      rows: rowsOf([["Proficiência", f.ProfBonus], ["Percepção passiva", f.Passive], ["Perícias", proficientSkills.join(", ")]]),
    },
    combat: { rows: rowsOf([["CA", f.AC], ["PV", f.PV === undefined ? undefined : `${text(f["PV TOTAL"])}/${text(f.PV)}`], ["Iniciativa", f.Iniciativa], ["Deslocamento", f.Deslocamento], ["Ataques", [1, 2, 3].map((n) => text(f[`Arma ${n}`])).filter(Boolean).join(", ")]]) },
    spells: { rows: rowsOf([["Conjuração", [f["Classe de Conjurador"], f.SpellSaveDC ? `CD ${text(f.SpellSaveDC)}` : ""].map(text).filter(Boolean).join(" · ")], ["Magias", (data.spells ?? []).slice(0, 8).map((spell) => spell.name).join(", ") + ((data.spells?.length ?? 0) > 8 ? ` e mais ${(data.spells?.length ?? 0) - 8}` : "")]]) },
    equipment: { rows: [...lines(f.Equipamento, 5).map((line) => ["", line] as const), ...rowsOf([["Moedas", ["PL", "PO", "PE", "PP", "PC"].map((coin) => (Number(f[coin]) ? `${coin} ${text(f[coin])}` : "")).filter(Boolean).join(" · ")]])] },
    proficiencies: { rows: lines(f["Idiomas e outras Proficiências"], 5).map((line) => ["", line] as const) },
    features: { rows: [...lines(f["Caracteristicas e Habilidades"], 4), ...lines(f["Outras Características e Habilidades"], 2)].map((line) => ["", line] as const) },
    story: { rows: rowsOf([["Traços", lines(f["Traços de Personalidade"], 1)[0]], ["Ideais", lines(f.Ideais, 1)[0]], ["Ligações", lines(f["Ligações"], 1)[0]], ["Defeitos", lines(f.Defeitos, 1)[0]], ["História", text(f["História do Personagem"]).slice(0, 140)]]) },
    portrait: { rows: data.portraitUrl ? [] : [["", "Sem retrato nesta ficha."]] },
  };
  return EXPORT_GROUPS.map(({ id, label }) => ({ id, label, ...blocks[id], empty: id === "portrait" ? !data.portraitUrl : blocks[id].rows.length === 0 && !blocks[id].abilities }));
}
