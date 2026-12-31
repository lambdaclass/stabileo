/** One load is one load, whichever axes it is stated in and whichever end the member starts from. */
import { beforeAll, describe, expect, it } from 'vitest';
import { modelStore } from '../../store';
import { flipMembers } from '../../model/edit/flip-members';
import { reframedMemberLoad } from '../../model/loads/load-frame';
import { initSolver } from '../../engine/wasm-solver';
import type { AnalysisResults3D, ElementForces3D } from '../../engine/types-3d';
import { FAMILIES, Rng } from '../../engine/__tests__/helpers/random-models-3d';
import { add, difference, dot, lineOf, loadMembers, scale, solved, structure, type EndForce, type V } from './helpers/structures';

beforeAll(async () => { await initSolver(); });

const FRAMED = Object.keys(FAMILIES).filter((f) => f !== 'space-truss');
const offsets = (r: Rng, along: number) => {
  for (const e of [...modelStore.elements.values()]) if (e.type === 'frame' && r.chance(0.25)) {
    const v = (s: number) => ({ x: s * r.uni(0, along), y: r.uni(-0.25, 0.25), z: r.uni(-0.25, 0.25) });
    modelStore.updateElement(e.id, { offset: { frame: r.pick(['global', 'local'] as const), i: v(0), j: v(0) } } as never);
    if (along) modelStore.updateElement(e.id, { offset: { frame: 'local', i: v(1), j: v(-1) } } as never);
  }
};
const turnedSections = (r: Rng) => {
  for (const s of [...modelStore.sections.values()]) if (s.name === 'stiff' || s.name === 'flex') modelStore.updateSection(s.id, { rotation: r.pick([90, 30, -45]) } as never);
};

/** Every member load restated in the other axes, by the definition of each. */
function restate(to: 'local' | 'global'): number {
  let changed = 0;
  modelStore.replaceLoads(modelStore.loads.map((l) => {
    if (l.type !== 'distributed3d' && l.type !== 'pointOnElement3d') return l;
    const e = modelStore.elements.get(l.data.elementId)!, { ex, ey, ez } = lineOf(e), from = l.data.frame ?? 'local';
    if (from === to) return l;
    changed++;
    const into = (v: V): V => {
      const g: V = from === 'global' ? v : (from as string) === 'projected' ? [v[0] * Math.hypot(ex[1], ex[2]), v[1] * Math.hypot(ex[0], ex[2]), v[2] * Math.hypot(ex[0], ex[1])]
        : add(add(scale(ex, v[0]), ey, v[1]), ez, v[2]);
      return to === 'global' ? g : [ex, ey, ez].map((a) => g[0] * a[0]! + g[1] * a[1]! + g[2] * a[2]!) as V;
    };
    if (l.type === 'distributed3d') {
      const d = l.data, I = into([d.qXI ?? 0, d.qYI, d.qZI]), J = into([d.qXJ ?? 0, d.qYJ, d.qZJ]);
      return { ...l, data: { ...d, frame: to, qXI: I[0], qYI: I[1], qZI: I[2], qXJ: J[0], qYJ: J[1], qZJ: J[2] } };
    }
    const d = l.data, p = into([d.px ?? 0, d.py, d.pz]), m = into([d.mx ?? 0, d.my ?? 0, d.mz ?? 0]);
    return { ...l, data: { ...d, frame: to, px: p[0], py: p[1], pz: p[2], mx: m[0], my: m[1], mz: m[2] } };
  }) as never);
  return changed;
}

/** What a reversed member's end forces say in the axes it had: x and z reversed, y kept. */
const asBefore = (f: ElementForces3D): Record<EndForce, number> => ({
  nStart: f.nEnd, nEnd: f.nStart, vyStart: -f.vyEnd, vyEnd: -f.vyStart, vzStart: f.vzEnd, vzEnd: f.vzStart,
  mxStart: f.mxEnd, mxEnd: f.mxStart, myStart: -f.myEnd, myEnd: -f.myStart, mzStart: f.mzEnd, mzEnd: f.mzStart,
});

