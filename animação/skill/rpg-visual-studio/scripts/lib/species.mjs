// Proporções-base por espécie, em "cabeças" (h). São pontos de partida
// técnicos, não traços de personalidade: o JSON do personagem pode sobrescrever tudo.
//   cabecas: altura total / altura da cabeça
//   pescoco, tronco: comprimento em h      ombros, cintura, quadril: largura em h
//   membros: espessura relativa             bracos: comprimento relativo
//   alturaCm: altura padrão quando o personagem não informa
export const ESPECIES = {
  humano:     { cabecas: 5.0, pescoco: 0.3, tronco: 1.55, ombros: 1.08, cintura: 0.8, quadril: 0.86, membros: 1.0, bracos: 1.0, alturaCm: 175, orelhas: 'humana' },
  elfo:       { cabecas: 5.4, pescoco: 0.34, tronco: 1.62, ombros: 0.98, cintura: 0.72, quadril: 0.8, membros: 0.88, bracos: 1.04, alturaCm: 180, orelhas: 'pontuda' },
  anao:       { cabecas: 3.9, pescoco: 0.15, tronco: 1.36, ombros: 1.34, cintura: 1.12, quadril: 1.0, membros: 1.28, bracos: 0.86, alturaCm: 135, orelhas: 'humana' },
  halfling:   { cabecas: 3.6, pescoco: 0.18, tronco: 1.12, ombros: 0.9, cintura: 0.78, quadril: 0.82, membros: 0.92, bracos: 0.9, alturaCm: 95, orelhas: 'pontuda-curta' },
  gnomo:      { cabecas: 3.3, pescoco: 0.16, tronco: 1.02, ombros: 0.86, cintura: 0.76, quadril: 0.8, membros: 0.86, bracos: 0.9, alturaCm: 100, orelhas: 'pontuda-curta' },
  orc:        { cabecas: 5.2, pescoco: 0.2, tronco: 1.68, ombros: 1.42, cintura: 1.02, quadril: 1.0, membros: 1.34, bracos: 1.06, alturaCm: 195, orelhas: 'pontuda-curta', presas: 'grandes' },
  'meio-orc': { cabecas: 5.1, pescoco: 0.28, tronco: 1.6, ombros: 1.22, cintura: 0.9, quadril: 0.92, membros: 1.16, bracos: 1.02, alturaCm: 185, orelhas: 'pontuda-curta', presas: 'pequenas' },
  tiefling:   { cabecas: 5.0, pescoco: 0.3, tronco: 1.55, ombros: 1.04, cintura: 0.78, quadril: 0.84, membros: 0.98, bracos: 1.0, alturaCm: 175, orelhas: 'pontuda', chifres: 'curvos', cauda: 'fina' },
  draconato:  { cabecas: 5.3, pescoco: 0.34, tronco: 1.66, ombros: 1.26, cintura: 0.94, quadril: 0.94, membros: 1.2, bracos: 1.02, alturaCm: 190, orelhas: 'nenhuma', focinho: 'reptil', cauda: 'grossa' },
  goblin:     { cabecas: 3.6, pescoco: 0.12, tronco: 1.06, ombros: 0.82, cintura: 0.72, quadril: 0.76, membros: 0.8, bracos: 1.08, alturaCm: 105, orelhas: 'grande' },
  kobold:     { cabecas: 3.4, pescoco: 0.2, tronco: 1.06, ombros: 0.78, cintura: 0.7, quadril: 0.74, membros: 0.8, bracos: 0.96, alturaCm: 90, orelhas: 'nenhuma', focinho: 'reptil', cauda: 'fina' },
  'morto-vivo': { cabecas: 5.0, pescoco: 0.24, tronco: 1.55, ombros: 1.0, cintura: 0.6, quadril: 0.76, membros: 0.62, bracos: 1.0, alturaCm: 175, orelhas: 'nenhuma', caveira: true },
  fada:       { cabecas: 4.5, pescoco: 0.3, tronco: 1.38, ombros: 0.9, cintura: 0.68, quadril: 0.84, membros: 0.8, bracos: 1.0, alturaCm: 120, orelhas: 'pontuda' },
  personalizado: { cabecas: 5.0, pescoco: 0.3, tronco: 1.55, ombros: 1.08, cintura: 0.8, quadril: 0.86, membros: 1.0, bracos: 1.0, alturaCm: 175, orelhas: 'humana' },
};

const TIPO_CORPO = {
  esguio: { ombros: 0.92, cintura: 0.9, membros: 0.88 },
  medio: { ombros: 1, cintura: 1, membros: 1 },
  atletico: { ombros: 1.08, cintura: 0.96, membros: 1.08 },
  robusto: { ombros: 1.12, cintura: 1.18, membros: 1.14 },
  largo: { ombros: 1.2, cintura: 1.25, membros: 1.2 },
};

// Resolve a anatomia final em pixels a partir de espécie + corpo do personagem + escala.
export function anatomia(personagem, escala = 1) {
  const esp = ESPECIES[personagem.especie] ?? ESPECIES.personalizado;
  const corpo = personagem.corpo ?? {};
  const tipo = TIPO_CORPO[corpo.tipo] ?? TIPO_CORPO.medio;
  const P = { ...esp, ...(corpo.proporcoes ?? {}) };
  const alturaCm = personagem.alturaCm ?? esp.alturaCm;
  const total = alturaCm * (480 / 175) * escala;
  const h = total / P.cabecas;
  // forma feminina: ombros e cintura mais estreitos, quadril um pouco mais largo
  const fem = corpo.forma === 'feminina' ? { ombros: 0.9, cintura: 0.84, quadril: 1.06, membros: 0.9 } : { ombros: 1, cintura: 1, quadril: 1, membros: 1 };
  const ombros = P.ombros * tipo.ombros * fem.ombros * (corpo.ombros ?? 1);
  const membros = P.membros * tipo.membros * fem.membros * (corpo.membros ?? 1);
  const A = {
    especie: personagem.especie, P, h, total, alturaCm,
    chinY: -total + h,
    pescoco: P.pescoco * h,
    tronco: P.tronco * h,
    ombrosW: ombros * h,
    cinturaW: P.cintura * tipo.cintura * fem.cintura * h,
    quadrilW: P.quadril * fem.quadril * h,
    feminina: corpo.forma === 'feminina',
    bracoW: 0.27 * h * membros, antebracoW: 0.24 * h * membros, maoR: 0.15 * h * Math.sqrt(membros),
    coxaW: 0.37 * h * membros, canelaW: 0.31 * h * membros,
    braco: 0.9 * h * P.bracos, antebraco: 0.78 * h * P.bracos,
  };
  A.ombroY = A.chinY + A.pescoco;
  A.quadrilY = A.ombroY + A.tronco;
  const perna = -A.quadrilY;
  A.coxa = perna * 0.5;
  A.canela = perna * 0.42;
  A.tornozelo = perna * 0.08;
  A.ombroX = A.ombrosW / 2 - A.bracoW * 0.45;
  A.quadrilX = Math.max(A.quadrilW / 2 - A.coxaW * 0.55, A.coxaW * 0.48);
  A.pe = 0.44 * h * Math.sqrt(membros);
  return A;
}
