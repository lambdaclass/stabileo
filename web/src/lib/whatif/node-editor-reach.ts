export function nodeEditorReach(nodes: Iterable<{ x: number; y: number; z?: number }>): number {
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const node of nodes) {
    for (const axis of ['x', 'y', 'z'] as const) {
      const value = node[axis] ?? 0;
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
  }
  return Math.max(1, (max.x - min.x) / 2, (max.y - min.y) / 2, (max.z - min.z) / 2);
}
