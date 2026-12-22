# Riscos e respostas planejadas

| ID | Risco / gatilho | Efeito | Dono | Resposta e prova |
| --- | --- | --- | --- | --- |
| R-01 | Livro fornecido contém divergências/revisões. | Mistura semântica de edição. | DATA-001/DATA-005 | sourceRef, pendência por capacidade; nunca importar número de memória; revisão do catálogo afetado. |
| R-02 | IndexedDB apagado, quota ou navegação privada. | Perda/indisponibilidade local. | DATA-003/DATA-006 | Backup JSON manual, status real de gravação, recuperação e teste de falhas; sem promessa de sync. |
| R-03 | Duas abas editam mesma ficha. | Overwrite ou gasto incorreto. | STATE-001/DATA-003 | Revisão CAS, conflito tipado e reconciliação explícita; provar duas conexões. |
| R-04 | Agentes duplicam contratos/fórmulas. | Resultados divergentes. | DATA-001/CORE-002 | Contrato único, ownership e revisão de fronteiras. |
| R-05 | Persistência adiada até passo 14. | UI construída sobre mocks incompatíveis. | Coordenador | DATA-003 antes de state/shell; DATA-006 finaliza backup. |
| R-06 | Concentração/custo/slot em comandos separados. | Estado parcial e duplo gasto. | SPELL-002/STATE-001 | Comando atômico/idempotência; cancelamento/conflito/repetição em integração. |
| R-07 | Anexo grande ou ausente. | Memória/quota e campanha incompleta. | MAP-001/DATA-006 | Limites contratados, previews, validação e export que inclui anexos ou falha explícita. |
| R-08 | Atualização SW durante sessão. | Reload perde draft/versão de dados. | PWA-001 | Ativação adiada, save/export antes, migração reversível/recuperável e prova offline. |
| R-09 | Header/FAB encobrem conteúdo no zoom. | Ações inacessíveis. | UI-002/UI-005 | Altura real, safe area, reflow/fallback em fluxo; 320 CSS px/zoom/teclado virtual. |
| R-10 | Distribuição indevida de textos/assets. | Conteúdo não publicável. | DATA-002/Coordenador | Política de fontes/licenças, resumos mecânicos, packs privados/abertos separados. |
| R-11 | Mock confundido com integração completa. | Gate falso positivo. | CORE-002/QA-002 | Evidência de engine/repository reais; declarar limites. |
| R-12 | 12 agentes forçados em DAG estreito. | Conflitos e trabalho especulativo. | Coordenador | Reservar apenas READY; usar capacidade ociosa para revisão delimitada. |
| R-13 | Compêndio inteiro no primeiro render. | Inicialização lenta em celular. | COMP-001/QA-004 | Índice leve/lazy loading; medir artefato real com corpus previsto. |
| R-14 | Opção V2 parece disponível na V1. | Promessa enganosa e ficha inválida. | CHAR-004/UI-003 | Rotular suporte/pendência e bloquear comando afetado com motivo; não apagar documentação. |

Riscos não são defeitos já comprovados da aplicação: nenhuma aplicação foi iniciada. Na execução, cada ocorrência ganha responsável, evidência, impacto, plano e condição de fechamento. Não ampliar escopo por riscos hipotéticos sem necessidade.
# Riscos da rodada SUP — 11/11/2026

- Perda de ficha/PV: snapshot íntegro, comandos atômicos e prova de retorno/excedente/recarga antes do aceite.
- Mistura de versões: Fada/Tasha explícitos, preservação do Patrulheiro local e referências por regra.
- Extração de tabelas/colunas: conferir páginas dúbias visualmente, inventariar mídia e não preencher lacunas por memória.
- Propostas indevidas: separar catálogo, avistamento, aprovação do mestre e criatura efetivamente utilizável; validar entradas/importação e permissões.
- Concorrência: contratos primeiro, ownership disjunto e preservação dos dois diffs preexistentes do wizard.

SUP — risco de fidelidade ao complemento: revisão de Tasha p.51–56 detectou progressão de Consciência Primordial, efeitos do Andarilho Feérico, duração de Véu da Natureza, recursos por proficiência e lista expandida incompletos/incorretos no pacote intermediário. Correção com SUP-01 e suporte contratual SUP-02, seguida de provas do fluxo real, é condição de aceite. Catálogo de campanha deve servir jogador comum/offline sem expor propostas pendentes de terceiros; aprovação não concede avistamento.

# Riscos — itens avulsos da campanha (17/12/2026)

- Bônus de item desbalanceado: o jogador propõe valores livres dentro de limites fixos (CA −5..+10, atributo −10..+10…). Mitigação: só o mestre aprova e pode ajustar antes; item nunca entra na ficha sem aprovação.
- Regras do Firestore não publicadas: a leitura de `items` e `itemProposals` falha com `permission-denied`; o pull ignora a coleção sem derrubar a mesa, mas os itens não sincronizam até publicar `firestore.rules`.
- Item removido do catálogo com cópia em ficha: a ficha segue calculando sem ele. Não há exclusão de item da campanha na interface nesta versão (só edição).
- Cache do catálogo: `refreshCampaignEquipment` relê todas as campanhas do aparelho ao abrir o app, ao aprovar/editar e quando o sync traz `campaign-item`. Custo proporcional ao número de itens.

# Riscos — cópia pessoal das fichas (17/12/2026)

- Jogador com app antigo não tem cópia pessoal: a regra impede o mestre de apagar a ficha dele. Na tela do mestre ela some e volta na próxima sincronização, até o jogador abrir o app atualizado.
- Ajustes do mestre (PV, condições) ficam na cópia da mesa; a pessoal é atualizada quando o dono grava ou abre o app.


# Riscos — mescla de ficha em tempo real (20/12/2026)

- A mescla é por campo inteiro: se mestre e jogador mudam o PV (ou o inventário) no mesmo instante, vale a última gravação, não a soma das duas.
- Forma Selvagem iniciada ou encerrada de um lado enquanto o outro altera a transformação continua como conflito visível.
- Conflitos gravados por versões antigas não têm `changedFields`; recebem baixa quando uma gravação posterior da mesma ficha já foi confirmada.

# Riscos — sessões (20/12/2026)

- Privacidade das anotações do mestre: a tela dos jogadores só mostra o resumo, mas `sessions/{id}` é legível por todos os membros da campanha (as regras do Firestore não restringem por campo). Um jogador que consulte o banco por fora lê `notes` e os combates (só ids). Segredo de verdade exige mover as anotações para uma coleção só do mestre, como já é o Diário.
- Combates antigos guardam só ids de participantes (sem nomes); criatura apagada do Elenco aparece como "Criatura removida" para o mestre.

