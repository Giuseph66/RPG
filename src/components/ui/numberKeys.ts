import type { KeyboardEvent } from "react";

export interface NumberKeyOptions {
  /** Aceita o sinal de menos (bônus podem ser negativos). */
  readonly negative?: boolean;
  /** Aceita casas decimais (alcances em metros, por exemplo). */
  readonly decimal?: boolean;
}

/**
 * `type="number"` ainda aceita "e", "+", "-" e "." no teclado. Este guarda impede o que o campo não pode ter;
 * teclas de controle, setas, atalhos (Ctrl/Cmd) e dígitos passam sempre.
 */
export function guardNumberKeys({ negative = false, decimal = false }: NumberKeyOptions = {}): (event: KeyboardEvent<HTMLInputElement>) => void {
  return (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { key } = event;
    if (key === "e" || key === "E" || key === "+") event.preventDefault();
    else if (key === "-" && !negative) event.preventDefault();
    else if ((key === "." || key === ",") && !decimal) event.preventDefault();
  };
}

/** Só os dígitos: para campos de texto que representam um número inteiro (pontos de vida, CA). */
export function digitsOnly(value: string, maxLength = 4): string {
  return value.replace(/\D/g, "").slice(0, maxLength);
}
