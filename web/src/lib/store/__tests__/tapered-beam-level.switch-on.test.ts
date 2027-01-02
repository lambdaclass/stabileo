import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { placeMembers } from '../member-positions';
import { applyPlacement, setEdgesFlush, setLevelReference } from '../placement';
import { createPlate, preparePlatesForAnalysis } from '../physical-plates';
import { meshBeforeAnalysis } from '../mesh-policy.svelte';
import { initSolver } from '../../engine/wasm-solver';

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); meshBeforeAnalysis.value = true; });

type Size = [number, number];
const sized = (b: number, h: number, shape = 'rect') => modelStore.addSection({ name: `${b}×${h}`, a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j: 0.003, b, h, shape } as never);

/** Two 8 m frames, 4 m apart, with 30 × 50 columns; their beams go from `near` to `far`, drawn the other way with `reversed`, under a 15 cm slab or none. */
function frames({ near = [0.3, 0.5], far = [0.3, 0.9], reversed = false, slab = true }: { near?: Size; far?: Size; reversed?: boolean; slab?: boolean } = {}) {
  const mat = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 0, fy: 25, fc: 25 } as never), col = sized(0.3, 0.5), a = sized(...near), b = near.join() === far.join() ? a : sized(...far), edge = sized(0.2, 0.5);
  const xy: Size[] = [[0, 0], [8, 0], [8, 4], [0, 4]];
  const base = xy.map(([x, y]) => modelStore.addNode(x, y, 0)), top = xy.map(([x, y]) => modelStore.addNode(x, y, 3.5));
  const member = (i: number, j: number, sectionId: number) => { const e = modelStore.addElement(i, j, 'frame'); modelStore.updateElement(e, { sectionId, materialId: mat }); return e; };
  const columns = base.map((n, k) => { modelStore.addSupport(n, 'fixed3d'); return member(n, top[k]!, col); });
  const beams = ([[0, 1], [3, 2]] as const).map(([p, q]) => {
    const e = reversed ? member(top[q]!, top[p]!, b) : member(top[p]!, top[q]!, a);
    if (a !== b) modelStore.updateElement(e, { variableSection: { sectionJ: reversed ? a : b } } as never);
    return e;
  });
  const sides = [member(top[1]!, top[2]!, edge), member(top[0]!, top[3]!, edge)];
  if (slab) createPlate({ outline: top, materialId: mat, thickness: 0.15 });
  return { beams, sides, columns, top };
}
const at = (id: number, end: 'i' | 'j') => { const o = modelStore.elements.get(id)!.offset?.[end]; return [o?.x ?? 0, o?.y ?? 0, o?.z ?? 0]; };
const near = (got: number[], want: number[]) => want.forEach((w, k) => expect(got[k], `component ${k} of ${got.join(', ')}`).toBeCloseTo(w, 9));
const shallowAndDeep = (id: number, reversed: boolean) => (reversed ? [at(id, 'j'), at(id, 'i')] : [at(id, 'i'), at(id, 'j')]) as [number[], number[]];

