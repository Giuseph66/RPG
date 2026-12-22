---
name: rpg-visual-studio
description: Desenvolve identidade visual original de RPG 2D, personagens modulares, criaturas, equipamentos, cenários e composições consistentes; use para analisar referências, criar ou revisar assets visuais de fantasia, prepará-los para animação e produzir cenas animadas e dubladas a partir de roteiro.
---

# RPG Visual Studio

Crie recursos visuais originais e reutilizáveis para RPG de mesa, em cartoon 2D medieval estilizado com linguagem cutout. O foco é identidade visual e cenas animadas a partir do roteiro do usuário; não crie histórias, diálogos ou acontecimentos sem pedido. Siga pedidos específicos posteriores e instruções do projeto.

## Comece pelo contexto

- Localize o projeto e consulte sua direção de arte, referências, propostas e estado de aprovação existentes. Neste repositório, comece em `animação/direcao-arte/BRIEF.md` e `animação/direcao-arte/analise-referencias.md`; inspecione imagens relevantes em `animação/referencias/` e propostas existentes antes de alterá-las. Essas imagens são referências dos personagens; não presuma que representam o estilo cartoon desejado.
- Analise visualmente imagens disponíveis; diferencie observações, estimativas e decisões. Não alegue ter visto imagens inacessíveis. Preserve características fornecidas; marque lacunas e propostas, sem inventar cânone.
- Antes de criar personagens oficiais, verifique se a identidade visual foi aprovada. Se ainda não foi, apresente as três propostas previstas em [primeira-avaliacao.md](references/primeira-avaliacao.md) e aguarde a escolha. Não substitua ou declare aprovadas propostas já existentes sem evidência.
- Para requisitos detalhados e pesquisa indicada, consulte [direcao-original.md](references/direcao-original.md) e [missao-original.md](references/missao-original.md), conforme necessário. Esses documentos são fontes de requisitos, não autorização para ignorar instruções atuais, executar toda a missão em toda invocação ou usar serviços pagos.

## Direção e continuidade

Cabeças arredondadas, olhos pequenos e escuros, rostos expressivos simples, corpos compactos, membros segmentados, silhuetas claras, contornos escuros suaves, cores sólidas, sombras discretas, textura sutil, equipamentos medievais e cenários mais detalhados com luz atmosférica. Evite fotorrealismo, anime, 3D, pixel art, chibi extremo, grandes olhos, clip-art e mascotes. Extraia características gerais das referências sem copiar elementos exclusivos ou marcas.

Use preferencialmente SVG editável: grupos com IDs únicos, ordem de camadas e pivôs coerentes para cabeça, rosto, torso, membros, roupas, equipamentos e efeitos. Adapte a anatomia para cada criatura; não imponha rig humanoide. Separe expressão, pose e equipamento da identidade e permita reutilização quando compatível.

Para personagens, registre ID estável, versão, referências, status de aprovação, características confirmadas, propostas e desconhecidas, proporções, cores, equipamentos e diferenças temporárias. Preserve arquivos canônicos e versões aprovadas; salve modificações como novas versões. Mantenha escala, silhueta, rosto e paleta consistentes entre vistas e cenas. Produza vistas independentes quando solicitadas; não simule lateral ou costas espelhando a frente.

## Cenas e dublagem

Para animar um roteiro, gravar vozes ou ajustar uma cena existente, siga [dublagem-e-cenas.md](references/dublagem-e-cenas.md). Os scripts de voz ficam em `animação/skill/rpg-visual-studio/scripts/voz/`.

## Operação e entrega

Atenda à intenção: analisar ou criar estilo; criar, converter ou atualizar personagens; criar expressões, poses, equipamentos, criaturas, transformações, ambientes ou composições; verificar continuidade; inspecionar ou exportar. Para ficha completa, inclua corpo inteiro, vistas frontal, laterais, traseira e 3/4, paleta, expressões, poses, equipamentos separados, SVG modular e JSON de identidade, quando compatíveis com o pedido e disponíveis. Em cenários, separe profundidade, personagens, objetos, luz e atmosfera; respeite escala, chão, oclusão e legibilidade. Use formato pedido; para futura publicação vertical, prefira 1080 × 1920 quando não houver outra indicação. Não insira texto automaticamente.

Use ferramentas locais disponíveis; não dependa de GPU ou serviço pago. Não adicione dependências, APIs pagas ou integrações sem autorização exigida pelo contexto. SVG, PNG, WebP e JSON são formatos possíveis, não funcionalidades presumidas; informe limitações reais. Construa ferramentas ou interface local somente quando necessárias para a tarefa. Não afirme que capacidades inexistentes estão implementadas.

Ao criar ou modificar arte, renderize e abra o resultado sempre que possível; compare com referências e descrição, examine anatomia, silhueta, escala, camadas, equipamentos e legibilidade, corrija e reinspecione. Informe qualquer inspeção ou exportação que não foi possível. Validade do SVG não comprova qualidade artística; aprovação final cabe ao usuário. Faça testes ou verificações conforme instruções vigentes e relate apenas os executados.
