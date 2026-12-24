/**
 * The library's girder bridges: girders under a concrete deck, composite through their offset
 * below the slab, continuous over `spans`, on bearings at the abutments and piers.
 */
import { Model, concrete } from './model';
import { sectionByName } from './arches';
import { STEEL36, ROAD_Y, TWO_LANES, deck, roadLoads, bridgeSettings } from './bridges';

/** An I section, h × b with web tw and flanges tf in mm, declared by its properties. */
export function iSection(m: Model, name: string, h: number, b: number, tw: number, tf: number): number {
  const [H, B, W, F] = [h, b, tw, tf].map((v) => v / 1000) as [number, number, number, number];
  const a = 2 * B * F + (H - 2 * F) * W;
  const iy = (B * H ** 3 - (B - W) * (H - 2 * F) ** 3) / 12;
  const iz = (2 * F * B ** 3 + (H - 2 * F) * W ** 3) / 12;
  const j = (2 * B * F ** 3 + (H - 2 * F) * W ** 3) / 3;
  return m.shaped(name, { shape: 'I', a, iy, iz, j, h: H, b: B, tw: W, tf: F });
}

export interface GirderBridge {
  spans: number[];
  /** The girders' lines; the wheels run on them. */
  girders: number[];
  dx: number;
  /** The girder's section, and its axis below the slab's middle, m. */
  section: (m: Model) => number;
  below: number;
  steel: boolean;
  diaphragm: string;
  /** A tendon in every girder: force after losses, kN, eccentricity below the axis at the ends and at midspan, m. */
  tendon?: { force: number; end: number; mid: number };
}

export function girderBridge(m: Model, g: GirderBridge) {
  const steel = m.material('Acero F-36', STEEL36);
  const hc = m.material('Hormigón H-30', concrete(30));
  const girderMat = g.steel ? steel : m.material('Hormigón H-45', concrete(45));
  const L = g.spans.reduce((a, b) => a + b, 0);
  const supports = g.spans.reduce<number[]>((xs, s) => [...xs, xs[xs.length - 1]! + s], [0]);
  const spans = g.spans.map((s, k): [number, number] => [supports[k]!, supports[k]! + s]);
  const diaphragms = [...new Set([...supports, ...spans.flatMap(([a, b]) => [a + (b - a) / 4, (a + b) / 2, a + (3 * (b - a)) / 4])])]
    .map((x) => Math.round(x / g.dx) * g.dx).sort((a, b) => a - b);
  const sec = g.section(m), dia = sectionByName(m, g.diaphragm);
  const panels = deck(m, { length: L, dx: g.dx, ys: ROAD_Y, z: 0, slab: 0.2, composite: true, floorBeams: diaphragms, floorSpan: [g.girders[0]!, g.girders[g.girders.length - 1]!], stringers: g.girders, stringerOffset: g.below }, { concrete: hc, steel: girderMat }, { stringer: sec, floorBeam: dia });
  supports.forEach((x, k) => {
    for (const y of g.girders) m.bearing(m.node(x, y, 0), { tx: k === 0, ty: y === g.girders[1] });
  });
  let ps: number | undefined;
  if (g.tendon) {
    ps = m.case('D', 'Pretensado (PS)');
    const t = g.tendon;
    const e = (x: number) => {
      const [a, b] = spans.find(([s0, s1]) => x >= s0 - 1e-9 && x <= s1 + 1e-9)!;
      const u = (x - a) / (b - a);
      return t.end + (t.mid - t.end) * 4 * u * (1 - u);
    };
    for (const [id, mm] of m.members) {
      if (mm.sec !== sec) continue;
      const a = m.nodes.get(mm.i)!, b = m.nodes.get(mm.j)!;
      m.prestress(id, ps, t.force, e(a.x), e((a.x + b.x) / 2), e(b.x));
    }
  }
  const { DC } = roadLoads(m, panels, { z: 0, dx: g.dx, length: L, lanes: TWO_LANES, barrier: 5, spans, ps });
  bridgeSettings(m, DC);
  return { panels, DC };
}

/**
 * A solid slab continuous over pile bents, its piles built into it and fixed at an equivalent depth
 * below the ground. The slab is a plate a cell every dx, so the wheels stand on its corners.
 */
export function slabOnPiles(m: Model, o: { spans: number[]; dx: number; slab: number; piles: number[]; fixity: number; pile: string }) {
  const hc = m.material('Hormigón H-30', concrete(30));
  const L = o.spans.reduce((a, b) => a + b, 0);
  const supports = o.spans.reduce<number[]>((xs, s) => [...xs, xs[xs.length - 1]! + s], [0]);
  const xs = Array.from({ length: Math.round(L / o.dx) + 1 }, (_, k) => k * o.dx);
  const panels = deck(m, { length: L, dx: o.dx, ys: ROAD_Y, z: 0, slab: o.slab, floorBeams: xs, floorSpan: [ROAD_Y[0]!, ROAD_Y[ROAD_Y.length - 1]!], stringers: [], plateOnly: true }, { concrete: hc, steel: hc }, { stringer: 0, floorBeam: 0 });
  const pile = sectionByName(m, o.pile);
  supports.forEach((x, k) => {
    if (k === 0 || k === supports.length - 1) {
      for (const y of ROAD_Y) m.bearing(m.node(x, y, 0), { tx: k === 0 && y === 0, ty: y === 0 });
      return;
    }
    for (const y of o.piles) {
      m.support(m.node(x, y, -o.fixity), 'fixed3d');
      m.member(m.node(x, y, -o.fixity), m.node(x, y, 0), pile, hc);
    }
  });
  const spans = o.spans.map((s, k): [number, number] => [supports[k]!, supports[k]! + s]);
  const { DC } = roadLoads(m, panels, { z: 0, dx: o.dx, length: L, lanes: TWO_LANES, barrier: 5, spans });
  bridgeSettings(m, DC);
  return { panels, DC };
}