describe('a beam 50 cm deep at one end and 90 at the other, placed by the project', () => {
  for (const reversed of [false, true]) {
    it.each([['slabTop', true, 0], ['slabAxis', true, 0.075], ['slabTop', false, 0], ['slabAxis', false, 0]] as const)(`has its top level at both ends: %s, slab %s, drawn ${reversed ? 'from the deep end' : 'from the shallow one'}`, (reference, slab, top) => {
      const { beams } = frames({ reversed, slab });
      setLevelReference(reference);
      for (const beam of beams) {
        const [shallow, deep] = shallowAndDeep(beam, reversed);
        near(shallow, [0, 0, top - 0.25]);
        near(deep, [0, 0, top - 0.45]);
      }
    });

    it(`under load gives what the same beam gives placed flush by itself, drawn ${reversed ? 'from the deep end' : 'from the shallow one'}`, () => {
      const solve = (own: boolean) => {
        modelStore.clear();
        const { beams, columns } = frames({ reversed });
        setLevelReference('slabTop');
        if (own) placeMembers(beams, { level: 'flush' });
        for (const e of beams) modelStore.addDistributedLoad3D(e, 0, 0, -30, -30);
        expect(preparePlatesForAnalysis().ok).toBe(true);
        const r = modelStore.solve3D(false, false, true);
        if (!r || typeof r === 'string') throw new Error(String(r));
        const f = (id: number) => r.elementForces.find((e) => e.elementId === id)!, beam = f(beams[0]!);
        return { deep: Math.abs(reversed ? beam.myStart : beam.myEnd), shallow: Math.abs(reversed ? beam.myEnd : beam.myStart), pull: beam.nStart, column: Math.abs(f(columns[1]!).myEnd) };
      };
      const project = solve(false), own = solve(true);
      for (const k of ['deep', 'shallow', 'pull', 'column'] as const) expect(Math.abs(project[k] / own[k] - 1), k).toBeLessThan(1e-9);
      expect(project.deep).toBeCloseTo(117.8, 0);
      expect(project.pull).toBeCloseTo(117.2, 0);
      expect(project.column).toBeCloseTo(71.2, 0);
    }, 60_000);
  }

  it('has each end of its outer face on the slab\'s edge where its width changes, and goes back to its axis', () => {
    const { beams } = frames({ near: [0.2, 0.5], far: [0.4, 0.5] });
    setEdgesFlush(true);
    near(at(beams[0]!, 'i'), [0, 0.1, 0]);
    near(at(beams[0]!, 'j'), [0, 0.2, 0]);
    near(at(beams[1]!, 'i'), [0, -0.1, 0]);
    near(at(beams[1]!, 'j'), [0, -0.2, 0]);
    modelStore.updateElement(beams[1]!, { offset: { frame: 'global', i: { x: 0, y: -0.1, z: 0 }, j: { x: 0, y: -0.1, z: 0 } } });
    setEdgesFlush(false);
    for (const e of beams) for (const end of ['i', 'j'] as const) near(at(e, end), [0, 0, 0]);
  });

  it('stands by its first section where nothing blends the two, as it is solved', () => {
    const { beams } = frames();
    const tube = modelStore.addSection({ name: 'P', a: 0.01, iy: 1e-4, iz: 1e-4, j: 1e-4 } as never);
    modelStore.updateElement(beams[0]!, { variableSection: { sectionJ: tube } } as never);
    setLevelReference('slabTop');
    near(at(beams[0]!, 'i'), [0, 0, -0.25]);
    near(at(beams[0]!, 'j'), [0, 0, -0.25]);
  });
});

describe('a saved model with both ends at the height of the first', () => {
  const OLD = { frame: 'global' as const, i: { x: 0, y: 0, z: -0.25 }, j: { x: 0, y: 0, z: -0.25 } };
  function saved() {
    const made = frames();
    setLevelReference('slabTop');
    expect(preparePlatesForAnalysis().ok).toBe(true);
    for (const e of made.beams) modelStore.updateElement(e, { offset: OLD });
    return made;
  }

  it('is as it was until it is calculated, and then moves without an undo step of its own', () => {
    const { beams } = saved();
    historyStore.clear();
    near(at(beams[0]!, 'j'), [0, 0, -0.25]);
    expect(preparePlatesForAnalysis().ok).toBe(true);
    near(at(beams[0]!, 'j'), [0, 0, -0.45]);
    expect(historyStore.canUndo).toBe(false);
    const version = modelStore.modelVersion;
    expect(preparePlatesForAnalysis().ok).toBe(true);
    expect(modelStore.modelVersion).toBe(version);
  });

  it('moves inside the step that came before, which undoes whole', () => {
    const { beams, top } = saved();
    historyStore.clear();
    modelStore.addNodalLoad3D(top[0]!, 1, 0, 0, 0, 0, 0);
    const loads = modelStore.loads.length;
    expect(preparePlatesForAnalysis().ok).toBe(true);
    near(at(beams[0]!, 'j'), [0, 0, -0.45]);
    historyStore.undo();
    expect(modelStore.loads.length).toBe(loads - 1);
    near(at(beams[0]!, 'j'), [0, 0, -0.25]);
    expect(historyStore.canUndo).toBe(false);
  });
});

describe('a beam with one section', () => {
  it('stands where it always did at both ends, and nothing moves when it is calculated', () => {
    const { beams, sides } = frames({ far: [0.3, 0.5] });
    setLevelReference('slabTop');
    setEdgesFlush(true);
    near(at(beams[0]!, 'i'), [0, 0.15, -0.25]);
    near(at(beams[0]!, 'j'), [0, 0.15, -0.25]);
    near(at(sides[0]!, 'i'), [-0.1, 0, -0.25]);
    near(at(sides[0]!, 'j'), [-0.1, 0, -0.25]);
    expect(applyPlacement()).toBe(0);
    expect(applyPlacement(true)).toBe(0);
  });
});
