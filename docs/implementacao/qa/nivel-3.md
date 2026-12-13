# Auditoria de evolução ao nível 3

13/12/2026 · Leitura estática da árvore local, base Git `19a57ad`. Sem execução de jogo, testes ou acesso às fichas dos jogadores. Os exemplos indicam condições de reprodução. A lista cobre regras e caminhos de código examinados, sem certificar cada combinação em execução.

**Conclusão — a subida pode gravar uma ficha incompleta.** Antes da sessão, conferir subclasse, escolhas e recursos na ficha salva. Priorizar a troca obrigatória do Guerreiro Druídico, que pode impedir manter uma escolha válida. As lacunas de Tasha só afetam mesas que queiram usar essas opções.

## Índice de cobertura

- [Raças, sub-raças, Fada, origens e talentos](nivel-3-racas.md)
- [Bárbaro, guerreiro, ladino, monge, paladino e patrulheiro](nivel-3-marciais.md)
- [Bardo, bruxo, clérigo, druida, feiticeiro, mago e artífice](nivel-3-conjuradores.md)

Os anexos detalham os efeitos por personagem. Ocorrências da mesma causa não devem ser somadas como defeitos independentes.

## Referência da mesa

[Livro local](../../Livro%20do%20Jogador.txt), capítulos 1–3 e 6, [progressão](../../criacao/personagem/progressao.md) e [multiclasse](../../criacao/regras/multiclasses.md). Pelo método de XP, 300 → 900 acumulados, bônus de proficiência +2. Avançar um nível por vez. Somar um Dado de Vida da classe que avançou. Sem aumento geral de atributo ou talento no 3. Aplicar traços raciais pelo nível total e características pelo nível da classe.

| Distribuição no total 3 | O que conferir |
|---|---|
| 3 | Nova subclasse de bárbaro, bardo, guerreiro, ladino, monge, paladino ou patrulheiro. Bruxo recebe Dádiva do Pacto e mantém patrono. Clérigo e feiticeiro mantêm escolha do 1, druida e mago a do 2. |
| 2+1 | Usar as duas linhas de classe. Exemplo: guerreiro 2/mago 1 não tem arquétipo nem tradição. Fada já recebe Fogo das Fadas. |
| 1+1+1 | Validar as três classes e escolhas de entrada. Nenhuma característica exclusiva de classe 2 ou 3. |

[Entrega dos complementos](../../criacao/swarm/SUP-ENTREGA.md) e [fontes](../../fontes/complementos-2026-11/manifest.json). O Livro local usa Conclaves e Consciência Primitiva (linhas 13886–13901). Tasha foi extraído integralmente, mas o escopo entregue concentra-se nas opções de Patrulheiro e na Fada de fonte própria. Ativar por ficha. Apêndice A serve a formas e companheiros. Ariel e modelo de monstro são blocos de criatura. Regras de ajudantes de Tasha são progressão separada de NPCs.

## Correções compartilhadas

Caminhos relativos a `src/`. **P** = `domain/character/progression/progression.ts`, **W** = `features/character/evolution/LevelUpWizard.tsx`, **E** = `domain/character/evolution/`. Prioridades propostas para a mesa.

### Alta — afetam a evolução normal

1. **Troca opcional vira obrigatória.** Tasha, linhas 2798–2804. P 95–104, 111–116 e 204–209 exigem duas seleções e exatamente um truque novo para Patrulheiro com Guerreiro Druídico. Permitir omissão para conservar ambos. Se houver troca, validar um remanescente e um novo da lista druídica. Conferir os dois após reabrir.
2. **Subclasse pendente passa na confirmação.** P 192–196, 251 e W 86, 273. A pendência é expressamente não bloqueante. Exigir a escolha para concluir ou manter rascunho identificado. Em ficha antiga sem escolha do 1 ou 2, recuperar também as escolhas e recursos anteriores. P 69 filtra características pelo nível alvo, enquanto P 233 percorre todos os recursos da subclasse sem filtro de nível. Verificar guerreiro sem arquétipo e mago sem tradição.
3. **Quantidades obrigatórias tratadas como máximos.** `data/evolution/choices.ts` 33–47 e E `choices.ts` 13. A flexibilidade é deliberada, mas permite ficar abaixo do livro. Distinguir adiamento, ganho obrigatório e troca opcional. Exigir, por exemplo, duas Metamagias para concluir feiticeiro 3. Não obrigar a trocar magia conhecida.
4. **Prévia de PV incompleta.** W 60–62 e 208 mostra apenas base + CON, até zero ou negativo apesar da mensagem de mínimo 1. Não inclui bônus por nível. Usar a diferença do máximo derivado, como E `apply.ts` 20–24. Conferir anão da colina guerreiro, CON +2, fixo 6 → ganho 9 sem outros efeitos. Se a derivação falhar, E retorna sucesso sem ajustar PV atuais. Informar falha e evitar gravação parcial.

