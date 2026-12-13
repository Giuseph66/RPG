import { describe, expect, it, vi } from "vitest";

import { click, mount } from "@components/ui/testUtils";

vi.mock("@features/dice3d", () => ({ Dice3D: () => null }));

import { SettingsPanel } from "./SettingsPanel";

const characters = [
  { id: "a", name: "broom", detail: "Druida 1" },
  { id: "b", name: "Aric", detail: "Patrulheiro 5" },
];

describe("SettingsPanel — personagem ativo", () => {
  it("mostra o ativo no dropdown, lista as fichas e troca o personagem", async () => {
    const onSelect = vi.fn();
    const { container, unmount } = await mount(<SettingsPanel characters={characters} activeCharacterId="a" onSelectCharacter={onSelect} onCreateCharacter={vi.fn()} />);
    const trigger = container.querySelector('button[aria-haspopup="listbox"]') as HTMLButtonElement;
    expect(trigger.textContent).toContain("broom");
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    await click(trigger);
    const options = [...container.querySelectorAll('[role="option"]')];
    expect(options).toHaveLength(2);
    expect(options[0]?.getAttribute("aria-selected")).toBe("true");
    await click(options[1]!.querySelector("button") as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith("b");
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    await unmount();
  });

  it("oferece criar personagem como última opção, mesmo sem fichas", async () => {
    const onCreate = vi.fn();
    const { container, unmount } = await mount(<SettingsPanel characters={[]} onSelectCharacter={vi.fn()} onCreateCharacter={onCreate} />);
    const trigger = container.querySelector('button[aria-haspopup="listbox"]') as HTMLButtonElement;
    expect(trigger.textContent).toContain("Nenhum personagem");
    await click(trigger);
    await click([...container.querySelectorAll("button")].find((button) => button.textContent?.includes("Criar novo personagem")) as HTMLElement);
    expect(onCreate).toHaveBeenCalled();
    await unmount();
  });

  it("lista rascunhos em \"Em criação\" e retoma o escolhido", async () => {
    const onResume = vi.fn();
    const { container, unmount } = await mount(<SettingsPanel characters={characters} activeCharacterId="a" onSelectCharacter={vi.fn()} onCreateCharacter={vi.fn()} drafts={[{ id: "d1", name: "Thorin", step: "Raça" }]} onResumeDraft={onResume} />);
    await click(container.querySelector('button[aria-haspopup="listbox"]') as HTMLElement);
    expect(container.querySelector('[role="group"][aria-label="Em criação"]')?.textContent).toContain("Parou em: Raça");
    await click([...container.querySelectorAll("button")].find((button) => button.textContent?.includes("Thorin")) as HTMLElement);
    expect(onResume).toHaveBeenCalledWith("d1");
    await unmount();
  });

  it("expõe o acesso visível ao backup e recuperação", async () => {
    const onOpen = vi.fn();
    const { container, unmount } = await mount(<SettingsPanel onOpenDataManagement={onOpen} />);
    expect(container.textContent).toContain("Backup e recuperação");
    await click([...container.querySelectorAll("button")].find((button) => button.textContent?.includes("Abrir backup")) as HTMLElement);
    expect(onOpen).toHaveBeenCalledOnce();
    await unmount();
  });
});

describe("SettingsPanel — excluir e duplicar fichas", () => {
  it("pede confirmação antes de excluir e só chama o callback ao confirmar", async () => {
    const onDelete = vi.fn(async () => ({ ok: true as const, value: undefined }));
    const { container, unmount } = await mount(<SettingsPanel characters={characters} activeCharacterId="a" onSelectCharacter={vi.fn()} onDeleteCharacter={onDelete} />);
    await click(container.querySelector('button[aria-haspopup="listbox"]') as HTMLElement);
    await click(container.querySelector('button[aria-label="Excluir Aric"]') as HTMLElement);
    expect(onDelete).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Esta ação apaga a ficha");
    await click([...document.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Excluir ficha") as HTMLElement);
    expect(onDelete).toHaveBeenCalledWith("b");
    await unmount();
  });

  it("mantém a confirmação aberta e mostra o erro quando a exclusão falha", async () => {
    const onDelete = vi.fn(async () => ({ ok: false as const, error: { message: "Ficha em uso." } as never }));
    const { container, unmount } = await mount(<SettingsPanel characters={characters} activeCharacterId="a" onSelectCharacter={vi.fn()} onDeleteCharacter={onDelete} />);
    await click(container.querySelector('button[aria-haspopup="listbox"]') as HTMLElement);
    await click(container.querySelector('button[aria-label="Excluir broom"]') as HTMLElement);
    await click([...document.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Excluir ficha") as HTMLElement);
    expect(document.body.textContent).toContain("Ficha em uso.");
    await unmount();
  });

  it("duplica a ficha pelo botão da linha e avisa o resultado", async () => {
    const onDuplicate = vi.fn(async () => ({ ok: true as const, value: undefined }));
    const { container, unmount } = await mount(<SettingsPanel characters={characters} activeCharacterId="a" onSelectCharacter={vi.fn()} onDuplicateCharacter={onDuplicate} />);
    await click(container.querySelector('button[aria-haspopup="listbox"]') as HTMLElement);
    await click(container.querySelector('button[aria-label="Duplicar Aric"]') as HTMLElement);
    expect(onDuplicate).toHaveBeenCalledWith("b");
    expect(container.querySelector('[role="status"]')?.textContent).toContain("Aric");
    await unmount();
  });

  it("não mostra os botões de excluir e duplicar sem os callbacks", async () => {
    const { container, unmount } = await mount(<SettingsPanel characters={characters} activeCharacterId="a" onSelectCharacter={vi.fn()} />);
    await click(container.querySelector('button[aria-haspopup="listbox"]') as HTMLElement);
    expect(container.querySelector('button[aria-label^="Excluir"]')).toBeNull();
    expect(container.querySelector('button[aria-label^="Duplicar"]')).toBeNull();
    await unmount();
  });
});
