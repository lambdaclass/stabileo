import { describe, it, expect } from 'vitest';
import type { SlabDemand } from '../../slab-row';
import type { Serviceable, ServiceSpan } from '../../deflection';
import { ec2CreepCoefficient } from '../../../engine/design/eurocode/ec2-params';
import { DEFAULT_SUSTAINED } from '../../deflection';
import { makeFmt } from '../../format';
import { meshArea } from '../../bars';
import { EC2_SET, matOf } from '../basis';
import { crackedSteelStress } from '../beam-checks';
import { makeSlabRow } from '../slab-row';
import { noArrangement, resizeHints, rowNeeds } from '../../../store/rc-sheets-resize';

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
    const r = row(slab({ service: { ...service(18, 10), faces: { dead: { a: [18, 0, 0] }, live: { a: [10, 0, 0] }, roof: {} } } }), ctx, adopted, f);
    const m = matOf(25, 500, EC2_SET.p);
    const ms = 18 + DEFAULT_SUSTAINED * 10;
    const hand = crackedSteelStress(ms, meshArea(adopted.bottomX) * 1e-4, 1, r.faces.bottomX.d, m, ec2CreepCoefficient(25, 1000 * r.h));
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
  const field = (bottom: number, top: number) => ({ mid: [bottom, 0, 0] as const, support: [-top, 0, 0] as const });
  const faces = (w: number) => field(sag(w), hog(w));
  const continuous = (extra: Partial<ServiceSpan> = {}): ServiceSpan => ({ ...service(sag(g), sag(q)), faces: { dead: faces(g), live: faces(q), roof: faces(0) }, ...extra });
  const twoSpan = { lx: L, ly: 12, m: { bottomX: { value: sag(1.35 * g + 1.5 * q) }, bottomY: { value: 0 }, topX: { value: hog(1.35 * g + 1.5 * q) }, topY: { value: 0 } } };
  const bars = { bottomX: mesh(10, 0.15), bottomY: mesh(8, 0.25), topX: mesh(12, 0.15), topY: mesh(0, 0) };
  const m = matOf(25, 500, EC2_SET.p);
  type Cracked = { crack: { sigma: number; noService: boolean } | null };
  const crackOf = (r: ReturnType<typeof row>, face: 'bottomX' | 'topX') => (r.faces[face] as typeof r.faces[typeof face] & Cracked).crack!;
  const hand = (r: ReturnType<typeof row>, face: 'bottomX' | 'topX', ms: number) => crackedSteelStress(ms, meshArea(bars[face]) * 1e-4, 1, r.faces[face].d, m, ec2CreepCoefficient(25, 1000 * r.h));

  it('reads the top face over the middle support of two equal spans at the quasi-permanent wL²/8', () => {
    const r = row(slab({ ...twoSpan, service: continuous() }, 0.22), ctx, bars, f);
    const ms = hog(g) + DEFAULT_SUSTAINED * hog(q);
    expect(hand(r, 'topX', ms)).toBeGreaterThan(0);
    expect(crackOf(r, 'topX')).toMatchObject({ noService: false });
    expect(crackOf(r, 'topX').sigma).toBeCloseTo(hand(r, 'topX', ms), 9);
    expect(crackOf(r, 'bottomX').sigma).toBeCloseTo(hand(r, 'bottomX', sag(g) + DEFAULT_SUSTAINED * sag(q)), 9);
    expect(refusal(r)).toBeUndefined();
  });

  it('refuses the strip face, never reads the strip moment instead, where a span that is not a cantilever carries no face moments', () => {
    const withFaces = row(slab({ ...twoSpan, service: continuous() }, 0.22), ctx, bars, f);
    const stripOnly = row(slab({ ...twoSpan, m: { ...twoSpan.m, topX: { value: 0 } }, service: service(sag(g), sag(q)) }, 0.22), ctx, bars, f);
    expect(crackOf(withFaces, 'bottomX').sigma).toBeCloseTo(hand(withFaces, 'bottomX', sag(g) + DEFAULT_SUSTAINED * sag(q)), 9);
    expect(crackOf(stripOnly, 'bottomX')).toMatchObject({ noService: true, sigma: 0 });
    expect(refusal(stripOnly)?.ok).toBe(false);
    expect(stripOnly.status).toBe('fail');
  });

  it('reads a solved sustained combination from its own face moments, not the total ones', () => {
    const sustained = field(9, 21), total = field(14, 33);
    const sv = continuous({ states: { sustained: { k: 0, m: 9 }, total: { k: 0, m: 14 } }, faces: { dead: faces(g), live: sustained, roof: total } });
    const r = row(slab({ ...twoSpan, service: sv }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX').sigma).toBeCloseTo(hand(r, 'topX', 21), 9);
    expect(hand(r, 'topX', 33) - hand(r, 'topX', 21)).toBeGreaterThan(10);
  });

  it('reads the largest top-face moment of every service alternative', () => {
    const a = continuous(), b = continuous({ faces: { dead: field(sag(g), 1.5 * hog(g)), live: faces(q), roof: faces(0) } });
    const r = row(slab({ ...twoSpan, service: { ...a, alternatives: [a, b] } }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX').sigma).toBeCloseTo(hand(r, 'topX', 1.5 * hog(g) + DEFAULT_SUSTAINED * hog(q)), 9);
  });

  it('refuses every face in tension, the strip too, when one alternative carries no face moments', () => {
    const a = continuous(), b = service(sag(g), sag(q));
    const r = row(slab({ ...twoSpan, service: { ...a, alternatives: [a, b] } }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX').noService).toBe(true);
    expect(crackOf(r, 'bottomX')).toMatchObject({ noService: true, sigma: 0 });
    expect(refusal(r)?.ok).toBe(false);
  });

  it('combines dead and live where they act together: a dead peak and a live peak at different places do not add', () => {
    const staggered = { dead: { a: [-30, 0, 0] as const, b: [-5, 0, 0] as const }, live: { a: [0, 0, 0] as const, b: [-30, 0, 0] as const }, roof: {} };
    const r = row(slab({ ...twoSpan, service: continuous({ faces: staggered, psiCombo: 0.3 }) }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX').sigma).toBeCloseTo(hand(r, 'topX', 30), 9);
    expect(hand(r, 'topX', 30 + 0.3 * 30) - hand(r, 'topX', 30)).toBeGreaterThan(10);
  });

  it('adds dead and ψ2·live where both peak at the same element', () => {
    const together = { dead: { a: [-30, 0, 0] as const, b: [-5, 0, 0] as const }, live: { a: [-30, 0, 0] as const, b: [0, 0, 0] as const }, roof: {} };
    const r = row(slab({ ...twoSpan, service: continuous({ faces: together, psiCombo: 0.3 }) }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX').sigma).toBeCloseTo(hand(r, 'topX', 30 + 0.3 * 30), 9);
  });

  it('combines the twisting moment with the bending ones before Wood–Armer, not each group on its own', () => {
    const twist = { dead: { a: [-20, 0, 10] as const }, live: { a: [0, 0, -10] as const }, roof: {} };
    const r = row(slab({ ...twoSpan, service: continuous({ faces: twist, psiCombo: 1 }) }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX').sigma).toBeCloseTo(hand(r, 'topX', 20), 9);
  });

  it('reads a cantilever, which carries no face moments, from its root strip and refuses its other faces in tension', () => {
    const root: ServiceSpan = { ...service(hog(g), hog(q), 'topX'), strip: { face: 'topX', reference: 'root' } };
    const r = row(slab({ ...twoSpan, service: root }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX')).toMatchObject({ noService: false });
    expect(crackOf(r, 'topX').sigma).toBeCloseTo(hand(r, 'topX', hog(g) + DEFAULT_SUSTAINED * hog(q)), 9);
    expect(crackOf(r, 'bottomX').noService).toBe(true);
    expect(refusal(r)?.ok).toBe(false);
  });

  it('refuses the root strip of a cantilever whose groups\' element fields disagree, never reads its strip moment', () => {
    const root: ServiceSpan = { ...service(hog(g), hog(q), 'topX'), strip: { face: 'topX', reference: 'root' }, invalidFields: true };
    const r = row(slab({ ...twoSpan, service: root }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX')).toMatchObject({ noService: true, sigma: 0 });
    expect(refusal(r)?.ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('refuses the root strip where one alternative of the cantilever is not a valid strip-only span', () => {
    const ok: ServiceSpan = { ...service(hog(g), hog(q), 'topX'), strip: { face: 'topX', reference: 'root' } };
    const r = row(slab({ ...twoSpan, service: { ...ok, alternatives: [ok, { ...ok, invalidFields: true }] } }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX')).toMatchObject({ noService: true, sigma: 0 });
    const valid = row(slab({ ...twoSpan, service: { ...ok, alternatives: [ok, ok] } }, 0.22), ctx, bars, f);
    expect(crackOf(valid, 'topX')).toMatchObject({ noService: false });
  });

  it('refuses every face, not σs = 0, where the service state is unsolved even with face moments', () => {
    const r = row(slab({ ...twoSpan, service: continuous({ unsolved: true }) }, 0.22), ctx, bars, f);
    expect(crackOf(r, 'topX')).toMatchObject({ noService: true, sigma: 0 });
    expect(crackOf(r, 'bottomX')).toMatchObject({ noService: true, sigma: 0 });
    expect(r.status).toBe('fail');
  });
});

describe('an EC2 slab whose cracks cannot be read says what it needs', () => {
  const failed = (r: ReturnType<typeof row>) => r.verifications.filter((v) => !v.ok).map((v) => v.label);
  const NO_SERVICE = ['rcSheets.ec2.v.crackNoService'];

  it('as its only failure, not as cracks too wide nor as having no reinforcement', () => {
    const none = row(slab(), ctx, undefined, f);
    const roof = row(slab({ service: { ...service(0, 0), names: { dead: '', live: '', roof: 'Lr' }, unsolved: true } }), ctx, undefined, f);
    for (const [r, need] of [[none, 'rcSheets.status.needsCases'], [roof, 'rcSheets.status.needsRoofService']] as const) {
      expect(r.status).toBe('fail');
      expect(failed(r)).toEqual(NO_SERVICE);
      expect(rowNeeds(r)).toBe(need);
      expect(noArrangement(r)).toBe(false);
      expect(resizeHints(r)).toEqual([]);
    }
  });

  it('as the face left unread, not as cases to solve, where they are solved or the slab is on the ground', () => {
    const root: ServiceSpan = { ...service(18, 0, 'topX'), strip: { face: 'topX', reference: 'root' } };
    const cantilever = row(slab({ service: root, m: { bottomX: { value: 30 }, bottomY: { value: 0 }, topX: { value: 60 }, topY: { value: 0 } } }), ctx, undefined, f);
    const onGround = row(slab({ service: service(18, 10), serviceOff: true }), ctx, undefined, f);
    for (const r of [cantilever, onGround]) {
      expect(r.status).toBe('fail');
      expect(failed(r)).toEqual(NO_SERVICE);
      expect(rowNeeds(r)).toBe('rcSheets.ec2.v.crackNoService');
      expect(noArrangement(r)).toBe(false);
      expect(resizeHints(r)).toEqual([]);
    }
  });

  it('beside the cracks of a face that can be read, which still fail', () => {
    const root: ServiceSpan = { ...service(75, 0, 'topX'), strip: { face: 'topX', reference: 'root' } };
    const thin = { bottomX: mesh(12, 0.1), bottomY: mesh(8, 0.25), topX: mesh(20, 0.3), topY: mesh(0, 0) };
    const r = row(slab({ service: root, m: { bottomX: { value: 30 }, bottomY: { value: 0 }, topX: { value: 75 }, topY: { value: 0 } } }), ctx, thin, f);
    expect(failed(r)).toContain('rcSheets.ec2.v.crackNoService');
    expect(failed(r)).toContain('rcSheets.ec2.v.crack');
    expect(rowNeeds(r)).toBeNull();
  });
});
