# Tradução de fichas de criaturas de D&D 5e (inglês → português do Brasil)

Cada missão é um arquivo JSON com textos de habilidades. Traduza **nome** e **texto** de cada item e grave a saída em outro
arquivo JSON. Use o vocabulário do Livro do Jogador em português. Sem comentários e sem explicações.

## Proibido
Traduzir com script, regex, dicionário ou substituição de palavras (Python, sed, node...). **Cada texto é traduzido por você, frase por frase.**
Texto meio em inglês é recusado, e a missão inteira é descartada quando mais de 25% falha. Use a ferramenta só para ler a entrada, gravar a sua saída e rodar `mission.mjs`.

## Entrada e saída
- Entrada: `[{ "id": "u01", "creature": "Aboleth", "type": "aberration", "kind": "habilidade", "name": "Mucous Cloud", "text": "..." }, ...]`
  `creature` e `type` são só contexto. `kind`: habilidade, ação, ação bônus, reação, ação lendária, ação de covil, efeito regional,
  conjuração, conjuração inata, introdução das ações lendárias. Nos três últimos, `name` é um rótulo fixo (traduza: "Conjuração", etc.).
- Saída: array JSON válido, **mesma ordem e mesmos ids**: `[{ "id": "u01", "name": "...", "text": "..." }]`. Dúvida de termo? Acrescente `"note": "<frase curta>"` só naquele item.

## O que não pode falhar (um script confere; o que falhar volta para a fila)
1. **Números, dados e CDs idênticos**: `2d6 + 4`, `DC 15` → `CD 15`, `+7`, `(3/Day)` → `(3/dia)`. Não some, não arredonde, não troque.
2. **Medidas**: 1 pé = 0,3 m, vírgula decimal. 5 ft = 1,5 m · 10 ft = 3 m · 15 ft = 4,5 m · 20 ft = 6 m · 30 ft = 9 m · 60 ft = 18 m · 90 ft = 27 m · 120 ft = 36 m · 150 ft = 45 m. Milha = 1,5 km. Libra = metade em kg. Faixas: `40/120 ft` → `12/36 m`.
3. **Traduza tudo, na mesma ordem.** Não invente nem omita frases. Preserve quebras de linha e listas. Ordinais: `2nd level` → `2º nível`.
4. Nomes próprios (pessoas, lugares, deuses, nomes de criaturas) não se traduzem. O nome da criatura no texto fica como em `creature`, com artigo ("o aboleth"; "a criatura" se não souber o gênero).
5. Marcações `{@damage 2d6}`, `{@condition poisoned}`, `{@dc 15}`, `{@spell fireball}`: tire a marcação e escreva o texto já traduzido (`2d6`, `envenenado`, `CD 15`, `bola de fogo`).
6. Nomes de magias: nome oficial do Livro do Jogador em português só se tiver certeza; senão, em inglês.
7. Texto de origem truncado ou telegráfico (`dex 12, each creature…`, `mw 4 to hit`): reconstrua o sentido óbvio (`teste de resistência de Destreza CD 12`, `Ataque Corpo-a-Corpo com Arma: +4 para atingir`).
8. Português do Brasil, formal e direto, como num livro de regras.

## Vocabulário
- Hit Points → Pontos de Vida (PV) · saving throw → teste de resistência (`Wisdom saving throw` → teste de resistência de Sabedoria) · ability check → teste de atributo (`Wisdom (Perception) check` → teste de Sabedoria (Percepção))
- DC → CD · advantage → vantagem · disadvantage → desvantagem · attack roll → jogada de ataque · Hit: → Acerto: · Miss: → Erro: · Failure/Success → Falha/Sucesso
- Melee Weapon Attack → Ataque Corpo-a-Corpo com Arma · Ranged Weapon Attack → Ataque à Distância com Arma · Melee/Ranged Spell Attack → Ataque Corpo-a-Corpo/à Distância com Magia · reach → alcance · range → distância
- action → ação · bonus action → ação bônus · reaction → reação · turn → turno · round → rodada · short/long rest → descanso curto/longo · Recharge 5–6 → Recarga 5–6
- spell → magia · cantrip → truque · spell slot → espaço de magia · concentration → concentração · spell save DC → CD de resistência de magia · spellcasting ability → atributo de conjuração · at will → à vontade · /Day → /dia
- target → alvo · creature → criatura · within 30 feet → a até 9 m · hit point maximum → máximo de Pontos de Vida · proficiency bonus → bônus de proficiência · speed → deslocamento
- Dano (sempre "de dano X"): acid ácido · bludgeoning de concussão · cold de frio · fire de fogo · force de energia · lightning elétrico · necrotic necrótico · piercing perfurante · poison de veneno · psychic psíquico · radiant radiante · slashing cortante · thunder trovejante.
- Condições: blinded cego · charmed enfeitiçado · deafened surdo · exhaustion exaustão · frightened amedrontado · grappled agarrado · incapacitated incapacitado · invisible invisível · paralyzed paralisado · petrified petrificado · poisoned envenenado · prone caído · restrained impedido · stunned atordoado · unconscious inconsciente
- Sentidos: darkvision visão no escuro · blindsight percepção às cegas · truesight visão verdadeira · tremorsense sentido sísmico
- legendary action → ação lendária · lair → covil · Legendary Resistance → Resistência Lendária · Magic Resistance → Resistência à Magia · Pack Tactics → Táticas de Matilha · Multiattack → Ataques Múltiplos · Frightful Presence → Presença Aterradora
- Nome de habilidade: traduza para um nome natural (`Mucous Cloud` → `Nuvem de Muco`). Nome próprio ou título: mantenha.
