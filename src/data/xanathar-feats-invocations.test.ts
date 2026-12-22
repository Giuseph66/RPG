import { describe, expect, it } from "vitest";
import { feats } from "@data/feats/feats";
import { xanatharFeats } from "@data/feats/xanathar";
import { xanatharInvocationFeatures, xanatharInvocationResources } from "@data/invocations";
import { features } from "@data/classes/features";
import { resources } from "@data/classes/features";
import { OPTION_GROUPS } from "@data/evolution/options";

const feat = (id: string) => xanatharFeats.find((entry) => String(entry.id) === id)!;
const invocation = (id: string) => xanatharInvocationFeatures.find((entry) => String(entry.id) === id)!;
const featureById = (id: string) => features.find((entry) => String(entry.id) === id)!;

describe("talentos raciais de Xanathar — completude", () => {
  it("tem 15 talentos, sem colisão de id ou nome com o Livro do Jogador", () => {
    expect(xanatharFeats).toHaveLength(15);
    const phb = feats.filter((entry) => !xanatharFeats.includes(entry));
    expect(new Set(phb.map((entry) => entry.name.toLowerCase())).size).toBe(phb.length);
    for (const entry of xanatharFeats) {
      expect(phb.some((other) => other.id === entry.id || other.name.toLowerCase() === entry.name.toLowerCase())).toBe(false);
    }
  });

  it("Constituição infernal concede CON +1 e resistências a frio e veneno", () => {
    const grants = feat("talento-constituicao-infernal").grants;
    expect(grants.some((grant) => grant.target.kind === "ability-score" && grant.target.ability === "con" && grant.operator === "add" && grant.value.kind === "number" && grant.value.amount === 1)).toBe(true);
    const resisted = grants.filter((grant) => grant.operator === "grant-resistance").map((grant) => (grant.value.kind === "damage-type" ? grant.value.damageType : undefined));
    expect(resisted.sort()).toEqual(["cold", "poison"]);
    expect(grants.some((grant) => grant.target.kind === "custom")).toBe(true);
  });

  it("Agachamento ágil soma 1,5 m ao deslocamento e escolhe Acrobacia ou Atletismo", () => {
    const entry = feat("talento-agachamento-agil");
    const speed = entry.grants.find((grant) => grant.target.kind === "speed");
    expect(speed?.operator).toBe("add");
    expect(speed?.value).toEqual({ kind: "number", amount: 150 });
    const skill = entry.choices.find((choice) => choice.kind === "skill-proficiency");
    expect(skill?.optionSet.kind === "explicit" && skill.optionSet.options.map((option) => String(option.entityId))).toEqual(["acrobatics", "athletics"]);
  });

  it("Prodígio declara perícia, ferramenta, idioma e especialização", () => {
    expect(feat("talento-prodigio").choices.map((choice) => choice.kind).sort()).toEqual(["expertise", "language", "skill-proficiency", "tool-proficiency"]);
  });

  it("Fortitude anã mantém escolha única de CON (não duplica o aumento)", () => {
    const entry = feat("talento-fortitude-ana");
    expect(entry.choices).toHaveLength(1);
    expect(entry.grants.some((grant) => grant.target.kind === "ability-score")).toBe(false);
  });

  it("cada talento mantém texto de resumo para o compêndio", () => {
    for (const entry of xanatharFeats) expect(entry.grants.some((grant) => grant.target.kind === "custom" && grant.operator === "annotate")).toBe(true);
  });
});

