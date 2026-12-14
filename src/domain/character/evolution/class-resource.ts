import { type Character } from "@domain/contracts/character";
import { appError, err, ok, type AppError, type Result } from "@domain/contracts/errors";
import { asRevision } from "@domain/contracts/versioning";

export interface AdjustClassResourceInput {
  readonly resourceId: string;
  readonly expectedSpent: number;
  readonly delta: number;
  readonly capacity: number;
}

/** Ajusta manualmente o gasto de um recurso já derivado, usando expectedSpent como CAS. */
export function adjustClassResource(
  character: Character,
  input: AdjustClassResourceInput,
): Result<Character, AppError> {
  if (!input.resourceId.trim()) {
    return err(appError.validation("resourceId", "O identificador do recurso é obrigatório."));
  }
  if (!Number.isInteger(input.expectedSpent) || input.expectedSpent < 0) {
    return err(appError.validation("expectedSpent", "O gasto esperado deve ser um inteiro não negativo."));
  }
  if (!Number.isInteger(input.delta)) {
    return err(appError.validation("delta", "O ajuste do recurso deve ser um número inteiro."));
  }
  if (!Number.isInteger(input.capacity) || input.capacity < 0) {
    return err(appError.validation("capacity", "A capacidade deve ser um inteiro não negativo."));
  }

  const resourceIndex = character.resources.findIndex((resource) => String(resource.id) === input.resourceId);
  if (resourceIndex === -1) return err(appError.notFound("Recurso", input.resourceId));

  const resource = character.resources[resourceIndex];
  if (!Number.isInteger(resource.spent) || resource.spent < 0) {
    return err(appError.validation("resources.spent", "O gasto atual do recurso é inválido."));
  }
  if (resource.spent !== input.expectedSpent) {
    return err(appError.conflict(asRevision(input.expectedSpent), asRevision(resource.spent),
      "O recurso mudou antes do ajuste; atualize a ficha e confirme novamente."));
  }
  if (resource.spent > input.capacity) {
    return err(appError.validation("capacity", "O gasto atual do recurso excede a capacidade informada."));
  }

  const nextSpent = resource.spent + input.delta;
  if (nextSpent < 0 || nextSpent > input.capacity) {
    return err(appError.validation("delta", `O ajuste deixaria o recurso fora de 0–${input.capacity}.`));
  }

  if (input.delta === 0) return ok(character);
  const resources = character.resources.map((entry, index) =>
    index === resourceIndex ? { ...entry, spent: nextSpent } : entry,
  );
  return ok({ ...character, resources });
}
