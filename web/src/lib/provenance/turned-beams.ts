import { memberRoll, sectionTurn, statedLocalY, zPointsDown } from '../engine/local-axes-3d';

type At = { x: number; y: number; z?: number };
type Member = Parameters<typeof sectionTurn>[0] & { type?: string; nodeI: number; nodeJ: number; bracing?: { top?: unknown; bottom?: unknown } };
type Sections = Parameters<typeof memberRoll>[1];

export type TurnedBeamFeature = 'concreteBeamTurned' | 'bracedSteelBeamUpsideDown';

/** What a member's place says of the side its beam was designed to have on top. */
export function turnedBeamFeature(e: Member, nodes: ReadonlyMap<number, At>, sections: Sections, family: () => string): TurnedBeamFeature | null {
  if (e.type !== 'frame' || (!statedLocalY(e) && !memberRoll(e, sections))) return null;
  const a = nodes.get(e.nodeI), b = nodes.get(e.nodeJ);
  if (!a || !b) return null;
  const rise = Math.abs((b.z ?? 0) - (a.z ?? 0)), L = Math.hypot(b.x - a.x, b.y - a.y, rise);
  if (!(L > 1e-9) || rise > 0.9 * L) return null;
  try {
    const kind = family();
    if (kind === 'steel') return (e.bracing?.top !== undefined || e.bracing?.bottom !== undefined) && zPointsDown(e, a, b, sections) ? 'bracedSteelBeamUpsideDown' : null;
    return (kind === 'concrete' || kind === 'unknown') && Math.cos((sectionTurn(e, a, b, sections) * Math.PI) / 180) < Math.SQRT1_2 ? 'concreteBeamTurned' : null;
  } catch { return null; }
}
