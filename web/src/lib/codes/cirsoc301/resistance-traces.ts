export const yieldForce = '{Fy}·{Ag}·10⁻³';
export const ruptureForce = '{Fu}·{Ae}·10⁻³';
export const compressionForce = '{Fcr}·{Ag}·10⁻³';
export const shearForce = '{Fy}·{Aw}·{Cv}·10⁻³';
export const elasticBucklingMoment = 'Mn = min(Mcr, Mp) = {Mn} kN·m';
export const inelasticBucklingMoment = 'Mn = min(Cb·[Mp − (Mp − Mr)·(Lb − Lp)/(Lr − Lp)], Mp) = {Mn} kN·m';

export const torsionalLengthTrace = '{source} = {Lz} m, kz = {kz}';
const substitutionOperands: Record<string, readonly string[]> = {
  'c301.g.vn': ['Fy', 'Aw', 'Cv'],
  'c301.g.web': ['Aw'],
  'c301.g.angle': ['Aw'],
  'c301.g6.flanges': ['Aw'],
  'c301.d.uShearLag': ['xBar', 'L'],
  'steel.tc.calc.u': ['xBar', 'L'],
  'steel.tc.calc.xBarWeld': ['xBar', 'L'],
  'steel.tc.calc.xBarBolt': ['xBar', 'L', 'pitch'],
};

const operandFormats = new Map<string | undefined, Intl.NumberFormat>();

export function formatSubstitutionOperand(key: string, name: string, value: number, locale?: string): string | undefined {
  if (!substitutionOperands[key]?.includes(name)) return undefined;
  let format = operandFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale ?? 'en', {
      useGrouping: locale !== undefined,
      maximumSignificantDigits: 16,
    });
    operandFormats.set(locale, format);
  }
  return format.format(value);
}
