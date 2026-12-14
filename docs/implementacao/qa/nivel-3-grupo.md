# Grupo — evolução de classe do 2º para o 3º nível

Revisão estática de 13/12/2026. Foco nas classes, sem dados individuais das fichas, execução ou testes. Assumi que “classe Tasha” é Patrulheiro/Guardião, única classe com pacote de Tasha registrado em `src/data/rulepacks/optional-supplements.ts`. As duas feiticeiras seguem a mesma tabela. A rota principal é manter a classe. Multiclasse fica como alternativa.

## Conferência antes de confirmar

Valores finais de classe. Espaços indicam capacidade máxima, sem descanso automático. Bônus de proficiência continua +2. Somar CON ao ganho fixo de PV indicado e aplicar bônus próprios da classe. Nenhuma dessas classes recebe aumento de atributo ou talento no 3.

| Classe | PV fixo | Escolha e resultado esperados |
|---|---:|---|
| Patrulheiro de Tasha | 6 | Escolher conclave. 3 magias conhecidas, 3 espaços de 1º. Concessões extras não consomem as três escolhas. |
| Feiticeiro ×2 | 4 | Manter origem. Escolher duas Metamagias diferentes e aprender uma magia. Total de 4 truques, 4 magias conhecidas, 4 espaços de 1º e 2 de 2º, 3 pontos de feitiçaria. Linhagem Dracônica acrescenta mais 1 PV neste nível. |
| Monge | 5 | Escolher tradição. 3 pontos de Chi e Defletir Projéteis. Artes Marciais continua d4 e o bônus de movimento continua +3 m. |
| Bruxo | 5 | Manter patrono e escolher uma Dádiva. 2 truques de classe, 4 magias conhecidas, 2 invocações. Os dois espaços de Pacto passam para 2º círculo, recuperados em descanso curto ou longo. |
| Druida | 5 | Manter círculo. 2 truques de classe, 4 espaços de 1º e 2 de 2º. Preparar até 3 + modificador de SAB, mínimo 1, incluindo magias de 2º. Benefícios do círculo contam à parte. |

Feiticeiro, bruxo e patrulheiro podem ainda substituir uma magia conhecida elegível. A troca não substitui a nova magia do nível. No bruxo, também é possível trocar uma invocação, mantendo duas.

## Correções prioritárias por ficha

**Geral.** A tela permite confirmar certas escolhas incompletas. Exigir as quantidades do quadro ao finalizar e preservar a possibilidade de rascunho. Recuperar escolhas antigas pendentes antes de calcular as novas. Se a campanha usa XP, o assistente envia marco mesmo assim. Exigir 900 XP acumulados nessa modalidade. Ver [auditoria geral, itens 2–5](nivel-3.md).

### Patrulheiro de Tasha

- **Bloqueio condicional.** Se escolheu Guerreiro Druídico no 2º, a progressão exige trocar um dos dois truques. Tasha permite manter os dois. Permitir pular a troca e validar exatamente um novo somente quando solicitada. Sem esse estilo, o bloqueio não se aplica.
- **Escolhas de 3º.** Manter Consciência Primitiva ou substituí-la por Consciência Primordial. Na substituição, conferir Falar com Animais extra, um uso gratuito por descanso longo e opção de usar espaços. No Conclave da Besta, Companheiro Primitivo substitui o companheiro original. Evitar dois companheiros.
- **Conclaves de Tasha.** Andarilho Feérico concede Enfeitiçar Pessoa, Golpes Aterrorizantes e Glamour Sobrenatural, com uma perícia entre Atuação, Enganação e Persuasão. Portador do Enxame concede Fogo das Fadas, Mãos Mágicas e Enxame Reunido. As magias extras têm caminho explícito no código. Conferir na reabertura. Efeitos por alvo e turno podem exigir resolução da mesa.

### Duas feiticeiras

- **Risco nas duas fichas.** O seletor de Metamagia aceita de zero a duas opções e a nova magia pode ficar em branco. Exigir duas opções distintas e uma nova magia se a ficha anterior estava completa. Conferir cada ficha separadamente, preservando a origem escolhida no 1º.
- **Uso durante a sessão.** A capacidade de três pontos está modelada. Os registros de Metamagia são assistidos, sem custo automático nesses registros. Não encontrei operação específica de conversão no fluxo revisado. Conferir débito e limite de pontos. Criar espaço de 1º custa 2 pontos, de 2º custa 3. Sacrificar um espaço devolve pontos iguais ao círculo, até o máximo de 3. Descanso longo recupera os pontos. Uma Metamagia por magia, salvo exceção da opção.

### Monge

