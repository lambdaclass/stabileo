import { describe, it, expect } from 'vitest';
import type { SlabDemand } from '../../slab-row';
import type { Serviceable, ServiceSpan } from '../../deflection';
import { DEFAULT_CREEP, DEFAULT_SUSTAINED } from '../../deflection';
import { makeFmt } from '../../format';
import { meshArea } from '../../bars';
import { EC2_SET, matOf } from '../basis';
import { crackedSteelStress } from '../beam-checks';
import { makeSlabRow } from '../slab-row';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 500 }, cover: 0.025, diameters: [6, 8, 10, 12, 16, 20] };
const mesh = (dia: number, spacing = 0.15) => ({ dia, spacing });
const adopted = { bottomX: mesh(12, 0.1), bottomY: mesh(10), topX: mesh(0, 0), topY: mesh(0, 0) };
const row = makeSlabRow(EC2_SET);
const zero = { k: 0, m: 0 };
const service = (dead: number, live: number, face: 'bottomX' | 'topX' = 'bottomX'): ServiceSpan => ({
  dead: { k: 0, m: dead }, live: { k: 0, m: live }, roof: zero, names: { dead: 'D', live: 'L', roof: 'Lr' }, strip: { face, reference: 'edges' },
});
const slab = (extra: Partial<SlabDemand & Serviceable> = {}, h = 0.25): SlabDemand & Serviceable => ({
  key: 'slab:1', name: 'L1', lx: 5, ly: 5.5, h,
  m: { bottomX: { value: 40 }, bottomY: { value: 0 }, topX: { value: 0 }, topY: { value: 0 } },
  ...extra,
});
const crackLine = (r: ReturnType<typeof row>) => r.verifications.find((v) => v.label === 'rcSheets.ec2.v.crack');
const refusal = (r: ReturnType<typeof row>) => r.verifications.find((v) => v.label === 'rcSheets.ec2.v.crackNoService');

