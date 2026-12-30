import { modelStore } from './model.svelte';
import { structurePlansOf } from './rc-structure-plan';
import { frameElevation, frameLines, type FrameElevation, type FrameLine } from '../rc-sheets/frame-elevation';
import type { SheetRows } from './rc-sheets.svelte';

/** The building's frames, and the elevation of any of them, as the model stands now. */
export function framesOf(rows: SheetRows): { lines: FrameLine[]; elevation: (id: string) => FrameElevation | null } {
  const nodes = modelStore.nodes, drawn = new Map<string, FrameElevation | null>();
  const plans = structurePlansOf(rows), lines = frameLines(modelStore.grid?.axes ?? [], plans);
  return {
    lines,
    elevation: (id) => {
      const known = drawn.get(id);
      if (known !== undefined) return known;
      const l = lines.find((x) => x.id === id);
      const e = l ? frameElevation(l, plans, rows, (n) => { const p = nodes.get(n); return p && { x: p.x, y: p.y, z: p.z ?? 0 }; }) : null;
      drawn.set(id, e);
      return e;
    },
  };
}
