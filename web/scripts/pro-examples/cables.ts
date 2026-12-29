/**
 * The library's cable-stayed bridges: a box spine on bearings at the abutments and pylons, cross
 * diaphragms out to the stays' anchors at its edges or in its middle, concrete pylons, and stays given
 * a lack of fit in the dead load case: those of the longer side carry the deck's weight at their
 * anchors, and each on the other side balances its pair's pull along the deck. As many stays on each
 * side, closer on the shorter one.
 */
import { Model } from './model';
import { sectionByName } from './arches';
import { spineBridge, type Box } from './spine';

export type Pylon = 'H' | 'A' | 'Y' | 'mast' | 'inclined';
export type Layout = 'fan' | 'semifan' | 'harp';

export interface StayedSpec {
  spans: number[];
  /** Arc lengths of the pylons, and on which sides of each stays reach out. */
  pylons: Array<{ s: number; sides: Array<-1 | 1> }>;
  pylon: Pylon;
  layout: Layout;
  /** Pylon height above the deck and its legs' depth below it to the footing. */
  height: number; below: number;
  /** Lean of an inclined pylon back from vertical, degrees, toward −x. */
  lean?: number;
  /** Stays every `spacing` m, from `first` m off the pylon. */
  spacing: number; first: number;
  /** Stays in two planes at the deck edges, or one in the middle. */
  planes: 2 | 1;
  box: Box;
  leg: string; crossBeam: string;
  /** Strands of 150 mm² in each stay, and the share of the deck's weight the stays are set to carry. */
  strands: number; share?: number;
  /** Auxiliary piers, arc lengths, that hold the side spans down. */
  aux?: number[];
  dx: number;
}

const ARM_Y = 5.5;

export function cableStayed(m: Model, o: StayedSpec) {
  const central = o.pylon === 'mast' || o.pylon === 'inclined';
  const ends = o.spans.reduce<number[]>((xs, sp) => [...xs, xs[xs.length - 1]! + sp], [0]);
  const cuts = [...new Set([...ends, ...(o.aux ?? [])])].sort((a, b) => a - b);
  const { DC, node, length, hc } = spineBridge(m, { spans: cuts.slice(1).map((x, k) => x - cuts[k]!), dx: o.dx, box: () => o.box, castInto: central ? o.pylons.map((p) => p.s) : [] });
  const strand = m.material('Cable de acero', { e: 195000, nu: 0.3, rho: 78.5, alpha: 1.2e-5 });
  const leg = sectionByName(m, o.leg), cross = sectionByName(m, o.crossBeam);
  const arm = m.declared('Diafragma', { a: 0.4, iy: 0.5, iz: 0.5, j: 0.5 });
  const area = (o.strands * 150) / 1e6;
  const stay = m.declared(`${o.strands} × 150 mm²`, { a: area, iy: 1e-8, iz: 1e-8, j: 2e-8 });
  const anchorsY = o.planes === 2 ? [-ARM_Y, ARM_Y] : [0];
  const anchored = new Set<number>();
  const deckAnchor = (s: number, y: number) => {
    const key = Math.round(s * 1000);
    if (!anchored.has(key) && o.planes === 2) {
      anchored.add(key);
      for (const side of [-1, 1]) m.member(node(s), m.node(s, side * ARM_Y, 0), arm, hc);
    }
    return o.planes === 2 ? m.node(s, y, 0) : node(s);
  };
  const legY = (z: number) => {
    const t = (z + o.below) / (o.height + o.below);
    if (o.pylon === 'A') return ARM_Y * (1 - t);
    if (o.pylon === 'Y') return z < o.height * 0.35 ? ARM_Y * (1 - (z + o.below) / (o.height * 0.35 + o.below)) : 0;
    if (o.pylon === 'mast' || o.pylon === 'inclined') return 0;
    return ARM_Y;
  };
  const lean = ((o.lean ?? 0) * Math.PI) / 180;
  const legX = (x: number, z: number) => x - Math.max(0, z) * Math.tan(lean);
  const weight = (o.box.top * 0.25 + o.box.bottom * 0.22 + 2 * o.box.tWeb * o.box.depth) * 25 + 10 + 8;
  for (const p of o.pylons) {
    const reach = (dir: number) => {
      const beyond = dir > 0 ? Math.min(...ends.filter((x) => x > p.s + 1)) : Math.max(...ends.filter((x) => x < p.s - 1));
      const isEnd = beyond <= 0 || beyond >= length;
      return Math.abs(beyond - p.s) * (isEnd ? 1 : 0.5) - (isEnd ? 2 : 1);
    };
    const count = Math.max(...p.sides.map((dir) => Math.floor((reach(dir) - o.first) / o.spacing + 1e-9) + 1));
    const main = p.sides.reduce((a, b) => (reach(b) > reach(a) ? b : a));
    const stays = p.sides.flatMap((dir) => {
      const sp = count > 1 ? (reach(dir) - o.first) / (count - 1) : 0;
      return Array.from({ length: count }, (_, k) => {
        const f = count > 1 ? k / (count - 1) : 1;
        const z = o.layout === 'fan' ? o.height : o.layout === 'semifan' ? o.height * (0.7 + 0.3 * f) : o.height * (0.25 + 0.75 * f);
        return { dir, k, sp, s: Math.round((p.s + dir * (o.first + k * sp)) / o.dx) * o.dx, z: Math.round(z * 100) / 100 };
      });
    });
    const geo = (t: (typeof stays)[number]) => { const dxy = Math.abs(t.s - p.s) + 1e-9; const len = Math.hypot(dxy, t.z); return { sin: t.z / len, cos: dxy / len }; };
    const force = (t: (typeof stays)[number]) => {
      const lead = stays.find((u) => u.dir === main && u.k === t.k)!;
      const T = ((o.share ?? 1) * weight * lead.sp) / anchorsY.length / geo(lead).sin;
      return t.dir === main ? T : (T * geo(lead).cos) / geo(t).cos;
    };
    const zs = [...new Set([-o.below, -2, ...Array.from({ length: 7 }, (_, k) => (k * o.height) / 6), ...stays.map((t) => t.z)].map((z) => Math.round(z * 100) / 100))].sort((a, b) => a - b);
    const sides = legY(-o.below) === 0 ? [0] : [-1, 1];
    for (const side of sides) {
      m.support(m.node(legX(p.s, -o.below), side * legY(-o.below), -o.below), 'fixed3d');
      for (let k = 1; k < zs.length; k++) {
        const [z0, z1] = [zs[k - 1]!, zs[k]!];
        if (side > 0 && legY(z0) === 0 && legY(z1) === 0) continue;
        m.member(m.node(legX(p.s, z0), side * legY(z0), z0), m.node(legX(p.s, z1), side * legY(z1), z1), leg, hc);
      }
    }
    if (sides.length === 2) for (const z of [-2, o.height]) if (legY(z) > 0.5) m.member(m.node(legX(p.s, z), -legY(z), z), m.node(legX(p.s, z), legY(z), z), cross, hc);
    for (const t of stays) for (const y of anchorsY) {
      const top = m.node(legX(p.s, t.z), legY(t.z) === 0 ? 0 : Math.sign(y) * legY(t.z), t.z);
      m.strain(m.member(top, deckAnchor(t.s, y), stay, strand, {}, 'truss'), DC, -force(t) / (195e6 * area));
    }
  }
  return { DC };
}

