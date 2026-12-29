import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan, type P2 } from '../draw-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { panelAround } from '../slab-panels';
import { DEFAULT_RIBS, seatSlabSystem } from '../slab-systems';
import { PLANK_TOPPING } from '../slab-ribs';
import { physicalPlates } from '../../../store/physical-plates';
import { physicalGroups } from '../../../store/physical';
import { declare } from '../declare';
import {
  alignBeamFace, assignType, beamShape, deleteElements, extendBeamTo, joinBeams, moveElements,
  releasedEnds, replaceBeam, setEndReleased, slabsAlong, splitBeamAt, fitEdgeBeams, type Picked,
} from '../edit-physical';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
const byName = (name: string): Picked => physicalGroups().find((g) => g.name === name)!;
const beam = (a: P2, b: P2) => placeBeamOnPlan({ a, b, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1, typology: 'dropped', axisZ: -0.25 }).groupId!;
const nameOf = (id: number) => modelStore.model.groups.get(id)!.name;

/** Two bays, 3 × 5 m each, closed by beams, with the middle beam between their two slabs. */
function twoBays() {
  for (const [x, y] of [[0, 0], [3, 0], [6, 0], [6, 5], [3, 5], [0, 5]] as const) {
    placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1 });
  }
  beam({ x: 0, y: 0 }, { x: 6, y: 0 });
  beam({ x: 0, y: 5 }, { x: 6, y: 5 });
  beam({ x: 0, y: 0 }, { x: 0, y: 5 });
  beam({ x: 6, y: 0 }, { x: 6, y: 5 });
  const mid = beam({ x: 3, y: 0 }, { x: 3, y: 5 });
  const slab = (p: P2) => placeSlabOnPlan({ corners: panelAround(p, 3)!, level: levels[1]!, thickness: 0.15, materialId: 1, typology: 'solid' }).groupId!;
  return { mid, left: slab({ x: 1.5, y: 2.5 }), right: slab({ x: 4.5, y: 2.5 }) };
}

beforeEach(() => { modelStore.clear(); historyStore.clear(); modelStore.setGrid({ axes: [], levels }); });

describe('editing a beam drawn on the plan', () => {
  it('extends its free end to a point, onto the beam there, keeping its name', () => {
    twoBays();
    const id = beam({ x: 0, y: 2.5 }, { x: 2, y: 2.5 });
    const name = nameOf(id);
    const next = extendBeamTo(byName(name), { x: 3, y: 2.7 })!;
    expect(nameOf(next)).toBe(name);
    const sh = beamShape(byName(name))!;
    expect(sh.b.x).toBeGreaterThan(2.85);
    expect(sh.b.y).toBeCloseTo(2.5, 6);
    historyStore.undo();
    expect(beamShape(byName(name))!.b.x).toBeCloseTo(2, 6);
  });

  it('trimmed to almost nothing, is refused and stays as it was', () => {
    twoBays();
    const name = nameOf(beam({ x: 0, y: 2.5 }, { x: 2, y: 2.5 }));
    const before = beamShape(byName(name))!;
    expect(replaceBeam(byName(name), { b: { x: 0.01, y: 2.5 } })).toBeNull();
    const after = beamShape(byName(name));
    expect(after, 'the beam is still there').not.toBeNull();
    expect(after!.b.x).toBeCloseTo(before.b.x, 9);
  });

  it('sets its nearer face on a line, its width kept', () => {
    twoBays();
    const name = nameOf(beam({ x: 0, y: 2.5 }, { x: 3, y: 2.5 }));
    alignBeamFace(byName(name), { x: 1, y: 2 });
    const sh = beamShape(byName(name))!;
    expect(sh.a.y).toBeCloseTo(2.1, 6);
    expect(sh.width).toBeCloseTo(0.2, 6);
  });

  it('releases an end, which stays released when the beam is placed again', () => {
    twoBays();
    const name = nameOf(beam({ x: 0, y: 2.5 }, { x: 2, y: 2.5 }));
    setEndReleased(byName(name), 0, true);
    expect(releasedEnds()).toHaveLength(1);
    extendBeamTo(byName(name), { x: 2.5, y: 2.5 });
    expect(beamShape(byName(name))!.released).toEqual([true, false]);
  });

  it('splits in two where clicked and joins back into one, each in one undo step', () => {
    const { mid } = twoBays();
    const name = nameOf(mid);
    const parts = splitBeamAt(byName(name), { x: 3.1, y: 2 })!;
    expect(parts).toHaveLength(2);
    expect(beamShape(byName(name))!.b.y).toBeCloseTo(2, 6);
    const second = modelStore.model.groups.get(parts[1])!.name;
    const joined = joinBeams([byName(name), byName(second)])!;
    expect(nameOf(joined)).toBe(name);
    const sh = beamShape(byName(name))!;
    expect([Math.min(sh.a.y, sh.b.y), Math.max(sh.a.y, sh.b.y)]).toEqual([0, 5]);
    expect(physicalGroups().some((g) => g.name === second)).toBe(false);
    historyStore.undo();
    expect(physicalGroups().some((g) => g.name === second)).toBe(true);
  });
});

