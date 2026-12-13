import { useState } from "react";
import { describe, expect, it } from "vitest";
import { click, fireEvent, mount } from "@components/ui/testUtils";
import { FilterSelect } from "./FilterSelect";

const options = [{ value: "beast", label: "Besta" }, { value: "dragon", label: "Dragão" }, { value: "undead", label: "Morto-vivo" }];

function Harness() {
  const [values, setValues] = useState<readonly string[]>([]);
  return <><FilterSelect label="Tipo de criatura" allLabel="Todos os tipos" countLabel={(count) => `${count} tipos`} values={values} options={options} onChange={setValues} /><output>{values.join(",")}</output></>;
}

const key = (target: Element, name: string) => fireEvent(target, new KeyboardEvent("keydown", { key: name, bubbles: true }));
const option = (container: Element, text: string) => [...container.querySelectorAll("[role='option']")].find((item) => item.textContent === text)!;

describe("FilterSelect", () => {
  it("marca várias opções sem fechar, resume no botão e limpa pela linha 'Todos'", async () => {
    const { container, unmount } = await mount(<Harness />);
    const combo = container.querySelector<HTMLButtonElement>("[role='combobox']")!;
    expect(combo.textContent).toBe("Todos os tipos");
    await click(combo);
    expect(container.querySelector("[role='listbox']")?.getAttribute("aria-multiselectable")).toBe("true");
    await click(option(container, "Morto-vivo"));
    await click(option(container, "Besta"));
    // A ordem segue a lista, não o clique.
    expect(container.querySelector("output")?.textContent).toBe("beast,undead");
    expect(container.querySelector("[role='listbox']")).not.toBeNull();
    expect(combo.textContent).toContain("Besta, Morto-vivo");
    await click(option(container, "Dragão"));
    expect(combo.textContent).toContain("3 tipos");
    await click(option(container, "Dragão"));
    expect(container.querySelector("output")?.textContent).toBe("beast,undead");
    await click(option(container, "Todos os tipos"));
    expect(container.querySelector("output")?.textContent).toBe("");
    await click([...container.querySelectorAll("button")].find((button) => button.textContent === "Pronto")!);
    expect(container.querySelector("[role='listbox']")).toBeNull();
    await unmount();
  });

  it("funciona pelo teclado: setas, inicial e Espaço marcam; Esc fecha mantendo a seleção", async () => {
    const { container, unmount } = await mount(<Harness />);
    const combo = container.querySelector<HTMLButtonElement>("[role='combobox']")!;
    await key(combo, "ArrowDown");
    const list = () => container.querySelector("[role='listbox']")!;
    await key(list(), "ArrowDown");
    await key(list(), " ");
    await key(list(), "m");
    await key(list(), "Enter");
    expect(container.querySelector("output")?.textContent).toBe("beast,undead");
    await key(list(), "Escape");
    expect(container.querySelector("[role='listbox']")).toBeNull();
    expect(container.querySelector("output")?.textContent).toBe("beast,undead");
    await unmount();
  });
});
