/** Campos de controle: a gravação sempre os reescreve e eles nunca contam como edição da pessoa. */
const ENVELOPE_FIELDS: ReadonlySet<string> = new Set(["id", "ownerUid", "schemaVersion", "revision", "createdAt", "updatedAt", "operationId"]);

/**
 * Campos de primeiro nível que mudaram entre duas versões de um agregado. É o que permite juntar a edição do
 * mestre (PV, condições) com a do jogador (inventário, magias) em vez de tratar as duas como conflito.
 */
export function changedFieldsOf(previous: object, next: object): readonly string[] {
  const before = previous as Readonly<Record<string, unknown>>;
  const after = next as Readonly<Record<string, unknown>>;
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !ENVELOPE_FIELDS.has(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .sort();
}

/** Aplica sobre `target` somente os campos informados de `source`; campo ausente em `source` é removido. */
export function applyChangedFields<T extends object>(target: T, source: object, fields: readonly string[]): T {
  const result = { ...target } as Record<string, unknown>;
  const values = source as Readonly<Record<string, unknown>>;
  for (const field of fields) {
    if (values[field] === undefined) delete result[field];
    else result[field] = values[field];
  }
  return result as T;
}

export const OTHER_DEVICE_SEPARATOR = "\n\n— Escrito em outro aparelho —\n";

/**
 * Junta texto livre escrito em dois aparelhos sem apagar nenhum. `base` é o texto de onde a edição local partiu:
 * se a nuvem ainda o tem, a edição local o substitui; senão, ela entra depois do que a nuvem guarda.
 */
export function mergeText(remote: string, base: string, local: string): string {
  if (remote === base || remote === local || !remote.trim()) return local;
  // Gravações seguidas do mesmo aparelho atualizam o trecho que a primeira já acrescentou.
  if (base && remote.endsWith(OTHER_DEVICE_SEPARATOR + base)) return remote.slice(0, -base.length) + local;
  return local.trim() ? remote + OTHER_DEVICE_SEPARATOR + local : remote;
}
