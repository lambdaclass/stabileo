import { describe, it, expect } from 'vitest';
import '../../../store/index';
import { typologySection } from '../typology-section';
import { DEFAULT_RIBS } from '../slab-systems';
import { deckOf } from '../slab-catalogue';

const rects = (s: ReturnType<typeof typologySection>) => s!.items.filter((i): i is Extract<typeof i, { kind: 'rect' }> => i.kind === 'rect');

describe('the section the typology card draws, to scale', () => {
  it('puts each beam where it will be modeled against a slab of the depth being drawn', () => {
    const at = (ty: string) => { const [slab, beam] = rects(typologySection('beam', ty, { b: 0.2, h: 0.5, t: 0.15 })); return { slab: slab!, beam: beam! }; };
    const d = at('dropped');
    expect(d.beam.y, 'a dropped beam\'s top on the slab\'s').toBeCloseTo(d.slab.y, 6);
    expect(d.beam.h / d.slab.h, 'drawn to scale').toBeCloseTo(0.5 / 0.15, 6);
    const i = at('inverted');
    expect(i.beam.y + i.beam.h, 'an inverted beam\'s bottom on the slab\'s underside').toBeCloseTo(i.slab.y + i.slab.h, 6);
    const b = at('below');
    expect(b.beam.y, 'a beam below the slab hangs from its underside').toBeCloseTo(b.slab.y + b.slab.h, 6);
    const f = at('flat');
    expect(f.beam.h, 'a flat beam as deep as the slab').toBeCloseTo(f.slab.h, 6);
    expect(typologySection('beam', 'dropped', { b: 0.2, h: 0.5, t: 0.15 })!.label).toBe('20 × 50 · t 15 cm');
  });

  it('draws a joist slab\'s topping, ribs and blocks, a hollow-core plank\'s cores and a composite slab\'s deck', () => {
    const j = typologySection('slab', 'joist', { t: 0.15, ribs: DEFAULT_RIBS })!;
    const [top, ...rest] = rects(j);
    const ribs = rest.filter((r) => r.cls === 'el');
    expect(ribs).toHaveLength(2);
    expect((ribs[0]!.h + top!.h) / top!.h, 'ribs down to h, the topping c').toBeCloseTo(DEFAULT_RIBS.h / DEFAULT_RIBS.c, 6);
    expect(rest.some((r) => r.cls === 'ctx'), 'blocks between the joists').toBe(true);
    expect(rects(typologySection('slab', 'waffle', { t: 0.15, ribs: DEFAULT_RIBS })).some((r) => r.cls === 'ctx'), 'a waffle has no blocks').toBe(false);
    expect(typologySection('slab', 'hollowCore', { t: 0.2 })!.items.filter((i) => i.kind === 'circle')).toHaveLength(6);
    const c = typologySection('slab', 'composite', { t: 0.12, deck: deckOf('60') })!;
    expect(c.items.map((i) => i.cls)).toEqual(['el', 'stl']);
    expect(typologySection('slab', 'pending', { t: 0.15 })).toBeNull();
  });
});
