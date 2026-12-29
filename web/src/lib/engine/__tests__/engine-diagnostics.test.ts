/**
 * The engine's older diagnostics reach the panel with a source and in the reader's language, and
 * a semi-rigid end the solve cannot honour is reported before the solve.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { readSolverDiagnostic } from '../engine-diagnostics';
import { checkModel } from '../model-diagnostics';
import { modelStore } from '../../store/model.svelte';
import '../../store/index';
import { t, setLocale } from '../../i18n';

describe('the engine\'s own lines', () => {
  beforeEach(() => { setLocale('es'); });

  it('get a source and a translation, numbers kept', () => {
    const d = readSolverDiagnostic({ category: 'solver_path', severity: 'info', message: 'Sparse Cholesky solver (456 free DOFs)' }, t);
    expect(d.source).toBe('solver');
    expect(d.code).toBe('SOLVER_SOLVER_PATH');
    expect(d.message).toContain('456');
    expect(d.message).not.toMatch(/free DOFs/);
    const c = readSolverDiagnostic({ category: 'conditioning', severity: 'warning', message: 'High diagonal ratio 3.2e9 — potential conditioning issues' }, t);
    expect(c.message).toContain('3.2e9');
  });

  it('an unknown line keeps its text', () => {
    expect(readSolverDiagnostic({ severity: 'info', message: 'Something new' }, t).message).toBe('Something new');
  });
});

describe('semi-rigid ends', () => {
  beforeEach(() => { modelStore.clear(); });
  const m = () => ({ ...modelStore.model, loads: modelStore.loads as never });

  it('on a sloped member they are named before the solve refuses them; on a level beam they are not', () => {
    const a = modelStore.addNode(0, 0, 4), b = modelStore.addNode(5, 0, 4), c = modelStore.addNode(10, 0, 5);
    const beam = modelStore.addElement(a, b, 'frame');
    const rafter = modelStore.addElement(b, c, 'frame');
    modelStore.addSupport(a, 'fixed3d');
    modelStore.updateElement(beam, { semiRigid: { i: { ky: 1000, kz: 1000 } } } as never);
    modelStore.updateElement(rafter, { semiRigid: { i: { ky: 1000, kz: 1000 } } } as never);
    const d = checkModel(m()).find((x) => x.code === 'MODEL_SEMIRIGID_NOT_ALIGNED');
    expect(d?.elementIds).toEqual([rafter]);
  });
});

describe('a member hinged at both ends', () => {
  beforeEach(() => { modelStore.clear(); });
  const m = () => ({ ...modelStore.model, loads: modelStore.loads as never });
  const pinned = { my: true, mz: true, t: false };
  const hinged = () => checkModel(m()).filter((x) => x.code === 'MODEL_DOUBLE_HINGE').flatMap((x) => x.elementIds ?? []);

  it('is a simply supported beam between columns that hold its nodes, and says nothing', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3), c = modelStore.addNode(6, 0, 0), d = modelStore.addNode(6, 0, 3);
    modelStore.addElement(a, b, 'frame'); modelStore.addElement(c, d, 'frame');
    const beam = modelStore.addElement(b, d, 'frame');
    modelStore.updateElement(beam, { releaseI: pinned, releaseJ: pinned } as never);
    modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(c, 'fixed3d');
    expect(hinged()).toEqual([]);
  });

  it('is named where its node turns with nothing else to hold it', () => {
    const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(3, 0, 3), c = modelStore.addNode(6, 0, 3);
    const left = modelStore.addElement(a, b, 'frame'), right = modelStore.addElement(b, c, 'frame');
    modelStore.updateElement(left, { releaseI: pinned, releaseJ: pinned } as never);
    modelStore.updateElement(right, { releaseI: pinned, releaseJ: pinned } as never);
    modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(c, 'fixed3d');
    expect(hinged().sort()).toEqual([left, right].sort());
  });
});
