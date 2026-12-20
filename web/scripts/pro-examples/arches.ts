/**
 * The library's arch bridges: two parabolic ribs, the deck on, under or through them, and the
 * road loads of `bridges.ts` with HL-93 also on half the span, which bends an arch most.
 */
import { Model, concrete, type Vec } from './model';
import { STEEL36, ROAD_Y, TWO_LANES, deck, roadLoads, bridgeSettings, type Panel } from './bridges';

export interface ArchSections { rib: string; post: string; girder: string; floorBeam: string; stringer: string; strut: string; brace: string }

export interface ArchSpec {
  span: number; rise: number; n: number;
  /** Where the deck is: on columns over the ribs, hung under them on a tie, or crossing them. */
  deck: 'top' | 'through' | 'mid';
  zDeck: number;
  /** Half the distance between the ribs at the springings, and how far each leans in by the crown. */
  ribY: number; lean?: number;
  /** One rib in the deck's middle plane, its crown at `crown` of the span, hung to a box spine that is its tie. */
  oneSide?: boolean; crown?: number;
  network?: boolean;
  concrete?: boolean;
  springing: 'fixed' | 'pinned';
  secs: ArchSections;
}

/** A section by name: "V 40×100" a concrete rectangle in cm, "□ 1500×700×30" a welded steel box in mm (depth × width × plate), else a catalogue profile. */
export function sectionByName(m: Model, name: string): number {
  const rc = /^([VC]) (\d+)×(\d+)$/.exec(name);
  if (rc) return m.rect(name, Number(rc[2]) / 100, Number(rc[3]) / 100);
  const box = /^□ (\d+)×(\d+)×(\d+)$/.exec(name);
  if (!box) return m.profile(name);
  const [h, b, t] = [Number(box[1]) / 1000, Number(box[2]) / 1000, Number(box[3]) / 1000];
  const a = 2 * t * (b + h - 2 * t);
  const iy = (b * h ** 3 - (b - 2 * t) * (h - 2 * t) ** 3) / 12, iz = (h * b ** 3 - (h - 2 * t) * (b - 2 * t) ** 3) / 12;
  const j = (4 * ((b - t) * (h - t)) ** 2 * t) / (2 * (b - t + h - t));
  return m.declared(name, { a, iy, iz, j });
}

export function archBridge(m: Model, a: ArchSpec): { panels: Panel[]; DC: number } {
  const steel = m.material('Acero F-36', STEEL36);
  const hc = m.material(a.concrete ? 'Hormigón H-35' : 'Hormigón H-30', concrete(a.concrete ? 35 : 30));
  const sec = Object.fromEntries(Object.entries(a.secs).map(([k, v]) => [k, sectionByName(m, v)])) as Record<keyof ArchSections, number>;
  const matOf = (role: keyof ArchSections) => (/^[VC] /.test(a.secs[role]) ? hc : steel);
  const L = a.span, p = L / a.n, dx = p / 4, b = 4.6, c = (a.crown ?? 0.5) * L;
  const xs = Array.from({ length: a.n + 1 }, (_, i) => i * p);
  const shape = (x: number) => 1 - ((x - c) / (x < c ? c : L - c)) ** 2;
  const zRib = (x: number) => (a.deck === 'through' ? a.zDeck : 0) + a.rise * shape(x);
  const yRib = (x: number, side: number) => (a.oneSide ? 0 : side * (a.ribY - (a.lean ?? 0) * shape(x)));
  const sides = a.oneSide ? [1] : [-1, 1];
  const P = (x: number, y: number, z: number): Vec => ({ x, y, z });
  const girderY = a.oneSide ? 0 : a.deck === 'top' ? 3.0 : b;
  for (const side of a.oneSide ? [1] : [-1, 1]) m.line(P(0, side * girderY, a.zDeck), P(L, side * girderY, a.zDeck), sec.girder, matOf('girder'), Math.round(L / dx));
  const ends = a.deck === 'top' ? [] : [0, L];
  const panels = deck(m, { length: L, dx, ys: ROAD_Y, z: a.zDeck, slab: 0.2, floorBeams: xs.filter((x) => !ends.includes(x)), floorSpan: [-b, b], stringers: a.deck === 'top' ? [-1.2, 1.2] : [-3.0, -1.2, 1.2, 3.0] }, { concrete: hc, steel: matOf('floorBeam') }, { stringer: sec.stringer, floorBeam: sec.floorBeam });
  for (const x of ends) m.line(P(x, -b, a.zDeck), P(x, b, a.zDeck), sec.girder, matOf('girder'), 1);
  for (const side of sides) for (let i = 1; i <= a.n; i++) {
    const [x0, x1] = [xs[i - 1]!, xs[i]!];
    m.member(m.node(x0, yRib(x0, side), zRib(x0)), m.node(x1, yRib(x1, side), zRib(x1)), sec.rib, matOf('rib'));
  }
  const deckAt = (x: number, side: number) => m.node(x, side * girderY, a.zDeck);
  const ribAt = (x: number, side: number) => m.node(x, yRib(x, side), zRib(x));
  for (const side of sides) for (let i = 1; i < a.n; i++) {
    const x = xs[i]!;
    if (Math.abs(zRib(x) - a.zDeck) < 0.5) continue;
    if (a.network) {
      for (const j of [i - 2, i + 2]) if (j >= 1 && j < a.n) m.member(deckAt(x, side), ribAt(xs[j]!, side), sec.post, matOf('post'), {}, 'truss');
    } else m.member(ribAt(x, side), deckAt(x, side), sec.post, matOf('post'), {}, a.concrete ? 'frame' : 'truss');
  }
  if (!a.oneSide && !(a.lean && a.lean >= a.ribY)) {
    const braced = xs.filter((x) => (a.deck === 'top' ? true : zRib(x) - a.zDeck > 6));
    for (const x of braced) if (x > 0 && x < L) m.member(ribAt(x, -1), ribAt(x, 1), sec.strut, matOf('strut'));
    for (let k = 1; k < braced.length; k++) {
      const [x0, x1] = [braced[k - 1]!, braced[k]!];
      if (x0 <= 0 || x1 >= L || Math.abs(x1 - x0 - p) > 1e-6) continue;
      m.member(ribAt(x0, -1), ribAt(x1, 1), sec.brace, steel, {}, 'truss');
      m.member(ribAt(x0, 1), ribAt(x1, -1), sec.brace, steel, {}, 'truss');
    }
  }
  const bearingY = a.oneSide ? 3.0 : girderY;
  const bearingAt = (x: number, side: number) => m.node(x, side * bearingY, a.zDeck);
  if (a.deck === 'through') {
    for (const [x, k] of [[0, 0], [L, 1]] as const) for (const side of [-1, 1]) m.bearing(bearingAt(x, side), { tx: k === 0, ty: side < 0 });
  } else {
    for (const side of sides) for (const x of [0, L]) {
      const s = m.node(x, yRib(x, side), 0);
      if (a.springing === 'fixed') m.support(s, 'fixed3d'); else m.bearing(s, { tx: true, ty: true });
    }
    for (const x of [0, L]) for (const side of [-1, 1]) m.bearing(bearingAt(x, side), { tx: x === 0 && !a.concrete, ty: side < 0 });
  }
  const { DC } = roadLoads(m, panels, { z: a.zDeck, dx, length: L, lanes: TWO_LANES, barrier: 5, halfSpan: true });
  bridgeSettings(m, DC);
  return { panels, DC };
}
