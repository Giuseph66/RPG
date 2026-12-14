import { describe, expect, it } from "vitest";

import { click, mount } from "@components/ui/testUtils";
import { ok } from "@domain/contracts/errors";
import type { Character, ResourceState } from "@domain/contracts/character";
import type { ResourceCapacityDerived } from "@domain/contracts/derived";
import { asEntityId, asRulesetId, asUuid } from "@domain/contracts/ids";

import { ClassResourceControls } from "./ClassResourceControls";

const ref = (id: string) => ({ rulesetId: asRulesetId("phb-ptbr-local-2017"), entityType: "resource", entityId: asEntityId(id) }) as never;
const state = (n: number, id: string, spent: number): ResourceState => ({ id: asUuid(`00000000-0000-4000-8000-00000000000${n}`), definitionRef: ref(id), ownerInstanceId: asUuid("00000000-0000-4000-8000-0000000000aa"), spent });
const capacity = (id: string, value: number) => ({ definitionRef: ref(id), capacity: { value } }) as unknown as ResourceCapacityDerived;

function makeCharacter(resources: readonly ResourceState[], subclass = "way-of-shadow"): Character {
  return { resources, classes: [{ classId: asEntityId("monk"), level: 3, subclassId: asEntityId(subclass), choices: [] }] } as unknown as Character;
}

/** Serviço falso: aplica o updater sobre a "ficha gravada mais recente" mantida aqui. */
function fakeService(initial: Character) {
  const box = { current: initial };
  return { box, service: { update: (updater: (current: Character) => Character) => { box.current = updater(box.current); return ok(box.current); } } as never };
}

const caps = [capacity("monk.ki", 3), capacity("barbarian.rage", 999), capacity("sorcerer.sorcery-points", 3), capacity("druid.wild-shape", 2), capacity("battle-master.superiority-dice", 4), capacity("paladin.channel-divinity", 1)];
const label = (resource: ResourceState) => <strong>{String(resource.definitionRef.entityId)}</strong>;
const buttonByLabel = (root: HTMLElement, text: string) => root.querySelector<HTMLButtonElement>(`button[aria-label="${text}"]`);

