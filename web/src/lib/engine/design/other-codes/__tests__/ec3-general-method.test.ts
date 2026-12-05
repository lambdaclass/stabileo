/**
 * EN 1993-1-1 6.3.4 on tees and angles: αcr,op from the member eigenvalue against the monosymmetric
 * closed form, the holds it reads, the stretch it cannot read, and the row it adds to the sheet.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { modelStore } from '../../../../store/model.svelte';
import { uiStore } from '../../../../store/ui.svelte';
import '../../../../store/index';
import { initSolver } from '../../../wasm-solver';
import { memberContexts, runOtherCode } from '../run';
import { EC3, EC3_SHEET } from '../steel-codes';
import { generalMethod } from '../ec3-general-method';
import { ec3OpenProps } from '../ec3-open-shapes';
import { profileByName, profileToSectionFull } from '../../../../data/steel-profiles';
import { otherCodeMember } from '../../../../steel-sheets/checkers';

const E = 200_000, FY = 235;
const section = (name: string) => { const p = profileByName(name)!; return { name: p.name, profileFamily: p.family, ...profileToSectionFull(p) }; };

/** A vertical member of `name`, pinned with its twist held at both ends, in `parts` collinear elements, under equal and opposite end moments `m` about global Y. */
function bent(name: string, L: number, m: number, opts: { parts?: number; bracing?: Record<string, unknown>; bracingOf?: Record<number, Record<string, unknown>>; sections?: string[]; frame?: Record<string, number>; reverseLast?: boolean; first?: boolean } = {}) {
  modelStore.clear();
  const mat = modelStore.addMaterial({ name: 'S', e: E, nu: 0.3, rho: 0, fy: FY, fu: 360 } as never);
  const sec = modelStore.addSection(section(name) as never);
  const parts = opts.parts ?? 1;
  const nodes = Array.from({ length: parts + 1 }, (_, i) => modelStore.addNode(0, 0, (L * i) / parts));
  const els = nodes.slice(1).map((n, i) => (opts.reverseLast && i === parts - 1 ? modelStore.addElement(n, nodes[i]!, 'frame') : modelStore.addElement(nodes[i]!, n, 'frame')));
  const secs = (opts.sections ?? []).map((nm) => modelStore.addSection(section(nm) as never));
  els.forEach((el, i) => { modelStore.updateElementMaterial(el, mat); modelStore.updateElementSection(el, secs[i] ?? sec); if (opts.frame) modelStore.updateElement(el, opts.frame as never); });
  if (opts.bracing) modelStore.setSteelBracing(new Map(els.map((id) => [id, opts.bracing as never])));
  if (opts.bracingOf) modelStore.setSteelBracing(new Map(Object.entries(opts.bracingOf).map(([i, b]) => [els[Number(i)]!, b as never])));
  const a = nodes[0]!, b = nodes[parts]!;
  modelStore.addSupport(a, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } });
  modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: true } });
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  for (const c of [...modelStore.model.loadCases]) modelStore.removeLoadCase(c.id);
  const dead = modelStore.addLoadCase('D', 'D');
  modelStore.addNodalLoad3D(a, 0, 0, 0, 0, m, 0, dead);
  modelStore.addNodalLoad3D(b, 0, 0, 0, 0, -m, 0, dead);
  modelStore.addCombination('1.0D', [{ caseId: dead, factor: 1 }]);
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return memberContexts(modelStore.model as never, r.perCombo, modelStore.combinations, opts.first ? [els[0]!] : undefined);
}

