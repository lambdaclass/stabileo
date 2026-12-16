/**
 * Predimensioning rules, each with where it comes from and where it applies. Values only: the
 * sources are listed by their id in the structural library's register (`fuentes-*.csv`), never
 * quoted. Every rule is experimental until checked against the app's own sizing on real cases.
 */

export type RuleStatus = 'experimental' | 'checked';

export interface Rule {
  id: string;
  /** Register ids of the values (`datos-*.csv`) or decision rules (`reglas-*.csv`) and their sources. */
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
    gives: 'depth of a parallel-chord truss: span/15, the one depth inside every book\'s range (span/10 to span/20)',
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
  rcColumnSlenderness: {
    id: 'rc.column.slenderness', data: ['RH-022'], sources: ['HOR-039'],
    gives: 'a column with storey height over its side of 20 or more is slender: second order to be checked',
    range: { storeys: [1, 30] }, status: 'experimental',
  },
  rcColumnSimplified: {
    id: 'rc.column.simplified', data: ['RH-041', 'RH-030'], sources: ['HOR-052'],
    gives: 'a column side of at least 0.25 m and of the clear height over 10 inside, 9 on an edge, 8 at a corner spares the slenderness check; 0.30 m with earthquake',
    range: { storeys: [1, 5] }, status: 'experimental',
  },
  rcBeamMinimum: {
    id: 'rc.beam.minimum', data: ['RH-038', 'RH-040'], sources: ['HOR-052'],
    gives: 'beam depth at least span/14 with both ends continuous (span/11 simply supported) under partitions; width half the depth, at least 0.20 m',
    range: { spanM: [2, 12] }, status: 'experimental',
  },
  rcGridSpacing: {
    id: 'rc.grid.spacing', data: ['RH-057', 'RH-001', 'RH-023'], sources: ['HOR-041', 'HOR-039'],
    gives: 'columns 6 to 10 m apart; past 10 m a beam-and-slab floor stops being economic: flat or post-tensioned slab, or band beams',
    range: { spanM: [3, 16] }, status: 'experimental',
  },
  rcWallsBalanced: {
    id: 'rc.walls.balanced', data: ['RH-033', 'RH-072', 'RH-079', 'RH-091'], sources: ['HOR-052', 'HOR-054', 'HOR-062'],
    gives: 'walls in at least two planes per direction, near the perimeter and symmetric: walls on a single line twist the building',
    range: { storeys: [1, 30] }, status: 'experimental',
  },
  rcWallsContinuous: {
    id: 'rc.walls.continuous', data: ['RH-036', 'RH-075'], sources: ['HOR-052', 'HOR-054'],
    gives: 'walls continuous down to the foundation: a wall that stops above an open storey makes it soft',
    range: { storeys: [2, 30] }, status: 'experimental',
  },
  rcStoreyRegular: {
    id: 'rc.storey.regular', data: ['RH-076'], sources: ['HOR-054'],
    gives: 'storey stiffness constant or decreasing upwards: a ground storey much taller than the rest is soft',
    range: { storeys: [2, 30] }, status: 'experimental',
  },
  buildingSlenderness: {
    id: 'building.slenderness', data: ['RH-050'], sources: ['HOR-041'],
    gives: 'height over the narrower plan width up to 6 is easy; from 8 the dynamics govern',
    range: { storeys: [1, 60] }, status: 'experimental',
  },
  buildingPlanAspect: {
    id: 'building.plan.aspect', data: ['RH-048'], sources: ['HOR-052'],
    gives: 'a floor diaphragm no longer than 4 times its width',
    range: { storeys: [1, 60] }, status: 'experimental',
  },
  buildingJoints: {
    id: 'building.joints', data: ['RC-050', 'RH-088', 'RA-047'], sources: ['PME-057', 'HOR-061', 'AC-37'],
    gives: 'a cast-in-place concrete building gets expansion joints every 25 to 50 m; a precast one with the temperature figure, 105 to 180 m',
    range: { lengthM: [25, 400] }, status: 'experimental',
  },
  rcColumnTransfer: {
    id: 'rc.column.transfer', data: ['RH-014'], sources: ['HOR-039'],
    gives: 'columns stacked from storey to storey: a column that stands on no column or wall below needs a transfer beam, costly and disruptive',
    range: { storeys: [2, 60] }, status: 'experimental',
  },
  rcWallSlender: {
    id: 'rc.wall.slender', data: ['RH-026'], sources: ['HOR-039'],
    gives: 'a concrete wall with its clear height over its thickness past 20 is slender: avoid it',
    range: { storeys: [1, 60] }, status: 'experimental',
  },
  rcSlabPartitions: {
    id: 'rc.slab.partitions', data: ['RH-039'], sources: ['HOR-052'],
    gives: 'a one-way solid slab under masonry partitions at least span/14 simply supported, span/19 continuous',
    range: { spanM: [2, 7] }, status: 'experimental',
  },
  rcBeamSeismic: {
    id: 'rc.beam.seismic', data: ['RH-083', 'RH-040'], sources: ['HOR-054', 'HOR-052'],
    gives: 'a beam that takes earthquake: at least 0.25 m wide, its clear span over its width up to 25 and span times depth over width squared up to 100',
    range: { spanM: [2, 12] }, status: 'experimental',
  },
  rcWallsSeismic: {
    id: 'rc.walls.seismic', data: ['RH-031', 'RC-017'], sources: ['HOR-052', 'PME-053'],
    gives: 'in a moderate or high seismic zone, concrete walls continuous from the foundation to the roof in both directions, the frames carrying the gravity; else frames designed as ductile',
    range: { storeys: [1, 60] }, status: 'experimental',
  },
  shedPortalOrTruss: {
    id: 'steel.shed.portal.or.truss', data: ['RA-001', 'RA-049', 'DA-001'], sources: ['AC-38', 'AC-37', 'AC-02'],
    gives: 'a solid-web portal up to about 16 m of span; from 16 to 20 m compare with trusses, which weigh 15 to 25 % less at 25 to 35 m, where portals are still the usual frame',
    range: { spanM: [6, 40] }, status: 'experimental',
  },
  shedJoints: {
    id: 'steel.shed.joints', data: ['RA-047'], sources: ['AC-37'],
    gives: 'a shed longer than about 120 m, up to 180 m by temperature range and heating, needs an expansion joint on a double line of frames',
    range: { lengthM: [60, 400] }, status: 'experimental',
  },
  trussCostDepth: {
    id: 'steel.truss.cost.depth', data: ['RA-050', 'DA-022', 'DA-075'], sources: ['AC-37', 'AC-01', 'AC-16'],
    gives: 'the usual depth in the books, span/15 to span/20 (span/10 to span/20 at the widest): shallower than the lightest, with shorter web members and a lower building for some more steel',
    range: { spanM: [12, 60] }, status: 'experimental',
  },
} as const satisfies Record<string, Rule>;

export type RuleKey = keyof typeof RULES;

/** Whether every value given lies in the rule's range. */
export function applies(rule: Rule, at: Readonly<Record<string, number>>): boolean {
  return Object.entries(rule.range).every(([k, [lo, hi]]) => at[k] === undefined || (at[k]! >= lo && at[k]! <= hi));
}
