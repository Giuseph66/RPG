# Referências da campanha Fora do Abismo

Quando o usuário pedir “organize o enredo de Iris” e entregar a transcrição de um jogador, registre a história pela perspectiva daquele personagem. Preserve o que ele percebeu, pensou, sentiu e decidiu em cada momento. O roteiro coletivo e os vídeos serão produzidos em outra etapa, a pedido do usuário.

## Escolha o personagem

Abra o índice de [Aerendir](Aerendir/Enredo/README.md), [Amom](Amom/Enredo/README.md), [Bromm](Bromm/Enredo/README.md), [Ceelyn](Ceelyn/Enredo/README.md), [Iris](Iris/Enredo/README.md), [Khaeron](Khaeron/Enredo/README.md) ou [Kiran](Kiran/Enredo/README.md). Consulte [PERSONAGENS.md](PERSONAGENS.md) para grafias e referências visuais. Se a identidade do narrador estiver ambígua, confirme antes de atribuir o relato. Um personagem mencionado pode ser apenas alguém que o narrador encontrou.

Exemplo da estrutura de Iris. Os arquivos de transcrição, antecedentes e pendências surgem quando houver conteúdo.

```text
Iris/
├── Imagem/
│   ├── Iris1.jpeg
│   └── Iris2.jpeg
└── Enredo/
    ├── README.md
    ├── Transcrições/
    │   └── 001.txt
    ├── antecedentes.md
    ├── pendencias.md
    └── Sessões/
        ├── 01-ataque-de-leilon/relato.md
        ├── 02-fuga-da-prisao/relato.md
        └── … até 10-morthaz-o-barqueiro/relato.md
```

## Sessões confirmadas pelo mestre

| Nº | Nome no painel | Pasta dentro de `Enredo/Sessões/` |
|---|---|---|
| 01 | Ataque de Leilon | `01-ataque-de-leilon` |
| 02 | Fuga da Prisão | `02-fuga-da-prisao` |
| 03 | Perdidos | `03-perdidos` |
| 04 | Vamos para Navalha! | `04-vamos-para-navalha` |
| 05 | Ariel, a Inquisidora | `05-ariel-a-inquisidora` |
| 06 | Um trabalho peculiar | `06-um-trabalho-peculiar` |
| 07 | Monte Othrys | `07-monte-othrys` |
| 08 | Cobrança “Amigável” | `08-cobranca-amigavel` |
| 09 | Audiência com Cronos | `09-audiencia-com-cronos` |
| 10 | Morthaz, o Barqueiro | `10-morthaz-o-barqueiro` |

Cada pasta é um espaço reservado. O número de presentes no painel não identifica os participantes. Mantenha **Aguardando relato** se o jogador não abordou a sessão. Use **Ausência confirmada** somente com fonte explícita. Se o personagem soube de eventos depois, registre quando soube e de quem.

## Como organizar uma transcrição

1. **Guarde primeiro o TXT bruto.** O usuário fornece a transcrição em `.txt`. Não solicite áudio. Copie o arquivo integralmente para `Enredo/Transcrições/NNN.txt` do personagem, usando o próximo número livre a partir de `001.txt`. A numeração identifica o arquivo recebido, independentemente de quantas sessões ele cobre. Confira se a cópia é idêntica byte a byte. Preserve codificação, quebras de linha, erros, repetições e marcações de tempo. Não acrescente cabeçalhos nem edite o TXT. Se já houver uma cópia idêntica, reutilize-a. Guarde versões corrigidas com novo número, sem sobrescrever as anteriores. Registre o nome original e o link da cópia no índice do personagem. Faça toda a organização nos arquivos Markdown e informe ao usuário o caminho do TXT salvo.
2. **Leia até o fim antes de dividir.** Mapeie cada trecho pelo número ou título citado, pelas transições do jogador e por eventos que ele situe explicitamente. Marque a origem por minuto, parágrafo ou frase inicial. O jogador pode saltar sessões, voltar atrás ou recontar a mesma cena. Não distribua por duração, quantidade de parágrafos ou ordem de menção.
3. **Separe os tempos.** História anterior à campanha vai em `Enredo/antecedentes.md`. Se não der para situar um trecho, guarde-o em `Enredo/pendencias.md` com a fonte e uma pergunta objetiva. Inclua links para esses arquivos no índice quando criados. Continue com todos os trechos claros. Não deduza a sessão apenas por semelhança com o título.
4. **Escreva na primeira pessoa do personagem.** Organize os acontecimentos na ordem vivida. Limpe repetições e vícios de fala sem apagar humor, medo, contradições, escolhas ou motivos. Preserve nomes, locais e detalhes úteis ao roteiro. Use aspas apenas para palavras efetivamente citadas. Não invente pensamentos, diálogos, ações, encontros ou explicações.
5. **Respeite o que o personagem sabia.** Distinga o que viu ou ouviu, o que suspeitou, o que lhe contaram e o que aprendeu depois. Separe comentários do jogador sobre regras, dados ou bastidores. Não transfira para o personagem o conhecimento do jogador. Uma interpretação sobre outro personagem permanece atribuída ao narrador.
6. **Integre sem apagar.** Atualize apenas os relatos desse personagem que receberam material. Mantenha títulos e links de navegação. Acrescente fontes e integre complementos sem duplicar eventos. Se houver versões incompatíveis, registre ambas com suas origens e marque a dúvida. Não use outro jogador para corrigir a memória do narrador. Preserve as correções explícitas e indique o que mudou.
7. **Confira a cobertura.** Cada parte relevante da transcrição deve aparecer numa sessão, nos antecedentes ou nas pendências. Verifique os links. Informe ao usuário quais sessões foram atualizadas, o que ficou sem localização e quais dúvidas precisam de resposta. Não mexa em fichas, imagens, roteiro ou renders ao receber somente um relato.

**Exemplo hipotético de separação.** Se Iris disser “Na segunda sessão percebi que tinha entendido errado o que vi na primeira”, registre a percepção inicial na 01 e a descoberta na 02. Não reescreva a primeira cena como se ela já conhecesse a resposta.

## Modelo para preencher relato.md

Substitua o estado inicial por **Relato parcial** ou **Relato organizado**, conforme a cobertura indicada pelo jogador. Reserve **Validado** para confirmação expressa. Use apenas as seções com conteúdo. Em uma fala longa, cite a fonte junto de cada episódio.

```markdown
**Relato parcial**

## Fontes
- [Transcrição bruta 001](../../Transcrições/001.txt) — trecho identificado pelo tempo ou pelos parágrafos.

## O que vivi
Relato em primeira pessoa, com percepções, pensamentos, ações, decisões e consequências.

## O que descobri depois
Quando e como essa informação chegou ao personagem.

## Notas do jogador
Contexto de mesa que o personagem desconhecia.

## Dúvidas para confirmar
Pontos ambíguos e respectivas fontes.
```

## Continuação da campanha

Quando o mestre confirmar o número e o título da próxima sessão, acrescente a linha na tabela, crie a pasta numerada com `relato.md` em cada personagem e atualize os respectivos índices. Use dois dígitos, hífens e letras minúsculas sem acentos no nome da pasta. Preserve o título original no texto. Não antecipe sessões pelo calendário. Para um novo personagem, replique apenas a estrutura vazia.

Quando o usuário pedir o roteiro coletivo, consulte os relatos da mesma sessão lado a lado. Preserve a autoria de cada ponto de vista, as informações privadas e as divergências. Escreva a adaptação em [roteiro/sessoes/](../roteiro/sessoes/) sem alterar as fontes individuais.
