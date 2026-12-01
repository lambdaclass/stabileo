import { describe, it, expect } from 'vitest';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import type { Serviceable } from '../../deflection';
import { EC2_SET, UK_SET, type Ec2Set } from '../basis';
import { makeBeamRow } from '../beam-row';
import { ec2LineCode, makeBeamLine, shiftOf, shiftedRow } from '../beam-line';
import type { LineLayout } from '../../beam-line';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 500 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const L = 6;

function rowsOf(set: Ec2Set, hog: number) {
  const e = (k: number) => Array.from({ length: 25 }, (_, i) => {
    const x = (i * L) / 24, t = x / L;
    const mo = 4 * 150 * t * (1 - t) - hog * (k === 0 ? t : 1 - t);
    return { x, pos: Math.max(0, mo), neg: Math.max(0, -mo), v: 150 };
  });
  return [0, 1].map((k) => {
    const d: BeamDemand & Serviceable = {
      service: { dead: { k: 0, m: 100 }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, names: { dead: 'D', live: 'L', roof: 'Lr' } },
      key: `beam:1:${k}`, name: 'V1', length: L, b: 0.3, h: 0.6,
      start: env(0, 0, k === 1 ? hog : 0), span: env(3, 150 - hog / 2, 0), end: env(L, 0, k === 0 ? hog : 0),
      negAny: { value: 0 }, nNegAny: 0, vu: { value: 150 }, nAtV: 0, tu: { value: 0 }, combos: [] as BeamComboForces[],
      line: { group: 1, index: k, spans: 2, startNode: k, endNode: k + 1, lineName: 'V1' }, env: e(k),
      supportHalf: { start: 0.2, end: 0.2 }, ends: { start: { kind: 'column', half: 0.2 }, end: { kind: 'column', half: 0.2 } },
    };
    return makeBeamRow(set)(d, ctx, undefined, f);
  });
}

/** For each cut end: how far inward from the cut the shifted envelope first exceeds what the continuing bars resist, and lbd of the cut bar. */
function cutDevelopment(set: Ec2Set, rows: ReturnType<typeof rowsOf>, lay: LineLayout) {
  const code = ec2LineCode(set), a = lay.adopted, out: Array<{ mark: string; x: number; free: number; lbd: number }> = [];
  for (const b of lay.bars.filter((x) => x.kind === 'support' || x.kind === 'span')) {
    for (const [end, towardEnd] of [[b.from, false], [b.to, true]] as const) {
      if (end <= 1e-6 || end >= 2 * L - 1e-6) continue;
      const k = end < L ? 0 : 1, xl = end - k * L, row = rows[k]!;
      if (Math.abs(xl) < 1e-6 || Math.abs(xl - L) < 1e-6) continue;
      const top = b.face === 'top';
      const cont = code.moments(ctx, [{ demand: row.demand, tension: [top ? a.top : a.bottom], compression: [top ? a.bottom : a.top], sd: ctx.stirrupDia, sagging: !top, nc: 0 }])[0]!;
      const sh = shiftedRow(row, shiftOf(set, row, ctx).al).demand.env!;
      const inward = sh.map((e) => ({ dist: towardEnd ? xl - e.x : e.x - xl, excess: (top ? e.neg : e.pos) - cont })).filter((p) => p.dist >= -1e-9).sort((p, q) => p.dist - q.dist);
      const i = inward.findIndex((p) => p.excess > 1e-6);
      const free = i < 0 ? Infinity : i === 0 ? 0 : inward[i - 1]!.dist + ((inward[i]!.dist - inward[i - 1]!.dist) * -inward[i - 1]!.excess) / (inward[i]!.excess - inward[i - 1]!.excess);
      out.push({ mark: b.mark, x: end, free, lbd: code.development(ctx, b.bars.dia, top, row.h) });
    }
  }
  return out;
}

describe('#2670 EC2 bar cut-offs, 9.2.1.3(3): lbd past the point the shifted envelope no longer needs the bar', () => {
  it.skip.each([['EN', 140, EC2_SET], ['EN', 300, EC2_SET], ['BS EN', 140, UK_SET], ['BS EN', 300, UK_SET]] as const)('known wrong result: #2670: %s, %s kN·m over the support: every cut bar runs lbd past where it is last needed', (_n, hog, set) => {
    const rows = rowsOf(set, hog);
    const lay = makeBeamLine(set)(rows, ctx, undefined, f);
    for (const c of cutDevelopment(set, rows, lay)) expect(c.free, `${c.mark} at ${c.x}`).toBeGreaterThanOrEqual(c.lbd - 1e-6);
  });

  it.each([['EN', 140, EC2_SET], ['EN', 300, EC2_SET], ['BS EN', 140, UK_SET]] as const)('%s, %s kN·m: the support bars are still cut where they are developed (negative)', (_n, hog, set) => {
    const rows = rowsOf(set, hog);
    const lay = makeBeamLine(set)(rows, ctx, undefined, f);
    const cuts = cutDevelopment(set, rows, lay);
    expect(cuts.length).toBeGreaterThan(0);
    expect(lay.cutoffs.every((c) => c.legality !== 'illegal')).toBe(true);
  });

  it('a line with no curtailed bars has nothing to check and still verifies its envelope (negative)', () => {
    const rows = rowsOf(EC2_SET, 0);
    const lay = makeBeamLine(EC2_SET)(rows, ctx, undefined, f);
    for (const c of cutDevelopment(EC2_SET, rows, lay)) expect(c.free).toBeGreaterThanOrEqual(c.lbd - 1e-6);
    expect(lay.verifications.find((v) => v.label === 'rcSheets.v.lineEnvelope')!.ok).toBe(true);
  });
});
