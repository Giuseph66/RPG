// Compositor de cena: cenário em camadas + personagens/criaturas posicionados
// por profundidade, com luz compartilhada aplicada por cima (sem alterar a paleta
// original de ninguém).
import { Ctx } from './draw.mjs';
import { renderEntidade, resolverEstilo, svgDoc } from './document.mjs';
import { cenario, NOMES_CAMADAS } from './environment.mjs';
import { n } from './util.mjs';

export const FORMATOS = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350] };

/**
 * cena: { formato | largura+altura, cenario: {tipo, luz, efeitos, horizonte},
 *         alturaHumana (fração da altura da imagem para humano 175 cm em prof=0),
 *         elenco: [{ ent, vista, pose, expressao, expressaoId, x (0..1), prof (0..1) }] }
 */
export function comporCena(cena, { estilo, biblioteca } = {}) {
  const [W, H] = cena.largura && cena.altura ? [cena.largura, cena.altura] : FORMATOS[cena.formato ?? '9:16'];
  if (!W) throw new Error(`formato desconhecido: ${cena.formato}`);
  const est = resolverEstilo(estilo);
  const cen = cenario({ detalhe: est.cenario?.detalhe ?? 1, ...cena.cenario }, W, H, 'cena-');
  const hz = cen.horizonte;
  const altHumana = (cena.alturaHumana ?? (H > W ? 0.36 : 0.5)) * H;
  const escalaBase = altHumana / 480;
  let defs = cen.defs;
  const avisos = [];
  const camada = (i, conteudo) => `<g id="camada-${i}-${NOMES_CAMADAS[i]}" data-camada="${i}" data-parallax="${[0.1, 0.25, 0.6, 1, 1, 1.3, 0, 0][i - 1]}">${conteudo ?? ''}</g>`;
  // personagens: mais distantes primeiro
  const elenco = [...(cena.elenco ?? [])].sort((a, b) => (b.prof ?? 0) - (a.prof ?? 0));
  let pers = '';
  elenco.forEach((e, i) => {
    const prof = e.prof ?? 0;
    const s = escalaBase * (1 - 0.45 * prof);
    const yChao = H * 0.94 - (H * 0.94 - (hz + (H - hz) * 0.12)) * prof;
    const x = (e.x ?? 0.5) * W;
    const ctx = new Ctx(`p${i}-${e.ent.id}-`, est);
    const r = renderEntidade(e.ent, { vista: e.vista ?? 'frente', pose: e.pose, expressao: e.expressao, expressaoId: e.expressaoId, estilo: est, ctx, escala: s, biblioteca });
    avisos.push(...r.avisos);
    defs += ctx.defsSvg();
    const A = r.anat;
    pers += `<g data-elenco="${e.ent.id}" transform="translate(${n(x)},${n(yChao)})"><ellipse cx="0" cy="${n(A.h * 0.02)}" rx="${n((A.comprimento ?? A.ombrosW) * 0.7)}" ry="${n(A.h * 0.09)}" fill="#14101e" opacity=".3"/>${r.svg}</g>`;
  });
  const c = cen.camadas;
  // objetos de interação: false remove; 'atras' desenha antes do elenco (evita cobrir pés numa formação)
  const obj = cena.cenario?.objetos;
  const c5 = obj === false ? '' : c[5];
  const body = [1, 2, 3].map((i) => camada(i, c[i])).join('\n') + (obj === 'atras' ? camada(5, c5) + camada(4, pers) : camada(4, pers) + camada(5, c5)) + [6, 7, 8].map((i) => camada(i, c[i])).join('\n');
  return { svg: svgDoc({ width: W, height: H, defs, body, title: cena.titulo ?? `Cena ${cena.cenario?.tipo}` }), avisos, W, H };
}
