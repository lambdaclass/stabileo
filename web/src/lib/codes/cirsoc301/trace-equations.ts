export function tensileForceEquation(limit: 'yield' | 'rupture', conversion: '/1000' | '·10⁻³'): string {
  const [stress, area] = limit === 'yield' ? ['Fy', 'Ag'] : ['Fu', 'Ae'];
  return `{${stress}}·{${area}}${conversion} = {Pn} kN`;
}

export const elasticBucklingMoment = 'Mn = min(Mcr, Mp) = {Mn} kN·m';
export const inelasticBucklingMoment = 'Mn = min(Cb·[Mp − (Mp − Mr)·(Lb − Lp)/(Lr − Lp)], Mp) = {Mn} kN·m';

export const torsionalLengthTrace = '  {source} = {Lz} m, kz = {kz}';
