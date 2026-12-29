import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { checkModel } from '../model-diagnostics';

beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); });
const hinged = () => checkModel(modelStore.model as never).filter((d) => d.code === 'MODEL_DOUBLE_HINGE').flatMap((d) => d.elementIds ?? []);
const pin = (e: number) => modelStore.updateElement(e, { releaseI: { my: true, mz: true }, releaseJ: { my: true, mz: true } } as never);

describe('a member hinged at both ends', () => {
  it('is no mechanism between two columns, as a simply supported runway beam is', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 6), c = modelStore.addNode(5, 0, 0), d = modelStore.addNode(5, 0, 6);
    modelStore.addElement(a, b, 'frame'); modelStore.addElement(c, d, 'frame');
    modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(c, 'fixed3d');
    pin(modelStore.addElement(b, d, 'frame'));
    expect(hinged()).toEqual([]);
  });

  it('is flagged where one of its ends hangs on nothing else', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 6), c = modelStore.addNode(5, 0, 6);
    modelStore.addElement(a, b, 'frame'); modelStore.addSupport(a, 'fixed3d');
    const loose = modelStore.addElement(b, c, 'frame');
    pin(loose);
    expect(hinged()).toEqual([loose]);
  });
});

describe('what holds a pinned member\'s end', () => {
  const column = (x: number) => { const a = modelStore.addNode(x, 0, 0), b = modelStore.addNode(x, 0, 6); modelStore.addElement(a, b, 'frame'); modelStore.addSupport(a, 'fixed3d'); return b; };

  it('a chain of pinned bars is still a mechanism: another bar pinned at the node holds nothing', () => {
    const b = column(0), d = column(10);
    const mid = modelStore.addNode(5, 0, 6);
    const left = modelStore.addElement(b, mid, 'frame'), right = modelStore.addElement(mid, d, 'frame');
    pin(left); pin(right);
    expect(hinged().sort()).toEqual([left, right].sort());
  });

  it('a collinear member holds the node only where it is continuous there and goes on to something held, never dangling', () => {
    const b = column(0), d = column(10);
    const mid = modelStore.addNode(5, 0, 6);
    const beam = modelStore.addElement(b, mid, 'frame');
    pin(beam);
    const over = modelStore.addElement(mid, d, 'frame');
    // Pinned at mid: holds nothing there.
    modelStore.updateElement(over, { releaseI: { my: true, mz: true, t: false } } as never);
    expect(hinged()).toEqual([beam]);
    // Continuous at both ends and framing into the column at 10 m: holds mid.
    modelStore.updateElement(over, { releaseI: { my: false, mz: false, t: false } } as never);
    expect(hinged()).toEqual([]);
    // A collinear piece dangling from mid with a free tip holds nothing.
    modelStore.removeElement(over);
    const tip = modelStore.addNode(8, 0, 6);
    modelStore.addElement(mid, tip, 'frame');
    expect(hinged()).toEqual([beam]);
  });

  it('a support restraining only rotations holds nothing; a bar, a cable or an inactive member holds nothing; an inactive pinned member is not flagged', () => {
    const b = column(0);
    const c = modelStore.addNode(5, 0, 6);
    const beam = modelStore.addElement(b, c, 'frame');
    pin(beam);
    modelStore.addSupport(c, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: false, tz: false, rx: true, ry: true, rz: true } });
    expect(hinged()).toEqual([beam]);
    const e = modelStore.addNode(5, 0, 0);
    const tie = modelStore.addElement(e, c, 'frame');
    modelStore.addSupport(e, 'fixed3d');
    for (const behaviour of ['tensionOnly', 'cable', 'inactive'] as const) {
      modelStore.updateElement(tie, { behaviour } as never);
      expect(hinged(), behaviour).toEqual([beam]);
    }
    modelStore.updateElement(tie, { behaviour: undefined } as never);
    expect(hinged()).toEqual([]);
    modelStore.updateElement(beam, { behaviour: 'inactive' } as never);
    modelStore.updateElement(tie, { behaviour: 'inactive' } as never);
    expect(hinged()).toEqual([]);
  });
});

