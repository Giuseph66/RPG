import { asCentimeters, type SourceRef } from "@domain/contracts/primitives";
import { asEntityId, asRulesetId } from "@domain/contracts/ids";
import type { CreatureStatBlock } from "@domain/creatures";

/** Fonte das criaturas inventadas para a mesa: nenhum livro do projeto traz estes blocos. */
export const HOMEBREW_CREATURE_SOURCE_ID = asRulesetId("criacao-propria-mesa");
const homebrewRef = (section: string): SourceRef => ({ sourceId: HOMEBREW_CREATURE_SOURCE_ID, chapter: "Criação própria da mesa", section });

/**
 * Flagelo de caverna, calibrado entre o dragão vermelho adulto e o ancião do catálogo ampliado.
 * Para um grupo de nível 3 não é uma luta para vencer: é para fugir, negociar ou cair.
 */
export const dragaoVermelhoEscarlate: CreatureStatBlock = {
  id: asEntityId("homebrew-dragao-vermelho-escarlate"), name: "Dragão Vermelho Escarlate", creatureType: "dragon", size: "huge",
  tags: ["criação própria"], alignment: "caótico e mau", armorClass: 21, armorClassNote: "armadura natural",
  hitPoints: { average: 372, hitDice: "24d12+216" },
  speeds: { walkCm: asCentimeters(1200), climbCm: asCentimeters(1200), flyCm: asCentimeters(2400) },
  abilityScores: { str: 29, dex: 10, con: 28, int: 18, wis: 15, cha: 22 },
  savingThrows: { dex: 6, con: 15, wis: 8, cha: 12 }, skills: { perception: 14, stealth: 6 },
  damageImmunities: ["fire", "poison"], conditionImmunities: ["envenenado"],
  senses: [{ kind: "blindsight", rangeCm: asCentimeters(1800) }, { kind: "darkvision", rangeCm: asCentimeters(3600) }, { kind: "passive-perception", description: "24" }],
  passivePerception: 24, languages: ["Comum", "Dracônico"],
  challengeRating: { numerator: 20, denominator: 1 }, experiencePoints: 25000, proficiencyBonus: 6,
  traits: [
    { id: "dragao-escarlate-resistencia-lendaria", name: "Resistência Lendária (3/dia)", description: "Se falhar em uma salvaguarda, o dragão pode escolher passar." },
    { id: "dragao-escarlate-brasa", name: "Brasa no Peito", description: "Antes do Sopro Escarlate, o peito e a garganta do dragão se acendem. Qualquer criatura que o veja percebe que o sopro está vindo." },
  ],
  actions: [
    { id: "dragao-escarlate-multiattack", name: "Ataques Múltiplos", description: "O dragão usa a Presença Aterradora e realiza três ataques: um com a mordida e dois com as garras." },
    { id: "dragao-escarlate-bite", name: "Mordida", description: "Ataque corpo a corpo com arma: +15 para atingir, alcance 4,5 m, um alvo. Acerto: 20 (2d10 + 9) de dano perfurante mais 14 (4d6) de dano de fogo.", attackBonus: 15, reachCm: asCentimeters(450), damage: [
      { formula: { quantity: 2, faces: 10 }, flatBonus: 9, damageType: "piercing" },
      { formula: { quantity: 4, faces: 6 }, damageType: "fire" },
    ] },
    { id: "dragao-escarlate-claw", name: "Garra", description: "Ataque corpo a corpo com arma: +15 para atingir, alcance 3 m, um alvo. Acerto: 16 (2d6 + 9) de dano cortante.", attackBonus: 15, reachCm: asCentimeters(300), damage: [
      { formula: { quantity: 2, faces: 6 }, flatBonus: 9, damageType: "slashing" },
    ] },
    { id: "dragao-escarlate-frightful-presence", name: "Presença Aterradora", description: "Cada criatura à escolha do dragão a até 36 m, ciente dele, faz uma salvaguarda de Sabedoria CD 20 ou fica amedrontada por 1 minuto. Repete a salvaguarda ao fim de cada um dos próprios turnos.", requiresManualResolution: true },
    { id: "dragao-escarlate-breath", name: "Sopro Escarlate", recharge: "5–6", description: "O dragão exala fogo em um cone de 27 m. Cada criatura na área faz uma salvaguarda de Destreza CD 23: sofre 77 (22d6) de dano de fogo se falhar, ou metade se passar.", requiresManualResolution: true, damage: [
      { formula: { quantity: 22, faces: 6 }, damageType: "fire", note: "metade se passar na salvaguarda de Destreza CD 23" },
    ] },
  ],
  legendaryActions: {
    actionsPerTurn: 3,
    description: "O dragão usa uma ação lendária por vez, ao fim do turno de outra criatura, e recupera todas no início do seu turno.",
    actions: [
      { id: "dragao-escarlate-detect", name: "Detectar", description: "Faz um teste de Sabedoria (Percepção)." },
      { id: "dragao-escarlate-tail", name: "Ataque de Cauda", description: "Ataque corpo a corpo com arma: +15 para atingir, alcance 6 m. Acerto: 18 (2d8 + 9) de dano contundente.", attackBonus: 15, reachCm: asCentimeters(600), damage: [{ formula: { quantity: 2, faces: 8 }, flatBonus: 9, damageType: "bludgeoning" }] },
      { id: "dragao-escarlate-wings", name: "Bater de Asas (custa 2)", description: "Criaturas a até 4,5 m fazem salvaguarda de Destreza CD 23 ou sofrem 16 (2d6 + 9) de dano contundente e caem. O dragão pode então voar até metade do deslocamento de voo." },
    ],
  },
  image: { src: "/assets/criaturas/dragao-vermelho-escarlate.webp", origin: "bundled", alt: "Dragão vermelho escarlate de chifres negros e ventre dourado", sourceId: "criacao-propria-mesa", attribution: "Arte própria do projeto" },
  sourceRefs: [homebrewRef("Dragão Vermelho Escarlate")],
  sourceText: { challengeRatingNote: "Bloco inventado para a mesa, sem livro de origem, no porte de um dragão adulto reforçado (ND 20)." },
};

/** Criaturas próprias publicadas em Regras › Criaturas ao lado das do livro. */
export const homebrewCreatures: readonly CreatureStatBlock[] = [dragaoVermelhoEscarlate];
