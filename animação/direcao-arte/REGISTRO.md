# Registro do projeto de animação — ideias, decisões e pendências

Atualizado em 2026-12-16. Este é o ponto de partida para retomar o trabalho.

## 1. Objetivo
- Animação 2D das sessões do RPG de mesa, mostrando os acontecimentos pela perspectiva dos personagens.
- **Fase atual: só identidade visual.** Nada de roteiro, história ou diálogo por enquanto. As pastas `roteiro/` existem, mas estão vazias de propósito.
- Formato futuro: vertical 1080×1920 para redes sociais, mais 16:9 para episódios.

## 2. Decisões tomadas
| Data | Decisão | Quem |
|---|---|---|
| 2026-12-16 | Organização em pastas (`personagens`, `roteiro/{personagens,sessoes}`, `referencias`, `cenarios`, `audio`, `renders`) | usuário + Claude |
| 2026-12-16 | Estilo **B — Illustrated Fantasy Cartoon** aprovado; A e C arquivados | usuário |
| 2026-12-16 | Identidade de cada personagem segue as imagens de referência e as descrições do jogador, o mais fiel possível | usuário |
| 2026-12-16 | Grafia oficial dos nomes = nome dos arquivos (Aerendir, Amom, Bromm, Ceelyn, Iris, Khaeron, Kiran) | usuário |
| 2026-12-16 | Khaeron é bruxo, Kiran é humano, a orelha pontuda do Khaeron nas imagens é ignorada | usuário |
| 2026-12-16 | Monge não conjura: a pose de ação do Kiran é guarda marcial (magia só se uma cena pedir) | usuário |
| 2026-12-16 | Motor próprio em SVG, local, sem API paga nem gerador de imagem externo | Claude, seguindo o brief |

## 3. Personagens (v1.0.0, todos em **rascunho**)
| Personagem | Altura | Espécie | Classe | Traços-chave |
|---|---|---|---|---|
| Kiran | 1,90 | humano | monge | coque grisalho, bigode, túnica bege transpassada, faixa, braçadeiras, medalhão |
| Aerendir | 1,79 | elfo | patrulheiro | capuz levantado, cabelo claro, capa carvão rasgada, arco longo, aljava |
| Amom | 1,78 | tiefling (meio demônio, meio elfo negro) | **não definida** | pele cinza-lavanda, olhos dourados, chifres, cauda, violeta e couro preto |
| Khaeron | 1,78 | humano com pacto demoníaco | bruxo | braço direito mecânico, cicatrizes no esquerdo, cabelo prateado espetado, cachecol vermelho |
| Ceelyn | 1,70 | alta elfa | feiticeira | pele marrom, cachos longos, tiara, vestido violeta com luas, cajado lunar |
| Bromm | 1,50 | anão | druida | barba trançada com contas, verde-musgo com folhas, mangas de lã, escudo nas costas |
| Iris | 1,20 | fada | feiticeira | asas translúcidas, cabelo preto preso, corpete, saia em camadas, varinha |

Detalhes completos: `referencias/PERSONAGENS.md` (o que foi confirmado e o que foi observado nas imagens) e `personagens/<id>/v1.0.0/personagem.json`.

## 4. Feedback do usuário (o que já foi corrigido, para não repetir)
- A mão tem que segurar o item pelo ponto certo: arco pela madeira, nunca pela corda.
- Cotovelo nunca invertido: de perfil, flexão é ângulo negativo; braço erguido de frente leva a mão em direção à cabeça.
- Pescoço sempre visível na vista de frente; o cabelo longo fica atrás do pescoço.
- Orelhas de elfo e fada discretas; de costas ficam sob o cabelo, senão parecem chifres.
- Escudo nas costas aparece de perfil na vista lateral, sem esconder a capa.
- O ombro precisa de uma articulação redonda; sem ela o ombro quebra ao erguer o braço.
- A pele não pode vazar abaixo da sola da bota.
- Arqueiro não tem brilho mágico na mão; cada classe usa a pose de ação dela.
- Marcas no rosto (Khaeron) são sutis: escurecido, não máscara.
- O cabelo pode cair mais sobre o rosto quando a referência mostra isso.
- O que mais agradou: Kiran (o melhor) e Khaeron.

## 5. Como gerar / onde está cada coisa
```
node personagens/gerar-personagens.mjs            # regenera os 7 (estilo B)
node personagens/gerar-personagens.mjs bromm,iris  # só alguns
```
- `personagens/<id>/v1.0.0/`: vistas (SVG e PNG transparente), ficha, 16 expressões, 8 poses, `rig.json`.
- `personagens/escala-do-grupo.png` e `personagens/cena-grupo.png`.
- `rvs/equipment/`: equipamentos da campanha. `rvs/styles/B-illustrated.json`: estilo aprovado.
- Motor: `skill/rpg-visual-studio/scripts/lib/` (Node + Chromium headless + ImageMagick, sem dependências npm).
  - `humanoid.mjs`: rig e vistas.
  - `head.mjs` e `hair.mjs`: rosto, expressões, cabelos e barbas.
  - `outfit.mjs`: roupas, asas, capuz.
  - `equipment.mjs`: itens.
  - `creature.mjs`: quadrúpedes.
  - `environment.mjs` e `scene.mjs`: cenários em 8 camadas e composição.
  - `sheet.mjs`: fichas.
