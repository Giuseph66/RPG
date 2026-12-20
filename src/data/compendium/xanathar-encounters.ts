import extractedTables from "./xanathar-encounters-ocr.json";

/** Reviewed against Xanathar, pp. 92–93; gaps in other tables remain unavailable. */
export type EncounterRow = readonly [from: number, to: number, encounter: string];
export interface EncounterTable {
  readonly id: string;
  readonly environment: string;
  readonly levels: string;
  readonly pages: string;
  readonly rows: readonly EncounterRow[];
  readonly preliminary?: boolean;
}

export const XANATHAR_ENCOUNTER_TABLES: readonly EncounterTable[] = [
  { id: "arctic-5-10", environment: "Ártico", levels: "5–10", pages: "92–93", rows: [
    [1,5,"2 tigres-dentes-de-sabre"], [6,7,"1d4 meio-ogros"], [8,10,"1d3 + 1 ursos marrons"], [11,15,"1d3 ursos polares"], [16,20,"2d4 furiosos"],
    [21,25,"Uma druida meio-orc ferida por um urso polar; se ajudada, oferece um frasco de antitoxina."], [26,30,"2d8 batedores"], [31,35,"2d4 mephits de gelo"], [36,40,"2d6 + 1 zumbis em um galeão preso no gelo; há 2d20 dias de ração a bordo."], [41,45,"1 mantícora"], [46,50,"2d6 + 3 orcs"], [51,53,"1d6 + 2 ogros"],
    [54,55,"2d4 grifos"], [56,57,"1d4 veteranos"], [58,60,"1 capitão dos bandidos, 1 druida, 1d3 furiosos e 2d10 + 5 bandidos"], [61,65,"1d4 horas de frio extremo"], [66,68,"1 remorhaz jovem"], [69,72,"1 orc Olho de Gruumsh, 1d6 orogs e 2d8 + 6 orcs"], [73,75,"1 ressurgido"], [76,80,"Um uivo ecoa pela terra durante 1d3 minutos."], [81,82,"1d3 mamutes"], [83,84,"1 dragão branco jovem"], [85,86,"2d4 lobos invernais"], [87,88,"1d6 + 2 yetis"], [89,90,"1d2 gigantes de gelo"], [91,92,"1d3 homens-urso"], [93,94,"1d4 trolls"], [95,96,"1 yeti abominável"], [97,98,"1 remorhaz"], [99,99,"1 roca"], [100,100,"2d4 remorhazes jovens"],
  ] },
  { id: "arctic-11-16", environment: "Ártico", levels: "11–16", pages: "93", rows: [
    [1,1,"1 yeti abominável"], [2,4,"1d6 ressurgidos"], [5,10,"1d4 + 1 homens-urso"], [11,20,"1d3 dragões brancos jovens"], [21,25,"Uma nevasca reduz a visibilidade a 1,5 m durante 1d6 horas."], [26,35,"1 roca"], [36,40,"Uma manada de 3d20 + 60 renas (veados) atravessa a neve."], [41,50,"1d4 mamutes"], [51,60,"1d8 + 1 trolls"], [61,65,"Um lago congelado de 1,5 km de largura contém corpos preservados de criaturas estranhas."], [66,75,"2d4 remorhazes jovens"], [76,80,"Um castelo de gelo desmoronando, cercado por corpos de humanoides de pele azul."], [81,90,"1 dragão branco adulto"], [91,96,"1d8 + 1 gigantes de gelo"], [97,99,"1d4 remorhazes"], [100,100,"1 dragão branco ancião"],
  ] },
  { id: "arctic-17-20", environment: "Ártico", levels: "17–20", pages: "93", rows: [
    [1,2,"2d10 ressurgidos"], [3,4,"2d8 trolls"], [5,6,"2d10 homens-urso"], [7,8,"1 gigante de gelo"], [9,10,"2d4 remorhazes jovens"], [11,20,"1d4 gigantes de gelo"], [21,25,"Um círculo de gelo negro aquece o ar ao redor; há maquinaria congelada dentro dele."], [26,35,"1 dragão branco ancião"], [36,40,"Um aventureiro congelado a 2 m sob o gelo; 50% de chance de ter um item mágico raro escolhido pelo Mestre."], [41,50,"1d3 yetis abomináveis"], [51,60,"1d4 remorhazes"], [61,65,"Uma muralha de gelo de 150 m de altura e 90 m de espessura se estende por 1d6 km."], [66,75,"1d4 rocas"], [76,80,"A imagem de uma mulher austera de cabelos longos está esculpida na montanha."], [81,90,"1d10 gigantes de gelo com 2d4 ursos polares"], [91,96,"1d3 dragões brancos adultos"], [97,99,"2d4 yetis abomináveis"], [100,100,"1 dragão branco ancião com 1d3 dragões brancos jovens"],
  ] },
];

export function drawXanatharEncounter(table: EncounterTable, roll: number): string | undefined {
  if (!Number.isInteger(roll) || roll < 1 || roll > 100) throw new RangeError("O resultado de d100 deve estar entre 1 e 100.");
  return table.rows.find(([from, to]) => roll >= from && roll <= to)?.[2];
}

/** OCR is shown with its source and never treated as editorially reviewed. */
export const XANATHAR_EXTRACTED_ENCOUNTER_TABLES: readonly EncounterTable[] = extractedTables.map((table) => ({
  ...table,
  preliminary: true,
  rows: table.rows.map((row) => [Number(row[0]), Number(row[1]), String(row[2])] as const),
}));

export function encounterCoverage(table: EncounterTable): { readonly missing: readonly number[]; readonly overlapping: readonly number[] } {
  const missing: number[] = [];
  const overlapping: number[] = [];
  for (let roll = 1; roll <= 100; roll++) {
    const count = table.rows.filter(([from, to]) => from <= roll && roll <= to).length;
    if (count === 0) missing.push(roll);
    if (count > 1) overlapping.push(roll);
  }
  return { missing, overlapping };
}
