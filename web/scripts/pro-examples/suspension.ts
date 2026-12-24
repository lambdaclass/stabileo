/**
 * The library's suspension bridges: a box spine on bearings at the abutments and towers, two main
 * cables on parabolas over concrete towers, hangers every `spacing` m to diaphragms at the deck
 * edges. Cables and hangers get the lack of fit of their dead load forces, so the dead load finds
 * them taut at their drawn shape; every combination is solved by P-Delta, which gives the cables
 * the stiffness of their tension.
 */
import { Model } from './model';
import { sectionByName } from './arches';
import { spineBridge, type Box } from './spine';

export interface SuspensionSpec {
  side: number; main: number;
  /** Tower height above the deck, its depth below to the footing, and the main span's sag. */
  height: number; below: number; sag: number;
  /** Cables anchored in blocks behind the abutments, or in the deck's own ends. */
  selfAnchored: boolean;
  spacing: number; dx: number;
  box: Box; leg: string; crossBeam: string;
  /** Main cable area, m², and each hanger's. */
  cable: number; hanger: number;
}

const Y = 5.5;

export function suspensionBridge(m: Model, o: SuspensionSpec) {
  const L = 2 * o.side + o.main;
  const { DC, node, hc } = spineBridge(m, { spans: [o.side, o.main, o.side], dx: o.dx, box: () => o.box, pdelta: true });
  const wire = m.material('Cable de acero', { e: 195000, nu: 0.3, rho: 78.5, alpha: 1.2e-5 });
  const leg = sectionByName(m, o.leg), cross = sectionByName(m, o.crossBeam);
  const r = Math.sqrt(o.cable / Math.PI);
  const main = m.declared(`Cable ${Math.round(o.cable * 1e4)} cm²`, { a: o.cable, iy: (Math.PI * r ** 4) / 8, iz: (Math.PI * r ** 4) / 8, j: (Math.PI * r ** 4) / 4 });
  const hang = m.declared(`Péndola ${Math.round(o.hanger * 1e4)} cm²`, { a: o.hanger, iy: 1e-8, iz: 1e-8, j: 2e-8 });
  const diaphragm = m.declared('Diafragma', { a: 0.4, iy: 0.5, iz: 0.5, j: 0.5 });
  const b = o.box;
  const w = ((b.top * b.tTop + b.bottom * b.tBottom + 2 * b.tWeb * b.depth) * 25 + 18 + 0.4 * 25 * 2 * Y / o.spacing) / 2;
  const H = (w * o.main ** 2) / (8 * o.sag);
  const towers = [o.side, o.side + o.main];
  const anchorZ = o.selfAnchored ? 0 : 10;
  const sideSag = (w * o.side ** 2) / (8 * H);
  const z = (s: number) => {
    if (s >= towers[0]! && s <= towers[1]!) { const u = (s - towers[0]!) / o.main; return o.height - 4 * o.sag * u * (1 - u); }
    const [a, t] = s < towers[0]! ? [0, towers[0]!] : [L, towers[1]!];
    const u = (s - a) / (t - a);
    return anchorZ + (o.height - anchorZ) * u - 4 * sideSag * u * (1 - u);
  };
  const stations = Array.from({ length: Math.round(L / o.spacing) + 1 }, (_, k) => k * o.spacing);
  for (const t of towers) {
    const zs = [-o.below, -2, o.height / 2, o.height];
    for (const y of [-Y, Y]) {
      m.support(m.node(t, y, -o.below), 'fixed3d');
      for (let k = 1; k < zs.length; k++) m.member(m.node(t, y, zs[k - 1]!), m.node(t, y, zs[k]!), leg, hc);
    }
    for (const zz of [-2, o.height / 2, o.height]) m.member(m.node(t, -Y, zz), m.node(t, Y, zz), cross, hc);
  }
  for (const y of [-Y, Y]) {
    stations.slice(1).forEach((s, k) => {
      const s0 = stations[k]!;
      const a = m.node(s0, y, z(s0)), c = m.node(s, y, z(s));
      const el = m.member(a, c, main, wire);
      const len = Math.hypot(s - s0, z(s) - z(s0));
      m.strain(el, DC, -(H * len) / (s - s0) / (195e6 * o.cable));
    });
    for (const s of stations) {
      if (towers.includes(s)) continue;
      const deck = m.node(s, y, 0);
      m.member(node(s), deck, diaphragm, hc);
      const top = z(s);
      if (top - 0.5 > 0 && s > 0 && s < L && !towers.includes(s)) {
        const el = m.member(m.node(s, y, top), deck, hang, wire, {}, 'truss');
        m.strain(el, DC, -(w * o.spacing) / (195e6 * o.hanger));
      }
    }
    if (!o.selfAnchored) for (const s of [0, L]) m.support(m.node(s, y, anchorZ), 'fixed3d');
  }
  return { H };
}