describe('the runway beams of a generated shed', () => {
  it('are never flagged, on solid columns with brackets or on latticed columns with a crane leg', async () => {
    const { parseShed } = await import('../../ai/capabilities/parametric');
    const { placeGenerated } = await import('../../ai/generated-place');
    for (const kind of ['solid', 'lattice']) {
      const { spec } = parseShed({ span_m: 20, bay_m: 6, frames: 6, clear_height_m: 9, columns: { kind }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.5 }, interpretation: 'x', crane: { rail_height_m: 7, capacity_t: 10, wheel_load_kn: 80 } });
      modelStore.clear();
      placeGenerated(spec, 'x');
      expect(hinged(), kind).toEqual([]);
    }
  });
});

describe('a support holds a pinned member only across it', () => {
  it('a horizontal pinned beam whose ends are held only horizontally along it is flagged; held vertically and sideways too, it is not', () => {
    const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(5, 0, 3);
    const beam = modelStore.addElement(a, b, 'frame');
    pin(beam);
    const only = { tx: true, ty: false, tz: false, rx: false, ry: false, rz: false };
    modelStore.addSupport(a, 'custom3d' as never, undefined, { dofRestraints: only });
    modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: only });
    expect(hinged()).toEqual([beam]);
    modelStore.clear();
    const c = modelStore.addNode(0, 0, 3), d = modelStore.addNode(5, 0, 3);
    const held = modelStore.addElement(c, d, 'frame');
    pin(held);
    modelStore.addSupport(c, 'pinned3d' as never);
    modelStore.addSupport(d, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } });
    expect(hinged()).toEqual([]);
  });
});

describe('a support holds a pinned member: across it, through a rigid path, and on inclined members', () => {
  const free = { rx: false, ry: false, rz: false };
  it('a beam pinned to the top of a frame member whose far support slides along that member is flagged', () => {
    // Pinned member along Y ends at N; a continuous member along X runs from N to a support free in X.
    const n = modelStore.addNode(0, 0, 3), a = modelStore.addNode(0, 5, 3), s = modelStore.addNode(4, 0, 3);
    const pinned = modelStore.addElement(a, n, 'frame');
    pin(pinned);
    modelStore.addElement(n, s, 'frame');
    modelStore.addSupport(a, 'pinned3d' as never);
    modelStore.addSupport(s, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, ...free } });
    expect(hinged()).toContain(pinned);
  });

  it('an inclined pinned rafter whose far end is held in Y and Z (the plane across it) is not flagged', () => {
    const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(4, 0, 4);
    const rafter = modelStore.addElement(a, b, 'frame');
    pin(rafter);
    modelStore.addSupport(a, 'pinned3d' as never);
    modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, ...free } });
    expect(hinged()).toEqual([]);
  });
});

describe('a support in a local frame or inclined, read as the solve reads it', () => {
  const free = { rx: false, ry: false, rz: false };
  const beam = () => {
    const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(5, 0, 3);
    const e = modelStore.addElement(a, b, 'frame');
    pin(e);
    modelStore.addSupport(a, 'pinned3d' as never);
    return { b, e };
  };

  it('a local frame holds what its restraints hold along the global axes, which is what the solve restrains: held along the beam and sideways only, the end can drop', async () => {
    const { b, e } = beam();
    modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: true, ty: true, tz: false, ...free }, dofFrame: 'local', dofLocalElementId: e } as never);
    expect(hinged()).toEqual([e]);
    const { initSolver } = await import('../wasm-solver');
    const { validateAndSolve3D } = await import('../solver-service');
    await initSolver();
    modelStore.addNodalLoad3D(b, 0, 0, -1, 0, 0, 0, 1);
    // The solve finds the same mechanism: its restraints are the global ones.
    let said: unknown;
    try { said = validateAndSolve3D(modelStore.model); } catch (err) { said = String(err); }
    expect(typeof said === 'string' ? said : JSON.stringify(said)).toMatch(/mechanism/);
  });

  it('a local frame that holds the end across the beam, vertically and sideways, is no mechanism', () => {
    const { b, e } = beam();
    modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: false, ty: true, tz: true, ...free }, dofFrame: 'local', dofLocalElementId: e } as never);
    expect(hinged()).toEqual([]);
  });

  it('an inclined support holds only along its normal: one direction across the beam is not the plane across it', () => {
    const { b, e } = beam();
    const id = modelStore.addSupport(b, 'custom3d' as never, undefined, { dofRestraints: { tx: true, ty: true, tz: true, ...free } });
    modelStore.updateSupport(id, { isInclined: true, normalX: 0, normalY: 0, normalZ: 1 });
    expect(hinged()).toEqual([e]);
  });

  it('a roller that holds only the vertical leaves a pinned beam free sideways; a planar model holds that by its formulation', () => {
    const { b, e } = beam();
    modelStore.addSupport(b, 'rollerXY' as never);
    expect(hinged()).toEqual([e]);
    modelStore.clear();
    uiStore.analysisMode = '2d';
    const p = modelStore.addNode(0, 0), q = modelStore.addNode(5, 0);
    const planar = modelStore.addElement(p, q, 'frame');
    modelStore.updateElement(planar, { hingeStart: true, hingeEnd: true } as never);
    modelStore.addSupport(p, 'pinned');
    modelStore.addSupport(q, 'rollerX');
    expect(checkModel(modelStore.model as never).filter((d) => d.code === 'MODEL_DOUBLE_HINGE')).toEqual([]);
  });

  it('through a rigid path the far support must hold every translation: an inclined one never does', () => {
    const n = modelStore.addNode(0, 0, 3), a = modelStore.addNode(0, 5, 3), s = modelStore.addNode(4, 0, 3);
    const pinned = modelStore.addElement(a, n, 'frame');
    pin(pinned);
    modelStore.addElement(n, s, 'frame');
    modelStore.addSupport(a, 'pinned3d' as never);
    const id = modelStore.addSupport(s, 'custom3d' as never, undefined, { dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true } });
    modelStore.updateSupport(id, { isInclined: true, normalX: 1, normalY: 0, normalZ: 0 });
    expect(hinged()).toContain(pinned);
  });
});