describe('EC2 slab crack control reads σs from the stored service moment (#2670)', () => {
  it('takes σs from the sustained service moment on the cracked section', () => {
    const r = row(slab({ service: service(18, 10) }), ctx, adopted, f);
    const m = matOf(25, 500, EC2_SET.p);
    const ms = 18 + DEFAULT_SUSTAINED * 10;
    const hand = crackedSteelStress(ms, meshArea(adopted.bottomX) * 1e-4, 1, r.faces.bottomX.d, m, DEFAULT_CREEP);
    expect(hand).toBeGreaterThan(ms / (meshArea(adopted.bottomX) * 1e-4 * r.faces.bottomX.d) / 1000);
    const face = r.faces.bottomX as typeof r.faces.bottomX & { crack: { sigma: number } | null };
    expect(face.crack!.sigma).toBeCloseTo(hand, 9);
    expect(crackLine(r)!.ok).toBe(true);
    expect(refusal(r)).toBeUndefined();
    expect(r.status).not.toBe('fail');
  });

  it('refuses crack control without a service state', () => {
    const r = row(slab(), ctx, adopted, f);
    expect(refusal(r)?.ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('refuses crack control when service is switched off', () => {
    const r = row(slab({ service: service(18, 10), serviceOff: true }), ctx, adopted, f);
    expect(refusal(r)?.ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('refuses a face in tension other than the stored service strip', () => {
    const d = slab({ service: service(18, 10), m: { bottomX: { value: 40 }, bottomY: { value: 25 }, topX: { value: 0 }, topY: { value: 0 } } });
    const r = row(d, ctx, adopted, f);
    expect(refusal(r)?.ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('asks no service moment of a slab 200 mm thick, where 7.3.3(1) needs no check', () => {
    const r = row(slab({}, 0.2), ctx, adopted, f);
    expect(refusal(r)).toBeUndefined();
    expect(crackLine(r)).toBeUndefined();
  });

  it('refuses crack control, not σs = 0, where the roof cases left the service state unsolved', () => {
    const r = row(slab({ service: { ...service(0, 0), names: { dead: '', live: '', roof: 'Lr' }, unsolved: true } }), ctx, adopted, f);
    expect(refusal(r)?.ok).toBe(false);
    expect((r.faces.bottomX as typeof r.faces.bottomX & { crack: { noService: boolean; sigma: number } | null }).crack).toMatchObject({ noService: true, sigma: 0 });
    expect(r.status).toBe('fail');
  });
});


describe('EC2 slab crack control reads every face from its own quasi-permanent moment (7.3.3)', () => {
  const L = 5, g = 6, q = 3;
  const hog = (w: number) => (w * L * L) / 8, sag = (w: number) => (9 * w * L * L) / 128;
  const faces = (w: number) => ({ bottomX: sag(w), bottomY: 0, topX: hog(w), topY: 0 });
  const continuous = (extra: Partial<ServiceSpan> = {}): ServiceSpan => ({ ...service(sag(g), sag(q)), faces: { dead: faces(g), live: faces(q), roof: faces(0) }, ...extra });
  const twoSpan = { lx: L, ly: 12, m: { bottomX: { value: sag(1.35 * g + 1.5 * q) }, bottomY: { value: 0 }, topX: { value: hog(1.35 * g + 1.5 * q) }, topY: { value: 0 } } };
  const bars = { bottomX: mesh(10, 0.15), bottomY: mesh(8, 0.25), topX: mesh(12, 0.15), topY: mesh(0, 0) };
  const m = matOf(25, 500, EC2_SET.p);
  type Cracked = { crack: { sigma: number; noService: boolean } | null };
  const crackOf = (r: ReturnType<typeof row>, face: 'bottomX' | 'topX') => (r.faces[face] as typeof r.faces[typeof face] & Cracked).crack!;
  const hand = (r: ReturnType<typeof row>, face: 'bottomX' | 'topX', ms: number) => crackedSteelStress(ms, meshArea(bars[face]) * 1e-4, 1, r.faces[face].d, m, DEFAULT_CREEP);

  it('reads the top face over the middle support of two equal spans at the quasi-permanent wL²/8', () => {
    const r = row(slab({ ...twoSpan, service: continuous() }, 0.22), ctx, bars, f);
    const ms = hog(g) + DEFAULT_SUSTAINED * hog(q);
    expect(hand(r, 'topX', ms)).toBeGreaterThan(0);
    expect(crackOf(r, 'topX')).toMatchObject({ noService: false });
    expect(crackOf(r, 'topX').sigma).toBeCloseTo(hand(r, 'topX', ms), 9);
    expect(crackOf(r, 'bottomX').sigma).toBeCloseTo(hand(r, 'bottomX', sag(g) + DEFAULT_SUSTAINED * sag(q)), 9);
    expect(refusal(r)).toBeUndefined();
  });

  it('reads the strip face as it did before the faces were stored', () => {
    const withFaces = row(slab({ ...twoSpan, service: continuous() }, 0.22), ctx, bars, f);
    const stripOnly = row(slab({ ...twoSpan, m: { ...twoSpan.m, topX: { value: 0 } }, service: service(sag(g), sag(q)) }, 0.22), ctx, bars, f);
    expect(crackOf(withFaces, 'bottomX').sigma).toBeCloseTo(crackOf(stripOnly, 'bottomX').sigma, 12);
  });

  it('reads a solved sustained combination from its own face moments, not the total ones', () => {
    const sustained = { bottomX: 9, bottomY: 0, topX: 21, topY: 0 }, total = { bottomX: 14, bottomY: 0, topX: 33, topY: 0 };
    const sv = continuous({ states: { sustained: { k: 0, m: 9 }, total: { k: 0, m: 14 } }, faces: { dead: faces(g), live: sustained, roof: total } });
    const r = row(slab({ ...twoSpan, service: sv }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX').sigma).toBeCloseTo(hand(r, 'topX', 21), 9);
    expect(hand(r, 'topX', 33) - hand(r, 'topX', 21)).toBeGreaterThan(10);
  });

  it('reads the largest top-face moment of every service alternative', () => {
    const a = continuous(), b = continuous({ faces: { dead: { ...faces(g), topX: 1.5 * hog(g) }, live: faces(q), roof: faces(0) } });
    const r = row(slab({ ...twoSpan, service: { ...a, alternatives: [a, b] } }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX').sigma).toBeCloseTo(hand(r, 'topX', 1.5 * hog(g) + DEFAULT_SUSTAINED * hog(q)), 9);
  });

  it('still refuses the top face, and reads the strip, when one alternative carries no face moments', () => {
    const a = continuous(), b = service(sag(g), sag(q));
    const r = row(slab({ ...twoSpan, service: { ...a, alternatives: [a, b] } }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX').noService).toBe(true);
    expect(refusal(r)?.ok).toBe(false);
    expect(crackOf(r, 'bottomX').sigma).toBeCloseTo(hand(r, 'bottomX', sag(g) + DEFAULT_SUSTAINED * sag(q)), 9);
  });

  it('refuses every face, not σs = 0, where the service state is unsolved even with face moments', () => {
    const r = row(slab({ ...twoSpan, service: continuous({ unsolved: true }) }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX')).toMatchObject({ noService: true, sigma: 0 });
    expect(crackOf(r, 'bottomX')).toMatchObject({ noService: true, sigma: 0 });
    expect(r.status).toBe('fail');
  });
});
