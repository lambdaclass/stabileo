import { bimUi } from '../ui.svelte';
import { currentBuilding, newId } from '../project';
import type { P2 } from '../wall-bodies';
import type { Vec3 } from '../solids';
import { commitNetwork, currentNetwork, network, usualHeight, zoneOf } from './current';
import { addJoint, drawTo, grab, heightAlong, over, riseTo, splitRun, type Spot } from './route';
import { placeJoint } from './solids';
import type { NetworkData, System } from './types';

type From = { joint: string } | { spot: Spot } | { run: string; at: Vec3 };
const HOLD = 0.02;

/** What draws a network: where it stands now, and what the next tap, height or storey does from there. */
class NetworkPen {
  from = $state.raw<From | null>(null);

  system(): System | undefined { return network().systems.find((s) => s.id === bimUi.run.systemId); }
  place(): Vec3 | null {
    const f = this.from, { levels } = currentBuilding();
    if (!f) return null;
    if ('at' in f) return f.at;
    if ('spot' in f) return [f.spot.x, f.spot.y, (levels.find((l) => l.id === f.spot.levelId)?.z ?? 0) + f.spot.h];
    const j = network().joints.find((x) => x.id === f.joint);
    return j ? placeJoint(j, levels) : null;
  }
  plan(): P2 | null { const p = this.place(); return p && { x: p[0], y: p[1] }; }
  stop(): void { if (this.from) this.from = null; const s = this.system(); if (s) bimUi.run.h = usualHeight(s, bimUi.levelId); }

  private said(): void { const p = this.place(); if (p) bimUi.run.h = over(currentBuilding().levels, bimUi.levelId, p[2]); }
  private hit(net: NetworkData, p: P2) {
    const { levels } = currentBuilding(), zone = zoneOf(levels, bimUi.levelId), from = this.place(), system = this.system()!;
    return grab(net, levels, system.id, p, HOLD, zone, from ? heightAlong(system, from, p) : zone.floor + bimUi.run.h);
  }
  private start(net: NetworkData): { net: NetworkData; joint: string } {
    const f = this.from!, { levels } = currentBuilding();
    return 'joint' in f ? { net, joint: f.joint } : 'spot' in f ? addJoint(net, f.spot, newId) : splitRun(net, levels, f.run, f.at, newId, bimUi.levelId);
  }

  tap(p: P2): void {
    const { levels } = currentBuilding(), { levelId, run } = bimUi;
    if (!this.system()) return;
    if (!this.from) { this.from = this.hit(network(), p) ?? { spot: { levelId, x: p.x, y: p.y, h: run.h } }; this.said(); return; }
    const a = this.start(network()), hit = this.hit(a.net, p);
    if (hit && 'joint' in hit && hit.joint === a.joint) { this.stop(); return; }
    const to = hit && 'run' in hit ? splitRun(a.net, levels, hit.run, hit.at, newId, levelId) : null;
    const drawn = drawTo(to?.net ?? a.net, levels, run.systemId, a.joint, to ? { joint: to.joint } : hit && 'joint' in hit ? { joint: hit.joint } : { spot: { levelId, x: p.x, y: p.y } }, newId, run.size ?? undefined);
    commitNetwork(drawn.net);
    if (hit) { this.stop(); return; }
    this.from = { joint: drawn.joint }; this.said();
  }

  /** Another height: where nothing is drawn yet it starts there, and from a point already drawn it goes straight up or down to it. */
  height(h: number): void {
    const f = this.from;
    if (!f) { bimUi.run.h = h; return; }
    if ('spot' in f) { this.from = { spot: { ...f.spot, h } }; bimUi.run.h = h; return; }
    const a = this.start(network()), up = riseTo(a.net, currentBuilding().levels, bimUi.run.systemId, a.joint, bimUi.levelId, h, newId, bimUi.run.size ?? undefined);
    commitNetwork(up.net); this.from = { joint: up.joint }; this.said();
  }

  /** Goes on to the next storey up or down, at the height it has here, and shows that storey. */
  storey(d: 1 | -1): boolean {
    const { levels } = currentBuilding(), next = levels[levels.findIndex((l) => l.id === bimUi.levelId) + d];
    if (!next || !this.from) return false;
    const a = this.start(network()), up = riseTo(a.net, levels, bimUi.run.systemId, a.joint, next.id, bimUi.run.h, newId, bimUi.run.size ?? undefined);
    commitNetwork(up.net); this.from = { joint: up.joint }; bimUi.levelId = next.id; this.said();
    return true;
  }

  /** An undo may take the point it stands on. */
  check(): boolean {
    const f = this.from, { net } = currentNetwork();
    if (!f || 'spot' in f || ('joint' in f ? net.joints.some((j) => j.id === f.joint) : net.runs.some((r) => r.id === f.run))) return true;
    this.stop();
    return false;
  }
}
export const pen = new NetworkPen();
