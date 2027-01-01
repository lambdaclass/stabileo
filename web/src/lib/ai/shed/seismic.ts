import { loadCodeFor } from '../../codes/families';
import type { SeismicCode } from '../../codes/families/load-codes';
import { msg, type EngineMessage } from '../../codes/message';
import type { LoadPlan } from '../../engine/loads/load-plan';
import { NO_SNOW, planOf, reasonsOf, refsBeyond, skeletonModel, type Box, type ProjectLoadCodes, type SnowInput } from './skeleton';

/**
 * What a light steel shed is under each code, frames across (X) and concentric braces along (Y),
 * from the least ductile system up: the first one the code lets stand at the site is taken.
 */
export const SHED_SEISMIC_SYSTEMS: Readonly<Record<string, ReadonlyArray<Readonly<Record<string, unknown>>>>> = {
  'asce7-22-seismic': ['steelNotDetailed', 'steelOMF', 'steelOCBF', 'steelIMF', 'steelSCBF', 'steelSMF'].map((systemKey) => ({ systemKey, periodKey: 'other', orthogonal: true })),
  'en1998-1': [{ q: 1.5, periodSystem: 'other' }],
  tbdy2018: [{ system: 'C31', systemY: 'C32' }, { system: 'C11', systemY: 'C13' }].map((s) => ({ ...s, regular: true })),
  'nec15-seismic': [{ system: 'lightFrame', systemY: 'lightFrame', structure: 'steelBraced' }, { system: 'steelSmf', systemY: 'steelSmf', structure: 'steelBraced' }],
  'nbr15421-seismic': [{ system: 'steelFrame', systemY: 'steelBraced', structure: 'steelBraced' }],
  'ntc23-seismic': [{ q: 2 }],
  'is1893-seismic': [{ system: 'steelOmrf', systemY: 'obf', structure: 'other' }, { system: 'steelSmrf', systemY: 'sbfConcentric', structure: 'other' }],
  'nsr10-seismic': ['steelFrameDMI', 'steelFrameDMO', 'steelFrameDES'].map((system) => ({ system, systemY: 'steelCbfDES', structure: 'other' })),
  'e030-seismic': [
    { system: 'steelOmf', systemY: 'steelOcbf', structure: 'framesWithCores' }, { system: 'steelImf', systemY: 'steelScbf', structure: 'framesWithCores' },
    { system: 'steelScbf', systemY: 'steelScbf', structure: 'framesWithCores' },
  ],
  'bcp2021-seismic': ['steelNotDetailed', 'steelOMF', 'steelOCBF', 'steelIMF', 'steelSCBF', 'steelSMF'].map((systemKey) => ({ systemKey, systemKeyY: systemKey === 'steelOMF' || systemKey === 'steelIMF' || systemKey === 'steelSMF' ? 'steelSCBF' : systemKey, periodKey: 'other' })),
  'sni1726-seismic': ['steelNotDetailed', 'steelOMF', 'steelOCBF', 'steelIMF', 'steelSCBF', 'steelSMF'].map((systemKey) => ({ systemKey, systemKeyY: systemKey === 'steelOMF' || systemKey === 'steelIMF' || systemKey === 'steelSMF' ? 'steelSCBF' : systemKey, periodKey: 'other' })),
  'nch433-seismic': [{ system: 'steelOmf', systemY: 'steelOcbf' }, { system: 'steelImf', systemY: 'steelScbf' }, { system: 'steelSmf', systemY: 'steelScbf' }],
  'nch2369-seismic': [{ system: 'steelMoment', systemY: 'steelBraced' }],
  'nbds2023-seismic': [{ system: 'steelOmf', systemY: 'steelOcbf', structure: 'other' }, { system: 'steelImf', systemY: 'steelScbf', structure: 'other' }, { system: 'steelSmf', systemY: 'steelScbf', structure: 'other' }],
  'tcvn9386-seismic': [{ q: 1.5, periodSystem: 'other' }],
  'bnbc2020-seismic': [
    { system: 'G', systemY: 'G', structure: 'other' }, { system: 'C3', systemY: 'B4', structure: 'other' },
    { system: 'C2', systemY: 'B3', structure: 'other' }, { system: 'C1', systemY: 'B3', structure: 'other' },
  ],
};