function each(families: readonly string[], seeds: number, dress: (r: Rng) => void, change: (r: Rng) => (f: ElementForces3D) => Partial<Record<EndForce, number>>, limit = 1e-7) {
  const wrong: string[] = [];
  let compared = 0;
  for (const family of families) for (let seed = 1; seed <= seeds; seed++) {
    structure(family, seed, dress);
    const before = solved();
    if (typeof before === 'string') continue;
    const read = change(new Rng(seed * 59 + 7)), after = solved();
    if (typeof after === 'string') { wrong.push(`${family} ${seed}: ${after.slice(0, 120)}`); continue; }
    compared++;
    const d = difference(before as AnalysisResults3D, after, { ends: read });
    if (d > limit) wrong.push(`${family} ${seed}: ${d.toExponential(1)}`);
  }
  expect(wrong).toEqual([]);
  expect(compared).toBeGreaterThan(families.length * seeds * 0.6);
}

describe('one load', () => {
  it.each(['local', 'global'] as const)('restated in %s axes gives the same answer', (to) => {
    let changed = 0;
    each(FRAMED, 9, (r) => { loadMembers(r, { projected: true }); offsets(r, 0); }, () => { changed += restate(to); return (f) => f; });
    expect(changed).toBeGreaterThan(200);
  });

  it.each([['right', false], ['left', true]] as const)('moved to the other axes by the app, member axes in the %s hand, gives the same answer', (_hand, left) => {
    const wrong: string[] = [];
    let moved = 0;
    for (const family of FRAMED) for (let seed = 1; seed <= 5; seed++) {
      structure(family, seed, (r) => loadMembers(r, { projected: true }));
      const before = solved(left);
      if (typeof before === 'string') continue;
      for (const to of ['global', 'local'] as const) {
        for (const l of [...modelStore.loads]) {
          const edit = reframedMemberLoad(l, modelStore.model as never, to, left);
          if (edit) { modelStore.updateLoad(l.data.id, edit as never); moved++; }
        }
        const after = solved(left);
        if (typeof after === 'string') throw new Error(after);
        const d = difference(before, after, {});
        if (d > 1e-7) wrong.push(`${family} ${seed} ${to}: ${d.toExponential(1)}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(moved).toBeGreaterThan(200);
  });

  it('of the weight of every member is its ρ·A along the global vertical, however the member is turned', () => {
    let compared = 0;
    for (const family of FRAMED) for (let seed = 1; seed <= 6; seed++) {
      structure(family, seed, (r) => { loadMembers(r); offsets(r, 0); turnedSections(r); });
      const weighed = modelStore.solve3D(true, false), weightless = solved();
      if (!weighed || typeof weighed === 'string' || typeof weightless === 'string') continue;
      for (const e of [...modelStore.elements.values()]) {
        const q = -modelStore.materials.get(e.materialId)!.rho * modelStore.sections.get(e.sectionId)!.a;
        modelStore.addDistributedLoad3D(e.id, 0, 0, q, q, undefined, undefined, undefined, { frame: 'global' });
      }
      const loaded = solved();
      if (typeof loaded === 'string') throw new Error(loaded);
      expect(difference(weighed, loaded, {}), `${family} ${seed}`).toBeLessThan(1e-7);
      expect(difference(weighed, weightless, {}), `${family} ${seed} without its weight`).toBeGreaterThan(1e-3);
      compared++;
    }
    expect(compared).toBeGreaterThan(FRAMED.length * 6 * 0.6);
  });

  it('stated along the y of the left hand is the opposite one of the right hand', () => {
    each(FRAMED, 5, (r) => loadMembers(r), () => {
      modelStore.replaceLoads(modelStore.loads.map((l) => {
        if (l.type === 'distributed3d' && (l.data.frame ?? 'local') === 'local') return { ...l, data: { ...l.data, qYI: -l.data.qYI, qYJ: -l.data.qYJ } };
        if (l.type === 'pointOnElement3d' && (l.data.frame ?? 'local') === 'local') return { ...l, data: { ...l.data, py: -l.data.py, my: -(l.data.my ?? 0) } };
        return l;
      }) as never);
      const left = solved(true);
      if (typeof left === 'string') throw new Error(left);
      const right = new Map(left.elementForces.map((f) => [f.elementId, f]));
      modelStore.replaceLoads(modelStore.loads.map((l) => {
        if (l.type === 'distributed3d' && (l.data.frame ?? 'local') === 'local') return { ...l, data: { ...l.data, qYI: -l.data.qYI, qYJ: -l.data.qYJ } };
        if (l.type === 'pointOnElement3d' && (l.data.frame ?? 'local') === 'local') return { ...l, data: { ...l.data, py: -l.data.py, my: -(l.data.my ?? 0) } };
        return l;
      }) as never);
      return (f) => right.get(f.elementId)!;
    });
  });
});

/** The same where it is z that is kept, as on a member with automatic axes. */
const keepingZ = (f: ElementForces3D): Record<EndForce, number> => ({
  ...asBefore(f), vyStart: f.vyEnd, vyEnd: f.vyStart, vzStart: -f.vzEnd, vzEnd: -f.vzStart, myStart: f.myEnd, myEnd: f.myStart, mzStart: -f.mzEnd, mzEnd: -f.mzStart,
});

const REVERSALS = {
  PRO: (ids: Set<number>) => { expect(flipMembers(ids)).toEqual({ flipped: [...ids], skipped: [] }); },
  Basic: (ids: Set<number>) => { for (const id of ids) modelStore.reverseElement(id); },
};

describe.each(['PRO', 'Basic'] as const)('a member reversed in %s is the same member', (mode) => {
  const reverse = (r: Rng) => {
    const turned = new Set([...modelStore.elements.values()].filter(() => r.chance(0.5)).map((e) => e.id));
    const shape = (id: number) => modelStore.sections.get(modelStore.elements.get(id)!.sectionId)?.shape, was = new Map([...turned].map((id) => [id, lineOf(modelStore.elements.get(id)!)]));
    REVERSALS[mode](turned);
    for (const [id, { ey, ez }] of was) {
      const now = lineOf(modelStore.elements.get(id)!), open = shape(id) === 'C' || shape(id) === 'U';
      // The axis the section is not the same across stays where it was.
      expect(dot(open ? now.ey : now.ez, open ? ey : ez), `member ${id}`).toBeGreaterThan(1 - 1e-9);
    }
    return (f: ElementForces3D) => (!turned.has(f.elementId) ? f : shape(f.elementId) === 'C' || shape(f.elementId) === 'U' ? asBefore(f) : keepingZ(f));
  };
  it('with its loads, its releases, its own axes and its roll', () => each(Object.keys(FAMILIES), 9, (r) => loadMembers(r, { projected: true, thermal: true }), reverse));
  it('with offsets across it', () => each(FRAMED, 6, (r) => { loadMembers(r); offsets(r, 0); }, reverse));
  it('with rigid lengths at its ends', () => each(FRAMED, 6, (r) => { for (const e of modelStore.elements.values()) if (e.type === 'frame' && r.chance(0.3)) modelStore.addDistributedLoad3D(e.id, 1, 2, -3, -5, 0.4, 1.1); offsets(r, 0.3); }, reverse));
  it('with sections turned about their axis', () => each(FRAMED, 6, (r) => { turnedSections(r); loadMembers(r); }, reverse));
  it('when it is a channel, which stays open to the same side, or a tee, which stays the same way up', () => each(FRAMED, 5, (r) => {
    for (const x of [...modelStore.sections.values()]) if (x.name === 'stiff' || x.name === 'flex') modelStore.updateSection(x.id, { shape: r.pick(['C', 'U', 'T'] as const), rotation: r.pick([0, 0, 90, 20]) } as never);
    loadMembers(r, { thermal: true }); offsets(r, 0);
  }, reverse));
  it('with a gradient of temperature across it', () => each(FRAMED, 4, (r) => { for (const e of modelStore.elements.values()) if (e.type === 'frame' && r.chance(0.4)) modelStore.addThermalLoad(e.id, r.uni(-9, 9), r.uni(-20, 20), 1, { dtGradientY: r.uni(-20, 20) }); }, reverse));
  it('with its flanges held at the same places', () => {
    structure('pitched-nave', 3);
    const id = [...modelStore.elements.values()].find((e) => e.type === 'frame')!.id, L = lineOf(modelStore.elements.get(id)!).L;
    modelStore.updateElement(id, { bracing: { top: [0.5, 1.25], bottom: 'continuous', Ly: 2 } } as never);
    REVERSALS[mode](new Set([id]));
    const held = modelStore.elements.get(id)!.bracing!;
    expect((held.top as number[]).map((x) => +(L - x).toFixed(6))).toEqual([1.25, 0.5]);
    expect({ bottom: held.bottom, Ly: held.Ly }).toEqual({ bottom: 'continuous', Ly: 2 });
    // A channel's z turns over, so what was its top flange is now told as the bottom one.
    modelStore.updateElement(id, { bracing: { top: [0.5], Ly: 2 } } as never);
    modelStore.updateSection(modelStore.elements.get(id)!.sectionId, { shape: 'C' } as never);
    REVERSALS[mode](new Set([id]));
    expect(modelStore.elements.get(id)!.bracing).toEqual({ bottom: [expect.closeTo(L - 0.5, 9)], Ly: 2 });
  });
});
