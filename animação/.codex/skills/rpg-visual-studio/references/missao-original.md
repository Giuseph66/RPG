# MISSÃO — DESENVOLVIMENTO DA SKILL RPG VISUAL STUDIO

Atue como um engenheiro sênior de software, especialista em Agent Skills, direção artística, ilustração vetorial, design de personagens, computação gráfica e animação 2D.

Sua missão é pesquisar, desenvolver, implementar, testar e instalar uma skill personalizada para o Claude Code, denominada:

**rpg-visual-studio**

Não quero apenas um documento com instruções. Quero uma skill funcional, estruturada, reutilizável, extensível e acompanhada de ferramentas próprias, referências técnicas, exemplos, validadores e testes.

---

# 1. CONTEXTO DO PROJETO

Participo de uma campanha de RPG de mesa e pretendo desenvolver uma representação audiovisual das sessões, mostrando os acontecimentos sob a perspectiva dos diferentes personagens.

Entretanto, neste momento, o objetivo é exclusivamente visual.

A skill deverá permitir criar:

- Personagens jogáveis.
- NPCs.
- Criaturas.
- Monstros.
- Animais.
- Equipamentos.
- Armas.
- Armaduras.
- Objetos mágicos.
- Cenários.
- Ambientes.
- Efeitos mágicos.
- Transformações.
- Composições visuais envolvendo múltiplos personagens.

Não desenvolva roteiros, diálogos, histórias ou acontecimentos da campanha.

A skill deverá ser independente de um universo específico, permitindo sua utilização em diferentes campanhas e projetos artísticos.

---

# 2. REFERÊNCIAS VISUAIS

Utilize as imagens anexadas como principal referência estética.

As imagens são provenientes da série Ether 2050, publicada pelo perfil @gabriel.cta.

Referências públicas:

- https://www.instagram.com/gabriel.cta/
- https://ether2050.com/
- https://www.instagram.com/share/GBV-BDB6p

Não reproduza diretamente personagens, símbolos, nomes, marcas ou elementos exclusivos dessa propriedade intelectual.

O objetivo é compreender as características gerais da linguagem visual e desenvolver uma identidade artística original que apresente características semelhantes.

Não dependa exclusivamente de referências textuais. Analise visualmente as imagens fornecidas.

---

# 3. PESQUISA TÉCNICA OBRIGATÓRIA

Antes de iniciar a implementação, investigue a documentação oficial de Agent Skills e Claude Code.

Referências:

- https://code.claude.com/docs/en/skills
- https://agentskills.io/specification
- https://github.com/anthropics/skills

Investigue também os seguintes projetos:

## OpenMontage

https://github.com/OpenMontageInc/OpenMontage

https://github.com/calesthio/OpenMontage

Localize e analise, caso existam nas versões atuais:

- svg-character-animation
- character-rigging
- character-animation-qa
- pose-library-design
- character-design
- visual-continuity

## Generative Media Skills

https://github.com/calesthio/generative-media-skills

Investigue principalmente:

- 2d-character-rig-animation
- Character design.
- Creative direction.
- Visual consistency.
- Asset generation.
- Scene composition.

## Animation Styles

https://github.com/deenukhan/animation-styles

Investigue as implementações de animação 2D, ilustrações vetoriais, estilos flat, cutout e técnicas de movimentação programática.

## Explainer Video Skill

https://github.com/lubomier/explainer-video-skill

Investigue a construção e reutilização de personagens, objetos, cenários e elementos SVG.

## Anthropic Skills

https://github.com/anthropics/skills

Estude principalmente:

- skill-creator
- canvas-design
- algorithmic-art

## Remotion

https://github.com/remotion-dev/skills

https://www.remotion.dev/docs/

Investigue sua utilização futura para animação e composição audiovisual programática.

## Ferramentas adicionais

Pesquise outras bibliotecas, skills e projetos open source relacionados a:

- SVG character generation.
- Vector illustration.
- Procedural character design.
- 2D skeletal animation.
- Cutout animation.
- Character rigging.
- Character turnaround.
- Character consistency.
- Sprite generation.
- Procedural medieval environments.
- SVG rendering.
- Visual regression testing.
- Automated art direction.
- AI-assisted vector illustration.