### Alta — seleções de magia específicas do 3

- **Cavaleiro Arcano/Místico e Trapaceiro Arcano.** Livro TXT 9813–9816 e 10576–10579. E `choices.ts` 35–40 cria um único grupo de três magias de 1º círculo. E `spell-rules.ts` 57–61, 92–99 e 112 filtra todas por escola. Aceitar duas das escolas indicadas (abjuração/evocação para guerreiro, encantamento/ilusão para ladino) mais uma livre da lista de mago. Aceitar três das escolas indicadas. Rejeitar duas de fora. Não liberar todas indiscriminadamente no 3.
- **Trapaceiro Arcano pode ficar com quatro truques.** Livro TXT 10561–10564. E `spell-tables.ts` 48 prevê três e E `choices.ts` 37–38 oferece a diferença integral. E `spell-state.ts` 123 acrescenta Mãos Mágicas automaticamente. Reservar a vaga fixa e solicitar apenas dois outros truques. Conferir três distintos após salvar.
- **Bruxo sem Tomo recebe seletor do Tomo.** E `choices.ts` 47 e E `spell-rules.ts` 83. Condicionar os três truques extras à dádiva, inclusive após voltar e mudar a opção. Detalhes no anexo de conjuradores.
- **Drow e tiefling.** O desbloqueio existe. Conferir o gasto racial independente e o círculo especial da Repreensão Infernal. Ver R3-02 no anexo de raças, inclusive para distinguir os dois caminhos de Fogo das Fadas.

### Alta quando a campanha usa XP ou multiclasse

5. **Método da campanha ignorado.** W 71–74 envia sempre `milestone`. P 185–189 dispensa XP nesse modo. `app/router.tsx` 394–405 não repassa o método. Vincular ao método registrado em `domain/contracts/campaign.ts`. Em XP, 899 bloqueia e 900 libera sem zerar. Por marco, preservar avanço autorizado.
6. **Multiclasse sem filtro da mesa.** W 179–196 oferece as demais classes. Aplicar a decisão da campanha também no domínio. Desativar entrada em nova classe quando a regra estiver desligada, preservando fichas existentes.
7. **Pré-requisitos incompletos.** P 154–162 lê só a classe nova e `baseScores`. Livro, linhas 20529–20540. Validar os valores permanentes efetivos de todas as classes envolvidas. Bárbaro 2 com FOR 12 e SAB 13 não pode entrar em druida. Com FOR 13 e SAB base 12 +1 racial deve poder. Manter FOR **ou** DES para guerreiro e requisitos duplos de monge, paladino e patrulheiro.
8. **Escolhas de proficiência ao entrar.** Livro, linhas 20604–20645. `data/classes/classes.ts` 75–80, 199, 208 e 212, `data/evolution/choices.ts` 51–66 e `domain/rules/core/modifiers.ts` 348–358. A lista fixa não resolve uma perícia livre e um instrumento específico de bardo, nem uma perícia da lista de ladino ou patrulheiro. Solicitar e persistir uma vez, sem importar todo o pacote inicial. Conferir também Especialização do ladino após a nova perícia.

### Integridade e histórico

9. **Resultado de PV classificado incorretamente.** W 62, 205–207 grava o informado como média fixa e deixa editar o rolado gerando outro identificador. P 132–137 aceita qualquer inteiro do dado como média. Separar informado, rolado e fixo. Em d10, fixo 6 e informado 10 devem conservar origens distintas. Não recalcular históricos antigos sem evidência.
10. **Subclasse antecipada ou substituída por requisição direta.** P 192–196, 266–268 valida pertencimento, mas aceita outra subclasse da mesma classe ou uma antecipada. A tela normal restringe o seletor. Proteger também o domínio. Se habilitar mudança de Tasha (TXT 247–260), exigir aprovação e reconciliar benefícios anteriores, escolhas, magias e gastos.

## Verificação antes de liberar

- Comparar prévia, ficha salva e ficha reaberta. Conferir PV, dados gastos, proficiências, CDs, magias, espaços e usos. Cancelar deve preservar a ficha. Confirmar duas vezes não pode duplicar concessões.
- Conferir conjurador pleno 3 com 4/2 espaços, paladino e patrulheiro 3 com 3 de 1º, bruxo 3 com 2 de 2º separados. Mago 2/clérigo 1 tem espaços 4/2, mas só aprende ou prepara magias de 1º por essas classes. Preservar gastos sem simular descanso.
- Comparar livro sozinho, Fada, Patrulheiro com cada substituição e ambos juntos. Repetir com uma ficha criada antes dos complementos. Impedir soma do traço substituído com o substituto.
- Conferir opções assistidas com o mestre. Um efeito situacional manual só exige correção de regra quando o dado, limite ou concessão diverge da fonte.
