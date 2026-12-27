import { describe, expect, it } from 'vitest';
import { planeAwaitsPerson, planeChoiceReopens } from '../plane-choice';

const flat = [{ z: 0 }, {}];
const raised = [{ z: 0 }, { z: 3 }];
const nodal = (data: Record<string, number>) => ({ type: 'nodal', data });
const vertical = nodal({ fx: 0, fz: -5, my: 0 });

describe('when the drawing plane is offered again', () => {
  it('a planar nodal load the plane leaves part of out, in a model that also lies in XY', () => {
    expect(planeChoiceReopens('xz', flat, [vertical])).toBe(true);
    expect(planeChoiceReopens('xz', flat, [nodal({ fx: 0, fz: 0, my: 4 })])).toBe(true);
    expect(planeChoiceReopens('xz', flat, [nodal({ fx: 0, fy: -5 })])).toBe(true);
    expect(planeChoiceReopens('xz', flat, [nodal({ fx: 0, fz: 0, mz: 4 })])).toBe(true);
    expect(planeChoiceReopens('yz', flat, [nodal({ fx: 7, fz: 0, my: 0 })])).toBe(true);
  });

  it('not in XY, where every planar nodal load acts in full', () => {
    expect(planeChoiceReopens('xy', flat, [vertical])).toBe(false);
  });

  it('not for a load that lies in the plane', () => {
    expect(planeChoiceReopens('xz', flat, [nodal({ fx: 7, fz: 0, my: 0 })])).toBe(false);
    expect(planeChoiceReopens('yz', flat, [vertical])).toBe(false);
    expect(planeChoiceReopens('xz', flat, [{ type: 'distributed', data: { qI: -2, qJ: -2 } }, { type: 'nodal3d', data: { fx: 0, fy: -5, fz: 0 } }])).toBe(false);
  });

  it('not for a model with height off XY, which XY would flatten', () => {
    expect(planeChoiceReopens('xz', raised, [vertical])).toBe(false);
  });

  it('a project that never said its plane always waits for the person', () => {
    expect(planeAwaitsPerson(undefined, raised, [])).toBe(true);
    expect(planeAwaitsPerson('xy', flat, [vertical])).toBe(false);
    expect(planeAwaitsPerson('xz', flat, [vertical])).toBe(true);
    expect(planeAwaitsPerson('xz', raised, [vertical])).toBe(false);
  });
});