Não limite sua pesquisa aos projetos inicialmente fornecidos.

Verifique a existência real dos repositórios, documentação, licenças, dependências e qualidade das implementações.

Não invente referências indisponíveis.

Não execute automaticamente scripts de terceiros sem inspecioná-los.

Documente os resultados em RESEARCH.md, indicando:

- Fonte.
- Funcionalidade.
- Licença.
- Pontos fortes.
- Limitações.
- Aplicabilidade.
- Recursos aproveitados.
- Decisão de utilização.

---

# 4. ENGENHARIA REVERSA DO ESTILO VISUAL

Realize uma análise artística e técnica detalhada das imagens fornecidas.

Investigue:

## 4.1 Geometria dos personagens

- Formato da cabeça.
- Relação entre altura da cabeça e altura corporal.
- Largura dos ombros.
- Proporção dos braços.
- Proporção das pernas.
- Formato do tronco.
- Construção das mãos.
- Construção dos pés.
- Curvatura dos elementos.
- Silhueta.
- Simplificação anatômica.

## 4.2 Construção facial

- Formato dos olhos.
- Tamanho dos olhos.
- Distância entre os olhos.
- Representação do nariz.
- Formato da boca.
- Representação das sobrancelhas.
- Formato das orelhas.
- Expressões.
- Representação de cabelos.
- Representação de barbas.
- Simplificação dos detalhes faciais.

## 4.3 Linguagem gráfica

- Espessura dos contornos.
- Coloração dos contornos.
- Arredondamento das formas.
- Uso de linhas internas.
- Curvas de Bézier.
- Gradientes.
- Sombras.
- Brilhos.
- Texturas.
- Contraste.
- Profundidade.
- Sobreposição de elementos.

## 4.4 Materiais

Estabeleça técnicas consistentes para representar:

- Madeira.
- Pedra.
- Ferro.
- Aço.
- Ouro.
- Prata.
- Couro.
- Tecido.
- Vidro.
- Cristais.
- Ossos.
- Pele.
- Pelos.
- Energia mágica.

## 4.5 Cenários

Investigue:

- Perspectiva.
- Profundidade.
- Organização espacial.
- Composição.
- Iluminação ambiental.
- Iluminação localizada.
- Sombras projetadas.
- Atmosfera.
- Construção arquitetônica.
- Relação de escala entre cenário e personagem.

Produza um relatório visual denominado STYLE_ANALYSIS.md.

Sempre que possível, extraia medidas e proporções aproximadas das referências utilizando ferramentas computacionais.

Diferencie claramente observações, estimativas e decisões artísticas.

---

# 5. IDENTIDADE VISUAL DESEJADA

Desenvolva uma identidade visual própria cuja classificação aproximada seja:

**Stylized 2D Fantasy Cartoon — Modular Cutout Character Design.**

Características desejadas:

- Ilustração digital 2D.
- Estética de RPG medieval.
- Personagens geometricamente simplificados.
- Cabeças arredondadas.
- Olhos pequenos e escuros.
- Expressões faciais minimalistas.
- Corpos compactos.
- Braços e pernas segmentados.
- Silhuetas facilmente reconhecíveis.
- Contornos suaves e escuros.
- Paletas cromáticas harmoniosas.
- Sombras discretas.
- Texturas controladas.
- Equipamentos reconhecíveis.
- Aparência artesanal de desenho animado digital.
- Cenários mais elaborados que os personagens.
- Iluminação atmosférica.
- Profundidade visual por meio de camadas.
- Capacidade de representar cenas leves e sombrias.

O resultado não deve parecer um conjunto de ícones genéricos.

Deve possuir personalidade artística, identidade própria e qualidade suficiente para uma série animada independente.

## Estilos indesejados

Evite:

- Anime.
- Mangá.
- Fotorealismo.
- Renderização 3D.
- Estética Pixar.
- Estética Disney.
- Pixel art.
- Stickman.
- Clip-art genérico.
- Mascotes corporativos.
- Ilustrações realistas de livros de RPG.
- Anatomia excessivamente detalhada.
- Olhos desproporcionalmente grandes.
- Personagens chibi extremos.
- Excesso de gradientes.
- Texturas fotográficas.
- Aparência de emojis.
- Formas geométricas sem tratamento artístico.
- Personagens com aparência excessivamente infantil.

