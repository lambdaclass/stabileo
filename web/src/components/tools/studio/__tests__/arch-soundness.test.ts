import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../../lib/engine/wasm-solver';
import { STEEL, loadSections, type Section } from '../kit/catalog';
import { archBuckling, archLoads, archModel, archSection, beamMoments, solveArch } from '../arch/solve';
import { SAFETY, WORKING, bucklingEstimate, pickTube, straightBeam } from '../arch/pick';
import { axis, catenaryParameter } from '../arch/shape';
import { CURVES, ENDS, LIMITS, defaultState, settle, type ArchState } from '../arch/state';

let section: Section, weightless: Section;
beforeAll(async () => {
  await engine.initSolver();
  const all = await loadSections('ec3', 'round');
  section = all[all.length - 8]; weightless = { ...section, mass: 0 };
});
const near = (a: number, b: number, relative = 1e-9, absolute = 1e-9) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(relative * Math.abs(b) + absolute);
const arch = (over: Partial<ArchState>): ArchState => settle({ ...defaultState('ec3'), ...over });
const finish = <T,>(steps: Generator<void, T>) => { let step = steps.next(); while (!step.done) step = steps.next(); return step.value; };

describe('axis', () => {
  it.each(CURVES)('%s starts and ends at the springings and reaches the rise at the crown', (curve) => {
    for (const [span, rise] of [[20, 5], [30, 1.5], [8, 4]] as const) {
      const z = axis(curve, span, rise);
      near(z(0), 0, 0, 1e-6); near(z(span), 0, 0, 1e-6); near(z(span / 2), rise, 1e-9);
      for (let k = 1; k < 10; k++) { near(z(span * k / 20), z(span * (1 - k / 20)), 1e-9); expect(z(span * k / 20)).toBeGreaterThan(z(span * (k - 1) / 20)); }
    }
  });
  it('a flat catenary tends to the parabola, and its parameter to L²/8f', () => {
    near(catenaryParameter(40, 0.4), 1600 / 3.2, 1e-3);
    near(axis('catenary', 40, 0.4)(10), axis('parabola', 40, 0.4)(10), 1e-3);
  });
});

describe('three hinges', () => {
  it('H = qL²/8f and no moment anywhere in a parabola under an even load', () => {
    const r = solveArch(engine, arch({ ends: 'three', load: 12, span: 24, rise: 6 }), weightless);
    near(r.horizontal, 12 * 24 ** 2 / 48);
    near(r.bending.m, 0, 0, 1e-7 * r.total * 24);
    r.vertical.forEach(v => near(v, 144));
    near(r.beamMoment, 12 * 24 ** 2 / 8);
  });
  it('any load: H is the moment of the straight beam at the crown over the rise, and M = M₀ − H·z', () => {
    for (const curve of CURVES) for (const load of [{ half: 9 }, { point: 40, at: 0.3 }, { half: 5, point: 25, at: 0.8 }]) {
      const s = arch({ ends: 'three', curve, ...load }), r = solveArch(engine, s, section);
      const xs = r.stations.map(p => p.x), zs = r.stations.map(p => p.z), free = beamMoments(xs, archLoads(s, xs, zs, archSection(s, section).weight));
      near(r.horizontal, free[16] / s.rise, 1e-7);
      r.stations.forEach((p, k) => near(p.m, free[k] - r.horizontal * p.z, 1e-7, 1e-6));
      near(r.stations[16].m, 0, 0, 1e-6);
    }
  });
});