describe("invocações de Xanathar — requisitos, maldição e concessões", () => {
  const base = OPTION_GROUPS.find((group) => group.id === "invocation")!.options;

  it("tem 14 invocações sem duplicar nome nem id das invocações do Livro do Jogador", () => {
    expect(xanatharInvocationFeatures).toHaveLength(14);
    const xanatharNames = new Set(xanatharInvocationFeatures.map((entry) => entry.name.toLowerCase()));
    const phbOptions = base.filter((option) => !xanatharNames.has(option.name.toLowerCase()));
    expect(base.length - phbOptions.length).toBe(14);
    expect(new Set(base.map((option) => option.name.toLowerCase())).size).toBe(base.length);
    expect(new Set(base.map((option) => option.id)).size).toBe(base.length);
  });

  it("as invocações de maldição aceitam Bruxaria, Maldição da Lâmina Maldita ou Sinal de Mau Agouro", () => {
    for (const id of ["invocacao-maldicao-enlouquecedora", "invocacao-maldicao-incansavel"]) {
      const merged = featureById(id).eligibility;
      const anyOf = merged.find((prerequisite) => prerequisite.kind === "any-of");
      expect(anyOf?.kind === "any-of" && anyOf.options).toEqual([
        expect.objectContaining({ kind: "knows-spell", spellRef: expect.objectContaining({ entityId: "bruxaria" }) }),
        expect.objectContaining({ kind: "has-feature", featureRef: expect.objectContaining({ entityId: "the-hexblade.xanathar.feature-level-1-2" }) }),
        expect.objectContaining({ kind: "has-feature", featureRef: expect.objectContaining({ entityId: "invocation.sign-of-ill-omen" }) }),
      ]);
    }
    expect(featureById("invocacao-maldicao-enlouquecedora").eligibility.find((prerequisite) => prerequisite.kind === "min-class-level")).toMatchObject({ level: 5 });
    expect(featureById("invocacao-maldicao-incansavel").eligibility.find((prerequisite) => prerequisite.kind === "min-class-level")).toMatchObject({ level: 7 });
  });

  it("a ficha não carrega requisito em texto livre que duplique os estruturados", () => {
    for (const entry of xanatharInvocationFeatures) expect(entry.eligibility.some((prerequisite) => prerequisite.kind === "custom")).toBe(false);
    for (const entry of xanatharInvocationFeatures) {
      const merged = featureById(String(entry.id)).eligibility;
      expect(merged.some((prerequisite) => prerequisite.kind === "custom")).toBe(false);
      const levels = merged.filter((prerequisite) => prerequisite.kind === "min-class-level");
      expect(levels.length).toBeLessThanOrEqual(1);
    }
  });

  it("requisitos de pacto, nível e truque ficam estruturados", () => {
    expect(featureById("invocacao-destruicao-mistica").eligibility).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "min-class-level", level: 5 }), expect.objectContaining({ kind: "has-feature" })]));
    expect(featureById("invocacao-aperto-de-hadar").eligibility).toEqual([expect.objectContaining({ kind: "knows-spell" })]);
    expect(featureById("invocacao-sudario-das-sombras").eligibility).toEqual([expect.objectContaining({ kind: "min-class-level", level: 15 })]);
  });

  it("ativação e custo refletem o texto da fonte", () => {
    expect(invocation("invocacao-maldicao-enlouquecedora").activation.kind).toBe("bonus-action");
    expect(invocation("invocacao-maldicao-incansavel").activation.kind).toBe("bonus-action");
    expect(invocation("invocacao-manto-de-moscas").activation.kind).toBe("bonus-action");
    expect(invocation("invocacao-olhar-fantasmagorico").activation.kind).toBe("action");
    expect(invocation("invocacao-tumulo-de-levisto").activation.kind).toBe("reaction");
    expect(invocation("invocacao-tumulo-de-levisto").resourceCosts).toHaveLength(1);
  });

  it("concede Respirar na Água, Movimentação Livre e Invisibilidade com Carisma", () => {
    const spellOf = (id: string) => invocation(id).effects.find((effect) => effect.kind === "grants-spell");
    expect(spellOf("invocacao-dadiva-das-profundezas")).toMatchObject({ spellRef: { entityId: "respirar-na-agua" }, resourceRef: expect.anything() });
    expect(spellOf("invocacao-fuga-do-escapista")).toMatchObject({ spellRef: { entityId: "movimentacao-livre" }, resourceRef: expect.anything() });
    expect(spellOf("invocacao-sudario-das-sombras")).toMatchObject({ spellRef: { entityId: "invisibilidade" } });
    expect(spellOf("invocacao-sudario-das-sombras")).not.toHaveProperty("resourceRef");
    for (const id of ["invocacao-dadiva-das-profundezas", "invocacao-fuga-do-escapista", "invocacao-sudario-das-sombras"]) expect(invocation(id).spellcastingSource?.ability).toBe("cha");
  });

  it("recursos de invocação estão no pacote e recarregam conforme a fonte", () => {
    for (const resource of xanatharInvocationResources) expect(resources).toContain(resource);
    const recovery = (id: string) => xanatharInvocationResources.find((resource) => String(resource.id) === `${id}.use`)?.recoveryTriggers.map((trigger) => trigger.kind);
    expect(recovery("invocacao-dadiva-das-profundezas")).toEqual(["long-rest"]);
    expect(recovery("invocacao-tumulo-de-levisto")).toEqual(["short-rest", "long-rest"]);
  });

  it("mantém o primeiro efeito narrativo exigido pelo teste existente", () => {
    for (const entry of xanatharInvocationFeatures) expect(entry.effects[0]?.kind).toBe("narrative");
  });
});
