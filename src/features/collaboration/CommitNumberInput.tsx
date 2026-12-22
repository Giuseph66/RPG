import { useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import { Input } from "@components/ui";

export interface CommitNumberInputProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max?: number;
  /** Chamado só com um número inteiro válido, ao sair do campo ou apertar Enter. */
  readonly onCommit: (next: number) => void;
  readonly onReject: (message: string) => void;
}

/**
 * Campo numérico que confirma ao sair (ou Enter). Digitar não salva nada: apagar o campo para escrever
 * outro número não vira 0 no meio do caminho (com PV 0 uma forma selvagem termina).
 */
export function CommitNumberInput({ label, value, min, max, onCommit, onReject }: CommitNumberInputProps) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(String(value));
  }, [value, focused]);

  function commit() {
    setFocused(false);
    const next = text.trim() === "" ? Number.NaN : Number(text);
    if (!Number.isInteger(next) || next < min || (max !== undefined && next > max)) {
      setText(String(value));
      onReject(max === undefined ? `${label}: use um número inteiro de ${min} para cima.` : `${label}: use um número inteiro de ${min} a ${max}.`);
      return;
    }
    if (next !== value) onCommit(next);
  }

  return (
    <Input
      label={label}
      type="number"
      min={min}
      {...(max === undefined ? {} : { max })}
      value={text}
      onFocus={() => setFocused(true)}
      onChange={(event) => setText(event.currentTarget.value)}
      onBlur={commit}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => { if (event.key === "Enter") event.currentTarget.blur(); }}
    />
  );
}
