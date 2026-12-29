import { barArea, groupsArea } from '../../../../lib/rc-sheets/bars';
import type { BarGroup, ColumnAdopted } from '../../../../lib/rc-sheets/types';
import type { Materials } from './beam-design';
import { RC, RC_CODES, steelOf, strengths, type RcCode } from './codes';
import type { ColumnBars } from './column-design';
import { PARITY } from './cost';
import { ENDS, PARTS, type Ends } from './forces';
import { flag, number, oneOf, type Codec, type Schema } from '../kit/query';
import { clamp } from '../kit/frame';

type Shared = {
  b: number; h: number; code: RcCode;
  /** MPa and m; 0 takes what is usual with the code. */
  fc: number; fy: number; cover: number;
  /** Kilograms of steel that cost as much as a cubic metre of concrete. */
  parity: number;
};

export type StirrupPick = { dia: number; spacing: number };

export type RcBeamState = Shared & {
  /** The whole beam from its span and loads, or one section from its design moment and shear. */
  from: 'span' | 'section';
  ends: Ends; span: number; dead: number; live: number; point: number; at: number;
  moment: number; shear: number; up: boolean;
  bottom: BarGroup | null; top: BarGroup | null; stirrups: StirrupPick | null;
};

export type RcColumnState = Shared & { n: number; m: number; height: number; bars: ColumnBars | null };

export const SHARED_LIMITS = { fc: [16, 50, 1], cover: [0.02, 0.07, 0.005], parity: [40, 200, 5] } as const;
export const BEAM_LIMITS = {
  span: [1, 12, 0.1], dead: [0, 80, 0.5], live: [0, 80, 0.5], point: [0, 300, 1], moment: [0, 800, 1], shear: [0, 600, 1], b: [0.12, 0.6, 0.01], h: [0.15, 1.2, 0.01],
} as const;
export const COLUMN_LIMITS = { n: [0, 6000, 10], m: [0, 1000, 1], height: [2, 8, 0.1], b: [0.2, 1, 0.01], h: [0.2, 1, 0.01] } as const;
/** Bars one face takes at the most, and stirrup spacings to choose from, m. */
export const FACE = 8;
export const SPACINGS = [0.075, 0.1, 0.125, 0.15, 0.175, 0.2, 0.225, 0.25, 0.3] as const;

/** The spacing to choose from that is no wider, or the closest one. */
export const pickable = (s: StirrupPick): StirrupPick => ({ dia: s.dia, spacing: SPACINGS.findLast((x) => x <= s.spacing + 1e-9) ?? SPACINGS[0] });

/** One group with no less steel than `groups`, of their main diameter or the next one up that a face takes. */
export function oneGroup(groups: readonly BarGroup[], diameters: readonly number[]): BarGroup {
  if (!groups.length) return { count: 2, dia: 12 };
  const area = groupsArea(groups), main = groups.reduce((a, g) => (groupsArea([g]) > groupsArea([a]) ? g : a)).dia;
  const all = diameters.filter((dia) => dia >= main).map((dia) => ({ dia, count: Math.max(2, Math.ceil(area / barArea(dia) - 1e-9)) }));
  return all.find((g) => g.count <= FACE) ?? { count: FACE, dia: diameters[diameters.length - 1]! };
}

/** One diameter all round with no less steel than `auto`, whose bars may be of several and in inner rows. */
export function oneColumn(auto: ColumnAdopted, diameters: readonly number[]): ColumnBars {
  const { inner } = auto, rows = inner?.rows ?? 1, nx = Math.min(auto.nx, FACE - 2), ny = Math.min(auto.ny, FACE - 2), bars = 4 + 2 * nx + 2 * ny;
  const area = 4 * barArea(auto.corner) + 2 * auto.nx * barArea(auto.dx) + 2 * auto.ny * barArea(auto.dy) + (inner ? 2 * rows * (inner.nx + inner.ny) * barArea(inner.dia) : 0);
  const least = Math.max(auto.corner, nx ? auto.dx : 0, ny ? auto.dy : 0), up = diameters.filter((dia) => dia >= least);
  return { dia: up.find((dia) => bars * barArea(dia) >= area - 1e-9) ?? diameters[diameters.length - 1]!, nx, ny };
}

