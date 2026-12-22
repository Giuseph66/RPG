# Personagens da campanha — assets 2D

Gerados por `gerar-personagens.mjs` com o motor em `../skill/rpg-visual-studio/scripts/lib/`.
Estilo de traço: **B — Illustrated Fantasy Cartoon** (provisório; troca com `--estilo A-simple-cutout` ou `--estilo C-atmospheric`).

```bash
node gerar-personagens.mjs                 # todos
node gerar-personagens.mjs bromm,iris      # só alguns
```

## Estrutura

```
personagens/
├── <id>/v<versão>/       (atual: v1.1.0; v1.0.0 fica intacta)
│   ├── personagem.json   identidade visual (fonte da verdade, versionada)
│   ├── vistas/           frente, costas, lado-dir, lado-esq (SVG modular + PNG transparente)
│   ├── ficha.svg/png     vistas, silhueta, expressões, altura, paleta, notas
│   ├── expressoes.*      16 expressões
│   ├── poses.*           8 poses
│   └── rig.json          juntas e pivôs (para animar peça por peça)
├── escala-do-grupo.png   os 7 na mesma escala
├── cena-grupo.png        os 7 numa cena 16:9
└── relatorio-geracao.json
../rvs/equipment/         equipamentos da campanha (arco, cajado lunar, varinha...)
```

## Regras de continuidade

- `personagem.json` → `fontes` diz de onde vem cada traço: `confirmado` (jogador), `referencia` (imagem), `proposta` (inventado, provisório), `desconhecido`.
- Mudança aprovada = nova pasta `vX.Y.Z`; versões anteriores ficam intactas.
- Aprovação atual de todos: **rascunho**.

## Limitações conhecidas

- Vista três-quartos não implementada.
- Saias e vestidos longos (Ceelyn, Iris, Kiran) são peça rígida do tronco: em poses de pernas abertas (correr, sentar, ajoelhar) a saia não acompanha as pernas.
- Asas, capuz levantado e cabelos longos têm vista lateral simplificada.
- Kiran tem só uma imagem de referência; costas e laterais dele são proposta.

## Vozes

As vozes do elenco ficam em `vozes/` (`vozes.json` e `amostras/`) e valem para todas as cenas. Como gravar: `../.claude/skills/rpg-visual-studio/references/dublagem-e-cenas.md`.
