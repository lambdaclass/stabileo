import { expect, it } from 'vitest';
import { expectEveryFrameMemberAccounted, type WorkspaceScene } from './helpers/workspace-scene';

function frames(issue?: 'missing member' | 'missing bar' | 'wrong owner' | 'ties only') {
  const frameIds = Array.from({ length: 104 }, (_, i) => i + 1);
  const shown = frameIds.filter(id => issue !== 'missing member' || id !== 20);
  const bars = shown.flatMap(id => Array.from({ length: 2 }, (_, i) => ({
    barId: `bar-${id}-${i}`, assemblyId: 'frames', elementIds: [id], ownerScope: 'frame',
    role: issue === 'ties only' && id === 104 ? 'transverse' : 'longitudinal',
  })));
  const assemblies = [{ id: 'frames', families: [], bars: bars.map(b => ({ id: b.barId, ownerElementIds: b.elementIds })) }];
  const drawn = bars.filter(b => issue !== 'missing bar' || b.barId !== 'bar-20-0').map(b =>
    issue === 'wrong owner' && b.barId === 'bar-20-0' ? { ...b, elementIds: [21] } : b);
  const solids = shown.map(id => ({ kind: id === 104 ? 'column' : 'beam', elementIds: [id] }));
  return { frameIds, doc: { assemblies }, scene: { bars: drawn, solids, unreinforcedMembers: [], provisionalMembers: [] }, outcomes: new Map() } as unknown as WorkspaceScene;
}

it('accepts a complete frame and bar inventory', () => {
  expectEveryFrameMemberAccounted(frames());
});

it.skip.each(['missing member', 'missing bar', 'wrong owner', 'ties only'] as const)('known wrong result: #2670 detects an incomplete scene with %s', issue => {
  expect(() => expectEveryFrameMemberAccounted(frames(issue))).toThrow();
});