describe('any arch', () => {
  it.each(ENDS)('%s: in balance, and its thrust line goes where the moments say', (ends) => {
    for (const curve of CURVES) for (const build of ['steel', 'masonry'] as const) {
      const s = arch({ ends, curve, build, half: 6, point: 20, at: 0.4 }), r = solveArch(engine, s, section);
      near(r.vertical[0] + r.vertical[1], r.total, 1e-8);
      expect(r.horizontal).toBeGreaterThan(0);
      const { down } = archModel(s, section), xs = r.stations.map(p => p.x), free = beamMoments(xs, down);
      const start = r.stations[0].m, end = r.stations[32].m;
      r.stations.forEach((p, k) => near(p.m, free[k] - r.horizontal * p.z + start + (end - start) * p.x / s.span, 1e-5, 1e-5 * r.beamMoment));
      r.thrust.forEach(([x, z], k) => { near(x, xs[k]); near((z - r.stations[k].z) * r.horizontal, r.stations[k].m, 1e-9, 1e-7); });
      if (ends !== 'fixed') { near(start, 0, 0, 1e-6 * r.beamMoment); near(end, 0, 0, 1e-6 * r.beamMoment); }
    }
  });
  it('two hinges under an even load: H within the axial shortening of qL²/8f', () => {
    const r = solveArch(engine, arch({ ends: 'hinged', span: 20, rise: 5, load: 10 }), weightless);
    near(r.horizontal, 100, 0.01);
    expect(r.horizontal).toBeLessThan(100);
    expect(Math.abs(r.bending.m)).toBeLessThan(0.02 * r.beamMoment);
  });
  it('two hinges and a point load at the crown: H = 25PL/128f, the classical value', () => {
    near(solveArch(engine, arch({ load: 0, point: 50, at: 0.5, span: 30, rise: 3 }), { ...weightless, a: 1e3 }).horizontal, 25 * 50 * 30 / (128 * 3), 0.03);
  });
  it('a tie carries the thrust, and the springings only the weight', () => {
    const s = arch({ ends: 'tied' }), r = solveArch(engine, s, section), free = solveArch(engine, arch({ ends: 'hinged' }), section);
    expect(r.tie!.force).toBeGreaterThan(0); near(r.tie!.force, r.horizontal);
    expect(r.tie!.force).toBeLessThan(free.horizontal);
    expect(r.tie!.force / (r.tie!.area * 1000)).toBeLessThanOrEqual(0.5 * STEEL.ec3.round.fy * (1 + 1e-9));
  });
  it('a flatter arch pushes more', () => {
    const push = [8, 6, 4, 2, 1].map(rise => solveArch(engine, arch({ rise, ends: 'three' }), section).horizontal);
    for (let k = 1; k < push.length; k++) expect(push[k]).toBeGreaterThan(push[k - 1]);
  });
  it('a masonry arch following its load stays in the middle third, and half a load takes it out', () => {
    const even = solveArch(engine, arch({ build: 'masonry', ends: 'three', load: 40 }), section), half = solveArch(engine, arch({ build: 'masonry', ends: 'three', load: 2, half: 40, thickness: 0.3 }), section);
    expect(even.eccentricity).toBeLessThan(1 / 6);
    expect(half.eccentricity).toBeGreaterThan(1 / 6);
  });
  it('answers for every curve, end, material and extreme of its limits', () => {
    for (const curve of CURVES) for (const ends of ENDS) for (const build of ['steel', 'masonry'] as const) for (const span of [LIMITS.span[0], LIMITS.span[1]]) for (const share of [LIMITS.rise[0], LIMITS.rise[1]]) {
      const r = solveArch(engine, arch({ curve, ends, build, span, rise: share * span, half: 10, point: 30 }), section);
      for (const v of [r.horizontal, r.stress, r.sag, r.axial.n, r.bending.m, r.length]) expect(Number.isFinite(v), `${curve} ${ends} ${build} ${span} ${share}`).toBe(true);
    }
  });
});

describe('the force method, which follows a drag', () => {
  it.each(ENDS)('%s: gives what the engine gives', (ends) => {
    for (const curve of CURVES) for (const build of ['steel', 'masonry'] as const) for (const [span, share] of [[6, 0.5], [20, 0.25], [60, 0.08]] as const) {
      const s = arch({ ends, curve, build, span, rise: share * span, load: 7, half: 6, point: 20, at: 0.37 });
      const fast = solveArch(null, s, section), slow = solveArch(engine, s, section), what = `${curve} ${build} ${span} ${share}`;
      const close = (a: number, b: number, scale: number) => expect(Math.abs(a - b), `${what}: ${a} against ${b}`).toBeLessThanOrEqual(1e-6 * scale);
      close(fast.horizontal, slow.horizontal, slow.total);
      fast.vertical.forEach((v, k) => close(v, slow.vertical[k], slow.total));
      fast.stations.forEach((p, k) => { close(p.n, slow.stations[k].n, slow.total); close(p.v, slow.stations[k].v, slow.total); close(p.m, slow.stations[k].m, slow.beamMoment); });
      fast.moved.forEach((d, k) => { close(d.uz, slow.moved[k].uz, slow.sag); close(d.ux, slow.moved[k].ux, slow.sag); });
      close(fast.tie?.force ?? 0, slow.tie?.force ?? 0, slow.total);
    }
  });
  it('takes a small part of a frame', () => {
    const s = arch({ ends: 'fixed', half: 6 }), times: number[] = [];
    for (let k = 0; k < 40; k++) { const t = performance.now(); solveArch(null, s, section); times.push(performance.now() - t); }
    expect(times.sort((a, b) => a - b)[20]).toBeLessThan(8);
  });
});

