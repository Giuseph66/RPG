import type { CharacterDraftStep } from "@domain/contracts/character";
import type { CreationIssue, SummaryConflict } from "@domain/character/creation";

export type GuideStep = "identity" | CharacterDraftStep;

/** `conflict`: fontes repetidas ou algo inválido escolhido. `missing`: ainda falta escolher. */
export interface StepNote {
  readonly id: string;
  readonly tone: "conflict" | "missing" | "info";
  readonly message: string;
}

export type StepTone = "conflict" | "missing" | "done" | "idle";

/** Escolha que a etapa ainda deixa em aberto. */
export interface OpenChoice {
  readonly id: string;
  readonly step: GuideStep;
  readonly label: string;
  readonly have: number;
  readonly need: number;
}

/** Cada pendência do domínio pertence a uma única etapa; escolhas seguem a tela em que aparecem. */
export function stepOfIssue(field: string, choiceSteps: ReadonlyMap<string, GuideStep>): GuideStep {
  if (field.startsWith("choices.")) {
    const known = choiceSteps.get(field.slice("choices.".length));
    if (known) return known;
  }
  if (field === "name") return "identity";
  if (/race|subrace/i.test(field)) return "race";
  if (/ability/i.test(field)) return "ability-scores";
  if (/background/i.test(field)) return "background";
  if (/equipment/i.test(field)) return "equipment";
  if (/spell|cantrip/i.test(field)) return "spells";
  if (/class|optionalRule|proficiencies|skills/i.test(field)) return "class";
  return "review";
}

/** Troca ids internos (`bard.skills`, `athletics`) pelo nome que a tela mostra. */
export function friendlyIssue(issue: Pick<CreationIssue, "field" | "message">, labelOf: (choiceId: string) => string | undefined, terms: Readonly<Record<string, string>> = {}): string {
  let message = issue.message;
  if (issue.field.startsWith("choices.")) {
    const id = issue.field.slice("choices.".length);
    const label = labelOf(id);
    if (label) message = message.split(`"${id}"`).join(`“${label}”`);
  }
  return message.replace(/[a-z]+(?:-[a-z]+)*/g, (word) => terms[word] ?? word);
}

export function buildStepNotes(input: {
  readonly issues: readonly CreationIssue[];
  readonly conflicts: readonly SummaryConflict[];
  readonly openChoices: readonly OpenChoice[];
  readonly choiceSteps: ReadonlyMap<string, GuideStep>;
  readonly labelOf: (choiceId: string) => string | undefined;
  /** Nomes das perícias e idiomas, para as mensagens do domínio. */
  readonly terms?: Readonly<Record<string, string>>;
  /** Etapa da escolha que marcou a opção (perícia, idioma…): é lá que o conflito se resolve. */
  readonly pickedIn?: ReadonlyMap<string, GuideStep>;
}): ReadonlyMap<GuideStep, readonly StepNote[]> {
  const notes = new Map<GuideStep, StepNote[]>();
  const add = (step: GuideStep, note: StepNote) => { notes.set(step, [...(notes.get(step) ?? []), note]); };
  const entityOf = (id: string) => id.slice(id.indexOf(":") + 1);
  for (const conflict of input.conflicts) add(input.pickedIn?.get(entityOf(conflict.id)) ?? conflict.step, { id: conflict.id, tone: conflict.severity === "warning" ? "conflict" : "info", message: conflict.message });
  input.issues.forEach((issue, index) => {
    // A repetição já está explicada pelo conflito acima, com as fontes; não repete a versão crua.
    if (issue.code === "duplicate-choice" && input.conflicts.some((conflict) => issue.message.includes(entityOf(conflict.id)))) return;
    add(stepOfIssue(issue.field, input.choiceSteps), {
      id: `${issue.field}:${index}`,
      tone: issue.code === "required-choice" ? "missing" : "conflict",
      message: friendlyIssue(issue, input.labelOf, input.terms),
    });
  });
  for (const choice of input.openChoices) add(choice.step, { id: `open:${choice.id}`, tone: "missing", message: `Falta escolher: ${choice.label} (${choice.have} de ${choice.need}).` });
  return notes;
}

/** Problema real aparece sempre; "falta escolher" só depois que a pessoa passou pela etapa (nada de tudo vermelho ao abrir). */
export function stepTone(notes: readonly StepNote[] | undefined, visited: boolean): StepTone {
  if (notes?.some((note) => note.tone === "conflict")) return "conflict";
  if (!visited) return "idle";
  return notes?.some((note) => note.tone === "missing") ? "missing" : "done";
}
