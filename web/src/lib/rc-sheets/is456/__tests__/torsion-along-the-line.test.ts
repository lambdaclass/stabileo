/**
 * IS 456 41.4.2 holds torsion with bending: every section of a beam carries Me1 = Mu + Mt on the
 * face in tension and, where Mt passes Mu, Me2 = Mt − Mu on the other, Mt = Tu(1 + D/b)/1,7 with
 * the torsion of that section. By hand, 25×55 cm and 35 kN·m: Mt = 35·3,2/1,7 = 65,88 kN·m.
 */
import { describe, expect, it } from 'vitest';
import type { BeamDemand, BeamRow } from '../../beam-row';
import type { LineAdopted } from '../../beam-line';
import { beamDemands } from '../../demands';
import { makeFmt } from '../../format';
import { rulesFor } from '../../codes';
import { SHEET_CODE_LIST, type SheetCode } from '../../types';
import { twistedRow } from '../line';

const fmt = makeFmt('.'), HALF = 0.15, MT = 65.88;
type Load = { q: number; pull?: number; twist?: number; twistEnd?: number };
interface Case { spans?: [number, number]; size?: { b: number; h: number }; loads: Load[]; code?: SheetCode; torsion?: 'equilibrium' | 'compatibility' }

const ctxOf = (torsion: Case['torsion'] = 'equilibrium') => ({ mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion }) as never;

/** Two spans between columns of 30 cm, −qL²/20 at the ends and −qL²/10 of the longer span inside, with a torsion that goes from `twist` to `twistEnd` in each. */
function demandsOf({ spans = [6, 6], size = { b: 0.25, h: 0.55 }, loads, code = 'is456-2000' }: Case): BeamDemand[] {
  const xs = [0, spans[0], spans[0] + spans[1]], longest = Math.max(...spans);
  const nodes = new Map([0, 1, 2].map((i) => [i + 1, { id: i + 1, x: xs[i], y: 0, z: 3 }]));
  const forces = ({ q, pull = 0, twist = 0, twistEnd = twist }: Load) => [0, 1].map((k) => {
    const L = spans[k]!, outer = -q * L * L / 20, inner = -q * longest * longest / 10, [mi, mj] = k ? [inner, outer] : [outer, inner];
    return {
      elementId: k + 1, length: L, nStart: pull, nEnd: pull, myStart: mi, myEnd: mj, mzStart: 0, mzEnd: 0, mxStart: twist, mxEnd: twistEnd, vyStart: 0, vyEnd: 0, vzStart: q * L / 2 + (mj - mi) / L, vzEnd: -q * L / 2 + (mj - mi) / L,
      hingeStart: false, hingeEnd: false, qYI: 0, qYJ: 0, qZI: -q, qZJ: -q, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
    };
  });
  const column = { kind: 'column' as const, half: HALF };
  return beamDemands({
    nodes, elements: new Map([1, 2].map((id) => [id, { id, nodeI: id, nodeJ: id + 1, sectionId: 1 }])), supportNodes: new Set([1, 2, 3]), shells: { nodes }, sections: new Map([[1, { id: 1, shape: 'rect', ...size }]]), faceOffset: () => HALF,
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1, 2], quads: [], plates: [] }], sets: loads.map((s, i) => ({ name: `U${i + 1}`, result: { elementForces: forces(s) } })), torsionBends: rulesFor(code).torsionBends,
  } as unknown as Parameters<typeof beamDemands>[0]).map((d) => ({ ...d, supportHalf: { start: HALF, end: HALF }, ends: { start: column, end: column } }));
}
function lineOf(c: Case, bars?: LineAdopted) {
  const rules = rulesFor(c.code ?? 'is456-2000'), ctx = ctxOf(c.torsion), rows = demandsOf(c).map((d) => rules.beamRow(d, ctx, undefined, fmt));
  const line = rules.beamLine(rows, ctx, bars, fmt);
  return { rows, line, spans: rows.map((r, k) => rules.beamRow(r.demand, ctx, line.spanAdopted[k]!, fmt)) };
}
const failing = ({ line, spans }: ReturnType<typeof lineOf>) => [line, ...spans].flatMap((r) => r.verifications.filter((v) => !v.ok && !v.label.endsWith('NoService')).map((v) => v.label));
const check = (r: { verifications: BeamRow['verifications'] }, label: string) => r.verifications.find((v) => v.label === label)!;
const longitudinal = (bars: LineAdopted) => JSON.stringify([bars.bottom, bars.top, bars.spanBottom, bars.supportTop]);

