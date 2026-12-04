import { describe, it, expect } from 'vitest';
import { axisAt, offsetPoint, profileAt, formatChainage, type Alignment } from '../alignment';
import { GIRDER_CATALOG, boxProps, iProps, rectProps, strandSlots } from '../girders';
import { defaultBridgeSpec, designLanes, girderOffsets, roadway, specIssues } from '../spec';

const IN = 0.0254;
const axis = (over: Partial<Alignment> = {}): Alignment => ({ x0: 0, y0: 0, bearing: 0, chainage: 0, plan: [{ kind: 'tangent', length: 100 }], profile: [{ s: 0, z: 0, curve: 0 }, { s: 100, z: 0, curve: 0 }], ...over });

describe('the axis', () => {
  it('runs along a tangent at its bearing and turns through a circular arc', () => {
    const p = axisAt(axis({ bearing: 90 }), 10);
    expect([p.x, p.y]).toEqual([expect.closeTo(0, 9), expect.closeTo(10, 9)]);
    const R = 50, a = axis({ plan: [{ kind: 'arc', length: (Math.PI * R) / 2, radius: R }] });
    const end = axisAt(a, (Math.PI * R) / 2);
    expect([end.x, end.y, end.heading]).toEqual([expect.closeTo(R, 6), expect.closeTo(R, 6), expect.closeTo(Math.PI / 2, 9)]);
    const right = axisAt(axis({ plan: [{ kind: 'arc', length: (Math.PI * R) / 2, radius: -R }] }), (Math.PI * R) / 2);
    expect([right.x, right.y]).toEqual([expect.closeTo(R, 6), expect.closeTo(-R, 6)]);
  });

  it('offsets to the left of travel and rounds the profile with a parabola centred on its point', () => {
    expect(offsetPoint(axis(), 5, 2, -1)).toEqual([5, 2, -1]);
    const a = axis({ profile: [{ s: 0, z: 0, curve: 0 }, { s: 50, z: 1, curve: 20 }, { s: 100, z: 0, curve: 0 }] });
    expect(profileAt(a, 30)).toBeCloseTo(0.6, 9);
    expect(profileAt(a, 50)).toBeCloseTo(1 + ((-0.04) / 40) * 100, 9);
    expect(profileAt(a, 40)).toBeCloseTo(0.8, 9);
    expect(formatChainage(1250.5)).toBe('1+250.50');
  });
});

describe('the girders', () => {
  it('match the PCI tables of the AASHTO I-beams: area, centroid and inertia', () => {
    const table: Record<string, [number, number, number]> = {
      'AASHTO II': [369, 15.83, 50_979], 'AASHTO III': [559.5, 20.27, 125_390], 'AASHTO IV': [789, 24.73, 260_741],
      'AASHTO V': [1013, 31.96, 521_180], 'AASHTO VI': [1085, 36.38, 733_320],
    };
    for (const [name, [a, yb, ix]] of Object.entries(table)) {
      const p = iProps(GIRDER_CATALOG[name]!);
      expect(p.a / IN ** 2, name).toBeCloseTo(a, 0);
      expect(p.yb / IN, name).toBeCloseTo(yb, 1);
      expect(Math.abs(p.ix / IN ** 4 / ix - 1), name).toBeLessThan(5e-4);
    }
  });

  it('measures a box with its cell and a rectangle exactly', () => {
    const r = rectProps(0.3, 0.6);
    expect([r.a, r.ix, r.iy, r.yb]).toEqual([expect.closeTo(0.18, 12), expect.closeTo(0.0054, 12), expect.closeTo(0.00135, 12), 0.3]);
    const b = boxProps({ h: 2, top: 10, bottom: 5, tTop: 0.25, tBottom: 0.22, tWeb: 0.45, tTip: 0.25 });
    expect(b.a).toBeGreaterThan(2.5);
    expect(b.a).toBeLessThan(10 * 0.25 + 5 * 0.22 + 2 * 2 * 0.45);
    expect(b.yb).toBeGreaterThan(1);
    expect(b.j).toBeGreaterThan(5);
  });

  it('offers strand rows every 50 mm in the bottom flange', () => {
    const rows = strandSlots(GIRDER_CATALOG['AASHTO IV']!);
    expect(rows[0]).toEqual({ y: 0.05, max: 12 });
    expect(rows.every((r) => r.max >= 1)).toBe(true);
  });
});

describe('the spec', () => {
  it('lays out the roadway, its design lanes and the girders', () => {
    const s = defaultBridgeSpec();
    expect(roadway(s.deck)).toEqual({ width: expect.closeTo(10.1, 9), left: expect.closeTo(5.05, 9), right: expect.closeTo(-5.05, 9) });
    expect([designLanes(10.1), designLanes(7), designLanes(5.5), designLanes(11)]).toEqual([2, 2, 1, 3]);
    expect(girderOffsets(s.deck)).toEqual([4.8, 2.4, 0, -2.4, -4.8].map((v) => expect.closeTo(v, 9)));
    expect(specIssues(s)).toEqual([]);
  });

  it('names what keeps a spec from making a bridge', () => {
    const s = defaultBridgeSpec();
    s.spans = [30, 1];
    s.deck.girderSpacing = 3;
    s.prestress.rows[0]!.count = 30;
    s.supports[0]!.kind = 'pier';
    const keys = specIssues(s).map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(['spanLength', 'girderFit', 'strandRowFull', 'endsAreAbutments']));
  });
});