/** βy of a thin tee (flange on top) about its centroid, by integration over its two rectangles, m. */
function teeBeta(h: number, b: number, tw: number, tf: number) {
  const rects = [[-b / 2, b / 2, h - tf, h], [-tw / 2, tw / 2, 0, h - tf]] as const;
  const A = rects.reduce((s, [y0, y1, z0, z1]) => s + (y1 - y0) * (z1 - z0), 0);
  const zc = rects.reduce((s, [y0, y1, z0, z1]) => s + (y1 - y0) * (z1 - z0) * (z0 + z1) / 2, 0) / A;
  let iy = 0, cubic = 0;
  const n = 200;
  for (const [y0, y1, z0, z1] of rects) {
    const dy = (y1 - y0) / n, dz = (z1 - z0) / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const y = y0 + dy * (i + 0.5), z = z0 + dz * (j + 0.5) - zc;
      iy += z * z * dy * dz;
      cubic += z * (y * y + z * z) * dy * dz;
    }
  }
  return { beta: cubic / iy - 2 * (h - tf / 2 - zc), iyThin: iy };
}

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; });
afterEach(() => { uiStore.analysisMode = '3d'; });

describe('EN 1993-1-1 6.3.4 for tees and angles', () => {
  it('reads αcr,op of a tee under uniform moment as the monosymmetric closed form with its stem compressed', () => {
    const L = 3, M = 0.2;
    const ctx = bent('T 51x51x4.8', L, M)[0]!;
    const my = Math.abs(ctx.demands[0]!.forces.my), mz = Math.abs(ctx.demands[0]!.forces.mz);
    expect(my).toBeGreaterThan(100 * mz);
    const p = ec3OpenProps(ctx.section, FY, false);
    if (!p || 'skip' in p) throw new Error('props');
    const gm = generalMethod(ctx, p, { y: 1, z: 1 }, ctx.demands[0]!.comboId)!;
    const [h, b, t] = [0.051, 0.051, 0.0048];
    const { beta } = teeBeta(h, b, t, t);
    const Ekpa = E * 1e3, G = Ekpa / 2.6;
    const it = p.J;
    const iw = (t ** 3 * b ** 3) / 144 + (t ** 3 * (h - t / 2) ** 3) / 36;
    const iz = gmIz(ctx.section, h, b, t);
    const k = (Math.PI ** 2 * Ekpa * iz) / (L * L);
    const mcr = k * (Math.sqrt((beta / 2) ** 2 + iw / iz + (G * it * L * L) / (Math.PI ** 2 * Ekpa * iz)) - Math.abs(beta) / 2);
    expect(ctx.demands[0]!.forces.my).toBeLessThan(0);
    expect(gm.orientation).toBe('drawn');
    expect(Math.abs(gm.alphaCr! * my / mcr - 1)).toBeLessThan(2e-3);
  });

  it('a hold on both flanges at midspan raises αcr,op', () => {
    const L = 3, M = 0.2;
    const free = bent('T 51x51x4.8', L, M)[0]!;
    const held = bent('T 51x51x4.8', L, M, { bracing: { top: [L / 2], bottom: [L / 2] } })[0]!;
    const p = ec3OpenProps(free.section, FY, false);
    if (!p || 'skip' in p) throw new Error('props');
    const a = generalMethod(free, p, { y: 1, z: 1 }, free.demands[0]!.comboId)!;
    const b = generalMethod(held, p, { y: 1, z: 1 }, held.demands[0]!.comboId)!;
    expect(b.alphaCr! / a.alphaCr!).toBeGreaterThan(1.8);
    expect(b.holds.top).toContain(1.5);
  });

  it('checks a bent tee and a bent angle by 6.3.4 instead of naming them not evaluated, and adds the row with its working', () => {
    for (const name of ['T 51x51x4.8', 'L 60x60x6']) {
      const ctx = bent(name, 2.5, 0.3);
      const row = runOtherCode(EC3_SHEET, ctx).rows[0]!;
      if (row.status !== 'checked') throw new Error(`${name} not checked`);
      expect(row.reading.unevaluated, name).not.toContain('otherCodes.check.ec3LtbOpen');
      const part = row.reading.parts!.find((x) => x.clause === '6.3.4');
      expect(part, name).toBeTruthy();
      expect(part!.ratio).toBeGreaterThan(0);
      const sheet = otherCodeMember('en1993-1-1', row, EC3_SHEET.disables);
      const r634 = sheet.rows.find((r) => r.clause === '6.3.4')!;
      expect(r634.titleKey).toBe('steelSheet.check.lateralTorsional');
      expect(r634.derivationMessages!.map((m) => m.key)).toEqual(['ec3.g.model', 'ec3.g.ultBending', 'ec3.g.cr', 'ec3.g.check']);
      const mode = r634.bucklingMode!;
      expect(mode.length).toBeCloseTo(2.5, 6);
      expect([mode.from, mode.to]).toEqual([0, mode.length]);
      expect(Math.max(...mode.points.map((q) => Math.abs(q.u)))).toBeCloseTo(1, 9);
      expect(Math.max(...mode.points.map((q) => Math.abs(q.phi)))).toBeCloseTo(1, 9);
      const flex = sheet.rows.find((r) => r.titleKey === 'steelSheet.check.flexureStrong')!;
      expect(flex.derivationMessages!.some((m) => m.key === 'ec3.m.general')).toBe(true);
      expect(runOtherCode(EC3, ctx).rows[0]!.status).toBe('checked');
    }
  });

  it('a ratio of 6.3.4 is the utilization over χop, and χop falls with the length', () => {
    const chiOf = (L: number) => {
      const ctx = bent('T 51x51x4.8', L, 0.3)[0]!;
      const p = ec3OpenProps(ctx.section, FY, false);
      if (!p || 'skip' in p) throw new Error('props');
      const row = runOtherCode(EC3_SHEET, [ctx]).rows[0]!;
      if (row.status !== 'checked') throw new Error('not checked');
      const part = row.reading.parts!.find((x) => x.clause === '6.3.4')!;
      const u = Math.abs(ctx.demands[0]!.forces.my) / (p.Wely * FY * 1e3);
      const gm = generalMethod(ctx, p, { y: 1, z: 1 }, ctx.demands[0]!.comboId)!;
      expect(part.ratio).toBeCloseTo(u / gm.chi, 6);
      return gm.chi;
    };
    expect(chiOf(4)).toBeLessThan(chiOf(1));
  });

  it('reads a member drawn as two elements as one, with the same αcr,op as when drawn as one', () => {
    const p0 = bent('T 51x51x4.8', 3, 0.2)[0]!;
    const p = ec3OpenProps(p0.section, FY, false);
    if (!p || 'skip' in p) throw new Error('props');
    const one = generalMethod(p0, p, { y: 1, z: 1 }, p0.demands[0]!.comboId)!;
    const split = bent('T 51x51x4.8', 3, 0.2, { parts: 2 });
    for (const ctx of split) {
      const gm = generalMethod(ctx, p, { y: 1, z: 1 }, ctx.demands[0]!.comboId)!;
      expect(gm.alphaCr! / one.alphaCr!).toBeCloseTo(1, 3);
      expect(gm.holds.top).toEqual([0, 3]);
    }
    const alone = bent('T 51x51x4.8', 3, 0.2, { parts: 2, first: true });
    expect(alone.map((c) => c.elementId)).toEqual([split[0]!.elementId]);
    const row = runOtherCode(EC3_SHEET, alone).rows[0]!;
    if (row.status !== 'checked') throw new Error('not checked');
    expect(row.reading.unevaluated).not.toContain('otherCodes.check.ec3LtbOpen');
    expect(generalMethod(alone[0]!, p, { y: 1, z: 1 }, alone[0]!.demands[0]!.comboId)!.alphaCr! / one.alphaCr!).toBeCloseTo(1, 3);
    const rows = runOtherCode(EC3_SHEET, split).rows;
    const second = otherCodeMember('en1993-1-1', rows.find((r) => r.elementId === split[1]!.elementId)!, EC3_SHEET.disables);
    const mode = second.rows.find((r) => r.clause === '6.3.4')!.bucklingMode!;
    expect([mode.from, mode.to, mode.length].map((x) => Math.round(x * 100) / 100)).toEqual([1.5, 3, 3]);
  });

  it('reads each profile tried on a run on its own, never the first one tried', () => {
    const run = bent('T 51x51x4.8', 3, 0.2, { parts: 2 });
    const ctx = run[0]!;
    const props = (c: typeof ctx) => { const p = ec3OpenProps(c.section, FY, false); if (!p || 'skip' in p) throw new Error('props'); return p; };
    const heavy = generalMethod(ctx, props(ctx), { y: 1, z: 1 }, ctx.demands[0]!.comboId)!;
    const lighter = { ...ctx, section: { ...ctx.section, ...section('T 38x38x4.8') } } as typeof ctx;
    const light = generalMethod(lighter, props(lighter), { y: 1, z: 1 }, ctx.demands[0]!.comboId)!;
    expect(light.alphaCr!).toBeLessThan(0.8 * heavy.alphaCr!);
  });

  it('reads each element of a run of mixed sections alone, each with its own stretch', () => {
    const run = bent('T 51x51x4.8', 4, 0.2, { parts: 2, sections: ['T 38x38x4.8', 'T 51x51x4.8'], bracing: { top: [0, 2], bottom: [0, 2] } });
    const props = (c: (typeof run)[number]) => { const p = ec3OpenProps(c.section, FY, false); if (!p || 'skip' in p) throw new Error('props'); return p; };
    const [a, b] = run.map((c) => generalMethod(c, props(c), { y: 1, z: 1 }, c.demands[0]!.comboId)!);
    expect([...a!.place.keys()]).toEqual([run[0]!.elementId]);
    expect([...b!.place.keys()]).toEqual([run[1]!.elementId]);
    expect(a!.mode.length).toBeCloseTo(2, 6);
    expect(a!.alphaCr).not.toBeCloseTo(b!.alphaCr!, 3);
  });

  it('keeps a brace between two equal stretches that each span several elements', () => {
    const run = bent('T 51x51x4.8', 4, 0.2, { parts: 4, bracingOf: { 1: { top: [1], bottom: [1] } } });
    const ctx = run[0]!;
    const p = ec3OpenProps(ctx.section, FY, false);
    if (!p || 'skip' in p) throw new Error('props');
    const gm = generalMethod(ctx, p, { y: 1, z: 1 }, ctx.demands[0]!.comboId)!;
    expect(gm.holds.top).toEqual([0, 2, 4]);
  });

  it('does not join a reversed element whose local frame is its own into the run', () => {
    const run = bent('T 51x51x4.8', 3, 0.2, { parts: 2, reverseLast: true, frame: { localYx: 1, localYy: 0, localYz: 0 } });
    const ctx = run[0]!;
    const p = ec3OpenProps(ctx.section, FY, false);
    if (!p || 'skip' in p) throw new Error('props');
    const gm = generalMethod(ctx, p, { y: 1, z: 1 }, ctx.demands[0]!.comboId);
    expect(gm === null || [...gm.place.keys()].length === 1).toBe(true);
  });

  it('names a tee whose stated unbraced length is longer than any stretch of its run', () => {
    const ctx = bent('T 51x51x4.8', 3, 0.2)[0]!;
    const long = { ...ctx, Lb: 5, flanges: { top: { Lb: 5, source: 'deduced' as const }, bottom: { Lb: 5, source: 'deduced' as const } } };
    const row = runOtherCode(EC3_SHEET, [long]).rows[0]!;
    if (row.status !== 'checked') throw new Error('not checked');
    expect(row.reading.unevaluated).toContain('otherCodes.check.ec3LtbOpen');
  });
});

/** The minor principal inertia of the tee the analysis uses: the thin outline's, scaled to the model's Iy + Iz. */
function gmIz(sec: { iy?: number; iz: number }, h: number, b: number, t: number) {
  const { iyThin } = teeBeta(h, b, t, t);
  const izThin = (t * b ** 3) / 12 + ((h - t) * t ** 3) / 12;
  return izThin * (((sec.iy ?? 0) + sec.iz) / (iyThin + izThin));
}
