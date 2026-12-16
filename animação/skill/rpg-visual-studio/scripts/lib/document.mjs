// Montagem de documentos SVG completos a partir de grupos já desenhados.
import { renderHumanoide } from './humanoid.mjs';
import { renderCriatura } from './creature.mjs';
import { Ctx, ESTILO_PADRAO } from './draw.mjs';
import { deepMerge, esc, n } from './util.mjs';

export function resolverEstilo(estilo) {
  return deepMerge(ESTILO_PADRAO, estilo ?? {});
}

export function svgDoc({ width, height, viewBox, defs = '', body, title = '', fundo = null }) {
  const vb = viewBox ?? `0 0 ${width} ${height}`;
  const bg = fundo ? `<rect x="${vb.split(' ')[0]}" y="${vb.split(' ')[1]}" width="${vb.split(' ')[2]}" height="${vb.split(' ')[3]}" fill="${fundo}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${n(width)}" height="${n(height)}">
<title>${esc(title)}</title>
<defs>${defs}</defs>
${bg}${body}
</svg>
`;
}

/** Renderiza qualquer entidade (humanoide ou criatura) num ctx compartilhado. */
export function renderEntidade(ent, opts) {
  if (ent.tipo === 'criatura') return renderCriatura(ent, opts);
  return renderHumanoide(ent, opts);
}

/**
 * Personagem isolado num SVG próprio, enquadrado com margem, pés em y = 0.
 * opts: { vista, pose, expressao, estilo, biblioteca, fundo, largura }
 */
export function svgPersonagem(C, opts = {}) {
  const estilo = resolverEstilo(opts.estilo);
  const ctx = new Ctx(opts.prefixo ?? `${C.id}-`, estilo);
  const r = renderEntidade(C, { ...opts, estilo, ctx });
  const A = r.anat;
  const H = A.total * 1.24, W = Math.max(A.total * 0.92, A.comprimento ? A.comprimento * 2.1 : 0);
  const vb = `${n(-W / 2)} ${n(-A.total * 1.16)} ${n(W)} ${n(H)}`;
  const escalaSaida = (opts.altura ?? 720) / H;
  const sombra = opts.sombraChao === false ? '' : `<ellipse cx="0" cy="${n(A.h * 0.02)}" rx="${n((A.comprimento ?? A.ombrosW) * 0.7)}" ry="${n(A.h * 0.09)}" fill="#1e1a28" opacity=".22"/>`;
  return {
    svg: svgDoc({ width: W * escalaSaida, height: H * escalaSaida, viewBox: vb, defs: ctx.defsSvg(), body: sombra + r.svg, title: `${C.nome ?? C.id} — ${opts.vista ?? 'frente'}`, fundo: opts.fundo }),
    avisos: r.avisos, ctx, anat: A,
  };
}
