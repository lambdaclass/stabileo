import { memberRoll, sectionTurn } from '../engine/local-axes-3d';
import { beamRectangle, isRectangle, type SheetSection } from '../rc-sheets/section-shape';

type At = { x: number; y: number; z?: number };
type Member = Parameters<typeof sectionTurn>[0] & { nodeI: number; nodeJ: number; sectionId?: number };

const rise = (a: At, b: At) => Math.abs((a.z ?? 0) - (b.z ?? 0));
const run = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);

/** Whether the sheets design a concrete member as they did when they read only the width and the depth of its section: a rectangle, or a T beam standing with its flange on top. */
export function designedAsBefore(e: Member, nodes: ReadonlyMap<number, At>, sections: Parameters<typeof memberRoll>[1], carriesOnItsFace: boolean): boolean {
  const s = e.sectionId === undefined ? undefined : sections?.get(e.sectionId) as SheetSection | undefined;
  if (isRectangle(s)) return true;
  const a = nodes.get(e.nodeI), b = nodes.get(e.nodeJ), standing = !!a && !!b && rise(a, b) >= run(a, b);
  if (!s?.b || !s.h) return !(standing && carriesOnItsFace);
  if (s.shape !== 'T' || !beamRectangle(s) || !a || !b || standing) return false;
  try {
    const turn = ((sectionTurn(e, a, b, sections) % 360) + 360) % 360;
    return turn <= 85 || turn >= 275;
  } catch { return true; }
}
