import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import type { ImposedLoadCode } from '../families/load-codes';
import type { LoadPlanInput } from '../../engine/loads/load-plan';
import { groupRoofLoadsBy } from '../eurocode/roof-live-cases';
import { areaOf, isLongTerm, liveFactor, longTermShare, type Area } from './tcvn-loads';
import { basisOf, basisRefusal, type ConsequenceClass, type VnBasisInput } from './inputs';
import { TCVN2737, TCVN9386 } from './refs';

/** Table H.1. */
export const GAMMA_N: Readonly<Record<ConsequenceClass, number>> = { C1: 0.87, C2: 1, C3: 1.15 };
export const GAMMA_N_EXCEPTIONAL = 1.2;
export const WIND_FACTOR = 2.1;
/** 7.3: a permanent load whose weight is favourable. */
export const FAVOURABLE = 0.9;
/** 6.4: ψt of the second temporary load by its influence; the first takes 1. */
export const SECOND = 0.9;
/** The part of the dead load laid on the structure, which has a γf of its own. */
export const FINISHES = 'finishes';
/** TCVN 9386-1 Table 3.5, and 0.3 for the areas it does not name. */
export const PSI2: Readonly<Record<Area, number>> = { A: 0.3, B: 0.3, C: 0.6, D: 0.6, E: 0.8, F: 0.6, G: 0.3, H: 0, I: 0.3, L: 0.3 };
const ROOF_PSI2 = 0.3;

const REF_BASIC = TCVN2737('6.2 a)', 'tổ hợp tải trọng cơ bản'), REF_SPECIAL = TCVN2737('6.2 b)', 'tổ hợp tải trọng đặc biệt');
const REF_IMPORTANCE = TCVN2737('Bảng H.1', 'hệ số tầm quan trọng'), REF_DEAD = TCVN2737('Bảng 1', 'hệ số độ tin cậy, trọng lượng kết cấu');
const REF_WIND = TCVN2737('10.2.1', 'hệ số độ tin cậy, tải trọng gió'), REF_PSI2 = TCVN9386('Bảng 3.5', 'psi2');

export function gammaN(b: Required<VnBasisInput>): number {
  return b.exceptional ? Math.max(GAMMA_N[b.consequence], GAMMA_N_EXCEPTIONAL) : GAMMA_N[b.consequence];
}

interface Context {
  basis: Required<VnBasisInput>;
  floorKey?: string;
  floor?: Area;
  roofKey?: string;
  /** The roof's area where its live load is a part of its own. */
  roof?: Area;
  /** Whether the plan holds the finishes in a case of their own. Undefined where the caller has one dead load for all. */
  finishes?: boolean;
}

function contextOf(input?: LoadPlanInput): Context {
  const invalid = input && basisRefusal(input);
  if (invalid) throw new EngineMessageError(invalid);
  const floorKey = input?.occupancyKey, floor = areaOf(floorKey);
  const roofKey = input?.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined, roofArea = areaOf(roofKey);
  const laid = input?.dead === undefined ? undefined : input.dead.some((d) => (d.q ?? 0) !== 0) || (input.roof?.dead ?? 0) !== 0;
  return {
    basis: basisOf(input), ...(floorKey ? { floorKey } : {}), ...(floor ? { floor } : {}),
    ...(roofArea && roofArea !== floor ? { roof: roofArea, roofKey } : {}), ...(laid !== undefined ? { finishes: laid } : {}),
  };
}

const term = (symbol: LoadSymbol, factor: number, group?: string): CombinationTerm => ({ symbol, factor: Math.round(factor * 1e6) / 1e6, ...(group ? { group } : {}) });

function dead(c: Context, own: number, finishes: number): CombinationTerm[] {
  if (c.finishes === undefined) return [term('D', Math.max(own, finishes))];
  return c.finishes ? [term('D', own), term('D', finishes, FINISHES)] : [term('D', own)];
}

type Live = 'L' | 'Lr';
function liveSets(p: CombinationInputs['present'], notActing: boolean): Live[][] {
  const all = (['L', 'Lr'] as const).filter((s) => p[s]);
  if (!all.length) return [];
  return all.length === 1 || !notActing ? [all] : [['L', 'Lr'], ['L'], ['Lr']];
}

/** The live load's parts, each at `factor` of its area; a store's stays whole when `second` lowers the others. */
function live(c: Context, set: readonly Live[], factor: (area: Area | undefined, key: string | undefined) => number, second = 1): CombinationTerm[] {
  const part = (area: Area | undefined, key: string | undefined) => factor(area, key) * (isLongTerm(area) ? 1 : second);
  return set.flatMap((s) => (s === 'Lr' ? [term('Lr', part('H', undefined))]
    : [term('L', part(c.floor, c.floorKey)), ...(c.roof ? [term('L', part(c.roof, c.roofKey), c.roof)] : [])]));
}
const shortTerm = (c: Context, set: readonly Live[]): boolean => set.includes('Lr') || (set.includes('L') && (!isLongTerm(c.floor) || (!!c.roof && !isLongTerm(c.roof))));

class Builder {
  readonly out: LoadCombinationSpec[] = [];
  private readonly seen = new Set<string>();
  constructor(private readonly purpose: 'strength' | 'service') {}
  add(id: string, terms: CombinationTerm[], refs: ClauseRef[], notes: EngineMessage[] = []): void {
    const kept = terms.filter((t) => t.factor > 1e-9);
    const label = combinationLabel(kept);
    if (this.seen.has(label)) return;
    this.seen.add(label);
    this.out.push({ id, terms: kept, label, refs, notes, purpose: this.purpose });
  }
}