export const COMPONENT_SHARE = 0.3;

export interface SeismicCase { x: number; y: number; group?: string }

export interface ShedSeismic {
  /** Base shears of each case along both axes, kN; a combination takes them in both senses. */
  cases: SeismicCase[];
  /** The weight the code took, kN, snow and roof live load included where it counts them. */
  weight: number;
  shear: number;
  detail: LoadPlan['seismic'];
  /** What the code read: the site's values and the system taken. */
  codeInput: Record<string, unknown>;
  derivation: EngineMessage[];
  assumptions: EngineMessage[];
  refs: LoadPlan['refs'];
}

export type ShedSeismicResult = ShedSeismic | { blocked: EngineMessage[] } | { none: EngineMessage[] };

const REASON = /(\.seismic\.|\.blocked\.(agR|groundType|q|lateralForceMethod)$|seismicMass)/;
/** Said once for the shed, or not of it: the accidental torsion, the level by level split, the general generator's own scope. */
const OWN_SCOPE = /(torsion|eccentric|\.level$|storey|deltaFN|orthogonal|modalIgnored|notCovered|assumption\.(system|structure|q|regular)$|verticalElements)/i;
const about = (list: readonly EngineMessage[]) => list.filter((m) => m.key.includes('.seismic.') && !OWN_SCOPE.test(m.key));

function run(codes: ProjectLoadCodes, box: Box, heightM: number, weightKn: number, snow: Partial<SnowInput> | null): { plan: LoadPlan; plain: () => LoadPlan } {
  const { model, node, bar } = skeletonModel();
  const corners = [[box.minX, box.minY], [box.maxX, box.minY], [box.maxX, box.maxY], [box.minX, box.maxY]] as const;
  const base = corners.map(([x, y]) => node(x, y, 0)), top = corners.map(([x, y]) => node(x, y, heightM));
  top.forEach((id, k) => { bar(base[k]!, id); });
  top.forEach((id, k) => { bar(id, top[(k + 1) % 4]!); });
  const area = (box.maxX - box.minX) * (box.maxY - box.minY);
  const still = {
    gravity: { mode: 'panels', slab: 'twoWay', loadEveryPanel: true } as const, roof: { use: 'maintenance', dead: weightKn / area, slopeDeg: 0 } as const,
    ...(snow ? { snow: { ...NO_SNOW, ...snow, roofKind: 'mono' as const, enabled: true } } : {}),
  };
  return {
    plan: planOf(codes, model, { ...still, seismic: { enabled: true, coefficient: 0, liveParticipation: null, directions: { x: true, y: true } } }),
    plain: () => planOf(codes, model, still),
  };
}

