/** Pressures on shells that are vertical per true area, whichever way a file writes them. */
import { shellFrame } from '../engine/shell-load-integration';
import type { ExchangeModel, XLoad } from './exchange';

type Pressure = Extract<XLoad, { kind: 'shellPressure' }>;

/** The horizontal shells of a model, each with the sign of its local z along the global one. */
export function levelShells(x: Pick<ExchangeModel, 'nodes' | 'shells'>): Map<string, 1 | -1> {
  const at = new Map(x.nodes.map((n) => [n.id, { x: n.x, y: n.y, z: n.z }]));
  const out = new Map<string, 1 | -1>();
  for (const s of x.shells) {
    const pts = s.nodes.map((n) => at.get(n));
    if (pts.some((p) => !p)) continue;
    const z = shellFrame(s.nodes.length === 3 ? 'plate' : 'quad', pts as never)?.ez[2];
    if (z !== undefined && 1 - Math.abs(z) < 1e-12) out.set(s.id, z > 0 ? 1 : -1);
  }
  return out;
}

/** The pressure as the app's plain area load, kN/m² down; null when it acts any other way. */
export function downPressure(l: Pressure, level?: ReadonlyMap<string, 1 | -1>): number | null {
  const up = l.frame === 'local' && !l.dir ? level?.get(l.shell)
    : l.frame === 'global' && l.dir && l.dir[0] === 0 && l.dir[1] === 0 && Math.abs(l.dir[2]) === 1 ? l.dir[2] : undefined;
  return up === undefined ? null : -l.q * up + 0;
}
