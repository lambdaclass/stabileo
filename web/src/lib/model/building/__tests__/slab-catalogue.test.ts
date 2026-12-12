import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { compositeConcrete, deckOf, hollowCore, CONCRETE_UNIT_WEIGHT } from '../slab-catalogue';
import { placeSlabOnPlan } from '../slab-on-plan';
import { seatSlabSystem, DEFAULT_RIBS } from '../slab-systems';
import { ribSystem, ribWeight, PLANK_TOPPING } from '../slab-ribs';
import { physicalPlates } from '../../../store/physical-plates';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];

describe('the floors of the catalogue', () => {
  it('a 200 mm hollow-core plank weighs what the sheets give, its cores sized to it', () => {
    const hc = hollowCore(0.2);
    expect(hc.weight).toBeCloseTo(2.8, 9);
    const solid = CONCRETE_UNIT_WEIGHT * 0.2 * hc.width;
    const cores = hc.cores * Math.PI * hc.diameter ** 2 / 4 * CONCRETE_UNIT_WEIGHT;
    expect((solid - cores) / hc.width, 'the plank without its cores weighs its weight').toBeCloseTo(2.8, 6);
    expect(hc.diameter).toBeGreaterThan(0.1);
    expect(hc.diameter).toBeLessThan(0.17);
    expect(hollowCore(0.265).weight, 'between the sheets\' depths, interpolated').toBeCloseTo(3.4, 9);
  });

  it('a composite slab over a 60 mm deck is stiffer than its topping alone and less than the full depth solid', () => {
    const d = deckOf('60');
    const c = compositeConcrete(d, 0.12);
    expect(c.equivalent).toBeGreaterThan(0.12 - d.height);
    expect(c.equivalent).toBeLessThan(0.12);
    expect(c.area).toBeGreaterThan(0.12 - d.height);
    expect(c.area).toBeLessThan(0.12);
  });
});

describe('a precast slab seated in the model', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

  it('a hollow-core slab is a diaphragm over its planks, with the rest of its weight as a load, and seats again without compounding', () => {
    const r = placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[1]!, thickness: 0.2, materialId: 1, typology: 'hollowCore' });
    const rho = modelStore.materials.get(1)?.rho ?? 25;
    const s1 = seatSlabSystem(r.groupId!, 'hollowCore', DEFAULT_RIBS, 'x')!;
    const planks = ribSystem({ typology: 'hollowCore', precast: { depth: 0.2 } }, 0)!;
    expect(s1.thickness).toBeCloseTo(PLANK_TOPPING, 9);
    expect(s1.extraWeight, 'the planks\' real weight less what the diaphragm and the plank members weigh').toBeCloseTo(2.8 - rho * PLANK_TOPPING - ribWeight(planks, rho), 9);
    const loads = () => [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad').length;
    const n = loads();
    const s2 = seatSlabSystem(r.groupId!, 'hollowCore', DEFAULT_RIBS, 'y')!;
    expect(s2.thickness).toBeCloseTo(s1.thickness, 9);
    expect(loads()).toBe(n);
    seatSlabSystem(r.groupId!, 'solid', DEFAULT_RIBS, 'x');
    expect(loads()).toBe(n - 1);
    expect((physicalPlates().find((p) => p.id === r.groupId)!.group.data as { precast?: unknown }).precast).toBeUndefined();
  });

  it('a joist slab turned hollow-core loses its ribs\' weight and system, and the planks bring their own once', () => {
    const r = placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[1]!, thickness: 0.25, materialId: 1, typology: 'joist' });
    const loads = () => [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad').length;
    const bare = loads();
    seatSlabSystem(r.groupId!, 'joist', DEFAULT_RIBS, 'x');
    seatSlabSystem(r.groupId!, 'hollowCore', DEFAULT_RIBS, 'x');
    const data = physicalPlates().find((p) => p.id === r.groupId)!.group.data as { ribs?: unknown; precast?: { loadId?: number } };
    expect(data.ribs, 'the ribs are gone').toBeUndefined();
    expect(loads(), 'the ribs\' load is replaced by the planks\', not added to').toBe(bare + (data.precast?.loadId !== undefined ? 1 : 0));
  });

  it('a hollow-core slab turned composite keeps no plank data, and back again no deck', () => {
    const r = placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[1]!, thickness: 0.2, materialId: 1, typology: 'hollowCore' });
    seatSlabSystem(r.groupId!, 'hollowCore', DEFAULT_RIBS, 'x');
    seatSlabSystem(r.groupId!, 'composite', DEFAULT_RIBS, 'x');
    let data = physicalPlates().find((p) => p.id === r.groupId)!.group.data as { hollowCore?: unknown; deck?: unknown };
    expect(data.hollowCore).toBeUndefined();
    expect(data.deck).toBeDefined();
    seatSlabSystem(r.groupId!, 'hollowCore', DEFAULT_RIBS, 'x');
    data = physicalPlates().find((p) => p.id === r.groupId)!.group.data as { hollowCore?: unknown; deck?: unknown };
    expect(data.deck).toBeUndefined();
    expect(data.hollowCore).toBeDefined();
  });
});