- Propostas A/B/C (histórico): `direcao-arte/propostas/v2/prancha-comparativa.png`.

## 6. Pendências
- [ ] Classe do Amom.
- [ ] Segunda imagem de referência do Kiran (Kiran2 é cópia de Kiran1); costas e laterais dele são proposta.
- [ ] Aprovação de cada personagem (hoje todos em rascunho). Aprovado = não se redesenha; mudanças viram v1.1.0 etc.
- [ ] Referências de estilo do Ether 2050 (@gabriel.cta): nenhuma imagem chegou; o site só tem renders 3D. Se quiser comparar, salvar prints em `referencias/estilo/`.

## 7. Ideias e próximos passos
**Motor e personagens**
- Vista três-quartos (hoje: frente, costas e as duas laterais).
- Saia/vestido deformável que acompanhe as pernas (correr, sentar, ajoelhar) para Ceelyn, Iris e Kiran.
- Arco visível na caminhada do Aerendir (trocar de mão ou trazer para a frente).
- Poses específicas por personagem: druida transformando, bruxo com magia sombria, monge com golpes e chutes.
- Formas Selvagens do Bromm (druida) como criaturas ligadas a ele (o motor já tem quadrúpede, com campo `origem.personagem`).
- Mostrar fenda e adagas da Ceelyn com mais clareza; estrelas também na capa da Iris.
- Validador automático de pose: cotovelo invertido, item fora da mão, pescoço coberto.

**Skill**
- Transformar o motor em skill de verdade: SKILL.md apontando para `scripts/`, schemas JSON, testes (`node:test`), evals, instalação e zip.
- Unificar as duas cópias da skill de instruções (`.claude/skills` e `.codex/skills`) numa fonte só e trocar o caminho fixo do repositório por algo genérico.

**Animação e cenas**
- Animar via rig (`rig.json` tem pivôs): ciclos de caminhada, piscar, troca de boca, com Remotion ou GSAP.
- Cenários da campanha: taverna, masmorra e floresta já existem como base; criar os locais reais das sessões.
- Composições por sessão em 1080×1920, com luz compartilhada (dia, crepúsculo, noite, tocha, mágica).
- Roteiro e sessões: só quando o usuário liberar a fase narrativa.

## 8. Bestiário (2026-12-16)
- Criaturas pedidas: aranha, aranha gigante, lobo, lobo atroz, alce, veado e urso negro. Acrescentadas como proposta: urso marrom, pantera e javali (Formas Selvagens prováveis do Bromm e encontros de floresta).
- Regras visuais vêm do compêndio do app (`docs/fontes/complementos-2026-11/05-manual-dos-monstros-apendice-a.txt`): tamanho, deslocamento e traços.
- Dados em `criaturas/<id>/v1.0.0/criatura.json`; gerador `criaturas/gerar-criaturas.mjs [id]`; ajustes por criatura em `skill/rpg-visual-studio/scripts/lib/criaturas/<id>.mjs` (ganchos em `LEIA-ME.md`).
- Feitas por 10 subagentes em paralelo (um por criatura), com revisão e correções do motor no fim: jarrete das patas traseiras estava invertido, faltava gancho de cauda, as patas da aranha nasciam todas no mesmo ponto, e o enquadramento cortava galhadas.
- Pendências: galhada do alce exagerada (parece leque); patas ainda são cápsulas retas, sem gancho para trocar o formato; a flor lilás no pescoço do urso marrom (referência ao Bromm) precisa de validação; só há vistas laterais.
- Caudas refeitas (pedido do usuário: rabos dos lobos e do javali estavam desconexos). Causa: a raiz ficava acima do dorso, com corte reto aparecendo, e no javali flutuava longe da garupa. Agora a cauda é uma fita afunilada (`fita()` no motor) com a raiz enterrada sob a garupa. Lobos: franja de tufos e ponta escura recortada dentro da própria cauda (`paleta.caudaPonta`); o atroz tem cauda maior e mais eriçada (`forma.caudaEscala`, `caudaPelo`, `caudaLargura`). Javali: rabo curto e fino com pincel de cerdas na cor da crina e raiz própria (gancho `caudaRaiz`).

## 9. Batalha contra o Dragão Vermelho Escarlate (2026-12-22)
- Primeiro filme animado. Pasta `cenas/batalha-dragao-escarlate/`; vídeo em `renders/batalha-dragao-escarlate/`.
- Personagens em `v1.1.0` (dados das fichas do app). Ceelyn de azul arroxeado (mais azul que roxo). Bromm com **varinha** de teixo, não cajado (usuário).
- Dragão próprio em `criaturas/dragao-vermelho-escarlate/` e em Regras › Criaturas do app: ND 20, CA 21, PV 372, imune a fogo e veneno, ações e resistência lendárias. Calibrado entre o dragão vermelho adulto e o ancião do catálogo.
- **Feedback do usuário sobre o roteiro:** final feliz não é obrigatório; dragão tem que ser tenebroso e não pode cair fácil; Aerendir fala pouco; variar as magias da Ceelyn; mostrar nomes de magias, rolagens, PV e resistências (didático).
- Regras de continuidade: Bromm e a forma de urso nunca aparecem juntos; Amom não tem ficha (números estimados, avisados na tela).
- Ainda não aprovado: roteiro novo (derrota, fuga do Aerendir, gancho final), vozes e música.