---

# 6. ARQUITETURA DA SKILL

Utilize a especificação oficial e atualizada de Agent Skills.

Crie uma estrutura semelhante à seguinte, adaptando-a quando houver justificativa técnica:

```text
rpg-visual-studio/
├── SKILL.md
├── README.md
├── CHANGELOG.md
├── LICENSE
├── references/
│   ├── RESEARCH.md
│   ├── STYLE_ANALYSIS.md
│   ├── STYLE_GUIDE.md
│   ├── CHARACTER_DESIGN.md
│   ├── CHARACTER_RIGGING.md
│   ├── FACIAL_EXPRESSIONS.md
│   ├── CHARACTER_POSES.md
│   ├── MATERIALS.md
│   ├── EQUIPMENT.md
│   ├── CREATURE_DESIGN.md
│   ├── ENVIRONMENT_DESIGN.md
│   ├── LIGHTING.md
│   ├── COMPOSITION.md
│   ├── VISUAL_CONTINUITY.md
│   ├── QUALITY_ASSURANCE.md
│   └── EXPORT_GUIDE.md
├── assets/
│   ├── references/
│   ├── templates/
│   ├── palettes/
│   ├── materials/
│   ├── expressions/
│   ├── poses/
│   └── examples/
├── schemas/
│   ├── character.schema.json
│   ├── equipment.schema.json
│   ├── environment.schema.json
│   ├── pose.schema.json
│   ├── creature.schema.json
│   └── style.schema.json
├── scripts/
│   ├── create-character
│   ├── render-svg
│   ├── validate-character
│   ├── validate-svg
│   ├── create-character-sheet
│   ├── generate-preview
│   ├── compare-characters
│   └── export-assets
├── examples/
├── tests/
└── evals/
```

Não crie arquivos vazios ou funcionalidades fictícias.

Cada arquivo deverá possuir uma finalidade concreta.

O SKILL.md deverá ser conciso e utilizar progressive disclosure, carregando documentos complementares apenas quando necessários.

Evite colocar todo o conhecimento técnico dentro de um único arquivo de instruções.

Utilize frontmatter válido, nome apropriado, descrição clara e instruções compatíveis com a especificação atual.

---

# 7. TECNOLOGIAS

Priorize tecnologias abertas e executáveis localmente.

Utilize preferencialmente:

- SVG.
- HTML.
- CSS.
- JavaScript.
- TypeScript.
- Python, quando necessário.
- JSON.
- Node.js.
- React, quando necessário.

Investigue a utilização de:

- Sharp.
- Resvg.
- CairoSVG.
- Inkscape CLI.
- Playwright.
- SVGO.
- Ajv.
- Pillow.
- Remotion.

Não instale todas essas dependências indiscriminadamente.

Escolha aquelas que realmente forem necessárias, justificando as decisões.

O sistema deverá funcionar em ambiente Linux, especialmente Kali Linux e Ubuntu.

Não exija GPU dedicada.

Não dependa obrigatoriamente de serviços externos de geração de imagens.

Não utilize APIs pagas sem autorização.

Não modifique configurações globais do sistema desnecessariamente.

---

# 8. MOTOR DE CRIAÇÃO DE PERSONAGENS

Desenvolva um sistema de criação de personagens vetoriais.

Cada personagem deverá possuir uma estrutura modular, com camadas independentes.

Componentes:

- Cabeça.
- Orelhas.
- Cabelo.
- Barba.
- Olhos.
- Sobrancelhas.
- Nariz.
- Boca.
- Pescoço.
- Torso.
- Ombros.
- Braço superior esquerdo.
- Antebraço esquerdo.
- Mão esquerda.
- Braço superior direito.
- Antebraço direito.
- Mão direita.
- Quadril.
- Coxas.
- Pernas inferiores.
- Pés.
- Roupas.
- Armaduras.
- Capas.
- Equipamentos.
- Acessórios.
- Efeitos.

Utilize grupos SVG identificáveis e pontos de articulação.

Defina a ordem de renderização dos componentes.

Permita modificar expressões, equipamentos e poses sem reconstruir integralmente o personagem.

Evite criar um sistema rígido baseado exclusivamente em um único molde humanoide.