describe('the torsion each section of a beam takes with its bending', () => {
  const two: Case = { loads: [{ q: 30, twist: 35 }, { q: 10, twist: 5, twistEnd: -5 }] };

  it('keeps each combination with its own torsion there, under IS 456 alone', () => {
    const env = demandsOf(two)[0]!.env!, middle = env.find((e) => Math.abs(e.x - 3) < 1e-6)!, quarter = env.find((e) => Math.abs(e.x - 1.5) < 1e-6)!;
    expect(middle.twisted!.map((p) => p.t)).toEqual([35]);
    expect(quarter.twisted!.map((p) => Math.round(p.t * 100) / 100)).toEqual([35, 2.5]);
    for (const code of SHEET_CODE_LIST.filter((x) => x !== 'is456-2000')) expect(demandsOf({ ...two, code })[0]!.env!.some((e) => e.twisted), code).toBe(false);
  });

  it('reads Mu + Mt on the face in tension and Mt − Mu on the other', () => {
    const c: Case = { loads: [{ q: 12, twist: 35 }] }, { rows } = lineOf(c), plain = rows[0]!.demand.env!, twisted = twistedRow(rows[0]!).demand.env!;
    plain.forEach((e, k) => {
      const m = e.pos - e.neg;
      expect(twisted[k]!.pos).toBeCloseTo(Math.max(0, m + MT), 1);
      expect(twisted[k]!.neg).toBeCloseTo(Math.max(0, MT - m), 1);
      expect(twisted[k]!.v).toBe(e.v);
    });
  });

  it('pairs a combination with its own torsion, not with another\'s', () => {
    const { rows } = lineOf(two), at = (r: BeamRow) => r.demand.env!.find((e) => Math.abs(e.x - 1.5) < 1e-6)!;
    const light = at(rows[0]!).twisted![1]!, own = light.m + 2.5 * 3.2 / 1.7;
    expect(at(twistedRow({ ...rows[0]!, demand: { ...rows[0]!.demand, env: rows[0]!.demand.env!.map((e) => ({ x: e.x, pos: 0, neg: 0, v: e.v, twisted: e.twisted?.slice(1) })) } })).pos).toBeCloseTo(own, 2);
  });

  it('leaves the span as it is without torsion and with torsion that only compatibility asks', () => {
    for (const c of [{ loads: [{ q: 30 }] }, { loads: [{ q: 30, twist: 35 }], torsion: 'compatibility' }] as Case[]) {
      const { rows, line } = lineOf(c);
      rows.forEach((r) => expect(twistedRow(r)).toBe(r));
      expect(line.steps.flatMap((g) => g.steps).some((s) => s.label === 'rcSheets.is456.s.torsionMoment')).toBe(false);
    }
  });
});

describe('a line with torsion under IS 456', () => {
  const c: Case = { spans: [4, 7], loads: [{ q: 30, twist: 35 }] };
  const before = lineOf({ ...c, loads: [{ q: 30 }] }).line.proposed;

  it('fails the bars cut for the bending alone: 71,2 + 65,9 kN·m where the second span keeps few', () => {
    const r = lineOf(c, before), worst = r.line.envelope.reduce((w, e) => Math.max(w, e.pos / Math.max(1e-9, e.phiPos), e.neg / Math.max(1e-9, e.phiNeg)), 0);
    expect(check(r.line, 'rcSheets.v.lineEnvelope').ok).toBe(false);
    expect(worst).toBeGreaterThan(1.3);
    expect(Math.max(...r.spans.map((s) => check(s, 'rcSheets.v.everyCombo').ratio ?? 0))).toBeGreaterThan(1.3);
  });

  it('proposes bars that hold the equivalent moments along the whole line, and says what it added', () => {
    const r = lineOf(c);
    expect(failing(r)).toEqual([]);
    for (const e of r.line.envelope) { expect(e.pos).toBeLessThanOrEqual(e.phiPos + 1e-6); expect(e.neg).toBeLessThanOrEqual(e.phiNeg + 1e-6); }
    expect(longitudinal(r.line.proposed)).not.toBe(longitudinal(before));
    const said = r.line.steps.flatMap((g) => g.steps).filter((s) => s.label === 'rcSheets.is456.s.torsionMoment');
    expect(said.map((s) => s.value)).toEqual(['Mt ≤ 65.88 kN·m', 'Mt ≤ 65.88 kN·m']);
  });

  it.each([
    [{ spans: [4, 7], size: { b: 0.2, h: 0.45 }, loads: [{ q: 20, twist: 10 }, { q: 14, pull: 120, twist: 10 }] }],
    [{ spans: [4, 7], loads: [{ q: 12, twist: 20 }, { q: 8.4, pull: 120, twist: 20 }] }],
    [{ spans: [6, 6], size: { b: 0.2, h: 0.45 }, loads: [{ q: 20, twist: 20, twistEnd: -20 }] }],
  ] as Array<[Case]>)('keeps the bars of the bending where the heavier ones do not fit and they hold: %j', (held) => {
    const r = lineOf(held);
    expect(failing(r)).toEqual([]);
    expect(r.line).toMatchObject({ isAdopted: false, adopted: r.line.proposed });
    expect(r.line.steps.flatMap((g) => g.steps).find((x) => x.label === 'rcSheets.s.iterations')!.value).toBe(String(r.line.iterations));
  });
});

describe.each(SHEET_CODE_LIST.filter((x) => x !== 'is456-2000'))('torsion under %s', (code) => {
  it('has longitudinal bars of its own in the whole span, beside those the line cuts', () => {
    const r = lineOf({ code, loads: [{ q: 20, twist: 35 }] });
    r.spans.forEach((s, k) => {
      const own = r.line.spanAdopted[k]!.torsionLong;
      expect(s.req.torsionNeglected).toBe(false);
      expect(s.req.al).toBeGreaterThan(0);
      expect((own?.count ?? 0) * Math.PI * (own?.dia ?? 0) ** 2 / 400).toBeGreaterThanOrEqual(s.req.al - 1e-6);
    });
  });
});