describe('moving, deleting and assigning', () => {
  it('moves a column with its nodes, and the beams framing into it follow', () => {
    twoBays();
    const col = physicalGroups().find((g) => g.physical.kind === 'column')!;
    const e = modelStore.elements.get(col.members.elements![0]!)!;
    const top = e.nodeJ;
    const x0 = modelStore.nodes.get(top)!.x;
    moveElements([col], { x: 0.5, y: 0 });
    expect(modelStore.nodes.get(top)!.x).toBeCloseTo(x0 + 0.5, 6);
    expect([...modelStore.elements.values()].some((b) => b.id !== e.id && (b.nodeI === top || b.nodeJ === top))).toBe(true);
  });

  it('deletes the beam between two slabs, and slabs the panel it leaves as the slab kept', () => {
    const { mid, left, right } = twoBays();
    const keep = nameOf(left);
    expect(slabsAlong(byName(nameOf(mid))).sort()).toEqual([left, right].sort());
    deleteElements([byName(nameOf(mid))], left);
    const slabs = physicalGroups().filter((g) => g.physical.kind === 'slab');
    expect(slabs.map((g) => g.name)).toEqual([keep]);
    const xs = (slabs[0]!.members.nodes ?? []).map((n) => modelStore.nodes.get(n)!.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(6, 6);
  });

  it('gives a slab a waffle type with its ribs\' weight, and takes the weight off when it goes back to solid', () => {
    const { left } = twoBays();
    const name = nameOf(left);
    const loads = () => [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad').length;
    const before = loads();
    assignType([byName(name)], null, { thickness: 0.15, typology: 'waffle', ribs: DEFAULT_RIBS, direction: 'x', materialId: 1 });
    expect(loads(), 'the ribs\' weight, and its relief over each of the four drop panels').toBe(before + 5);
    expect((byName(name).data as { ribs?: unknown }).ribs).toBeDefined();
    assignType([byName(name)], null, { thickness: 0.15, typology: 'solid', ribs: DEFAULT_RIBS, direction: 'x', materialId: 1 });
    expect(loads()).toBe(before);
    expect((byName(name).data as { ribs?: unknown }).ribs).toBeUndefined();
  });

  it('given a type with no width, keeps each beam\'s own width', () => {
    twoBays();
    const wide = placeBeamOnPlan({ a: { x: 0, y: 2 }, b: { x: 3, y: 2 }, width: 0.4, height: 0.5, level: levels[1]!, materialId: 1, typology: 'dropped', axisZ: -0.25 }).groupId!;
    const narrow = placeBeamOnPlan({ a: { x: 3, y: 2 }, b: { x: 6, y: 2 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1, typology: 'dropped', axisZ: -0.25 }).groupId!;
    const names = [nameOf(wide), nameOf(narrow)];
    assignType(names.map(byName), { typology: 'dropped', height: 0.6, axisZ: -0.3, rect: true }, null);
    expect(names.map((n) => beamShape(byName(n))!.width)).toEqual([0.4, 0.2]);
  });

  it('gives a beam the flat type: the slab\'s depth, its axis inside the slab', () => {
    twoBays();
    const name = nameOf(beam({ x: 0, y: 2.5 }, { x: 3, y: 2.5 }));
    assignType([byName(name)], { typology: 'flat', height: 0.15, axisZ: -0.075, rect: true, width: 0.6 }, null);
    const sh = beamShape(byName(name))!;
    expect(byName(name).physical.typology).toBe('flat');
    expect(sh.height).toBeCloseTo(0.15, 6);
    expect(sh.axisZ).toBeCloseTo(-0.075, 6);
  });

  it('fits the beam at a step: a dropped one flush with the higher slab, a flat one grown to cover it', () => {
    const { mid, right } = twoBays();
    const name = nameOf(mid);
    assignType([byName(nameOf(right))], null, { thickness: 0.15, typology: 'solid', ribs: DEFAULT_RIBS, direction: 'x', materialId: 1, rise: 0.3 });
    expect(beamShape(byName(name))!.axisZ, 'top at the higher slab').toBeCloseTo(0.3 - 0.25, 6);
    assignType([byName(name)], { typology: 'flat', height: 0.15, axisZ: -0.075, rect: true, width: 0.6 }, null);
    fitEdgeBeams(right);
    const sh = beamShape(byName(name))!;
    expect(sh.height, 'from the lower slab\'s underside to the higher one\'s top').toBeCloseTo(0.45, 6);
    expect(sh.axisZ).toBeCloseTo(0.075, 6);
  });

  it('fits each typology to the slab\'s real faces: under a waffle\'s ribs, an inverted beam on its underside, a flat one as deep as its ribs', () => {
    const { mid, left, right } = twoBays();
    const waffle = { thickness: 0.15, typology: 'waffle', ribs: DEFAULT_RIBS, direction: 'x' as const, materialId: 1 };
    assignType([byName(nameOf(left)), byName(nameOf(right))], null, waffle);
    const midName = nameOf(mid);
    expect(beamShape(byName(midName))!.axisZ, 'a dropped beam keeps its top on the slab\'s').toBeCloseTo(-0.25, 6);
    assignType([byName(midName)], { typology: 'flat', height: 0.15, axisZ: -0.075, rect: true, width: 0.8 }, null);
    let sh = beamShape(byName(midName))!;
    expect(sh.height, 'a flat beam as deep as the ribs').toBeCloseTo(DEFAULT_RIBS.h, 6);
    expect(sh.axisZ).toBeCloseTo(-DEFAULT_RIBS.h / 2, 6);
    assignType([byName(midName)], { typology: 'inverted', height: 0.6 }, null);
    sh = beamShape(byName(midName))!;
    expect(sh.axisZ - sh.height / 2, 'an inverted beam\'s bottom on the ribs\' underside').toBeCloseTo(-DEFAULT_RIBS.h, 6);
    assignType([byName(midName)], { typology: 'below', height: 0.4 }, null);
    sh = beamShape(byName(midName))!;
    expect(sh.axisZ + sh.height / 2, 'a beam below the slab with its top under the ribs').toBeCloseTo(-DEFAULT_RIBS.h, 6);
    const edge = nameOf(beam({ x: 0, y: 2.5 }, { x: 3, y: 2.5 }));
    expect(beamShape(byName(edge))!.axisZ).toBeCloseTo(-0.25, 6);
  });

  it('a hollow-core slab kept when the beam between two slabs goes keeps its real depth', () => {
    const { mid, left, right } = twoBays();
    for (const id of [left, right]) {
      const g = modelStore.model.groups.get(id)!;
      modelStore.setGroupData(id, { ...(g.data ?? {}), typology: 'hollowCore', precast: { depth: 0.2 } });
      seatSlabSystem(id, 'hollowCore', DEFAULT_RIBS, 'x');
    }
    const keep = nameOf(left);
    deleteElements([byName(nameOf(mid))], left);
    const s = physicalGroups().find((g) => g.name === keep)!;
    expect((s.data as { precast?: { depth: number } }).precast?.depth).toBeCloseTo(0.2, 9);
    expect(physicalPlates().find((p) => p.id === s.id)!.surface.thickness, 'its plate the planks\' diaphragm, the planks members under it').toBeCloseTo(PLANK_TOPPING, 9);
  });
});

describe('a beam of a model with no levels', () => {
  it('is deleted, with nothing to slab again around it', () => {
    modelStore.clear(); historyStore.clear();
    const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(5, 0, 3);
    const bar = modelStore.addElement(a, b, 'frame');
    const id = declare('V1', { elements: [bar] }, { kind: 'beam', provenance: 'declared' } as never);
    expect(modelStore.grid?.levels ?? []).toEqual([]);
    const beam = physicalGroups().find((g) => g.id === id)!;
    expect(beamShape(beam)).toBeNull();
    expect(deleteElements([beam])).toBe(1);
    expect(modelStore.elements.has(bar)).toBe(false);
  });
});