Permita que o Claude desenvolva novas geometrias e componentes personalizados quando necessário.

O objetivo é combinar reutilização técnica com liberdade artística.

---

# 9. SISTEMA ANATÔMICO E RACIAL

Permita representar diferentes raças e espécies de fantasia.

Inclua suporte inicial para:

- Humanos.
- Elfos.
- Anões.
- Halflings.
- Gnomos.
- Orcs.
- Meio-orcs.
- Tieflings.
- Draconatos.
- Goblins.
- Kobolds.
- Mortos-vivos.
- Criaturas humanoides personalizadas.

Não determine aparência, personalidade ou características raciais com base em estereótipos indevidos.

Utilize os dados fornecidos pelo usuário e permita personalização completa.

Padronize a escala entre personagens sem eliminar suas diferenças anatômicas.

Implemente um sistema de referência de altura para permitir cenas com personagens de diferentes tamanhos.

---

# 10. FICHA DE IDENTIDADE VISUAL

Cada personagem deverá possuir um arquivo JSON que descreva sua identidade visual.

Inclua:

- Identificador único.
- Nome.
- Raça ou espécie.
- Idade aparente.
- Altura.
- Proporções.
- Tipo corporal.
- Cor da pele.
- Características faciais.
- Cabelo.
- Barba.
- Olhos.
- Cicatrizes.
- Marcas.
- Vestimentas.
- Armaduras.
- Equipamentos.
- Acessórios.
- Paleta cromática.
- Silhueta.
- Características visuais permanentes.
- Características modificáveis.
- Características desconhecidas.
- Referências fornecidas.
- Estado de aprovação.
- Versão.

Separe informações confirmadas pelo usuário de propostas criativas.

Não invente informações canônicas sobre personagens existentes.

Quando uma característica visual estiver ausente, apresente uma proposta explicitamente identificada como provisória.

---

# 11. CHARACTER SHEETS

Implemente a geração de folhas de referência visual.

Cada personagem deverá poder ser apresentado em:

- Vista frontal.
- Vista lateral esquerda.
- Vista lateral direita.
- Vista traseira.
- Vista em três quartos.
- Corpo inteiro.
- Retrato.
- Silhueta.
- Comparação de altura.
- Paleta cromática.

Preserve rigorosamente as características do personagem entre diferentes vistas.

As vistas laterais e traseiras não devem ser obtidas simplesmente espelhando a vista frontal.

Desenvolva geometrias específicas quando necessário.

---

# 12. BIBLIOTECA DE EXPRESSÕES

Desenvolva um sistema reutilizável de expressões faciais.

Expressões iniciais:

- Neutralidade.
- Alegria.
- Tristeza.
- Raiva.
- Medo.
- Surpresa.
- Confusão.
- Desconfiança.
- Determinação.
- Cansaço.
- Dor.
- Preocupação.
- Vergonha.
- Desespero.
- Concentração.
- Olhos fechados.

As expressões deverão preservar a identidade facial.

Utilize principalmente olhos, sobrancelhas, boca e inclinação da cabeça.

Evite deformações exageradas incompatíveis com a identidade visual.

Permita combinar expressões com diferentes poses.

---

# 13. BIBLIOTECA DE POSES

Desenvolva um sistema de poses baseado em articulações.

Inclua:

- Em pé.
- Caminhando.
- Correndo.
- Sentado.
- Ajoelhado.
- Deitado.
- Descansando.
- Apontando.
- Conversando.
- Cruzando os braços.
- Segurando um objeto.
- Empunhando uma arma.
- Defendendo-se.
- Conjurando magia.
- Carregando equipamentos.
- Caindo.
- Ferido.
- Inconsciente.

As poses deverão respeitar a geometria e as proporções dos personagens.

Permita adicionar novas poses sem modificar a implementação central.

Identifique possíveis problemas de sobreposição, inversão de membros e posicionamento incompatível de equipamentos.

---

# 14. SISTEMA DE EQUIPAMENTOS

Crie um sistema de equipamentos independentes dos personagens.

Categorias:

- Espadas.
- Machados.
- Adagas.
- Arcos.
- Bestas.
- Cajados.
- Lanças.
- Martelos.
- Escudos.
- Capacetes.
- Armaduras.
- Botas.
- Luvas.
- Capas.
- Mochilas.
- Bolsas.
- Livros.
- Grimórios.
- Poções.
- Amuletos.
- Anéis.
- Artefatos mágicos.

