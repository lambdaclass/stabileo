/**
 * Which second-order warnings a code's own interaction factors cover: only a member that supports hold at both ends, read
 * in the frame the solver works in and as the supports and joints really hold it.
 */
import { describe, expect, it } from 'vitest';
import type { AnalysisResults3D } from '../../../types-3d';
import type { ModelData } from '../../../solver-service';
import { NO_RELEASE } from '../../../../model/canonical-aliases';
import { firstOrderOf } from '../sway';

type Row = Record<string, unknown>;
const node = (id: number, x: number, y: number, z = 0) => [id, { id, x, y, z }] as const;
const bar = (id: number, nodeI: number, nodeJ: number, extra: Row = {}) =>
  [id, { id, type: 'frame', nodeI, nodeJ, materialId: 1, sectionId: 1, releaseI: { ...NO_RELEASE }, releaseJ: { ...NO_RELEASE }, ...extra }] as const;
const support = (id: number, nodeId: number, type: string, extra: Row = {}) => [id, { id, nodeId, type, ...extra }] as const;
const model = (nodes: ReturnType<typeof node>[], elements: ReturnType<typeof bar>[], supports: ReturnType<typeof support>[]) =>
  ({ nodes: new Map(nodes), elements: new Map(elements), supports: new Map(supports), loads: [], materials: new Map(), sections: new Map() }) as unknown as ModelData;
const warned = (...elementIds: number[]) => [{ structuredDiagnostics: [{ code: 'known_issue', phase: 'LIN-SECOND-ORDER', elementIds }] }] as unknown as AnalysisResults3D[];
const read = (m: ModelData, chain: number[]) => firstOrderOf(warned(...chain), m, () => chain);

const ACROSS = { dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } };

describe('a member the engine warns of, held or free at its ends', () => {
  it('a plane strut standing in x–y is held by a roller along it, and sways on one across it', () => {
    const strut = (top: string, x = 0, y = 4) => model([node(1, 0, 0), node(2, x, y)], [bar(1, 1, 2)], [support(1, 1, 'pinned'), support(2, 2, top)]);
    expect(read(strut('rollerY'), [1])).toBe('member');
    expect(read(strut('rollerX'), [1])).toBe('sway');
    expect(read(strut('rollerX', 4, 0), [1])).toBe('member');
    expect(read(strut('rollerY', 4, 0), [1])).toBe('sway');
  });

  it('a space strut is held at both ends, and not by an inclined support or one set in a member’s axes', () => {
    const strut = (top: Row) => model([node(1, 0, 0, 0), node(2, 0, 0, 4)], [bar(1, 1, 2)], [support(1, 1, 'pinned3d'), support(2, 2, 'custom3d', { ...ACROSS, ...top })]);
    expect(read(strut({}), [1])).toBe('member');
    expect(read(strut({ dofFrame: 'local' }), [1])).toBe('sway');
    const inclined = model([node(1, 0, 0, 0), node(2, 0, 0, 4)], [bar(1, 1, 2)], [support(1, 1, 'pinned3d'), support(2, 2, 'pinned3d', { isInclined: true, normalX: 1, normalY: 0, normalZ: 1 })]);
    expect(read(inclined, [1])).toBe('sway');
  });

  it('a chain counts as one member only where it runs through its joints', () => {
    const two = (a: Row, b: Row) => model([node(1, 0, 0, 0), node(2, 0, 0, 2), node(3, 0, 0, 4)], [bar(1, 1, 2, a), bar(2, 2, 3, b)], [support(1, 1, 'pinned3d'), support(3, 3, 'custom3d', ACROSS)]);
    expect(read(two({}, {}), [1, 2])).toBe('member');
    expect(read(two({ releaseJ: { ...NO_RELEASE, mz: true } }, {}), [1, 2])).toBe('sway');
    expect(read(two({}, { releaseI: { ...NO_RELEASE, slide: 'x' } }), [1, 2])).toBe('sway');
    expect(read(two({}, { jointI: { dof: [false, false, false, false, true, false] } }), [1, 2])).toBe('sway');
    expect(read(two({}, { type: 'truss' }), [1, 2])).toBe('sway');
    expect(read(two({ releaseI: { ...NO_RELEASE, my: true, mz: true } }, {}), [1, 2])).toBe('member');
  });

  it('nothing is asked where the engine names no member and raises no warning', () => {
    const m = model([node(1, 0, 0, 0), node(2, 0, 0, 4)], [bar(1, 1, 2)], [support(1, 1, 'fixed3d')]);
    expect(firstOrderOf([{}] as AnalysisResults3D[], m, () => [1])).toBeUndefined();
    expect(firstOrderOf(warned(), m, () => [1])).toBe('sway');
  });
});