function casesOf(plan: LoadPlan): SeismicCase[] {
  const seen = new Set<string>(), out: SeismicCase[] = [];
  plan.cases.forEach((c, index) => {
    if (c.type !== 'E') return;
    const of = plan.nodal.filter((n) => n.caseIndex === index);
    const x = of.reduce((sum, n) => sum + n.fx, 0), y = of.reduce((sum, n) => sum + n.fy, 0);
    if (Math.hypot(x, y) < 1e-9) return;
    const sense = Math.abs(x) >= Math.abs(y) - 1e-9 ? Math.sign(x) : Math.sign(y);
    const key = `${c.group ?? ''}:${(x * sense).toFixed(6)}:${(y * sense).toFixed(6)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ x: x * sense, y: y * sense, ...(c.group ? { group: c.group } : {}) });
  });
  if (out.some((c) => Math.abs(c.x) > 1e-9 && Math.abs(c.y) > 1e-9)) return out;
  const vx = Math.max(0, ...out.map((c) => Math.abs(c.x))), vy = Math.max(0, ...out.map((c) => Math.abs(c.y)));
  return [
    ...(vx > 0 ? [1, -1].map((t) => ({ x: vx, y: t * COMPONENT_SHARE * vy })) : []),
    ...(vy > 0 ? [1, -1].map((t) => ({ x: t * COMPONENT_SHARE * vx, y: vy })) : []),
  ];
}

/** The project's seismic code on the shed as one mass at the ridge. */
export function shedSeismic(codes: ProjectLoadCodes, box: Box, heightM: number, weightKn: number, snow: Partial<SnowInput> | null): ShedSeismicResult {
  const adapterId = codes.regulations.seismic.adapterId!;
  const given = (codes.codeInputs[adapterId] ?? {}) as Record<string, unknown>;
  let blocked: EngineMessage[] = [], none: EngineMessage[] = [];
  for (const system of SHED_SEISMIC_SYSTEMS[adapterId] ?? [{}]) {
    const codeInput = { ...given, ...system };
    const { plan, plain } = run({ ...codes, codeInputs: { ...codes.codeInputs, [adapterId]: codeInput } }, box, heightM, weightKn, snow);
    const reasons = reasonsOf(plan.blockedKeys, (list) => list.filter((m) => REASON.test(m.key)));
    if (reasons.length) { blocked = reasons; continue; }
    const cases = casesOf(plan);
    if (!cases.length) { none = about(plan.unsupportedKeys); blocked = []; break; }
    return {
      cases, weight: plan.factors.seismicWeight?.value ?? weightKn, shear: plan.factors.baseShear?.value ?? Math.max(...cases.map((c) => Math.max(Math.abs(c.x), Math.abs(c.y)))),
      detail: plan.seismic, codeInput, derivation: about(plan.derivation), assumptions: about([...plan.assumptions, ...plan.unsupportedKeys]),
      refs: refsBeyond(plan, plain()),
    };
  }
  return blocked.length ? { blocked } : { none };
}

export const seismicCodeOf = (codes: ProjectLoadCodes): SeismicCode | undefined => {
  const c = loadCodeFor(codes.regulations.seismic?.adapterId);
  return c?.role === 'seismic' ? c : undefined;
};

const SYSTEM_LABELS: Readonly<Record<string, string>> = {
  'asce7-22-seismic': 'loads.asce7.system.', 'nec15-seismic': 'loads.nec.seismic.system.', 'nbr15421-seismic': 'loads.nbr.seismic.system.',
  'is1893-seismic': 'loads.is.seismic.system.', 'nsr10-seismic': 'loads.nsr.seismic.system.', 'e030-seismic': 'loads.pe.seismic.system.',
  'bnbc2020-seismic': 'loads.bd.seismic.system.',
  'bcp2021-seismic': 'loads.asce7.system.',
  'sni1726-seismic': 'loads.asce7.system.',
  'nch433-seismic': 'loads.cl.seismic.system.',
  'nch2369-seismic': 'loads.cl.seismic.ind.system.',
  'nbds2023-seismic': 'loads.pe.seismic.system.',
};

/** The system the forces were reduced for, across and along, as its code names it. */
export function seismicSystemText(adapterId: string, read: Readonly<Record<string, unknown>>): EngineMessage | string {
  const prefix = SYSTEM_LABELS[adapterId];
  if (read.q !== undefined) return `${adapterId === 'en1998-1' || adapterId === 'tcvn9386-seismic' ? 'q' : 'Q'} = ${read.q}`;
  const across = String(read.systemKey ?? read.system ?? ''), along = String(read.systemKey ?? read.systemY ?? across);
  if (!prefix) return across === along ? across : `X: ${across}, Y: ${along}`;
  return across === along ? msg(prefix + across) : msg('ai.site.systems', { x: msg(prefix + across), y: msg(prefix + along) });
}