Cada equipamento deverá possuir:

- Identificador.
- Categoria.
- Dimensões.
- Paleta.
- Material.
- Camadas.
- Ponto de encaixe.
- Orientação.
- Escala.
- Compatibilidade.
- Estado visual.

Permita que personagens compartilhem equipamentos.

Permita a representação de equipamentos quebrados, desgastados, encantados ou modificados.

---

# 15. SISTEMA DE CRIATURAS E TRANSFORMAÇÕES

A skill deverá permitir criar criaturas não humanoides.

Exemplos:

- Lobos.
- Ursos.
- Aranhas.
- Cobras.
- Aves.
- Dragões.
- Demônios.
- Elementais.
- Golens.
- Esqueletos.
- Criaturas personalizadas.

Não force criaturas a utilizar o esqueleto modular humanoide.

Desenvolva sistemas anatômicos apropriados para quadrúpedes, aracnídeos, criaturas voadoras e outros tipos corporais.

Permita relacionar transformações a personagens existentes.

Por exemplo, um druida poderá possuir diversas Formas Selvagens associadas à sua identidade visual, sem perder a rastreabilidade de qual personagem originou cada transformação.

---

# 16. SISTEMA DE CENÁRIOS

Desenvolva diretrizes e recursos reutilizáveis para criar ambientes 2D.

Categorias iniciais:

- Tavernas.
- Florestas.
- Masmorras.
- Castelos.
- Arenas.
- Cidades medievais.
- Cavernas.
- Montanhas.
- Pântanos.
- Templos.
- Ruínas.
- Planos de existência.
- Ambientes sobrenaturais.

Organize os cenários em camadas:

1. Fundo distante.
2. Fundo intermediário.
3. Elementos arquitetônicos.
4. Plano de personagens.
5. Objetos de interação.
6. Primeiro plano.
7. Iluminação.
8. Efeitos atmosféricos.

Permita movimentação futura de câmera e efeito parallax.

Os cenários deverão possuir maior detalhamento visual que os personagens, sem comprometer sua legibilidade.

Desenvolva uma biblioteca de materiais e elementos ambientais reutilizáveis.

---

# 17. ILUMINAÇÃO E EFEITOS VISUAIS

Implemente recursos para representar:

- Luz solar.
- Luz lunar.
- Luz de tochas.
- Luz de fogueiras.
- Luz mágica.
- Névoa.
- Fumaça.
- Poeira.
- Chuva.
- Neve.
- Sombras.
- Brilho de equipamentos.
- Partículas.
- Energia arcana.
- Auras.
- Portais.

Os efeitos deverão integrar personagens e cenários à mesma atmosfera.

Preserve a paleta original dos personagens, evitando alterações permanentes causadas pela iluminação de uma cena.

---

# 18. COMPOSIÇÃO VISUAL

A skill deverá permitir organizar múltiplos personagens em uma mesma imagem.

Considere:

- Perspectiva.
- Escala relativa.
- Profundidade.
- Oclusão.
- Direção do olhar.
- Posição dos pés no chão.
- Interação com objetos.
- Iluminação compartilhada.
- Enquadramento.
- Espaço negativo.
- Legibilidade das silhuetas.

Suporte formatos:

- 9:16.
- 16:9.
- 1:1.
- 4:5.
- Resoluções personalizadas.

Priorize o formato vertical 1080 × 1920 para futuras publicações em redes sociais.

Não adicione legendas, textos ou elementos de interface automaticamente, salvo solicitação.

---

# 19. CONSISTÊNCIA VISUAL PERMANENTE

Esta é uma das funcionalidades mais importantes da skill.

Um personagem aprovado não poderá ser redesenhado arbitrariamente em cada utilização.

Implemente:

- Identificadores permanentes.
- Versões.
- Arquivos canônicos.
- Paletas fixas.
- Registro de proporções.
- Registro de equipamentos.
- Registro de alterações.
- Comparação com imagens anteriores.
- Histórico de evolução visual.
- Separação entre características permanentes e temporárias.

Permita representar o mesmo personagem em diferentes momentos da campanha.

Exemplos:

