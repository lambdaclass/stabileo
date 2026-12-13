/**
 * Predimensioning rules, each with where it comes from and where it applies. Values only: the
 * sources are listed by their id in the structural library's register (`fuentes-*.csv`), never
 * quoted. Every rule is experimental until checked against the app's own sizing on real cases.
 */

export type RuleStatus = 'experimental' | 'checked';

export interface Rule {
  id: string;
  /** Register ids of the values (`datos-acero.csv`, `datos-hormigon.csv`) and their sources. */
  data: readonly string[];
  sources: readonly string[];
  /** What it gives, in a few words. */
  gives: string;
  /** Where it applies; outside it the rule is not used. */
  range: Readonly<Record<string, readonly [number, number]>>;
  status: RuleStatus;
}

export const RULES = {
  trussFlatDepth: {
    id: 'steel.truss.flat.depth', data: ['DA-022', 'DA-075', 'DA-091'], sources: ['AC-01', 'AC-16', 'AC-34'],
    gives: 'depth of a parallel-chord truss: span/12, between span/10 and span/15',
    range: { spanM: [8, 60] }, status: 'experimental',
  },
  trussPitchedRise: {
    id: 'steel.truss.pitched.rise', data: ['DA-021'], sources: ['AC-01'],
    gives: 'rise of a pitched (triangular) truss: span/5 to span/10',
    range: { spanM: [8, 40] }, status: 'experimental',
  },
  trussPanel: {
    id: 'steel.truss.panel', data: ['DA-009'], sources: ['AC-02'],
    gives: 'diagonals at 40 to 50 degrees to the chord: panels about as long as the truss is deep',
    range: { spanM: [8, 60] }, status: 'experimental',
  },
  trussChordArea: {
    id: 'steel.truss.chord.area', data: ['DA-078'], sources: ['AC-16'],
    gives: 'chord force from the beam moment over the depth, N = wL²/(8h), area N/(0.9 fy)',
    range: { spanM: [8, 60] }, status: 'experimental',
  },
  portalRafterDepth: {
    id: 'steel.portal.rafter.depth', data: ['DA-023', 'DA-072'], sources: ['AC-01', 'AC-16'],
    gives: 'rafter of a solid-web portal frame about span/55 deep',
    range: { spanM: [12, 50] }, status: 'experimental',
  },
  portalColumnInertia: {
    id: 'steel.portal.column.inertia', data: ['DA-006'], sources: ['AC-02'],
    gives: 'portal column with about 1.5 times the rafter\'s inertia',
    range: { spanM: [12, 50] }, status: 'experimental',
  },
  frameSpacing: {
    id: 'steel.shed.frame.spacing', data: ['DA-004', 'DA-081'], sources: ['AC-02', 'AC-22'],
    gives: 'frames 5 to 8 m apart, about span/4',
    range: { spanM: [12, 50] }, status: 'experimental',
  },
  purlinSpan: {
    id: 'steel.purlin.span', data: ['DA-029', 'DA-030'], sources: ['AC-01'],
    gives: 'cold-formed C purlins up to 10 m, Z up to 12 m',
    range: { bayM: [3, 12] }, status: 'experimental',
  },
  trussTransportDepth: {
    id: 'steel.truss.transport.depth', data: ['atlas-v1:r8-adaptativo', 'atlas-v1:transporte'], sources: ['barrido-reticulados'],
    gives: 'a truss no deeper than the 3 m that travels whole: from about 30 m of span the lightest is span/(3 m)',
    range: { spanM: [24, 48] }, status: 'experimental',
  },
  trussSuctionTypology: {
    id: 'steel.truss.suction.typology', data: ['atlas-v1:r2-viento-arriostramiento', 'atlas-v1:r8-adaptativo'], sources: ['barrido-reticulados'],
    gives: 'with roof suction of 1.2 kN/m² or more, Warren (with or without posts) is lighter than Pratt',
    range: { suctionKnM2: [1.2, 1.8] }, status: 'experimental',
  },
  trussBottomBracing: {
    id: 'steel.truss.bottom.bracing', data: ['atlas-v1:r2-viento-arriostramiento'], sources: ['barrido-reticulados'],
    gives: 'a bottom chord braced only at the supports makes the truss 1.8 to 2.2 times heavier than braced at every node',
    range: { spanM: [12, 48] }, status: 'experimental',
  },
  rcBeamDepth: {
    id: 'rc.beam.depth', data: ['HD-005', 'HD-015', 'HD-016', 'HD-046'], sources: ['HOR-034', 'HOR-015', 'HOR-021'],
    gives: 'beam depth span/12 continuous, span/10 simply supported, never under span/16 or span/21, in 5 cm steps',
    range: { spanM: [2, 10] }, status: 'experimental',
  },
  rcBeamWidth: {
    id: 'rc.beam.width', data: ['HD-006'], sources: ['HOR-034'],
    gives: 'beam width a third to a fifth of its depth, at least 12 cm',
    range: { depthM: [0.2, 1.2] }, status: 'experimental',
  },
  rcSlabThickness: {
    id: 'rc.slab.thickness', data: ['HD-008', 'HD-013', 'HD-014', 'HD-045'], sources: ['HOR-034', 'HOR-015', 'HOR-021'],
    gives: 'two-way slab about the short span/40, at least 12 cm; one-way span/28 continuous, span/20 simply supported',
    range: { spanM: [2, 7] }, status: 'experimental',
  },
  rcColumnArea: {
    id: 'rc.column.area', data: ['HD-004', 'HD-010', 'HD-011', 'HD-012'], sources: ['HOR-034'],
    gives: 'column area from 10 kN/m² per floor over its tributary area, Ag = 2.1 N/(0.01 fy + 0.85 f\'c), corners 1.3 times, at least 20 cm',
    range: { storeys: [1, 10] }, status: 'experimental',
  },
} as const satisfies Record<string, Rule>;

export type RuleKey = keyof typeof RULES;

/** Whether every value given lies in the rule's range. */
export function applies(rule: Rule, at: Readonly<Record<string, number>>): boolean {
  return Object.entries(rule.range).every(([k, [lo, hi]]) => at[k] === undefined || (at[k]! >= lo && at[k]! <= hi));
}
