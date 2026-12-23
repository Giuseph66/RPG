# Dublagem e cenas a partir de roteiro

## Quem decide o quê
O usuário entrega o roteiro. Transforme-o em planos, falas, cartas e sons sem mudar história, falas ou desfecho. Se algo conflitar com a ficha ou as regras, avise e proponha; não troque por conta própria. Leia `personagens/<id>/v<atual>/personagem.json` (`ficha`, `combate`, `interpretacao`) antes de animar.

## Revisar uma dublagem existente
Use a V5 da Batalha do Dragão Escarlate como referência de som aprovada pelo usuário. Consulte [remontagem-v5.md](../../../../skill/rpg-visual-studio/references/remontagem-v5.md) antes de regravar. O guia preserva o processo, as tomadas e a mixagem exata. O elenco proposto para gravação futura é diferente do áudio aprovado.

Ouça o vídeo, depois as falas isoladas e as audições. Preserve as boas interpretações, corrija só os trechos problemáticos e compare o resultado no MP4. A remontagem local reutiliza arquivos e dispensa chave, API e novos créditos. Se faltar interpretação ou texto, identifique os IDs a regravar e respeite a autorização de gasto vigente.

## Dublagem (local, gratuita)
VoiceStudio 0.6.2 instalado na máquina do usuário. O motor OmniVoice GGUF Q4_K_M usa a Intel Iris Xe via Vulkan e pode ser executado diretamente, mesmo com a interface fechada. Para testes de fala inédita, consulte [voicestudio-local.md](../../../../skill/rpg-visual-studio/references/voicestudio-local.md). Mantenha as vozes de cada personagem consistentes, use os WAVs aprovados e preserve a mixagem V5. Quando usar o motor local, execute uma geração por vez e deixe o processo encerrar para liberar memória. Se iniciar a interface ou servidor exclusivamente para uma tarefa, encerre após terminar; preserve sessões abertas pelo usuário.

Kokoro-82M gera a voz-base em português do Brasil; Qwen3-TTS 1.7B Base grava as falas com ela; faster-whisper confere. As vozes são sintéticas: não clone pessoas reais sem consentimento.

- Vozes do elenco: `personagens/vozes/vozes.json` (voz, tom, velocidade) e `personagens/vozes/amostras/`. São as mesmas em todas as cenas. Personagem novo: acrescente ali e rode `vozes_base.py`.
- Falas da cena: `cenas/<cena>/vozes/falas.json`, `[[id, personagem, texto], ...]`.

```bash
cd animação; K=skill/rpg-visual-studio/scripts/voz; V=~/.cache/rpg-vozes; export HF_HOME=$V/hf HF_HUB_OFFLINE=1
$K/instalar.sh                                                             # só na primeira vez (sem HF_HUB_OFFLINE)
$V/kokoro/venv/bin/python $K/vozes_base.py personagens/vozes [ids]         # só para voz nova ou alterada
$V/venv/bin/python $K/gravar.py personagens/vozes cenas/<cena>/vozes [ids] # só regrava texto novo
$V/venv/bin/python $K/conferir.py cenas/<cena> <video.mp4>                 # áudio do vídeo FINAL
```

Cuidados aprendidos:
- Meça o tom: homem 85–150 Hz, mulher 160–210 Hz. Só a fada (Iris) é aguda. O `VoiceDesign` do Qwen saiu com sotaque estrangeiro e vozes finas; não use.
- Palavra embolada se resolve melhor reescrevendo a frase do que repetindo a tomada. Em roteiro do usuário, peça antes de trocar o texto.
- Preserve o grave do dragão local já processado. Para Callum da V4, a V5 aplicou pitch 0,946 uma vez sobre os WAVs de entrada. Evite somar dois tratamentos.
- Confira sempre o mp4 final; a mixagem já saiu sem vozes uma vez. Reconhecimento de fala não julga sotaque nem emoção: quem aprova é o usuário.

## ElevenLabs (preferida pelo usuário: menos monótona)
- `audicao_eleven.py` testa vozes, `gravar_eleven.py ... --gravar` grava, `--conta` mostra o saldo. Chave em `.env` (`ELEVENLABS_API_KEY`), nunca no Git. Comandos no `LEIA-ME.md` da cena.
- Custo: 1 crédito por caractere, contando marcas como `[shouting]`. Filme de 40 falas: cerca de 1.200. Uma conta só; não juntar contas grátis.
- Plano grátis: só vozes prontas pela API. Voz da biblioteca devolve 402. Publicar: sem fim comercial e com crédito a elevenlabs.io.
- `eleven_v4` não aceita velocidade: `velocidade` e `grave` são aplicados no computador. `[whispers]` engoliu consoantes na voz do dragão.

## Cena
Modelo: `cenas/batalha-dragao-escarlate/` (veja `LEIA-ME.md`). Reaproveite `palco.mjs`, `fx.mjs`, `hud.mjs`, `cenario.mjs`, `render.mjs` e `som.py`.

- Boca visível: close de quem fala ao lado da legenda, com a boca seguindo o envelope da voz.
- Quem anda para a esquerda usa `-x` no ciclo de passos; senão as pernas andam para trás.
- Bromm e a forma de urso nunca aparecem juntos.
- Didático: magia, dados, PV e resistência em cartas, sem tapar a ação.
- Confira as contas: PV, dano, imunidade, resistência e morte por dano massivo.
- Antes do render completo, veja quadros de amostra de cada plano; depois, 0 erros e nenhuma carta sobre o título.
- Vertical (Reels): `render.mjs --vertical`, com enquadramento por plano em `vertical.mjs`. Ação em cima, cartas sobre o chão, fala e grupo abaixo; nada importante nos 220 px do topo, nos 300 px de baixo nem na borda direita. Reveja a folha de contato: carta alta costuma tapar os heróis.
- O mp4 original passa de 100 MB. Para o GitHub, gere `*-leve.mp4` (crf 23).
