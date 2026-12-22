# Guia de Xanathar — pacote de integração (PT-BR)

Versão preliminar 1.0.0. Transformação do PDF fornecido pelo usuário, 191 páginas do arquivo. O índice do livro começa na página impressa 4, correspondente à página 3 do PDF; as referências usam ambos os sistemas (base 1).

## Importação recomendada
1. Leia manifesto.json e validacao.json.
2. Importe magias.json (95 registros), classes.json, subclasses.json, talentos.json, invocacoes.json, itens_magicos.json e forma_selvagem.json.
3. Use magias_por_classe.json para relacionamentos por ID e nomes_personagens.json como lista candidata para geração de nomes.
4. Preserve os IDs de cada registro como chaves externas. Faça upsert por ID. Use UTF-8.
5. Utilize paginas.json e categorias/ como fonte de consulta. As categorias podem sobrepor páginas; não as concatene como se não houvesse duplicatas.
6. Regras, armadilhas, encontros e tempo de inatividade contêm índices de seção associados ao texto por página, não mecanismos de jogo executáveis.
7. Execute python3 validar.py no diretório descompactado.

## Estrutura
- Os registros importáveis têm id, nome, fonte, status_revisao e campos específicos.
- Em magias.json, nivel 0 significa truque; alcance e duração são strings, não unidades normalizadas; componentes preservam detalhes materiais. schema_magia.json descreve o formato.
- Em subclasses.json, caracteristicas é um índice de nomes e níveis; o texto de regras permanece nas respectivas categorias de classe.
- Em forma_selvagem.json, nd é uma string racional (por exemplo 1/4); a mesma besta pode aparecer em vários ambientes.
- Em nomes_personagens.json, 00 é representado por 100; intervalos corrigidos de forma determinística podem conter intervalo_ocr. Os dois intervalos ausentes no próprio PDF são relatados em validacao.json.
- paginas.json contém todas as páginas em ordem e preserva o layout textual. A capa sem texto extraível é mantida como registro vazio. Imagens não estão incluídas.

## Limitações
Não é uma transcrição editorial integralmente revisada. OCR residual, traduções não padronizadas, números ou linhas deslocadas são possíveis. A busca por classe foi parcialmente inferida a partir do índice OCR; revisar antes de publicar ou implementar cálculos automatizados. Os nomes de características e níveis são índices preliminares; consultar a fonte. Validação estrutural não significa validação de cada regra de jogo. Direitos sobre o conteúdo do livro permanecem com os titulares; verifique autorização para distribuição pública.