describe('tube', () => {
  it('is the lightest that holds, at every end and shape, and the engine agrees that it does not buckle', async () => {
    for (const code of ['ec3', 'cirsoc301', 'aisc360'] as const) {
      const tubes = [...await loadSections(code, 'round')].sort((a, b) => a.mass - b.mass);
      for (const ends of ENDS) for (const half of [0, 6]) {
        const s = settle({ ...defaultState(code), ends, half }), { section: tube, result, holds } = pickTube(s, tubes);
        expect(holds, `${code} ${ends} ${half}`).toBe(true);
        expect(result.stress).toBeLessThanOrEqual(WORKING * STEEL[code].round.fy * (1 + 1e-9));
        expect(finish(archBuckling(engine, result.model))!).toBeGreaterThanOrEqual(SAFETY);
        const lighter = tubes[tubes.indexOf(tube) - 1], less = lighter && solveArch(null, s, lighter);
        if (less) expect(less.stress > WORKING * STEEL[code].round.fy || bucklingEstimate(s, less, lighter.i) < 1.15 * SAFETY).toBe(true);
      }
    }
  });
  it('gives the heaviest and says so when none holds', async () => {
    const tubes = [...await loadSections('ec3', 'round')].sort((a, b) => a.mass - b.mass);
    const { section: tube, holds } = pickTube(arch({ span: 60, rise: 5, load: 60, half: 60 }), tubes);
    expect(holds).toBe(false); expect(tube).toBe(tubes[tubes.length - 1]);
  });
  it('the straight beam it is compared with holds the moment and does not sag past L/300', async () => {
    const beams = [...await loadSections('ec3', 'beam')].sort((a, b) => a.mass - b.mass), s = arch({ span: 12, rise: 3, load: 8 }), r = solveArch(null, s, section), beam = straightBeam(s, r, beams)!;
    expect(r.beamMoment / beam.w / 1000).toBeLessThanOrEqual(WORKING * STEEL.ec3.beam.fy);
    expect(5 * r.beamMoment * s.span ** 2 / (48 * STEEL.ec3.beam.e * 1000 * beam.i)).toBeLessThanOrEqual(s.span / 300);
  });
});

describe('buckling', () => {
  const load = 10, span = 40;
  const factor = (ends: ArchState['ends'], share: number, area = section.a) => {
    const s = { ...arch({ ends, span, load }), rise: share * span };
    return finish(archBuckling(engine, archModel(s, { ...weightless, a: area }).model))! * load * span ** 3 / (STEEL.ec3.round.e * 1000 * section.i);
  };

  it('a very flat arch buckles as a strut in two half waves: H = 4π²EI/L² hinged, 80.76EI/L² fixed', () => {
    near(factor('hinged', 0.02, 1e3) / (8 * 0.02), 4 * Math.PI ** 2, 0.01);
    near(factor('fixed', 0.02, 1e3) / (8 * 0.02), 80.76, 0.01);
  });

  it('at the usual rises the load is near the one Timoshenko tabulates, q = γ·EI/L³, and each hinge takes some away', () => {
    const table = { hinged: [28.5, 45.4, 46.5, 43.9], fixed: [60.7, 101, 115, 111], three: [22.5, 39.6, 46.5, 43.9] } as const;
    [0.1, 0.2, 0.3, 0.4].forEach((share, k) => {
      const [hinged, fixed, three] = (['hinged', 'fixed', 'three'] as const).map(ends => { const v = factor(ends, share); near(v, table[ends][k], 0.08); return v; });
      expect(three).toBeLessThanOrEqual(hinged * (1 + 1e-6)); expect(hinged).toBeLessThan(fixed);
    });
  });
});