- **Tradição pode ficar vazia.** Exigir uma das três disponíveis. Mão Aberta recebe a técnica ligada à Rajada de Golpes. Sombra ganha Ilusão Menor se ainda não a conhece e quatro opções de Artes Sombrias por 2 Chi cada. Quatro Elementos recebe Sintonia Elemental fixa e uma disciplina elegível à escolha. O seletor desta última permite omissão. Garantir as duas concessões sem gastar a escolha na disciplina fixa.
- **Conferência de uso.** A capacidade de Chi sobe de 2 para 3. O cálculo de Defletir Projéteis no 3º usa 1d10 + modificador de DES + 3. Os efeitos assistidos precisam ficar acessíveis na ficha. Se a intenção era Misericórdia ou Forma Astral, essas tradições de Tasha não estão no pacote disponível.

### Bruxo

- **Erro de elegibilidade.** O código oferece três truques do Tomo a qualquer bruxo 3. Exigir uma Dádiva, mostrar e aceitar os três truques extras somente com Tomo. Limpar escolhas antigas se mudar de Dádiva antes de salvar. O total com Tomo é cinco truques, sendo três extras de qualquer classe.
- **Corrente ou Lâmina.** Corrente tem concessão automática de Convocar Familiar, fora das quatro magias. Lâmina não concede truques. As duas opções devem impedir o envio de truques do Tomo.
- **Troca de invocação.** Se escolher Tomo e trocar uma invocação por Livro de Segredos Antigos, também precisa escolher dois rituais de 1º de qualquer classe. A opção tem pré-requisito, mas não encontrei o seletor dos dois rituais no fluxo. Registrá-los à parte, sem inflar magias conhecidas. Confirmar que a invocação antiga saiu da lista ativa.

### Druida 3

- **Terra.** O terreno é selecionado no fluxo do 2º com mínimo zero. Sem terreno salvo, a rotina do 3º retorna sem conceder as duas magias sempre preparadas. Permitir completar o terreno na subida e conferir as duas magias fora do limite diário. Recuperação Natural passa a recuperar até dois círculos somados.
- **Lua.** Mantém ND máximo 1. O druida da Terra mantém ND 1/4. Ambos continuam com duas Formas Selvagens por descanso curto ou longo e duração de uma hora por uso. O projeto permite a forma e suprime voo/natação, enquanto o livro restringe a escolha da besta. É uma [decisão documentada](../../criacao/swarm/SUP-ENTREGA.md), sem mudança específica no 3º.

## Alternativa do druida

| Regra | Druida 3 | Druida 2 / Clérigo 1 |
|---|---|---|
| Espaços compartilhados | 4 de 1º e 2 de 2º | Mesma quantidade |
| Círculo das magias preparáveis | Até 2º | Só 1º nas duas classes. Usar espaços de 2º para conjurar magias de 1º em círculo superior. |
| Preparação com SAB 16, por exemplo | 6 de druida | 5 de druida e 4 de clérigo, listas separadas |
| Benefícios extras | Terra recebe o par do terreno | Escolher domínio e três truques de clérigo. Duas magias de domínio sempre preparadas. Sem Canalizar Divindade e sem par do terreno. |

Se a prioridade for acessar magias de 2º agora, escolher **Druida 3**. Para a alternativa, habilitar multiclasse e validar SAB efetiva ≥13. Corrigir a leitura de atributos base e exigir domínio. A capacidade de espaços não autoriza preparar magias de círculo superior ao permitido por cada classe.

## Evidência para correção

- [Livro do Jogador](../../Livro%20do%20Jogador.txt), pp. 56–76, 77–82, 102–107, 115–121 e 165–167. Linhas 6140–6151, 8050–8079, 8895–8925, 12401–12410, 12617–12647. [Tasha](../../fontes/complementos-2026-11/03-tasha.txt), linhas 2718–2995, em especial 2798–2804.
- Sob `src/domain/character/`, `progression/progression.ts` 69–112, 154–209 e 277–287. Em `evolution/`, consultar `choices.ts` 13–50, `spell-rules.ts` 83, `spell-state.ts` 115–126 e 369–445, `spell-tables.ts` 41–123 e `validate.ts` 85–139.
- Sob `src/data/`, `evolution/choices.ts` 33–47, 67–70, 85 e 95, `evolution/options.ts` 79–95 e 169–178, `classes/features.ts` 77–101 e `classes/tasha-ranger.ts` 90–184. Forma Selvagem em `src/domain/rules/wild-shape/index.ts` 1, 73–86 e 119–150.

**Aceite comum.** Comparar antes, prévia e ficha reaberta. Preservar gastos, opções já escolhidas e histórico. Confirmar que o avanço não simula descanso, duplica magias ou apaga escolhas anteriores.
