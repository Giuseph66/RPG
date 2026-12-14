import { describe, expect, it, vi } from "vitest";

import { asCentimeters, type SourceRef } from "@domain/contracts/primitives";
import { asEntityId, asUuid } from "@domain/contracts/ids";
import { asRevision } from "@domain/contracts/versioning";
import { minimalCharacter } from "@domain/contracts/fixtures";
import type { Character } from "@domain/contracts/character";
import type { CharacterDerived } from "@domain/contracts/derived";
import { mount, click, fireEvent } from "@components/ui/testUtils";

import { CharacterSheet } from "./CharacterSheet";

const source: SourceRef = { sourceId: minimalCharacter.rulesetRef.id, chapter: "Capítulo 1", printedPage: 15 };
const explanation = (value: number) => ({ value, contributions: [{ sourceRef: source, amount: value, description: "valor de teste" }] });
const derived: CharacterDerived = {
  characterId: minimalCharacter.id,
  characterRevision: minimalCharacter.revision,
  rulesetRef: minimalCharacter.rulesetRef,
  abilityScores: ["str", "dex", "con", "int", "wis", "cha"].map((ability) => ({ ability: ability as CharacterDerived["abilityScores"][number]["ability"], score: explanation(12), modifier: explanation(1) })),
  skills: [{ skill: "perception", modifier: explanation(3), proficient: true, expertise: false, passiveScore: explanation(13) }],
  savingThrows: [{ ability: "str", modifier: explanation(3), proficient: true }],
  armorClass: explanation(16),
  initiative: explanation(1),
  speedsCm: [{ kind: "walk", value: { ...explanation(asCentimeters(900)), value: asCentimeters(900) } }],
  proficiencyBonus: explanation(2),
  hitPointsMax: explanation(10),
  resourceCapacities: [],
  attacks: [],
  spellcastingSources: [],
  resistanceProfile: { resistances: [], immunities: [], vulnerabilities: [], conditionImmunities: [] },
  passivePerception: explanation(13),
};

function withCharacter(patch: Partial<Character>): Character {
  return { ...minimalCharacter, ...patch };
}