/** Every temporary set of eq. (1): the live load and the wind, each once as the first and once as the second. */
function temporary(c: Context, ci: CombinationInputs, factor: (area: Area | undefined) => number, wind: number): Array<{ id: string; terms: CombinationTerm[] }> {
  const sets = liveSets(ci.present, ci.notActing !== false);
  const out = sets.map((set) => ({ id: set.join(''), terms: live(c, set, factor) }));
  if (!ci.present.W) return out;
  out.push({ id: 'W', terms: [term('W', wind)] });
  for (const set of sets) {
    const short = shortTerm(c, set);
    if (short) out.push({ id: `${set.join('')}-W`, terms: [...live(c, set, factor), term('W', wind * SECOND)] });
    out.push({ id: `W-${set.join('')}`, terms: [...live(c, set, factor, SECOND), term('W', wind)] });
  }
  return out;
}

export function vnStrength(ci: CombinationInputs, input?: LoadPlanInput): { combinations: LoadCombinationSpec[]; refs: ClauseRef[]; notes: EngineMessage[] } {
  const unsupported = (['F', 'H', 'T', 'S', 'R'] as const).filter((s) => ci.present[s]);
  if (unsupported.length) throw new EngineMessageError(msg('loads.vn.combo.notCombined', { symbols: unsupported.join(', ') }));
  const c = contextOf(input), n = gammaN(c.basis);
  /** Annex H: with C1, γf γn is not under 1. */
  const at = (gamma: number) => Math.max(gamma * n, n < 1 ? 1 : 0);
  const b = new Builder('strength');
  const refs = [REF_BASIC, REF_IMPORTANCE, REF_DEAD, ...(ci.present.W ? [REF_WIND] : [])];
  const heavy = dead(c, at(c.basis.ownWeightFactor), at(c.basis.finishesFactor)), light = dead(c, FAVOURABLE * n, FAVOURABLE * n);
  b.add('1', heavy, refs);
  for (const t of temporary(c, ci, (a) => at(liveFactor(a)), at(WIND_FACTOR))) {
    b.add(`1-${t.id}`, [...heavy, ...t.terms], refs);
    b.add(`1-${t.id}-inf`, [...light, ...t.terms], refs);
  }
  if (ci.present.E) {
    const sets: Live[][] = [...liveSets(ci.present, ci.notActing !== false), ...(ci.notActing !== false || (!ci.present.L && !ci.present.Lr) ? [[]] : [])];
    for (const set of sets) {
      const companions = set.flatMap((s) => (s === 'Lr' ? [term('Lr', ROOF_PSI2)]
        : [term('L', c.floor ? PSI2[c.floor] : 0.6), ...(c.roof ? [term('L', PSI2[c.roof], c.roof)] : [])]));
      b.add(`2-E${set.length ? `-${set.join('')}` : ''}`, [...dead(c, 1, 1), ...companions, term('E', 1)], [REF_SPECIAL, REF_PSI2]);
    }
  }
  const notes = [msg('loads.vn.combo.importance', { cls: c.basis.consequence, n })];
  if (c.finishes) notes.push(msg('loads.vn.combo.finishes', { own: c.basis.ownWeightFactor, finishes: c.basis.finishesFactor }));
  if (isLongTerm(c.floor) && ci.present.L) notes.push(msg('loads.vn.combo.storage'));
  return { combinations: b.out, refs: ci.present.E ? [...refs, REF_SPECIAL, REF_PSI2] : refs, notes };
}

/** 6.2 with γf and γn at 1, and the long-term set of 8.3.3 for deflections. */
export function vnService(ci: CombinationInputs, input?: LoadPlanInput): LoadCombinationSpec[] {
  const c = contextOf(input);
  const b = new Builder('service');
  const refs = [REF_BASIC], notes = [msg('loads.vn.service.basis')];
  const own = dead(c, 1, 1);
  b.add('S1', own, refs, notes);
  for (const t of temporary(c, ci, () => 1, 1)) b.add(`S1-${t.id}`, [...own, ...t.terms], refs, notes);
  if (ci.present.L) {
    const share = (_a: Area | undefined, key: string | undefined) => (key ? longTermShare(key) : 0.35);
    b.add('S-long', [...own, ...live(c, ['L'], share)], [TCVN2737('8.3.3', 'giá trị tiêu chuẩn giảm')], [msg('loads.vn.service.longTerm')]);
  }
  return b.out;
}

const roofPart = groupRoofLoadsBy(areaOf);

/** A roof of another area gets live cases of its own, and the finishes a dead case of their own: Table 1 gives them another γf than the structure's weight. */
export const groupVnLoads: NonNullable<ImposedLoadCode['groupRoofLoads']> = (floorKey, roofKey, plan) => {
  roofPart(floorKey, roofKey, plan);
  const laid = [...plan.distributed, ...plan.nodal, ...plan.surface].filter((x) => x.caseType === 'D' && x.caseIndex === undefined);
  if (!laid.length) return;
  const index = plan.cases.length;
  plan.cases.push({ existingId: null, type: 'D', own: true, group: FINISHES, nameKey: 'loads.vn.finishesCase' });
  for (const x of laid) x.caseIndex = index;
};
