import { describe, expect, it } from 'vitest';
import { bracedAtHeavierCrossing } from '../braced-crossings';
import { modelFeatures } from '../model-features';
import { memberFlanges, type RunModel } from '../../engine/steel/flange-bracing';
import { memberLengths } from '../../engine/steel/unbraced-length';

type Bracing = { top?: number[] | 'continuous'; bottom?: number[] | 'continuous' };
/** A rafter in two elements, with a member of section `crossing` framing in between them, level or upright. */
function rafter(o: { crossing: number | null; bracing?: [Bracing | undefined, Bracing | undefined]; upright?: boolean; bent?: boolean; propped?: boolean }) {
  const [a, b] = o.bracing ?? [{ bottom: [] }, { bottom: [] }];
  const nodes = [[1, { id: 1, x: 0, y: 0, z: 5 }], [2, { id: 2, x: 4, y: 0, z: 5 }], [3, { id: 3, x: 8, y: 0, z: o.bent ? 4 : 5 }], [4, o.upright ? { id: 4, x: 4, y: 0, z: 0 } : { id: 4, x: 4, y: 6, z: 5 }]] as const;
  const el = (id: number, nodeI: number, nodeJ: number, sectionId: number, bracing?: Bracing) => [id, { id, type: 'frame', nodeI, nodeJ, sectionId, materialId: 1, ...(bracing ? { bracing } : {}) }] as const;
  return {
    nodes: [...nodes], elements: [el(1, 1, 2, 1, a), el(2, 2, 3, 1, b), ...(o.crossing ? [el(3, 2, 4, o.crossing)] : [])],
    sections: [[1, { id: 1, name: 'IPE 300', a: 53.8e-4 }], [2, { id: 2, name: 'IPE 160', a: 20.1e-4 }], [3, { id: 3, name: 'HEB 200', a: 78.1e-4 }]],
    materials: [[1, { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 }]], supports: [[1, { id: 1, nodeId: 1 }], [2, { id: 2, nodeId: 3 }], ...(o.propped ? [[3, { id: 3, nodeId: 2 }] as const] : [])], loads: [],
  };
}
const found = (o: Parameters<typeof rafter>[0]) => { const s = rafter(o); return bracedAtHeavierCrossing(s.elements.map(([, e]) => e), { nodes: new Map(s.nodes as never), sections: new Map(s.sections as never), supports: new Map(s.supports as never) } as never); };
const length = (o: Parameters<typeof rafter>[0]) => {
  const s = rafter(o), m = { nodes: new Map(s.nodes as never), elements: new Map(s.elements as never), sections: new Map(s.sections as never), supports: new Map(s.supports as never) } as unknown as RunModel;
  return memberFlanges(m, memberLengths(m)).get(1)!.bottom.Lb;
};

describe('a stated flange read as held by a heavier member', () => {
  it('is told where the unbraced length was cut, and nowhere it was not', () => {
    for (const crossing of [1, 3]) expect([found({ crossing }), length({ crossing })]).toEqual([true, 8]);
    expect(found({ crossing: 2 })).toBe(false);
    expect(found({ crossing: null })).toBe(false);
    expect([found({ crossing: 3, upright: true }), length({ crossing: 3, upright: true })]).toEqual([false, 4]);
    expect([found({ crossing: 3, propped: true }), length({ crossing: 3, propped: true })]).toEqual([false, 4]);
    const held = { crossing: 3, bracing: [{ bottom: [4] }, { bottom: [] }] as [Bracing, Bracing] };
    expect([found(held), length(held)]).toEqual([false, 4]);
    const purlin = { crossing: 3, bracing: [{ bottom: [2] }, { bottom: [2] }] as [Bracing, Bracing] };
    expect([found(purlin), length(purlin)]).toEqual([false, 2]);
    expect(found({ crossing: 3, bent: true })).toBe(false);
    expect(found({ crossing: 3, bracing: [{ bottom: [] }, undefined] })).toBe(false);
    expect(found({ crossing: 3, bracing: [{ bottom: [] }, { top: [] }] })).toBe(false);
    expect(found({ crossing: 3, bracing: [undefined, undefined] })).toBe(false);
  });

  it('reads a node a thousand members share without trying them in threes', () => {
    const n = 1500, nodes = new Map(Array.from({ length: n + 1 }, (_, i) => [i, { x: 0, y: 0, z: i % 2 ? i : -i }]));
    const star = Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: 0, nodeJ: i + 1, sectionId: 1, bracing: { bottom: [] } }));
    const t0 = performance.now();
    expect(bracedAtHeavierCrossing(star, { nodes, sections: new Map([[1, { a: 1 }]]), supports: new Map() } as never)).toBe(false);
    expect(performance.now() - t0).toBeLessThan(1000);
  });

  it('reaches the features of a project', () => {
    const features = (crossing: number) => [...modelFeatures({ analysisMode: 'pro', ...rafter({ crossing }) } as never)];
    expect(features(3)).toContain('bracedFlangeAtHeavierMember');
    expect(features(2)).not.toContain('bracedFlangeAtHeavierMember');
  });
});