- Antes de receber um equipamento.
- Depois de receber um equipamento.
- Com vestimentas diferentes.
- Ferido.
- Transformado.
- Envelhecido.
- Sob diferentes condições de iluminação.

Preserve sempre as versões anteriores.

Não sobrescreva automaticamente um personagem aprovado.

---

# 20. INSPEÇÃO VISUAL AUTOMATIZADA

Implemente um processo obrigatório de qualidade visual.

A geração de código SVG válido não significa que a ilustração possui qualidade artística.

O fluxo deverá seguir:

1. Criar ou modificar a ilustração.
2. Renderizar o SVG em PNG.
3. Abrir a imagem renderizada.
4. Inspecionar visualmente o resultado.
5. Comparar com as referências.
6. Identificar problemas.
7. Corrigir o código.
8. Renderizar novamente.
9. Reavaliar.
10. Apresentar o resultado e solicitar aprovação visual quando necessário.

Utilize as capacidades de visão do Claude para avaliar as imagens renderizadas quando disponíveis.

Não finja ter inspecionado imagens que não conseguiu abrir.

Se houver ferramentas de navegador disponíveis, utilize-as para verificar as renderizações.

---

# 21. MATRIZ DE AVALIAÇÃO ARTÍSTICA

Crie uma avaliação de qualidade com notas de 0 a 10 para cada categoria:

| Categoria | Peso |
|---|---:|
| Fidelidade à linguagem visual das referências | 20% |
| Qualidade artística | 20% |
| Consistência entre personagens | 15% |
| Fidelidade à descrição do personagem | 15% |
| Legibilidade e silhueta | 10% |
| Viabilidade de animação | 10% |
| Organização técnica | 5% |
| Qualidade de exportação | 5% |

Defina critérios objetivos sempre que possível.

Utilize também avaliação visual qualitativa.

Não invente precisão matemática para critérios subjetivos.

Uma nota elevada atribuída pelo próprio agente não substitui a aprovação do usuário.

Quando encontrar problemas, documente-os e aplique correções concretas.

---

# 22. MODOS DE OPERAÇÃO

Projete a skill para reconhecer diferentes intenções do usuário.

## ANALYZE_STYLE

Analisar referências e identificar suas características visuais.

## CREATE_STYLE

Desenvolver ou modificar uma identidade artística.

## CREATE_CHARACTER

Criar um personagem original a partir de uma descrição.

## CONVERT_CHARACTER

Converter uma imagem ou ilustração existente para a identidade visual do projeto.

## UPDATE_CHARACTER

Modificar um personagem aprovado preservando sua identidade.

## CREATE_EXPRESSIONS

Gerar novas expressões.

## CREATE_POSES

Gerar novas poses.

## CREATE_EQUIPMENT

Criar equipamentos e acessórios.

## CREATE_CREATURE

Criar criaturas ou transformações.

## CREATE_ENVIRONMENT

Criar cenários.

## COMPOSE_SCENE

Compor uma imagem com personagens, objetos e cenários existentes.

## INSPECT_VISUAL

Avaliar a qualidade artística e técnica de uma ilustração.

## CHECK_CONTINUITY

Comparar versões e identificar alterações inconsistentes.

## EXPORT_ASSETS

Exportar recursos em formatos utilizáveis.

A nomenclatura representa intenções de operação, não exige criar dezenas de comandos de terminal independentes.

Implemente apenas as interfaces que realmente forem úteis.

---

# 23. FORMATOS DE EXPORTAÇÃO

Forneça suporte para:

- SVG editável.
- PNG com transparência.
- PNG com fundo.
- WebP.
- JSON.
- Character sheets.
- Sprite sheets, quando aplicável.
- Bibliotecas de equipamentos.
- Bibliotecas de expressões.
- Bibliotecas de poses.

Permita exportar personagens inteiros ou componentes separados.

Mantenha compatibilidade futura com:

- Remotion.
- Blender, para importação de recursos compatíveis.
- Inkscape.
- Godot.
- Adobe After Effects, conforme suporte dos formatos.
- Editores de animação 2D.
- Aplicações web em React.

Não implemente integrações complexas desnecessárias nesta primeira versão.

---

# 24. INTERFACE DE VISUALIZAÇÃO

