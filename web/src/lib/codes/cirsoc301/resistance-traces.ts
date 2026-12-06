export const yieldForce = '{Fy}·{Ag}·10⁻³';
export const ruptureForce = '{Fu}·{Ae}·10⁻³';
export const compressionForce = '{Fcr}·{Ag}·10⁻³';
export const shearForce = '{Fy}·{Aw}·{Cv}·10⁻³';
export const elasticBucklingMoment = 'Mn = min(Mcr, Mp) = {Mn} kN·m';
export const inelasticBucklingMoment = 'Mn = min(Cb·[Mp − (Mp − Mr)·(Lb − Lp)/(Lr − Lp)], Mp) = {Mn} kN·m';

export const torsionalLengthTrace = '{source} = {Lz} m, kz = {kz}';

const memberOperands: Record<string, readonly string[]> = {
  'g.vn': ['Fy', 'Aw', 'Cv'],
  'g.vnPhi': ['Fy', 'Aw', 'Cv'],
  'g.web': ['Aw'],
  'g.angle': ['Aw'],
  'g.box': ['Aw'],
  'g.tee': ['Aw'],
  'g6.flanges': ['Aw'],
  'd.uShearLag': ['xBar', 'L'],
};

/** The member checker's messages carry the same operands under either specification's namespace. */
const substitutionOperands: Record<string, readonly string[]> = {
  ...Object.fromEntries(Object.entries(memberOperands).flatMap(([k, v]) => [[`c301.${k}`, v], [`a360.${k}`, v]])),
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
