/** INTI's worked example of the 2005 edition, a building of ten storeys, against what the sheets read, design and check. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../../engine/wasm-solver';
import type { Settings103 } from '../../../codes/inpres103/basis';
import type { BeamAdopted, ColumnAdopted } from '../../types';
import type { BeamContext, BeamDemand } from '../../beam-row';
import type { ColumnContext, ColumnDemand } from '../../column-row';
import { makeFmt } from '../../format';
import { beamInpres103, overstrength103, slabPull } from '../beam';
import { columnInpres103, footOverstrength103, strength103 } from '../column';
import { bottomThrough103, topReach103 } from '../cuts';
import { columnActions103 } from '../frame-actions';
import { INTI, corner } from './tower';

beforeAll(async () => { await wasmSolver.initSolver(); });

const f = makeFmt('.');
const S: Settings103 = { edition: '2005', ductility: 'full', mechanism: 'beams', t1: 1.1 };
const within = (got: number, want: number, share: number) => { expect(Math.abs(got / want - 1), `${got} against ${want}`).toBeLessThan(share); };

describe('beam V148', () => {
  const steel = [{ dia: 20, count: 4 }, { dia: 16, count: 1 }], at = () => ({ top: steel, bottom: steel });
  const slab = [{ side: 1 as const, perMetre: 0.5 / 0.15, hs: 0.15, depth: 0.05 }];
  const d = {
    key: 'V148', name: 'V148', b: 0.4, h: 0.8, length: 4.5, supportHalf: { start: 0.375, end: 0.425 }, ends: { start: { kind: 'column', half: 0.375 }, end: { kind: 'column', half: 0.425 } }, combos: [],
    inpres: { gravity: { max: 53.4, min: 40 }, quake: { start: [467.8], end: [-498.8], v: [214.8] } },
  } as unknown as BeamDemand;
  const c = { mat: { fc: 25, fy: 420 }, cover: 0.03, slabSteel: { V148: slab }, diameters: [16, 20], stirrupDia: 10, seismic: { inpres: S } } as unknown as BeamContext;
  const a = { bottom: steel, top: steel, stirrups: { dia: 10, legs: 4, spacing: 0.09 } } as BeamAdopted;

  it('takes the slab up to a quarter of the span from the beam\'s axis, and none over its web', () => {
    within((slabPull(d, '2005', slab).area + 0.2 * slab[0]!.perMetre) * 100, 377, 0.01);
  });
  it('reaches Mo at the faces with the slab in tension', () => {
    const mo = overstrength103(d, c, at, 10, S);
    within(mo.start.neg, 755, 0.03); within(mo.start.pos, 600, 0.03);
  });
  it('shears by its two hinges and the gravity, on hoops alone', () => {
    const r = beamInpres103(d, c, a, at, f);
    within(r.ve, 420.1, 0.03);
    expect(r.checks.find((x) => x.label === 'rcSheets.v.seisBeamVe')).toMatchObject({ ok: true });
    const bare = beamInpres103(d, c, { ...a, stirrups: { ...a.stirrups, legs: 2, spacing: 0.15 } }, at, f);
    expect(bare.checks.find((x) => x.label === 'rcSheets.v.seisBeamVe')).toMatchObject({ ok: false });
  });
  it('cuts its 16 mm bar 1.59 m from the face, ld + d, and another pair past the middle of the span', () => {
    const faces = { start: at(), end: at() }, cut = (run: number, ld: number) => topReach103(d, c, { end: 'start', faces, run: { dia: 20, count: run }, sd: 10, ld, depth: 0.75 });
    expect(cut(4, 0.84)).toBeCloseTo(1.59, 6);
    expect(cut(2, 1.31)).toBeCloseTo(2.06, 6);
    // The line from 755 to −428.6 kN·m falls to the 413.6 of two 20 mm bars and the slab: 341.4/(1183.6/3.7 + 40) = 0.95 m, and 1.3·d beyond.
    within(cut(2, 0.5), 0.95 + 0.975, 0.03);
  });
  it('lets its bottom bars stop short of the columns only while its hinges outweigh its load', () => {
    const faces = { start: at(), end: at() }, over = (max: number) => bottomThrough103({ ...d, inpres: { ...d.inpres!, gravity: { max, min: 40 } } }, c, faces, { dia: 20, count: 2 }, 10);
    // Two 20 mm bars reach 1.4·187 = 259 kN·m against the 428 of the far face's top bars: (259 + 428)/3.7 = 186 kN.
    expect([over(170), over(200)]).toEqual([false, true]);
  });
});

describe('column C3', () => {
  const { actions } = columnActions103(corner(INTI, S)), of = (k: number) => actions.get(`C${k}`)!;

  it('amplifies its moments and shears by φob and ω when the beams pull it up', () => {
    const [first, fifth, last] = [of(1), of(5), of(10)];
    expect(first.y).toMatchObject({ frame: 'space', cantilever: false });
    for (const [q, omega, mu] of [[first, 1.5, 592.9], [fifth, 1.65, 466.7], [last, 1.1, 304.5]] as const) {
      expect(q.y!.top.omega).toBeCloseTo(omega, 2);
      within(q.y!.top.by[0], mu, 0.01);
    }
    within(first.y!.shears[0]!.v, 460.3, 0.005); within(fifth.y!.shears[0]!.v, 369.6, 0.005); within(last.y!.shears[0]!.v, 229.7, 0.005);
    expect(first.y!.top.by[1]).toBeGreaterThan(first.y!.top.by[0]);
  });
  it('hinges at its foot and nowhere else', () => {
    expect([of(1), of(2), of(10)].map((q) => q.hinge)).toEqual([{ top: false, bottom: true }, { top: false, bottom: false }, { top: false, bottom: false }]);
    expect(of(1).y!.bottom.points).toBeNull();
  });
  it('adds up the hinges of the beams over it, reduced by the storeys', () => {
    for (const [k, rv, pull, pu] of [[1, 0.855, 2104.6 + 723, -585.5], [5, 0.905, 900.2 + 309, 12.2], [10, 1, 106.5 + 28.8, 15.6]] as const) {
      const q = of(k);
      expect(q.poe.rv).toBeCloseTo(rv, 9);
      within(q.poe.tension, pull, 0.002);
      expect(Math.abs(q.pu.min - pu), String(k)).toBeLessThan(3);
      expect(Math.min(...q.y!.top.points!.filter((p) => p.sense === 0).map((p) => p.pu))).toBeCloseTo(q.pu.min, 9);
    }
  });

  const own = (over: Partial<ColumnDemand> = {}): ColumnDemand => ({ key: 'C1', name: 'C3', b: 0.75, h: 0.75, length: 4.5, lu: 3.7, psiTop: 1, psiBot: 1, cases: [], ...over });
  const a: ColumnAdopted = { corner: 25, nx: 4, dx: 25, ny: 4, dy: 25, tieDia: 10, tieSpacing: 0.1, confined: { x: 4, y: 4 } };
  const ctx = (pu: { min: number; max: number }): ColumnContext => ({ mat: { fc: 25, fy: 420 }, cover: 0.03, tieDia: 10, diameters: [25], aggregate: 20, seismic: { inpres: S }, capacity: { ...of(1), pu } } as unknown as ColumnContext);

  it('has the strength of its twenty bars', () => {
    within(strength103(own(), ctx({ min: 5047.4, max: 5047.4 }), a).all.y(5047.4), 2056.6, 0.04);
  });
  it('shears the first storey by the overstrength of both its ends, with what the concrete carries under that force', () => {
    const c = ctx({ min: 5047.4, max: 5047.4 }), moc = footOverstrength103(own(), c, a);
    within(moc.y, 3155, 0.04);
    const r = columnInpres103(own(), c, a, f), v = r.checks.find((x) => x.label === 'rcSheets.v.seisColVe')!;
    within(Number(v.demand!.split('= ')[1]!.split(' ·')[0]), (2 * moc.y) / 3.7, 1e-3);
    within(r.needs!.y * 0.1 * 100, 430, 0.1);
    const pulled = columnInpres103(own(), ctx({ min: -585.5, max: 5047.4 }), a, f);
    expect(pulled.needs!.y).toBeCloseTo(r.needs!.y, 6);
  });
  it('lets the head of the first storey stay elastic in the edition in force', () => {
    const c = ctx({ min: 5047.4, max: 5047.4 }), now = { ...c, seismic: { inpres: { ...S, edition: '2021' } } } as unknown as ColumnContext;
    const step = (x: ColumnContext) => columnInpres103(own(), x, a, f).steps.find((s) => s.label === 'rcSheets.e060.s.capacityShear')!.formula;
    expect([step(c), step(now)].map((x) => x!.split(' ≥')[0])).toEqual(['Vu = (Moc + Moc)/Ln', 'Vu = (Moc + Mu)/Ln']);
  });
});
