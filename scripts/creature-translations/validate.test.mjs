import test from "node:test";
import assert from "node:assert/strict";
import { validateUnit } from "./validate.mjs";

const src = (text) => ({ id: "u", name: "Bite", text });
const ok = (text, translation) => validateUnit(src(text), { id: "u", name: "Mordida", text: translation });

test("aceita tradução fiel, com pés convertidos para metros", () => {
  const result = ok("Melee Weapon Attack: +5 to hit, reach 10 ft., one target. Hit: 7 (1d8 + 3) piercing damage.", "Ataque Corpo-a-Corpo com Arma: +5 para atingir, alcance 3 m, um alvo. Acerto: 7 (1d8 + 3) de dano perfurante.");
  assert.deepEqual(result, { ok: true, issues: [] });
});

test("pega número trocado, dado errado e CD perdida", () => {
  const result = ok("The target must succeed on a DC 15 Wisdom saving throw or take 2d6 fire damage.", "O alvo deve passar num teste de resistência de Sabedoria CD 13 ou sofrer 2d8 de dano de fogo.");
  assert.equal(result.ok, false);
  assert.match(result.issues.join("|"), /número-faltando:2d6,15/);
  assert.match(result.issues.join("|"), /número-sobrando:2d8,13/);
});

test("pega medida convertida errada (30 pés são 9 m, não 10 m)", () => {
  const result = ok("It can fly up to 30 feet and see 120 feet away, plus a 5-foot step.", "Ela voa até 10 m e enxerga a 36 m, mais um passo de 1,5 m e um monte de texto extra para não acusar tamanho.");
  assert.match(result.issues.join("|"), /medida-errada\(meters\):esperava 9/);
});

test("pega texto igual ao original, marcação esquecida e inglês demais", () => {
  assert.match(ok("It can bite.", "It can bite.").issues.join("|"), /igual-ao-original/);
  assert.match(ok("Deals 2d6 damage.", "Causa {@damage 2d6} de dano.").issues.join("|"), /marcação-ou-unidade/);
  assert.match(ok("The ogre hits the target with its club and the target must obey.", "The ogre hits the target with its club and the target must obey, o resto.").issues.join("|"), /inglês-sobrando/);
});

test("milhas e libras viram km e kg", () => {
  const result = ok("It can sense creatures within 2 miles and carry 100 lb. of weight easily.", "Ela sente criaturas a até 3 km e carrega 50 kg de peso com facilidade total.");
  assert.deepEqual(result, { ok: true, issues: [] });
});

test("faixas com barra (40/120 ft → 12/36 m), ordinais por extenso e fragmentos curtos não são erro", () => {
  assert.deepEqual(ok("It tosses a bead. rw 7 to hit, range 40/120 ft. The target suffers one effect.", "Ela arremessa uma esfera. Ataque à Distância com Arma: +7 para acertar, distância 12/36 m. O alvo sofre um efeito."), { ok: true, issues: [] });
  assert.deepEqual(ok("1st time it hits the target, the target is slowed.", "Na primeira vez que acerta o alvo, o alvo fica lento."), { ok: true, issues: [] });
  assert.deepEqual(ok("m 4, reach 5 ft. 12 (3d6 + 2) Acid damage.", "Ataque Corpo-a-Corpo com Arma: +4, alcance 1,5 m. 12 (3d6 + 2) de dano de ácido."), { ok: true, issues: [] });
});

test("ordinais em português (2º) e 'footwide' colado na fonte não são erro", () => {
  assert.deepEqual(ok("A spell of 2nd level or lower, up to 5th level.", "Uma magia de 2º nível ou inferior, até o 5º nível, e mais um pouco de texto."), { ok: true, issues: [] });
  assert.deepEqual(ok("Each creature in a 60-foot-long, 5-footwide Line takes 45 (10d8) Fire damage.", "Cada criatura numa Linha de 18 m de comprimento e 1,5 m de largura sofre 45 (10d8) de dano de fogo."), { ok: true, issues: [] });
});

test("polegadas viram centímetros e '1+' vira 'pelo menos um'", () => {
  assert.deepEqual(ok("It can move through a space as narrow as 1 inch wide without squeezing.", "Ela pode passar por um espaço de apenas 2,5 cm de largura sem se espremer."), { ok: true, issues: [] });
  assert.deepEqual(ok("Advantage on attacks if 1+ ally is within 5 ft. of the target.", "Vantagem em ataques se pelo menos um aliado estiver a até 1,5 m do alvo."), { ok: true, issues: [] });
});

test("pega tradução por substituição de palavras, meio inglês meio português", () => {
  const result = ok("While in sunlight, or if it takes 10 or more radiant damage in a single turn, the brute has disadvantage on ability checks.", "While in sunlight, or if it sofre 10 or more radiant de dano in a single turn, the brute has disadvantage on ability checks.");
  assert.match(result.issues.join("|"), /inglês-sobrando/);
  assert.match(ok("When the Lion has less than half his maximum hit points he attacks.", "When o Lion has less than half his maximum pontos de vida he ataque novamente.").issues.join("|"), /inglês-sobrando/);
});

test("nomes de magias e nomes próprios em inglês continuam valendo", () => {
  assert.deepEqual(ok("The archmage casts Globe of Invulnerability or Cloud of Daggers once per day.", "O arquimago conjura Globe of Invulnerability ou Cloud of Daggers uma vez por dia."), { ok: true, issues: [] });
});