describe("CharacterSheet", () => {
  it("mostra empty state sem inventar personagem", async () => {
    const { container, unmount } = await mount(<CharacterSheet />);
    expect(container.textContent).toContain("Nenhum personagem selecionado");
    expect(container.textContent).not.toContain("Guerreiro de Teste");
    await unmount();
  });

  it("não repete a seção Criaturas embaixo: a gestão de bestas fica na Forma Selvagem", async () => {
    const mounted = await mount(<CharacterSheet character={minimalCharacter} />);
    expect(mounted.container.textContent).not.toContain("Criaturas");
    await mounted.unmount();
  });

  it("mostra o painel Raça e talentos só quando há linhas", async () => {
    const without = await mount(<CharacterSheet character={minimalCharacter} />);
    expect(without.container.textContent).not.toContain("Raça e talentos");
    await without.unmount();
    const mounted = await mount(<CharacterSheet character={minimalCharacter} traitRows={[{ label: "Raça", value: "Humano variante" }, { label: "Aumento de atributo", value: "Destreza +1, Sabedoria +1" }, { label: "Talento", value: "Alerta" }]} />);
    expect(mounted.container.textContent).toContain("Raça e talentos");
    expect(mounted.container.textContent).toContain("TalentoAlerta");
    expect(mounted.container.textContent).toContain("Destreza +1, Sabedoria +1");
    await mounted.unmount();
  });

  it("mapeia PV temporários separadamente, marca 0 PV e expõe origem de bônus", async () => {
    const character = withCharacter({ hp: { current: 0, temp: 4 }, conditions: [{ id: asUuid("55555555-5555-4555-8555-555555555555"), definitionRef: { rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId("poisoned") }, origin: { kind: "environment", description: "Névoa do pântano" } }] });
    const { container, unmount } = await mount(<CharacterSheet character={character} derived={derived} />);
    expect(container.querySelector('[aria-label="Pontos de vida atuais"]')?.getAttribute("value")).toBe("0");
    expect(container.querySelector('[aria-label="Pontos de vida temporários"]')?.getAttribute("value")).toBe("4");
    expect(container.textContent).toContain("PV zerados");
    expect(container.textContent).toContain("Poisoned");
    await click(container.querySelector("details.provenance summary, details summary") as HTMLElement);
    expect(container.textContent).toContain("valor de teste");
    await unmount();
  });

  it("emite intent contextual de perícia e preserva draft ao atualizar o mesmo ID", async () => {
    const onRoll = vi.fn();
    const onDraftChange = vi.fn();
    const service = { update: vi.fn(() => ({ ok: true as const, value: minimalCharacter })), save: vi.fn(async () => ({ ok: true as const, value: minimalCharacter.revision })), retry: vi.fn(), flush: vi.fn() };
    const mounted = await mount(<CharacterSheet character={minimalCharacter} derived={derived} service={service} onRoll={onRoll} onDraftChange={onDraftChange} />);
    const roll = [...mounted.container.querySelectorAll("button")].find((button) => button.getAttribute("aria-label")?.startsWith("Rolar Percepção"));
    await click(roll as HTMLElement);
    expect(onRoll).toHaveBeenCalledWith(expect.objectContaining({ kind: "skill", skill: "perception", modifier: 3, characterId: minimalCharacter.id }));
    const quickName = mounted.container.querySelector('h1') as HTMLElement;
    expect(quickName.textContent).toContain("Guerreiro de Teste");
    await click(mounted.container.querySelector('button[aria-label="Editar personagem"]') as HTMLElement);
    const nameLabel = [...mounted.container.querySelectorAll("label")].find((label) => label.textContent === "Nome") as HTMLLabelElement;
    const expandedName = document.getElementById(nameLabel.htmlFor) as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setValue?.call(expandedName, "Nome em rascunho");
    await fireEvent(expandedName, new Event("input", { bubbles: true }));
    expect(onDraftChange).toHaveBeenCalledWith({ name: "Nome em rascunho" });
    await mounted.rerender(<CharacterSheet character={withCharacter({ name: "Nome recarregado" })} derived={derived} service={service} onRoll={onRoll} onDraftChange={onDraftChange} initialView="expanded" />);
    expect((document.getElementById(nameLabel.htmlFor) as HTMLInputElement).value).toBe("Nome em rascunho");
    await mounted.unmount();
  });

  it("soma PV temporários no bloco e o dano consome os temporários primeiro", async () => {
    const updates: Character[] = [];
    let state = withCharacter({ hp: { current: 11, temp: 10 } });
    const service = {
      update: vi.fn((fn: (current: Character) => Character) => { state = fn(state); updates.push(state); return { ok: true as const, value: state }; }),
      save: vi.fn(async () => ({ ok: true as const, value: minimalCharacter.revision })),
      retry: vi.fn(),
      flush: vi.fn(),
    };
    const hpDerived = { ...derived, hitPointsMax: explanation(11) };
    const mounted = await mount(<CharacterSheet character={state} derived={hpDerived} service={service} />);
    const tile = mounted.container.querySelector("summary strong") as HTMLElement;
    expect(tile.textContent).toBe("21/11");
    const amount = mounted.container.querySelector('[aria-label="Quantidade de PV"]') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setValue?.call(amount, "13");
    await fireEvent(amount, new Event("input", { bubbles: true }));
    await click([...mounted.container.querySelectorAll("button")].find((button) => button.textContent === "Dano") as HTMLElement);
    expect(updates.at(-1)?.hp).toEqual({ current: 8, temp: 0 });
    expect((mounted.container.querySelector("summary strong") as HTMLElement).textContent).toBe("8/11");
    setValue?.call(amount, "20");
    await fireEvent(amount, new Event("input", { bubbles: true }));
    await click([...mounted.container.querySelectorAll("button")].find((button) => button.textContent === "Cura") as HTMLElement);
    expect(updates.at(-1)?.hp).toEqual({ current: 11, temp: 0 });
    await mounted.unmount();
  });

  it("converte pontos de feitiçaria em espaço pela persistência da ficha e preserva Pacto", async () => {
    const resourceId = asUuid("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
    const slotPool = asUuid("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
    const pactPool = asUuid("dddddddd-dddd-4ddd-8ddd-dddddddddddd");
    const ref = { rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId("sorcerer.sorcery-points") };
    const castingSource = { id: asUuid("11111111-1111-4111-8111-111111111111"), grantingRef: { rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId("sorcerer") }, ability: "cha" as const, knownSpellRefs: [], preparedSpellRefs: [], spellbookRefs: [], resourcePoolIds: [slotPool] };
    const pactSource = { ...castingSource, id: asUuid("22222222-2222-4222-8222-222222222222"), grantingRef: { rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId("warlock") }, resourcePoolIds: [pactPool] };
    let state = withCharacter({
      resources: [{ id: resourceId, definitionRef: ref, ownerInstanceId: minimalCharacter.id, spent: 0 }],
      spellSlots: [{ poolId: slotPool, kind: "spellcasting", slotLevel: 1, spent: 1 }, { poolId: pactPool, kind: "pact", slotLevel: 1, spent: 1 }],
      castingSources: [castingSource, pactSource],
      choices: [{ choiceId: "sorcerer.metamagic.3", selectedIds: ["twinned-spell", "quickened-spell"].map((id) => ({ rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId(`metamagic.${id}`) })), grantedAtLevel: 3, grantingRef: { rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId("sorcerer") } }],
    });
    const service = {
      update: vi.fn((fn: (current: Character) => Character) => { state = fn(state); return { ok: true as const, value: state }; }),
      save: vi.fn(async () => ({ ok: true as const, value: minimalCharacter.revision })),
      retry: vi.fn(),
      flush: vi.fn(),
    };
    const sorceryDerived = { ...derived, resourceCapacities: [{ definitionRef: ref, capacity: explanation(3) }] } as unknown as CharacterDerived;
    const mounted = await mount(<CharacterSheet character={state} derived={sorceryDerived} service={service} />);
    expect(mounted.container.textContent).toContain("Pontos de Feitiçaria");
    expect(mounted.container.textContent).toContain("Magia Duplicada");
    expect(mounted.container.textContent).toContain("Magia Acelerada");
    // Metamagia: gasto manual; Acelerada custa 2 e Duplicada segue o círculo escolhido (padrão 1º).
    await click(mounted.container.querySelector('button[aria-label="Gastar 2 ponto(s) em Magia Acelerada"]') as HTMLElement);
    expect(state.resources[0].spent).toBe(2);
    await click(mounted.container.querySelector('button[aria-label="Gastar 1 ponto(s) em Magia Duplicada"]') as HTMLElement);
    expect(state.resources[0].spent).toBe(3);
    await mounted.rerender(<CharacterSheet character={withCharacter({ ...state, resources: [{ ...state.resources[0], spent: 0 }] })} derived={sorceryDerived} service={service} />);
    state = { ...state, resources: [{ ...state.resources[0], spent: 0 }] };
    // Criar espaço adiciona um EXTRA temporário mesmo com o espaço de 1º cheio, sem tocar Pacto.
    await click(mounted.container.querySelector('button[aria-label="Criar espaço de 1º círculo por 2 pontos"]') as HTMLElement);
    expect(service.update).toHaveBeenCalled();
    expect(state.resources[0].spent).toBe(2);
    expect(state.spellSlots).toHaveLength(3);
    expect(state.spellSlots[0].spent).toBe(1);
    expect(state.spellSlots[1].spent).toBe(1);
    expect(state.spellSlots[2]).toMatchObject({ kind: "spellcasting", slotLevel: 1, spent: 0, temporarySorcery: true });
    expect(state.castingSources[0].resourcePoolIds).toContain(state.spellSlots[2].poolId);
    expect(state.castingSources[1].resourcePoolIds).toEqual([pactPool]);
    await mounted.unmount();
  });

  it("mostra em tempo real o PV ajustado por outra pessoa depois de uma edição local", async () => {
    let state = withCharacter({ hp: { current: 11, temp: 0 } });
    const service = {
      update: vi.fn((fn: (current: Character) => Character) => { state = fn(state); return { ok: true as const, value: state }; }),
      save: vi.fn(async () => ({ ok: true as const, value: minimalCharacter.revision })),
      retry: vi.fn(),
      flush: vi.fn(),
    };
    const hpDerived = { ...derived, hitPointsMax: explanation(11) };
    const mounted = await mount(<CharacterSheet character={state} derived={hpDerived} service={service} />);
    const amount = mounted.container.querySelector('[aria-label="Quantidade de PV"]') as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(amount, "3");
    await fireEvent(amount, new Event("input", { bubbles: true }));
    await click([...mounted.container.querySelectorAll("button")].find((button) => button.textContent === "Dano") as HTMLElement);
    expect((mounted.container.querySelector("summary strong") as HTMLElement).textContent).toBe("8/11");
    // O mestre ajusta o PV: chega uma nova revisão vinda do Firestore.
    const remote = { ...state, hp: { current: 2, temp: 0 }, revision: asRevision(Number(state.revision) + 1) };
    await mounted.rerender(<CharacterSheet character={remote} derived={hpDerived} service={service} />);
    expect((mounted.container.querySelector("summary strong") as HTMLElement).textContent).toBe("2/11");
    await mounted.unmount();
  });

  it("marca salvamentos contra morte como caixas editáveis", async () => {
    const service = { update: vi.fn(() => ({ ok: true as const, value: minimalCharacter })), save: vi.fn(async () => ({ ok: true as const, value: minimalCharacter.revision })), retry: vi.fn(), flush: vi.fn() };
    const onDraftChange = vi.fn();
    const mounted = await mount(<CharacterSheet character={minimalCharacter} derived={derived} service={service} onDraftChange={onDraftChange} />);
    await click(mounted.container.querySelector('input[aria-label="Sucessos 2"]') as HTMLElement);
    expect(onDraftChange).toHaveBeenLastCalledWith({ deathSaves: expect.objectContaining({ successes: 2 }) });
    await click(mounted.container.querySelector('input[aria-label="Falhas 1"]') as HTMLElement);
    expect(onDraftChange).toHaveBeenLastCalledWith({ deathSaves: expect.objectContaining({ successes: 2, failures: 1 }) });
    await mounted.unmount();
  });

  it("mostra a condição Inconsciente sem iniciar salvamentos contra a morte com PV positivos", async () => {
    const unconscious = {
      id: asUuid("99999999-9999-4999-8999-999999999999"),
      definitionRef: { rulesetId: minimalCharacter.rulesetRef.id, entityId: asEntityId("unconscious") },
      origin: { kind: "environment" as const, description: "Sono mágico" },
    };
    const mounted = await mount(<CharacterSheet character={withCharacter({ hp: { current: 8, temp: 0 }, conditions: [unconscious] })} derived={derived} resolveName={(type, id) => type === "condition" && id === "unconscious" ? "Inconsciente" : undefined} />);
    const paragraphs = [...mounted.container.querySelectorAll("p")].map((paragraph) => paragraph.textContent);
    expect(paragraphs).toContain("Inconsciente.");
    expect(paragraphs).not.toContain("Consciente.");
    expect(paragraphs).not.toContain("Morrendo — role um salvamento a cada turno.");
    expect(mounted.container.textContent).toContain("Falhas 0/3");
    await mounted.unmount();
  });

  it("oculta raça e classe conforme a preferência de exibição", async () => {
    const mounted = await mount(<CharacterSheet character={withCharacter({ sheetDisplay: { hideRace: true, hideClass: true } })} derived={derived} resolveName={(type) => type === "race" ? "Anão" : type === "class" ? "Mago" : undefined} />);
    const hero = mounted.container.querySelector("header") as HTMLElement;
    expect(hero.textContent).not.toContain("Anão");
    expect(hero.textContent).not.toContain("Mago");
    await mounted.rerender(<CharacterSheet character={withCharacter({ sheetDisplay: { hideRace: true } })} derived={derived} resolveName={(type) => type === "race" ? "Anão" : type === "class" ? "Mago" : undefined} />);
    expect((mounted.container.querySelector("header") as HTMLElement).textContent).toContain("Mago");
    expect((mounted.container.querySelector("header") as HTMLElement).textContent).not.toContain("Anão");
    await mounted.unmount();
  });

  it("oculta o painel de raça (linhas de raça) quando a raça some do cabeçalho, mantendo talentos", async () => {
    const traitRows = [
      { label: "Raça", value: "Humano variante", race: true as const },
      { label: "Aumento de atributo", value: "Destreza +1", race: true as const },
      { label: "Talento", value: "Alerta" },
    ];
    const mounted = await mount(<CharacterSheet character={withCharacter({ sheetDisplay: { hideRace: true } })} derived={derived} traitRows={traitRows} />);
    expect(mounted.container.textContent).not.toContain("Humano variante");
    expect(mounted.container.textContent).not.toContain("Aumento de atributo");
    expect(mounted.container.textContent).toContain("Talento");
    expect(mounted.container.textContent).toContain("Raça e talentos");
    await mounted.rerender(<CharacterSheet character={withCharacter({ sheetDisplay: { hideRace: true } })} derived={derived} traitRows={[traitRows[0]!, traitRows[1]!]} />);
    expect(mounted.container.textContent).not.toContain("Raça e talentos");
    await mounted.unmount();
  });

  it("separa truques e magias em colunas próprias", async () => {
    const rulesetId = minimalCharacter.rulesetRef.id;
    const ref = (id: string) => ({ rulesetId, entityId: asEntityId(id) });
    const source = { id: asUuid("88888888-8888-4888-8888-888888888888"), grantingRef: ref("druid"), ability: "wis" as const, knownSpellRefs: [ref("bordao-mistico")], preparedSpellRefs: [ref("cure-wounds")], spellbookRefs: [], resourcePoolIds: [] };
    const spellOptions = [
      { ref: ref("bordao-mistico"), name: "Bordão Místico", level: 0, school: "transmutation", ritual: false, concentration: false },
      { ref: ref("cure-wounds"), name: "Curar Ferimentos", level: 1, school: "evocation", ritual: false, concentration: false },
    ];
    const mounted = await mount(<CharacterSheet character={withCharacter({ castingSources: [source] })} derived={derived} spellOptions={spellOptions} />);
    const cantrips = mounted.container.querySelector('section[aria-label="Truques"]') as HTMLElement;
    const spells = mounted.container.querySelector('section[aria-label="Magias"]') as HTMLElement;
    expect(cantrips.textContent).toContain("Bordão Místico");
    expect(cantrips.textContent).not.toContain("Curar Ferimentos");
    expect(spells.textContent).toContain("Curar Ferimentos");
    expect(spells.textContent).toContain("1º · Evocação");
    await mounted.unmount();
  });

  it("mantém chaves distintas para a mesma magia concedida por origens diferentes", async () => {
    const rulesetId = minimalCharacter.rulesetRef.id;
    const ref = (id: string) => ({ rulesetId, entityId: asEntityId(id) });
    const spellRef = ref("druidismo");
    const castingSources = [
      { id: asUuid("88888888-8888-4888-8888-888888888888"), grantingRef: ref("druid"), ability: "wis" as const, knownSpellRefs: [spellRef], preparedSpellRefs: [], spellbookRefs: [], resourcePoolIds: [] },
      { id: asUuid("77777777-7777-4777-8777-777777777777"), grantingRef: ref("fairy"), ability: "wis" as const, knownSpellRefs: [spellRef], preparedSpellRefs: [], spellbookRefs: [], resourcePoolIds: [] },
    ];
    const spellOptions = [{ ref: spellRef, name: "Druidismo", level: 0, school: "transmutation", ritual: false, concentration: false }];
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const mounted = await mount(<CharacterSheet character={withCharacter({ castingSources })} derived={derived} spellOptions={spellOptions} />);
    expect(mounted.container.querySelectorAll('section[aria-label="Truques"] ul > li')).toHaveLength(2);
    expect(error.mock.calls.some(([message]) => String(message).includes("same key"))).toBe(false);
    await mounted.unmount();
    error.mockRestore();
  });
});