describe("ClassResourceControls", () => {
  it("gasta e restitui Chi com limites e usa a ficha mais recente", async () => {
    const ki = state(1, "monk.ki", 0);
    const { box, service } = fakeService(makeCharacter([ki]));
    const { container, unmount } = await mount(<ClassResourceControls character={box.current} capacities={caps} canEdit service={service} renderLabel={label} />);
    expect(container.textContent).toContain("3 / 3");
    expect(buttonByLabel(container, "Restituir 1 de Chi")?.disabled).toBe(true);
    await click(buttonByLabel(container, "Gastar 2 de Chi")!);
    expect(box.current.resources[0]!.spent).toBe(2);
    // Props ainda mostram spent 0: segundo clique obsoleto não pode gastar de novo.
    await click(buttonByLabel(container, "Gastar 2 de Chi")!);
    expect(box.current.resources[0]!.spent).toBe(2);
    expect(container.querySelector("[role=status]")?.textContent).toContain("A ficha mudou");
    await unmount();
  });

  it("não deixa gastar além do que resta nem restituir além do gasto", async () => {
    const ki = state(1, "monk.ki", 2);
    const { box, service } = fakeService(makeCharacter([ki]));
    const { container, unmount } = await mount(<ClassResourceControls character={box.current} capacities={caps} canEdit service={service} renderLabel={label} />);
    expect(buttonByLabel(container, "Gastar 2 de Chi")?.disabled).toBe(true);
    expect(buttonByLabel(container, "Gastar 1 de Chi")?.disabled).toBe(false);
    await click(buttonByLabel(container, "Restituir 1 de Chi")!);
    expect(box.current.resources[0]!.spent).toBe(1);
    await unmount();
  });

  it("mostra lembrete da tradição e esconde controles sem permissão", async () => {
    const ki = state(1, "monk.ki", 0);
    const { service } = fakeService(makeCharacter([ki]));
    const { container, unmount } = await mount(<ClassResourceControls character={makeCharacter([ki])} capacities={caps} canEdit={false} service={service} renderLabel={label} />);
    expect(container.querySelectorAll("button").length).toBe(0);
    expect(container.textContent).toContain("Artes Sombrias gasta 2 de chi");
    await unmount();
  });

  it("gasta e restitui Dados de Superioridade e Canalizar Divindade do juramento", async () => {
    const dice = state(1, "battle-master.superiority-dice", 3);
    const cd = state(2, "paladin.channel-divinity", 0);
    const { box, service } = fakeService(makeCharacter([dice, cd]));
    const { container, unmount } = await mount(<ClassResourceControls character={box.current} capacities={caps} canEdit service={service} renderLabel={label} />);
    expect(container.textContent).toContain("1 / 4");
    await click(buttonByLabel(container, "Gastar 1 de Dados de Superioridade")!);
    expect(box.current.resources[0]!.spent).toBe(4);
    // Props ainda mostram spent 3: segundo clique obsoleto não pode gastar de novo.
    await click(buttonByLabel(container, "Gastar 1 de Dados de Superioridade")!);
    expect(box.current.resources[0]!.spent).toBe(4);
    expect(container.querySelector("[role=status]")?.textContent).toContain("ficha mudou");
    await click(buttonByLabel(container, "Gastar 1 de Canalizar Divindade (Juramento)")!);
    expect(box.current.resources[1]!.spent).toBe(1);
    await unmount();
  });

  it("lembrete da Mão Aberta usa o próximo turno do monge", async () => {
    const ki = state(1, "monk.ki", 0);
    const { container, unmount } = await mount(<ClassResourceControls character={makeCharacter([ki], "way-of-the-open-hand")} capacities={caps} canEdit={false} service={undefined} renderLabel={label} />);
    expect(container.textContent).toContain("até o fim do seu próximo turno");
    expect(container.textContent).not.toContain("do alvo");
    await unmount();
  });

  it("não controla Feitiçaria, Forma Selvagem nem Fúria ilimitada", async () => {
    const resources = [state(1, "sorcerer.sorcery-points", 0), state(2, "druid.wild-shape", 0), state(3, "barbarian.rage", 0)];
    const { service } = fakeService(makeCharacter(resources));
    const { container, unmount } = await mount(<ClassResourceControls character={makeCharacter(resources)} capacities={caps} canEdit service={service} renderLabel={label} />);
    expect(container.querySelectorAll("button").length).toBe(0);
    expect(container.textContent).toContain("Ilimitado");
    await unmount();
  });

  it("resume recursos, agrupa a lista e não duplica painéis dedicados", async () => {
    const ki = state(1, "monk.ki", 1);
    const sorcery = state(2, "sorcerer.sorcery-points", 0);
    const wildShape = state(3, "druid.wild-shape", 0);
    const { container, unmount } = await mount(<ClassResourceControls character={makeCharacter([ki, sorcery, wildShape])} capacities={[capacity("monk.ki", 3), capacity("sorcerer.sorcery-points", 3), capacity("druid.wild-shape", 2)]} canEdit={false} service={undefined} renderLabel={label} />);
    expect(container.querySelector('[aria-label="Resumo dos recursos de classe"]')?.textContent).toContain("Recursos1");
    expect([...container.querySelectorAll("h3")].map((heading) => heading.textContent)).toContain("Combate");
    expect(container.querySelectorAll('[role="progressbar"]').length).toBe(1);
    expect(container.textContent).not.toContain("sorcerer.sorcery-points");
    expect(container.textContent).not.toContain("druid.wild-shape");
    await unmount();
  });

  it("mostra lembrete assistido de Intervenção Divina a partir do 10º nível", async () => {
    const character = { ...makeCharacter([]), classes: [{ classId: asEntityId("cleric"), level: 10, choices: [] }] } as unknown as Character;
    const { container, unmount } = await mount(<ClassResourceControls character={character} capacities={[]} canEdit={false} service={undefined} renderLabel={label} />);
    expect(container.textContent).toContain("role d100");
    expect(container.textContent).toContain("7 dias");
    await unmount();
  });
});
