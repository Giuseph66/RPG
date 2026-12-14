import { describe, expect, it, vi } from "vitest";

import type { Character } from "@domain/contracts/character";
import { minimalCharacter } from "@domain/contracts/fixtures";
import { asEntityId, asRulesetId, asUuid } from "@domain/contracts/ids";
import { click, fireEvent, mount } from "@components/ui/testUtils";

import { ArcaneRecoveryControl } from "./ArcaneRecoveryControl";
import { WizardBookManagerModal, WizardGrimoire } from "./WizardBook";
import type { SheetSpellOption } from "./types";
import type { WizardBookSummary } from "./wizard-book-adapter";
import { ARCANE_RECOVERY_ID } from "./wizard-book-adapter";

const rulesetId = asRulesetId("phb-ptbr-local-2017");
const option = (id: string, name: string, level: number, extra: Partial<SheetSpellOption> = {}): SheetSpellOption => ({ ref: { rulesetId, entityId: asEntityId(id) }, name, level, school: "evocation", ritual: false, concentration: false, classes: ["wizard"], ...extra });
const options = [option("misseis-magicos", "Mísseis Mágicos", 1), option("detectar-magia", "Detectar Magia", 1, { school: "divination", ritual: true }), option("bola-de-fogo", "Bola de Fogo", 3), option("escudo", "Escudo", 1)];
const byId = new Map(options.map((entry) => [String(entry.ref.entityId), entry]));
const entry = (spellId: string, level: number, extra: Partial<WizardBookSummary["learned"][number]> = {}) => ({ spellId, level, ritual: false, prepared: false, origin: "learned" as const, ...extra });

const summary = (patch: Partial<WizardBookSummary> = {}): WizardBookSummary => ({
  sourceId: asUuid("00000000-0000-4000-8000-000000000001"),
  wizardLevel: 3,
  maxCircle: 2,
  learned: [entry("detectar-magia", 1, { ritual: true }), entry("escudo", 1, { prepared: true })],
  copied: [],
  legacy: [],
  prepared: [entry("escudo", 1, { prepared: true })],
  rituals: [entry("detectar-magia", 1, { ritual: true })],
  learnQuota: { used: 2, max: 10 },
  prepareLimit: 4,
  preparedCount: 1,
  orphanPrepared: [],
  cantrips: { known: 3, expected: 3 },
  ...patch,
});

const text = (root: ParentNode) => root.textContent ?? "";
const dialog = () => document.querySelector('[role="dialog"]') as HTMLElement;
const byLabel = (root: ParentNode, label: string) => root.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;

describe("WizardGrimoire", () => {
  it("mostra ritual não preparado, separa aprendidas e filtra por nome", async () => {
    const { container, unmount } = await mount(<WizardGrimoire summary={summary()} options={byId} />);
    try {
      expect(text(container)).toContain("Detectar Magia");
      expect(text(container)).toContain("Ritual · sem preparar");
      expect(text(container)).toContain("Aprendidas 2/10");
      const search = container.querySelector('input[type="search"]') as HTMLInputElement;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(search, "escudo");
      await fireEvent(search, new Event("input", { bubbles: true }));
      expect(text(container)).toContain("Escudo");
      expect(text(container)).not.toContain("Detectar Magia");
    } finally { await unmount(); }
  });

  it("avisa quando os truques divergem da tabela, sem editar", async () => {
    const { container, unmount } = await mount(<WizardGrimoire summary={summary({ cantrips: { known: 2, expected: 3 } })} options={byId} />);
    try { expect(text(container)).toContain("Truques de Mago: 2/3 — divergente"); } finally { await unmount(); }
  });
});

