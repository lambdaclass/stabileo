import { beforeAll, describe, expect, it } from 'vitest';
import { initSolver } from '../../../../engine/wasm-solver';
import { applyChanges } from '../apply';
import { memberRuns } from '../runs';

type Rows = Array<[number, Record<string, any>]>;
interface Snap { nodes: Rows; elements: Rows; sections: Rows; materials: Rows; supports: Rows; loads: Array<{ type: string; data: Record<string, any> }> }

beforeAll(async () => { await initSolver(); });

const base = (over: Partial<Snap> = {}): Snap => ({
  analysisMode: 'pro', name: 'x', nodes: [], elements: [], supports: [], loads: [],
  materials: [[1, { id: 1, name: 'A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]], sections: [], ...over,
}) as never;
const edit = (snap: Snap, ...changes: unknown[]) => applyChanges(snap as never, changes).snapshot as unknown as Snap;
/** A portal frame of 24 m by `half` pieces a slope, its members in no particular order or sense. */
const portal = (half = 4, height = 7, rise = 2.4): Snap => {
  const s = applyChanges(base() as never, [
    { do: 'add', what: 'member', data: [{ from: [0, 0, 0], to: [0, 0, height], section: 'HEB 300' }, { from: [24, 0, height], to: [24, 0, 0], section: 'HEB 300' }] },
    { do: 'add', what: 'support', where: { z: [0, 0] }, data: { type: 'fixed3d' } },
  ]).snapshot as unknown as Snap;
  const x = (k: number) => (12 * k) / half, pieces = Array.from({ length: 2 * half }, (_, k) => {
    const p = (q: number) => [x(q), 0, height + rise * (1 - Math.abs(1 - x(q) / 12))];
    return k % 3 === 1 ? { from: p(k + 1), to: p(k), section: 'IPE 450' } : { from: p(k), to: p(k + 1), section: 'IPE 450' };
  });
  return edit(s, { do: 'add', what: 'member', data: pieces.sort((a, b) => a.from[2]! - b.from[2]!) });
};
const at = (s: Snap, id: number) => { const [, n] = s.nodes.find(([k]) => k === id)!; return [n.x, n.y, n.z ?? 0] as [number, number, number]; };
const section = (s: Snap, id: number) => s.sections.find(([k]) => k === id)![1];
/** The depth each member has at each of its nodes. */
const depths = (s: Snap, only: (a: number[], b: number[]) => boolean = () => true) => {
  const out = new Map<string, Set<number>>();
  for (const [, e] of s.elements) {
    const a = at(s, e.nodeI), b = at(s, e.nodeJ);
    if (!only(a, b)) continue;
    for (const [p, id] of [[a, e.sectionId], [b, e.variableSection?.sectionJ ?? e.sectionId]] as const) {
      const key = p.map((v) => +v.toFixed(4)).join(','), d = section(s, id);
      (out.get(key) ?? out.set(key, new Set()).get(key)!).add(d.built?.params.h ?? d.built?.params.d ?? d.h);
    }
  }
  return out;
};
const sloped = (a: number[], b: number[]) => Math.abs(a[0]! - b[0]!) > 1e-6;

describe('the beams and columns that members make', () => {
  it('a portal frame is two columns and two rafters, each from its low end, however many pieces it has', () => {
    for (const half of [1, 3, 8]) {
      const s = portal(half), runs = memberRuns(s as never, s.elements.map(([id]) => id), true);
      expect(runs.map((r) => r.members.length).sort((a, b) => a - b)).toEqual([1, 1, half, half]);
      for (const r of runs) {
        expect(at(s, r.nodes[0]!)[2]).toBeLessThan(at(s, r.nodes.at(-1)!)[2]);
        expect(r.members.at(-1)!.to).toBeCloseTo(r.length, 9);
      }
    }
  });

  it('a beam over three supports is two beams, and a column goes on through its floors', () => {
    const s = edit(base(),
      { do: 'add', what: 'member', data: [0, 1, 2].map((k) => ({ from: [6 * k, 0, 0], to: [6 * k, 0, 6], section: 'HEB 200' })) },
      { do: 'add', what: 'member', data: { from: [0, 0, 6], to: [12, 0, 6], section: 'IPE 300' } },
      { do: 'add', what: 'member', data: { from: [6, 0, 3], to: [12, 0, 3], section: 'IPE 300' } });
    const lengths = memberRuns(s as never, s.elements.map(([id]) => id), true).map((r) => +r.length.toFixed(6)).sort((a, b) => a - b);
    expect(s.elements.length).toBeGreaterThan(6);
    expect(lengths).toEqual([6, 6, 6, 6, 6, 6]);
  });

  it('a cantilever starts where it is held, whichever way it points', () => {
    const s = edit(base(),
      { do: 'add', what: 'member', data: [{ from: [0, 0, 0], to: [0, 0, 5], section: 'HEB 300' }, { from: [-4, 0, 5], to: [0, 0, 5], section: 'IPE 300' }, { from: [0, 0, 5], to: [4, 0, 5], section: 'IPE 300' }] },
      { do: 'add', what: 'support', where: { z: [0, 0] }, data: { type: 'fixed3d' } });
    const arms = memberRuns(s as never, s.elements.filter(([, e]) => section(s, e.sectionId).name === 'IPE 300').map(([id]) => id), true);
    expect(arms).toHaveLength(2);
    for (const r of arms) expect(at(s, r.nodes[0]!)).toEqual([0, 0, 5]);
  });
});

describe('a section that changes along a member', () => {
  it('runs from the eave to the ridge over all the pieces of each rafter, with no jump at any node', () => {
    const s = edit(portal(4), { do: 'set', what: 'member', where: { section: 'IPE 450' }, data: { taper: { stations: [{ at: 0, h: 0.8 }, { at: 1, h: 0.4 }] } } });
    const d = depths(s, sloped);
    for (const [key, set] of d) {
      const x = Number(key.split(',')[0]), t = 1 - Math.abs(1 - x / 12);
      expect([...set], key).toEqual([Math.round((0.8 - 0.4 * t) * 1000) / 1000]);
    }
    expect(d.size).toBe(9);
    for (const [, e] of s.elements) if (section(s, e.sectionId).built) expect(section(s, e.sectionId).built.params).toMatchObject({ b: 0.19, tw: 0.0094, tf: 0.0146 });
  });

  it('is cut where a station falls inside a member, and takes the nodes already there when it falls by one', () => {
    const haunch = { stations: [{ at: 0, section: { shape: 'I-custom', h: 0.8, b: 0.2, tw: 0.008, tf: 0.012 } }, { at: 0.15, h: 0.4 }, { at: 1, h: 0.4 }] };
    const from = portal(1), s = edit(from, { do: 'set', what: 'member', where: { section: 'IPE 450' }, data: { section: { shape: 'I-custom', h: 0.4, b: 0.2, tw: 0.008, tf: 0.012 }, taper: haunch } });
    expect(s.elements).toHaveLength(from.elements.length + 2);
    const rafters = s.elements.filter(([, e]) => sloped(at(s, e.nodeI), at(s, e.nodeJ)));
    expect(rafters.filter(([, e]) => e.variableSection)).toHaveLength(2);
    expect(rafters.filter(([, e]) => !e.variableSection).every(([, e]) => section(s, e.sectionId).built.params.h === 0.4)).toBe(true);
    const near = edit(portal(4), { do: 'set', what: 'member', where: { section: 'IPE 450' }, data: { taper: { stations: [{ at: 0, h: 0.8 }, { at: 0.2501, h: 0.4 }, { at: 1, h: 0.4 }] } } });
    expect(near.elements).toHaveLength(portal(4).elements.length);
  });

  it('two sections given to several pieces in a row are the two ends of the beam they make', () => {
    const s = edit(portal(4), { do: 'set', what: 'member', where: { section: 'IPE 450' }, data: { section: 'IPE 600', section_j: 'IPE 300' } });
    for (const [key, set] of depths(s, sloped)) expect(set.size, key).toBe(1);
    expect([...depths(s, sloped).get('0,0,7')!]).toEqual([0.6]);
    expect([...depths(s, sloped).get('12,0,9.4')!]).toEqual([0.3]);
  });

  it('on one member, section is at its end I and section_j at its end J', () => {
    const p = portal(1), id = p.elements.find(([, e]) => at(p, e.nodeI)[2] === 7 && at(p, e.nodeJ)[2] === 0)![0];
    const s = edit(p, { do: 'set', what: 'member', where: { ids: [id] }, data: { section: 'HEB 500', section_j: 'HEB 200' } }), [, e] = s.elements.find(([k]) => k === id)!;
    expect([section(s, e.sectionId).built.params.h, section(s, e.variableSection.sectionJ).built.params.h]).toEqual([0.5, 0.2]);
  });

  it('a plain section afterwards makes the member of one section again', () => {
    const tapered = edit(portal(3), { do: 'set', what: 'member', where: { section: 'IPE 450' }, data: { taper: { stations: [{ at: 0, h: 0.8 }, { at: 1, h: 0.4 }] } } });
    const s = edit(tapered, { do: 'set', what: 'member', where: { z: [7, 10] }, data: { section: 'IPE 500' } });
    expect(s.elements.some(([, e]) => e.variableSection)).toBe(false);
  });

  it('in steps, each length has the shallower of its two ends, and one member may be cut into them', () => {
    const s = edit(portal(1), { do: 'set', what: 'member', where: { section: 'IPE 450' }, data: { taper: { stations: [{ at: 0, h: 0.8 }, { at: 1, h: 0.4 }], steps: 4 } } });
    const rafters = s.elements.filter(([, e]) => sloped(at(s, e.nodeI), at(s, e.nodeJ)));
    expect(rafters).toHaveLength(8);
    expect(rafters.some(([, e]) => e.variableSection)).toBe(false);
    expect(rafters.map(([, e]) => section(s, e.sectionId).built.params.h).sort()).toEqual([0.4, 0.4, 0.5, 0.5, 0.6, 0.6, 0.7, 0.7]);
  });

  it('three rolled profiles in a row stay rolled', () => {
    const s = edit(portal(1), { do: 'set', what: 'member', where: { section: 'IPE 450' }, data: { stepped: ['IPE 500', 'IPE 400', 'IPE 300'] } });
    const h = (x: number) => { const [, e] = s.elements.find(([, m]) => { const [a, b] = [at(s, m.nodeI), at(s, m.nodeJ)]; return sloped(a, b) && Math.min(a[0], b[0]) < x && Math.max(a[0], b[0]) > x; })!; return section(s, e.sectionId).name; };
    expect([1, 6, 11, 13, 18, 23].map(h)).toEqual(['IPE 500', 'IPE 400', 'IPE 300', 'IPE 300', 'IPE 400', 'IPE 500']);
  });

  it.each([
    ['a tube', 'CHS 219.1x8.2', { d: 0.3 }, { d: 0.15 }],
    ['concrete', { shape: 'concrete-rect', b: 0.3, h: 0.6 }, { h: 0.6 }, { h: 0.3 }],
    ['a channel', 'UPN 200', { h: 0.3 }, { h: 0.2 }],
  ])('%s varies too', (_what, own, a, b) => {
    const s0 = edit(base(), { do: 'add', what: 'member', data: { from: [0, 0, 0], to: [0, 0, 6], section: own, taper: { stations: [{ at: 0, ...a }, { at: 1, ...b }] } } });
    const [, e] = s0.elements[0]!;
    expect(section(s0, e.sectionId).built.params).toMatchObject(a);
    expect(section(s0, e.variableSection.sectionJ).built.params).toMatchObject(b);
  });

  it('keeps the way the section was turned', () => {
    const s0 = edit(base(), { do: 'add', what: 'member', data: { from: [0, 0, 0], to: [0, 0, 6], section: { profile: 'HEB 300', rotation_deg: 90 } } });
    const s = edit(s0, { do: 'set', what: 'member', where: {}, data: { taper: { stations: [{ at: 0, section: 'IPE 300' }, { at: 1, h: 0.6 }] } } }), [, e] = s.elements[0]!;
    expect([section(s, e.sectionId).rotation, section(s, e.variableSection.sectionJ).rotation]).toEqual([90, 90]);
  });

  it.each([
    ['one station', { stations: [{ at: 0, h: 0.5 }] }, /2 to 20/],
    ['out of order', { stations: [{ at: 0, h: 0.5 }, { at: 0.6, h: 0.4 }, { at: 0.3, h: 0.4 }, { at: 1, h: 0.4 }] }, /in order/],
    ['past the end', { stations: [{ at: 0, h: 0.5 }, { at: 24, h: 0.4 }] }, /from 0/],
    ['a dimension it has not', { stations: [{ at: 0, d: 0.5 }, { at: 1, h: 0.4 }] }, /has no d; a I-custom section takes h, b, tw, tf/],
    ['an angle', { stations: [{ at: 0, section: 'L 80x80x8' }, { at: 1, section: 'L 100x100x10' }] }, /cannot vary along a member/],
    ['an I into a tube', { stations: [{ at: 0, section: 'IPE 300' }, { at: 1, section: 'CHS 219.1x8.2' }] }, /cannot vary into/],
    ['millimetres', { stations: [{ at: 0, h: 800 }, { at: 1, h: 400 }] }, /in metres/],
  ])('says what is wrong with %s', (_what, taper, message) => {
    expect(() => edit(portal(2), { do: 'set', what: 'member', where: { section: 'IPE 450' }, data: { taper } })).toThrow(message);
  });
});

describe('a member of variable section cut by another', () => {
  it('goes on varying as it did: each piece ends in the section it had there', () => {
    const s0 = edit(portal(1), { do: 'set', what: 'member', where: { section: 'IPE 450' }, data: { taper: { stations: [{ at: 0, h: 0.8 }, { at: 1, h: 0.4 }] } } });
    const s = edit(s0, { do: 'add', what: 'member', data: { from: [6, 0, 8.2], to: [6, 5, 8.2], section: 'IPE 200' } });
    const d = depths(s, (a, b) => sloped(a, b));
    expect([...d.get('6,0,8.2')!].map((h) => +h.toFixed(9))).toEqual([0.6]);
    expect(s.elements).toHaveLength(s0.elements.length + 2);
  });
});

describe('a member that an edit cuts', () => {
  const columns = { do: 'add', what: 'member', data: [0, 6, 12].map((x) => ({ from: [x, 0, 0], to: [x, 0, 6], section: 'HEB 200' })) };
  const beam = { do: 'add', what: 'member', data: { from: [0, 0, 6], to: [12, 0, 6], section: 'IPE 300' } };

  it('is changed whole by the id it was given, in the same edit', () => {
    const s = edit(base(), columns, beam, { do: 'set', what: 'member', where: { ids: [4] }, data: { section: 'IPE 400' } });
    const pieces = s.elements.filter(([, e]) => at(s, e.nodeI)[2] === at(s, e.nodeJ)[2]);
    expect(pieces).toHaveLength(2);
    expect(pieces.map(([, e]) => section(s, e.sectionId).name)).toEqual(['IPE 400', 'IPE 400']);
    expect(edit(base(), columns, beam, { do: 'remove', what: 'member', where: { ids: [4] } }).elements).toHaveLength(3);
  });

  it('never takes a load on its first piece alone', () => {
    const even = { type: 'distributed3d', qZI: -10, qZJ: -10 };
    const asked = (load: object) => [{ do: 'add', what: 'load', data: { ...load, member: 4 } }, { do: 'add', what: 'load', where: { ids: [4] }, data: load }];
    for (const c of asked(even)) expect(edit(base(), columns, beam, c).loads.map((l) => l.data.elementId)).toEqual([4, 5]);
    for (const load of [{ ...even, qZJ: 0 }, { ...even, a: 1, b: 3 }, { type: 'pointOnElement3d', a: 3, pz: -10 }]) {
      for (const c of asked(load)) expect(() => edit(base(), columns, beam, c)).toThrow(/member 4, added in this edit, was cut .* into 4, 5/);
    }
  });

  it('leaves what only steel declares out of every piece once it is of another material', () => {
    const steel = edit(base(), columns, beam, { do: 'set', what: 'member', where: { ids: [1] }, data: { section: 'HEB 200' } });
    steel.elements.find(([id]) => id === 1)![1].steelLoadHeight = 'topFlange';
    const s = edit(steel, { do: 'set', what: 'member', where: { ids: [1] }, data: { section: { shape: 'rect', b: 0.3, h: 0.3 }, material: { name: 'H-30', e: 30000, nu: 0.2, rho: 25, fc: 30 }, taper: { stations: [{ at: 0, h: 0.6 }, { at: 0.5, h: 0.4 }, { at: 1, h: 0.3 }] } } });
    expect(s.elements).toHaveLength(steel.elements.length + 1);
    for (const [, e] of s.elements.filter(([, r]) => at(s, r.nodeI)[0] === 0 && at(s, r.nodeJ)[0] === 0)) expect(e).not.toHaveProperty('steelLoadHeight');
  });

  it('shares out its divisions between the pieces', () => {
    const s = edit(base(), columns, beam, { do: 'set', what: 'member', where: { ids: [1] }, data: { taper: { stations: [{ at: 0, h: 0.5 }, { at: 1, h: 0.3 }] } } });
    const own = s.elements.find(([id]) => id === 1)![1];
    for (const [segments, shares] of [[undefined, [3, 9]], [40, [10, 30]]] as const) {
      own.variableSection = { sectionJ: own.variableSection.sectionJ, ...(segments ? { segments } : {}) };
      const cut = edit(s, { do: 'add', what: 'node', data: { x: 0, y: 0, z: 1.5 } });
      expect(cut.elements.filter(([, e]) => e.variableSection).map(([, e]) => e.variableSection.segments)).toEqual(shares);
    }
  });
});