const range = ([min, max]: readonly [number, number, number]) => number(min, max);
const numbers = (raw: string) => raw.split('x').map(Number);
const sane = (v: number[], count: number, limits: readonly (readonly [number, number])[]) => v.length === count && v.every((x, k) => Number.isFinite(x) && x >= limits[k]![0] && x <= limits[k]![1]);
const optional = <T extends object>(count: number, limits: readonly (readonly [number, number])[], read: (v: number[]) => T, write: (v: T) => number[]): Codec<T | null> => ({
  read: (raw) => { if (raw === '') return null; const v = numbers(raw); return sane(v, count, limits) ? read(v) : undefined; },
  write: (v) => (v ? write(v).join('x') : ''),
});

const DIA = [5, 32] as const;
const group = optional<BarGroup>(2, [[2, FACE], DIA], ([count, dia]) => ({ count: Math.round(count!), dia: dia! }), (g) => [g.count, g.dia]);
const shared = { code: oneOf(RC_CODES), fc: number(0, 50), fy: number(0, 600), cover: number(0, SHARED_LIMITS.cover[1]), parity: range(SHARED_LIMITS.parity) };

export const BEAM_SCHEMA: Schema<RcBeamState> = {
  from: oneOf(['span', 'section'] as const), ends: oneOf(ENDS), span: range(BEAM_LIMITS.span), dead: range(BEAM_LIMITS.dead), live: range(BEAM_LIMITS.live), point: range(BEAM_LIMITS.point), at: number(0, 1),
  moment: range(BEAM_LIMITS.moment), shear: range(BEAM_LIMITS.shear), up: flag, b: range(BEAM_LIMITS.b), h: range(BEAM_LIMITS.h), ...shared,
  bottom: group, top: group, stirrups: optional<StirrupPick>(2, [DIA, [5, 60]], ([dia, s]) => ({ dia: dia!, spacing: s! / 100 }), (s) => [s.dia, Number((s.spacing * 100).toFixed(1))]),
};

export const COLUMN_SCHEMA: Schema<RcColumnState> = {
  n: range(COLUMN_LIMITS.n), m: range(COLUMN_LIMITS.m), height: range(COLUMN_LIMITS.height), b: range(COLUMN_LIMITS.b), h: range(COLUMN_LIMITS.h), ...shared,
  bars: optional<ColumnBars>(3, [DIA, [0, FACE - 2], [0, FACE - 2]], ([dia, nx, ny]) => ({ dia: dia!, nx: Math.round(nx!), ny: Math.round(ny!) }), (c) => [c.dia, c.nx, c.ny]),
};

const USUAL = { fc: 0, fy: 0, cover: 0, parity: PARITY };

export const beamDefaults = (code: RcCode): RcBeamState => ({
  from: 'span', ends: 'simple', span: 5, dead: 15, live: 8, point: 0, at: 0.5, moment: 100, shear: 80, up: false, b: 0.2, h: 0.5, code, ...USUAL, bottom: null, top: null, stirrups: null,
});
export const columnDefaults = (code: RcCode): RcColumnState => ({ n: 900, m: 60, height: 3, b: 0.3, h: 0.3, code, ...USUAL, bars: null });

const known = (list: readonly number[], v: number) => list.includes(v);

/** Bars, strengths and steels the code does not have go back to its usual ones. */
function materials<S extends Shared>(s: S): S {
  return { ...s, fc: strengths(s.code).some((c) => c.fc === s.fc) ? s.fc : 0, fy: RC[s.code].steels.some((g) => g.fy === s.fy) ? s.fy : 0, cover: s.cover < SHARED_LIMITS.cover[0] ? 0 : s.cover };
}
const inBeam = (code: RcCode, g: BarGroup | null) => (g && known(RC[code].bars, g.dia) && g.dia <= 25 ? g : null);

export const settleBeam = (s: RcBeamState): RcBeamState => ({
  ...materials(s), at: Math.round(clamp(s.at, 0, 1) * PARTS) / PARTS, bottom: inBeam(s.code, s.bottom), top: inBeam(s.code, s.top), stirrups: s.stirrups && known(RC[s.code].ties, s.stirrups.dia) ? pickable(s.stirrups) : null,
});
export const settleColumn = (s: RcColumnState): RcColumnState => ({ ...materials(s), bars: s.bars && known(RC[s.code].bars, s.bars.dia) && s.bars.dia >= 12 ? s.bars : null });

export const materialsOf = (s: Shared, member: 0 | 1): Materials => ({ fc: s.fc || RC[s.code].fc, fy: steelOf(s.code, s.fy).fy, cover: s.cover || RC[s.code].cover[member] });
