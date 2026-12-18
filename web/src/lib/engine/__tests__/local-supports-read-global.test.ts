import { describe, expect, it } from 'vitest';
import { checkModel, localSupportsReadGlobal } from '../model-diagnostics';
import type { Support } from '../../store/model.svelte';

const r = (held: Partial<Record<'tx' | 'ty' | 'tz' | 'rx' | 'ry' | 'rz', boolean>>) => ({ tx: false, ty: false, tz: false, rx: false, ry: false, rz: false, ...held });
const sup = (nodeId: number, extra: Partial<Support>): Support => ({ id: nodeId, nodeId, type: 'custom3d', ...extra } as Support);

describe('a support given in a member\'s local axes, which the solve reads in global ones (#2949)', () => {
  it('is named before the solve when it holds some directions and frees others', () => {
    const supports = [
      sup(1, { dofRestraints: r({ tx: true }), dofFrame: 'local', dofLocalElementId: 1 }),
      sup(2, { dofRestraints: r({ tx: true, ty: true, tz: true, rx: true, ry: true, rz: true }), dofFrame: 'local', dofLocalElementId: 1 }),
      sup(3, { dofRestraints: r({ tx: true }), dofFrame: 'global' }),
      sup(4, { dofRestraints: r({}), dofFrame: 'local', dofLocalElementId: 1 }),
    ];
    expect(localSupportsReadGlobal(supports)).toEqual([1]);
    const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 1, y: 0, z: 1 }]]);
    const elements = new Map([[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]]);
    const found = checkModel({ nodes, elements, supports: new Map(supports.slice(0, 1).map((s) => [s.id, s])), loads: [], loadCases: [], combinations: [], materials: new Map(), sections: new Map(), plates: new Map(), quads: new Map(), constraints: [], connectors: new Map() } as never);
    expect(found.find((d) => d.code === 'MODEL_LOCAL_SUPPORT_UNSUPPORTED')).toMatchObject({ severity: 'error', nodeIds: [1] });
  });
});