Desenvolva, se tecnicamente necessário, uma interface local simples para inspeção dos recursos produzidos.

A interface deverá permitir:

- Visualizar personagens.
- Alternar expressões.
- Alternar poses.
- Alternar equipamentos.
- Comparar versões.
- Inspecionar componentes.
- Visualizar transparência.
- Alterar o fundo.
- Comparar alturas.
- Visualizar a paleta.
- Exportar imagens.

Priorize funcionalidade e qualidade visual.

Não transforme essa interface em um projeto SaaS complexo.

Não adicione autenticação, banco de dados, serviços externos ou infraestrutura sem necessidade.

A interface deve auxiliar a avaliação da skill, não substituir sua funcionalidade principal.

---

# 25. TESTES

Implemente testes automatizados para verificar:

- Validade do SKILL.md.
- Conformidade com Agent Skills.
- Existência das referências internas.
- Validade dos esquemas JSON.
- Integridade dos arquivos SVG.
- Identificadores duplicados.
- Componentes ausentes.
- Dimensões incorretas.
- Problemas de exportação.
- Referências quebradas.
- Transformações inválidas.
- Reutilização de equipamentos.
- Preservação de características canônicas.
- Compatibilidade entre poses e personagens.
- Renderização de imagens.
- Consistência de arquivos exportados.

Crie avaliações práticas para verificar se a skill consegue:

1. Analisar uma referência visual.
2. Criar um personagem.
3. Criar diferentes expressões.
4. Criar diferentes poses.
5. Alterar uma vestimenta.
6. Preservar o rosto de um personagem.
7. Equipar uma arma.
8. Compor dois personagens em um cenário.
9. Exportar arquivos.
10. Identificar erros visuais introduzidos propositalmente.

Utilize a skill-creator oficial da Anthropic, caso esteja disponível e seja adequada, para apoiar o processo de avaliação.

Não declare um teste como aprovado sem executá-lo.

---

# 26. PRIMEIRA AVALIAÇÃO VISUAL OBRIGATÓRIA

Após implementar a infraestrutura inicial, desenvolva três propostas artísticas baseadas nas imagens fornecidas.

Utilize exatamente o mesmo personagem fictício nas três propostas.

Personagem de teste:

- Aventureiro humano adulto.
- Cabelo castanho.
- Barba curta.
- Roupas medievais verdes e marrons.
- Botas de couro.
- Capa.
- Cajado simples.

Não utilize personagens oficiais da minha campanha nesta primeira avaliação.

## Proposta A — Simple Cutout Fantasy

Priorize geometria simples, contornos limpos e facilidade de animação.

## Proposta B — Illustrated Fantasy Cartoon

Adicione maior detalhamento de equipamentos, texturas sutis e acabamento artesanal.

## Proposta C — Atmospheric Fantasy Cartoon

Preserve a simplicidade dos personagens e desenvolva maior qualidade de iluminação, sombras e atmosfera.

As três propostas deverão:

- Utilizar a mesma identidade básica.
- Possuir as mesmas características físicas.
- Utilizar a mesma pose.
- Utilizar o mesmo enquadramento.
- Possuir a mesma resolução.
- Utilizar condições equivalentes de comparação.

Produza para cada proposta:

- Personagem isolado.
- Vista frontal.
- Seis expressões.
- Três poses.
- Uma composição dentro de um cenário medieval.
- Arquivo SVG.
- Arquivo PNG.

Crie uma prancha comparativa com os resultados.

Inspecione visualmente cada proposta.

Documente as diferenças.

Não escolha unilateralmente o estilo artístico definitivo.

A aprovação final da identidade visual será realizada por mim.

---

# 27. ORGANIZAÇÃO E INSTALAÇÃO

A skill deverá ser reutilizável em diferentes projetos.

Verifique a estrutura oficial atualmente suportada pelo Claude Code.

Prepare a instalação global, preferencialmente em:

```text
~/.claude/skills/rpg-visual-studio/
```

Mantenha também uma versão portátil em um diretório de desenvolvimento.

Antes de modificar uma skill existente, preserve uma cópia de segurança.

Não sobrescreva outras skills.

Prepare, se compatível com a documentação atual, uma versão ZIP adequada para importação em outros ambientes do Claude que suportem skills personalizadas.

