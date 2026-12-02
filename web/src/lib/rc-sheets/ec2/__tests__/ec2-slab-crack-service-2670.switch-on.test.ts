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