describe('a secondary beam pinned to what is itself simply supported, or to a shell', () => {
  const release = { my: true, mz: true, t: false };
  const girder = (xs: number[], heldEnds: number[]) => {
    const ns = xs.map((x) => modelStore.addNode(x, 0, 3));
    const pieces = ns.slice(1).map((n, i) => modelStore.addElement(ns[i]!, n, 'frame'));
    modelStore.updateElement(pieces[0]!, { releaseI: release } as never);
    modelStore.updateElement(pieces.at(-1)!, { releaseJ: release } as never);
    for (const k of heldEnds) modelStore.addSupport(ns.at(k)!, 'fixed3d');
    return ns;
  };
  const secondary = (to: number, x: number) => {
    const far = modelStore.addNode(x, 5, 3);
    modelStore.addSupport(far, 'fixed3d');
    const e = modelStore.addElement(to, far, 'frame');
    pin(e);
    return e;
  };

  it('is held by a girder hinged at its two outer ends, cut in two or in more pieces', () => {
    secondary(girder([0, 4, 8], [0, -1])[1]!, 4);
    expect(hinged()).toEqual([]);
    modelStore.clear();
    secondary(girder([0, 2, 4, 8], [0, -1])[1]!, 2);
    expect(hinged()).toEqual([]);
  });

  it('is held by a girder that hangs from another girder', () => {
    const main = girder([0, 4, 8], [0, -1]);
    const mid = modelStore.addNode(4, -3, 3), end = modelStore.addNode(4, -6, 3);
    const p = modelStore.addElement(main[1]!, mid, 'frame'), q = modelStore.addElement(mid, end, 'frame');
    modelStore.updateElement(p, { releaseI: release } as never);
    modelStore.updateElement(q, { releaseJ: release } as never);
    modelStore.addSupport(end, 'fixed3d');
    const far = modelStore.addNode(9, -3, 3);
    modelStore.addSupport(far, 'fixed3d');
    pin(modelStore.addElement(mid, far, 'frame'));
    expect(hinged()).toEqual([]);
  });

  it('is flagged where only one end of that girder is held', () => {
    const e = secondary(girder([0, 4, 8], [0])[1]!, 4);
    expect(hinged()).toEqual([e]);
  });

  it('is held by the shell it lands on', () => {
    const [a, b, c, d] = [[0, 0], [4, 0], [4, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 3)) as [number, number, number, number];
    modelStore.addQuad([a, b, c, d], 1, 0.2);
    for (const n of [a, c, d]) modelStore.addSupport(n, 'fixed3d');
    const far = modelStore.addNode(8, 0, 3);
    modelStore.addSupport(far, 'fixed3d');
    pin(modelStore.addElement(b, far, 'frame'));
    expect(hinged()).toEqual([]);
  });
});