Documente diferenças de compatibilidade entre Claude Code, Claude Desktop e Claude na interface web.

Forneça instruções de instalação, atualização, remoção e utilização.

---

# 28. COMANDOS E EXEMPLOS DE UTILIZAÇÃO

A skill deverá poder ser invocada no Claude Code de forma semelhante a:

```text
/rpg-visual-studio
```

Exemplos de solicitações:

```text
/rpg-visual-studio Analise estas referências visuais.
```

```text
/rpg-visual-studio Crie um personagem com base nesta descrição.
```

```text
/rpg-visual-studio Converta esta imagem de referência para o estilo visual aprovado.
```

```text
/rpg-visual-studio Gere seis expressões para este personagem.
```

```text
/rpg-visual-studio Adicione esta armadura sem alterar a identidade visual do personagem.
```

```text
/rpg-visual-studio Compare estas duas versões e identifique inconsistências.
```

```text
/rpg-visual-studio Crie uma composição com três personagens em uma taverna medieval.
```

Verifique se a forma de invocação está de acordo com a documentação oficial atual.

---

# 29. REGRAS DE EXECUÇÃO

Execute o projeto de maneira autônoma dentro das permissões disponíveis.

Não limite sua resposta a um plano de desenvolvimento.

Realize efetivamente:

1. Pesquisa.
2. Análise das referências.
3. Definição arquitetural.
4. Implementação.
5. Criação de arquivos.
6. Desenvolvimento de ferramentas.
7. Renderização.
8. Inspeção visual.
9. Correções.
10. Testes.
11. Empacotamento.
12. Instalação, quando autorizada.

Caso existam subagentes disponíveis, utilize-os quando forem úteis para pesquisa, desenvolvimento, inspeção visual e testes.

Não use múltiplos agentes apenas para aumentar a complexidade.

Não utilize bibliotecas desnecessárias.

Não copie integralmente skills de terceiros sem verificar sua licença.

Não utilize conteúdo protegido de terceiros como recurso permanente redistribuível sem autorização.

Não utilize APIs pagas sem autorização.

Não ignore erros de implementação.

Não invente resultados.

Não declare concluídas funcionalidades não implementadas.

Não produza apenas desenhos de demonstração sem uma infraestrutura reutilizável.

Não confunda qualidade técnica com qualidade artística.

Priorize qualidade visual acima da quantidade de funcionalidades.

---

# 30. ENTREGÁVEIS FINAIS

Ao concluir, forneça:

- Skill completa e funcional.
- SKILL.md.
- Documentação técnica.
- Relatório de pesquisa.
- Relatório de análise visual.
- Guia de identidade artística.
- Ferramentas de geração e validação.
- Esquemas JSON.
- Recursos reutilizáveis.
- Exemplos funcionais.
- Testes.
- Resultados das avaliações.
- Três propostas artísticas renderizadas.
- Prancha comparativa.
- Arquivos SVG editáveis.
- Arquivos PNG.
- Pacote portátil da skill.
- Instruções de instalação.
- Instruções de utilização.
- Registro de limitações.
- Caminhos dos arquivos gerados.

Crie um relatório final denominado RESULTS.md contendo:

- Funcionalidades implementadas.
- Funcionalidades não implementadas.
- Dependências utilizadas.
- Testes executados.
- Testes aprovados.
- Testes reprovados.
- Problemas encontrados.
- Limitações visuais.
- Decisões arquiteturais.
- Sugestões de evolução.

O projeto somente deverá ser considerado tecnicamente concluído quando possuir uma skill utilizável, recursos renderizados e testes executados.

A identidade artística definitiva continuará aguardando minha aprovação.

---

# OBJETIVO FINAL

Quero possuir uma skill capaz de transformar uma descrição ou imagem de um personagem de RPG em um personagem 2D original, estilizado, modular, reutilizável e visualmente consistente.

Quero poder representar futuramente qualquer acontecimento da campanha utilizando os mesmos personagens, equipamentos, criaturas e cenários, sem perder a identidade visual estabelecida.

Não desenvolva a história da campanha.

Concentre todos os esforços na qualidade da identidade visual e na construção de uma infraestrutura artística permanente.

Inicie agora pela pesquisa e análise das referências fornecidas e prossiga para a implementação.