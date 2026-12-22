// Contexto de desenho: IDs com escopo por instância, <defs> e a "parte sombreada"
// (forma base + crescente de sombra + recorte de luz + textura + contorno).
import { mix, n, mapPath } from './util.mjs';

export const ESTILO_PADRAO = {
  id: 'base',
  geometria: 'suave',
  contorno: { largura: 3.6, cor: '#2b211c', interna: 0.55 },
  detalhe: 1,
  luz: { offset: [6, 5], tintSombra: null, forcaTint: 0, recorte: false, corRecorte: '#ffcf8a', opacidadeRecorte: 0.7 },
  texturas: false,
};

export class Ctx {
  constructor(prefix, estilo) {
    this.prefix = prefix;
    this.estilo = estilo;
    this.defs = [];
    this.k = 0;
    this.usados = new Set();
    this.tint = null; // tinta aplicada a membros "distantes"
    this.escala = 1; // escala de cena: contornos e sombras acompanham
    this.deforma = null; // animação: (nome) => f(x, y) | null, ondula tecido e cabelo
    this.batida = 0; // animação: graus de batida das asas de fada
    this.juntas = []; // manifesto do rig: { id, pai, pivo, camada }
  }

  junta(id, pai, pivo) {
    this.juntas.push({ id: `${this.prefix}${id}`, nome: id, pai: pai ? `${this.prefix}${pai}` : null, pivo: pivo.map((v) => Math.round(v * 100) / 100), ordem: this.juntas.length });
  }

  id(nome) {
    const full = `${this.prefix}${nome}`;
    if (this.usados.has(full)) {
      let i = 2;
      while (this.usados.has(`${full}-${i}`)) i++;
      this.usados.add(`${full}-${i}`);
      return `${full}-${i}`;
    }
    this.usados.add(full);
    return full;
  }

  def(svg) { this.defs.push(svg); }

  get lw() { return this.estilo.contorno.largura * this.escala; }
  get iw() { return this.estilo.contorno.largura * this.estilo.contorno.interna * this.escala; }
  get line() { return this.estilo.contorno.cor; }
  get prim() { return this.estilo.geometria === 'primitiva'; }
  get det() { return this.estilo.detalhe; }

  cor(c) {
    if (!this.tint) return c;
    return mix(c, this.tint.cor, this.tint.forca);
  }

  sombra(c) {
    const L = this.estilo.luz;
    return L.tintSombra ? mix(this.cor(c), L.tintSombra, L.forcaTint) : this.cor(c);
  }

  /**
   * Parte sombreada.
   * opt: { lw, tex, inner, over, noRim, attrs, pivot, escalaLuz }
   */
  part(nome, d, fill, fillS, opt = {}) {
    const def = this.deforma?.(nome);
    if (def) {
      d = mapPath(d, def);
      const interno = (s) => s && s.replace(/ d="([^"]+)"/g, (_, x) => ` d="${mapPath(x, def)}"`);
      opt = { ...opt, inner: interno(opt.inner), over: interno(opt.over) };
    }
    const L = this.estilo.luz;
    const k = `${this.prefix}f${++this.k}`;
    const s = (opt.escalaLuz ?? 1) * this.escala;
    this.def(`<path id="${k}" d="${d}"/>`);
    this.def(`<clipPath id="c${k}"><use href="#${k}"/></clipPath>`);
    const gid = this.id(nome);
    let g = `<g id="${gid}" data-parte="${nome}"${opt.pivot ? ` data-pivot="${opt.pivot}"` : ''}${opt.attrs ? ' ' + opt.attrs : ''}>`;
    g += `<use href="#${k}" fill="${this.sombra(fillS)}"/>`;
    g += `<g clip-path="url(#c${k})"><use href="#${k}" fill="${this.cor(fill)}" transform="translate(${n(-L.offset[0] * s)},${n(-L.offset[1] * s)})"/>`;
    if (opt.tex && this.estilo.texturas) g += `<use href="#${k}" fill="url(#${this.prefix}tx-${opt.tex})"/>`;
    if (opt.padrao) g += `<use href="#${k}" fill="url(#${opt.padrao})"/>`;
    if (L.recorte && !opt.noRim) {
      this.def(`<mask id="m${k}" maskUnits="userSpaceOnUse" x="-4000" y="-4000" width="8000" height="8000"><use href="#${k}" fill="#fff"/><use href="#${k}" fill="#000" transform="translate(${n(3.5 * s)},${n(3 * s)})"/></mask>`);
      g += `<use href="#${k}" fill="${L.corRecorte}" opacity="${L.opacidadeRecorte}" mask="url(#m${k})"/>`;
    }
    if (opt.inner) g += opt.inner;
    g += `</g><use href="#${k}" fill="none" stroke="${this.line}" stroke-width="${n(opt.lw ?? this.lw)}" stroke-linejoin="round"/>`;
    if (opt.over) g += opt.over;
    return g + '</g>';
  }

  // forma lisa (sem sombra), útil para olhos, marcas, efeitos
  flat(d, fill, extra = '') {
    return `<path d="${d}" fill="${this.cor(fill)}" ${extra}/>`;
  }

  stroke(d, w = this.iw, c = this.line, extra = '') {
    return `<path d="${d}" fill="none" stroke="${this.cor(c)}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  }

  // costura tracejada: só aparece com detalhe >= 2
  stitch(d, c = '#d8c39a') {
    return this.det >= 2 && d ? this.stroke(d, 1.3, c, 'stroke-dasharray="3 3" opacity=".8"') : '';
  }

  texturaDefs() {
    if (!this.estilo.texturas) return '';
    const p = this.prefix;
    return `<pattern id="${p}tx-tecido" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="6" stroke="#000" stroke-width="1" opacity=".09"/></pattern>
<pattern id="${p}tx-couro" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="2" cy="3" r=".9" fill="#000" opacity=".18"/><circle cx="6.5" cy="7" r=".7" fill="#fff" opacity=".1"/></pattern>
<pattern id="${p}tx-madeira" width="5" height="22" patternUnits="userSpaceOnUse"><path d="M2.5,0 C1.5,8 3.5,14 2.5,22" stroke="#000" stroke-width=".8" fill="none" opacity=".18"/></pattern>
<pattern id="${p}tx-cabelo" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)"><line x1="0" y1="0" x2="0" y2="7" stroke="#000" stroke-width=".8" opacity=".12"/></pattern>
<pattern id="${p}tx-metal" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="10" stroke="#fff" stroke-width="1.2" opacity=".1"/></pattern>
<pattern id="${p}tx-pedra" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="3" cy="4" r="1.1" fill="#000" opacity=".15"/><circle cx="10" cy="10" r=".9" fill="#fff" opacity=".12"/></pattern>`;
  }

  defsSvg() {
    return this.texturaDefs() + '\n' + this.defs.join('\n');
  }
}
