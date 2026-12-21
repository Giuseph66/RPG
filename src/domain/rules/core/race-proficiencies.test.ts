import { describe, expect, it } from "vitest";
import { asEntityId, asIsoTimestamp, asPackVersion, asRulesetId, asUuid, type Uuid } from "@domain/contracts/ids";
import type { ChoiceSelection } from "@domain/contracts/primitives";
import type { OptionalRuleSelection } from "@domain/contracts/character";
import { loadPhbPtBrLocal2017 } from "@data/rulepacks/phb-ptbr-local-2017";
import { equipmentBundles } from "@data/equipment/bundles";
import { createCharacterDraft, materializeCharacter } from "@domain/character/creation";
import { composeOptionalRuleContent } from "@domain/character/creation/optional-rules";
import { deriveCharacter } from "@domain/rules/derived";

const loaded = loadPhbPtBrLocal2017();
if (!loaded.ok) throw new Error(loaded.error.message);
const pack = loaded.value;
const rulesetRef = { id: asRulesetId("phb-ptbr-local-2017"), version: asPackVersion("1.0.0") };
const ref = (id: string) => ({ rulesetId: rulesetRef.id, entityId: asEntityId(id) });
const pick = (choiceId: string, ids: string[], owner: string): ChoiceSelection => ({ choiceId, selectedIds: ids.map(ref), grantedAtLevel: 1, grantingRef: ref(owner) });
const tasha = asEntityId("tasha-ranger-options");
const cannyOption: OptionalRuleSelection = { supplementId: tasha, optionId: asEntityId("ranger.optional-canny"), selectedFeatureRefs: [ref("ranger.canny"), ref("ranger.roving"), ref("ranger.tireless")] };

function build(input: { race: string; subrace?: string; classId: string; choices: ChoiceSelection[]; canny?: boolean; inventory?: string[] }) {
  let serial = 0;
  const idGenerator = (): Uuid => asUuid(`00000000-0000-4000-8000-${(++serial).toString(16).padStart(12, "0")}`);
  const composed = input.canny ? composeOptionalRuleContent(pack, [tasha], [cannyOption]) : { ok: true as const, value: pack };
  if (!composed.ok) throw new Error(composed.error.message);
  const draft = createCharacterDraft({ id: asUuid("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"), rulesetRef, createdAt: asIsoTimestamp("2024-01-01T00:00:00.000Z"), partial: {
    name: "Teste", raceRef: ref(input.race), ...(input.subrace ? { subraceRef: ref(input.subrace) } : {}),
    ...(input.canny ? { selectedSupplementIds: [tasha], optionalRuleSelections: [cannyOption] } : {}),
    classes: [{ classId: asEntityId(input.classId), level: 1, choices: [] }],
    abilityGeneration: { method: "manual", baseScores: { str: 14, dex: 15, con: 12, int: 10, wis: 14, cha: 8 } },
    choices: input.choices,
  } });
  if (!draft.ok) throw new Error(draft.error.message);
  const made = materializeCharacter({ rulePack: composed.value, equipmentBundles }, draft.value, { idGenerator });
  if (!made.ok) throw new Error(JSON.stringify(made.error));
  const character = { ...made.value.character, inventory: (input.inventory ?? []).map((id, index) => ({ id: asUuid(`00000000-0000-4000-8000-00000000b${String(index).padStart(3, "0")}`), equipmentRef: ref(id), quantity: 1, equippedState: "equipped" as const, notes: "" })) };
  const derived = deriveCharacter(character, pack, { gameTime: { day: 0, hour: 0, minute: 0 }, availableActions: [], tablePolicies: [] });
  if (!derived.ok) throw new Error(derived.error.message);
  return derived.value;
}

describe("proficiências da raça entram na ficha calculada", () => {
  it("Elfo é proficiente em Percepção (Sentidos Aguçados)", () => {
    const sheet = build({ race: "elf", subrace: "wood-elf", classId: "ranger", choices: [pick("ranger.skills", ["stealth", "survival", "nature"], "ranger")] });
    expect(sheet.skills.find((skill) => skill.skill === "perception")).toMatchObject({ proficient: true });
  });

  it("Astuto (Tasha) dobra a Percepção que vem do Elfo", () => {
    const plain = build({ race: "elf", subrace: "wood-elf", classId: "ranger", choices: [pick("ranger.skills", ["stealth", "survival", "nature"], "ranger")] });
    const canny = build({ race: "elf", subrace: "wood-elf", classId: "ranger", canny: true, choices: [
      pick("ranger.skills", ["stealth", "survival", "nature"], "ranger"), pick("ranger.canny.skill", ["perception"], "ranger"), pick("ranger.canny.languages", ["dwarvish", "giant"], "ranger"),
    ] });
    const perception = canny.skills.find((skill) => skill.skill === "perception");
    expect(perception).toMatchObject({ proficient: true, expertise: true });
    // Proficiência dobrada: +2 a mais que a ficha sem o Astuto no 1º nível.
    expect(perception!.modifier.value - plain.skills.find((skill) => skill.skill === "perception")!.modifier.value).toBe(2);
  });

  it("Anão soma proficiência no ataque com machado de batalha (Treinamento de Combate Anão)", () => {
    const sheet = build({ race: "dwarf", subrace: "hill-dwarf", classId: "wizard", choices: [pick("wizard.skills", ["arcana", "history"], "wizard")], inventory: ["battleaxe"] });
    const axe = sheet.attacks.find((attack) => String(attack.sourceRef.entityId) === "battleaxe");
    // Força 14 (+2) + proficiência +2; mago não tem proficiência em armas marciais, só a da raça.
    expect(axe?.attackModifier.value).toBe(4);
  });
});
