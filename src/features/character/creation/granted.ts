import type { CharacterDraft } from "@domain/contracts/character";
import { buildCreationSummary, type CreationCatalogInput, type SummaryLabels, type SummarySource } from "@domain/character/creation";

const KIND_LABELS: Readonly<Record<SummarySource["kind"], string>> = { race: "Raça", subrace: "Sub-raça", class: "Classe", subclass: "Subclasse", background: "Antecedente", choice: "outra escolha" };

/**
 * O que a ficha já recebe sem contar a escolha `choiceId`: é o que, se marcado de novo nela, seria desperdiçado.
 * Devolve id da opção (perícia, proficiência ou idioma) → de onde vem.
 */
export function grantedElsewhere(catalog: CreationCatalogInput, draft: CharacterDraft, choiceId: string, labels?: SummaryLabels): ReadonlyMap<string, string> {
  const others = { ...draft, partial: { ...draft.partial, choices: (draft.partial.choices ?? []).filter((selection) => selection.choiceId !== choiceId) } };
  const summary = buildCreationSummary(catalog, others, labels);
  return new Map([...summary.skills, ...summary.proficiencies, ...summary.languages].map((line) => [
    line.id,
    [...new Set(line.sources.map((source) => (source.kind === "choice" ? KIND_LABELS.choice : `${KIND_LABELS[source.kind]} ${source.name}`)))].join(" e "),
  ]));
}