describe("WizardBookManagerModal", () => {
  const render = (patch: Partial<WizardBookSummary> = {}, props: { onOperate?: (id: string, kind: string) => string; specialistSchool?: string } = {}) => mount(
    <WizardBookManagerModal open onClose={() => undefined} summary={summary(patch)} wizardOptions={options} specialistSchool={props.specialistSchool} canEdit onOperate={(props.onOperate ?? (() => "ok")) as never} />,
  );

  it("oferece só magias dentro do círculo da tabela do mago e mostra custo/tempo explícitos", async () => {
    const { unmount } = await render({}, { specialistSchool: "evocation" });
    try {
      expect(text(dialog())).toContain("Mísseis Mágicos");
      expect(text(dialog())).not.toContain("Bola de Fogo");
      expect(text(dialog())).toContain("Cópia sugerida: 1 h e 25 po (metade, escola do mago)");
      expect(text(dialog())).toContain("nada é debitado automaticamente");
    } finally { await unmount(); }
  });

  it("prepara, copia e aprende pela ficha atual", async () => {
    const onOperate = vi.fn(() => "feito");
    const { unmount } = await render({}, { onOperate });
    try {
      await click(byLabel(dialog(), "Preparar Detectar Magia"));
      await click(byLabel(dialog(), "Copiar Mísseis Mágicos"));
      await click(byLabel(dialog(), "Aprender Mísseis Mágicos"));
      expect(onOperate.mock.calls).toEqual([["detectar-magia", "prepare"], ["misseis-magicos", "copy"], ["misseis-magicos", "learn"]]);
      expect(text(dialog())).toContain("feito");
    } finally { await unmount(); }
  });

  it("com a cota cheia só permite copiar", async () => {
    const { unmount } = await render({ learnQuota: { used: 10, max: 10 } });
    try {
      const learn = byLabel(dialog(), "Aprender Mísseis Mágicos");
      expect(learn.disabled || learn.getAttribute("aria-disabled") === "true").toBe(true);
      expect(byLabel(dialog(), "Copiar Mísseis Mágicos")).toBeTruthy();
    } finally { await unmount(); }
  });

  it("no limite de preparação bloqueia preparar mas deixa desmarcar", async () => {
    const { unmount } = await render({ prepareLimit: 1, preparedCount: 1 });
    try {
      const prepare = byLabel(dialog(), "Preparar Detectar Magia");
      expect(prepare.disabled || prepare.getAttribute("aria-disabled") === "true").toBe(true);
      expect(byLabel(dialog(), "Desmarcar Escudo")).toBeTruthy();
    } finally { await unmount(); }
  });

  it("repara ficha antiga: preparada fora do grimório só entra após aprender/copiar explícito, ou é desmarcada", async () => {
    const onOperate = vi.fn(() => "ok");
    const { unmount } = await render({ orphanPrepared: [entry("bola-de-fogo", 3, { prepared: true, origin: "legacy" })] }, { onOperate });
    try {
      expect(text(dialog())).toContain("Reparar ficha");
      expect(text(dialog())).not.toContain("Incluir no grimório");
      expect(onOperate).not.toHaveBeenCalled();
      await click(byLabel(dialog(), "Copiar Bola de Fogo (preparada)"));
      await click(byLabel(dialog(), "Aprender Bola de Fogo (preparada)"));
      await click(byLabel(dialog(), "Desmarcar Bola de Fogo (preparada)"));
      expect(onOperate.mock.calls).toEqual([["bola-de-fogo", "copy"], ["bola-de-fogo", "learn"], ["bola-de-fogo", "unprepare"]]);
    } finally { await unmount(); }
  });

  it("marca magia sem origem registrada como 'Origem anterior'", async () => {
    const legacy = entry("escudo", 1, { prepared: true, origin: "legacy" });
    const { unmount } = await render({ learned: [], legacy: [legacy], learnQuota: { used: 1, max: 10 } });
    try { expect(text(dialog())).toContain("Origem anterior"); } finally { await unmount(); }
  });
});

describe("ArcaneRecoveryControl", () => {
  const uuid = (n: number) => asUuid(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`);
  const character = (spent = 0): Character => ({
    ...minimalCharacter,
    classes: [{ classId: asEntityId("wizard"), level: 3 } as Character["classes"][number]],
    resources: [{ id: uuid(9), definitionRef: { rulesetId, entityId: asEntityId(ARCANE_RECOVERY_ID) }, spent } as Character["resources"][number]],
    spellSlots: [{ poolId: uuid(10), kind: "spellcasting", slotLevel: 1, spent: 1 }, { poolId: uuid(11), kind: "spellcasting", slotLevel: 2, spent: 1 }],
  });

  it("só recupera depois de confirmar o descanso curto e dentro do orçamento", async () => {
    const onRestore = vi.fn(() => "feito");
    const { container, unmount } = await mount(<ArcaneRecoveryControl character={character()} canEdit onRestore={onRestore} />);
    try {
      const boxes = [...container.querySelectorAll('input[type="checkbox"]')] as HTMLInputElement[];
      const action = container.querySelector("button") as HTMLButtonElement;
      expect(action.disabled).toBe(true);
      await click(boxes[0]!); // confirma o descanso curto
      await click(boxes[1]!); // 1º círculo
      await click(boxes[2]!); // 2º círculo: soma 3 > orçamento 2
      expect(container.textContent).toContain("somam 3");
      expect((container.querySelector("button") as HTMLButtonElement).disabled).toBe(true);
      await click(boxes[1]!);
      expect((container.querySelector("button") as HTMLButtonElement).disabled).toBe(false);
      await click(container.querySelector("button")!);
      expect(onRestore).toHaveBeenCalledWith({ shortRestConfirmed: true, poolIds: [uuid(11)], capacity: 1 });
    } finally { await unmount(); }
  });

  it("não oferece nada quando já foi usada hoje", async () => {
    const { container, unmount } = await mount(<ArcaneRecoveryControl character={character(1)} canEdit onRestore={() => "x"} />);
    try {
      expect(container.textContent).toContain("usada hoje");
      expect(container.querySelector("button")).toBeNull();
    } finally { await unmount(); }
  });
});
