import { MANDER } from '../../concrete/mander';
import type { ConcreteLaw, MomentCurvatureInput, SectionOutline } from '../../engine/moment-curvature-types';
import { barArea } from '../bars';
import type { SectionDrawing } from '../drawing';
import { confinementOf, peakStrain, type Confinement } from './confinement';

/** How the materials are taken; the strengths are those specified times their factor. */
export interface CurveAssumptions {
  confined: boolean;
  /** Of the specified f'c and fy. */
  fcFactor: number; fyFactor: number;
  /** The steel's greatest stress over its yield, and its strains at the end of the plateau and at that stress. */
  hardening: number; epsSh: number; epsSu: number;
}

/** Hardening and elongation of EN 1992-1-1 Table C.1 class B, the least the steels of the sheets' codes have. */
export const DEFAULT_ASSUMPTIONS: CurveAssumptions = { confined: true, fcFactor: 1, fyFactor: 1, hardening: 1.08, epsSh: 0.01, epsSu: 0.05 };

export const ASSUMPTION_RANGES = {
  fcFactor: [0.5, 2], fyFactor: [0.5, 1.5], hardening: [1, 1.6], epsSh: [0.003, 0.03], epsSu: [0.02, 0.15],
} as const satisfies Record<Exclude<keyof CurveAssumptions, 'confined'>, readonly [number, number]>;

const ES = 200000;

/** Each value inside its range, and the hardening after the yield it starts from. */
export function readAssumptions(own: Partial<CurveAssumptions>): CurveAssumptions {
  const out = { ...DEFAULT_ASSUMPTIONS, ...own };
  for (const [k, [lo, hi]] of Object.entries(ASSUMPTION_RANGES) as Array<[keyof typeof ASSUMPTION_RANGES, readonly [number, number]]>) {
    out[k] = Number.isFinite(out[k]) ? Math.min(hi, Math.max(lo, out[k])) : DEFAULT_ASSUMPTIONS[k];
  }
  return out;
}

export interface SectionToBend {
  drawing: SectionDrawing;
  /** Of the hoops, m. */
  spacing: number;
  /** MPa, as specified. */
  mat: { fc: number; fy: number };
}

const box = (x0: number, y0: number, x1: number, y1: number): SectionOutline => ({ shape: 'polygon', points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });

function outlineOf(d: SectionDrawing): SectionOutline {
  if (d.round) return { shape: 'circle', diameter: d.b };
  if (!d.flange) return box(-d.b / 2, -d.h / 2, d.b / 2, d.h / 2);
  const { left, right, hf } = d.flange, x0 = -d.b / 2, x1 = d.b / 2, top = d.h / 2, under = top - hf;
  const web: Array<[number, number]> = [[x0, -d.h / 2], [x1, -d.h / 2]];
  return { shape: 'polygon', points: [...web, ...(right > 0 ? [[x1, under], [x1 + right, under], [x1 + right, top]] : [[x1, top]]), ...(left > 0 ? [[x0 - left, top], [x0 - left, under], [x0, under]] : [[x0, top]])] as Array<[number, number]> };
}

function coreOf(d: SectionDrawing): SectionOutline {
  const at = d.cover + d.tieDia / 2000;
  return d.round ? { shape: 'circle', diameter: d.b - 2 * at } : box(at - d.b / 2, at - d.h / 2, d.b / 2 - at, d.h / 2 - at);
}

/** Mean axial tension, MPa (EN 1992-1-1 Table 3.1). */
const tension = (fc: number): number => (fc <= 50 ? 0.3 * fc ** (2 / 3) : 2.12 * Math.log(1 + (fc + 8) / 10));

export interface CurveInput { input: MomentCurvatureInput; confinement: Confinement | null; fc: number; fy: number }

/** The section as the engine bends it, from its centre: `direction` is where its most compressed edge lies, rad from x, and `axial` kN, compression positive. */
export function curveInput(s: SectionToBend, a: CurveAssumptions, axial: number, direction: number): CurveInput {
  const { drawing: d } = s, fc = s.mat.fc * a.fcFactor, fy = s.mat.fy * a.fyFactor, epsCo = peakStrain(fc), ft = tension(fc);
  const confinement = a.confined ? confinementOf(d, fc, { spacing: s.spacing, fyh: fy, epsSu: a.epsSu }) : null;
  const law = { type: 'concrete_mander' as const, fco: fc, eps_co: epsCo, ft };
  const cover: ConcreteLaw = { ...law, fcc: fc, eps_sp: Math.max(MANDER.spalling, 2.2 * epsCo) };
  return {
    fc, fy, confinement,
    input: {
      outline: outlineOf(d), bars: d.bars.map((b) => ({ x: b.x - d.b / 2, y: b.y - d.h / 2, area: barArea(b.dia) * 1e-4 })),
      concrete: cover, axial, direction,
      ...(confinement ? { core: coreOf(d), coreConcrete: { ...law, fcc: confinement.fcc, eps_cu: confinement.epsCU } } : {}),
      steel: { law: 'hardening', e: ES, fy, fu: a.hardening * fy, epsSh: Math.max(a.epsSh, (1.2 * fy) / ES), epsSu: Math.max(a.epsSu, (2 * fy) / ES + 0.005) },
    },
  };
}
