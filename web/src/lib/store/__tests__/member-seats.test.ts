import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { seatMembers, syncMemberSeats } from '../member-seats';
import { flushDefinedLoadsSync } from '../defined-loads';
import { deserializeProject, serializeProject } from '../file';
import { insertGenerated, regenerate, generatedData } from '../generated-structures';
import { DEFAULT_SHED_PARAMS, generateShed, type ShedParams } from '../../engine/generators/shed';
import { defaultProfileSpec, emitModel } from '../../engine/generators/emit';
import { DEFAULT_ROLE_PROFILES } from '../../engine/generators/default-profiles';
import { copyTransformed } from '../../model/edit/transformed-copy';
import { transformInPlace } from '../../model/edit/transform-in-place';
import { rotation, translation } from '../../model/edit/affine';

const UP = [0, 0, 1] as const, bars = (b: number, h: number) => ({ name: `${b}x${h}`, a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j: 1e-5, b, h });

/** Two beams along X, 6 m apart, and a purlin from the middle of one to the middle of the other. */
function floor() {
  const at = [[-3, 0], [0, 0], [3, 0], [-3, 6], [0, 6], [3, 6]].map(([x, y]) => modelStore.addNode(x!, y!, 5));
  const beam = modelStore.addSection(bars(0.15, 0.3)), purlin = modelStore.addSection(bars(0.08, 0.2));
  const link = (i: number, j: number, sectionId: number) => { const id = modelStore.addElement(at[i]!, at[j]!, 'frame'); modelStore.updateElement(id, { sectionId }); return id; };
  const beams = [link(0, 1, beam), link(1, 2, beam), link(3, 4, beam), link(4, 5, beam)];
  return { beams, beam, purlin, id: link(1, 4, purlin) };
}
const offset = (id: number) => modelStore.elements.get(id)!.offset;
const height = (id: number): number[] => [offset(id)?.i?.z ?? 0, offset(id)?.j?.z ?? 0];

beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; historyStore.clear(); });

describe('a member set to rest on what it crosses', () => {
  it('takes its offset from both sections in one undo step, and gives it back', () => {
    const { id } = floor();
    seatMembers([id], UP);
    expect(height(id)).toEqual([expect.closeTo(0.25, 9), expect.closeTo(0.25, 9)]);
    historyStore.undo();
    expect(modelStore.elements.get(id)!.seat).toBeUndefined();
    expect(offset(id)).toBeUndefined();
    historyStore.redo();
    expect(height(id)[0]).toBeCloseTo(0.25, 9);
    seatMembers([id], null);
    expect(modelStore.elements.get(id)!.seat).toBeUndefined();
    expect(offset(id)).toBeUndefined();
  });

  it('follows a section that changes, within the step that changed it', () => {
    const { id, beam, beams } = floor();
    seatMembers([id], UP);
    modelStore.updateSection(beam, bars(0.2, 0.5));
    flushDefinedLoadsSync();
    expect(height(id)).toEqual([expect.closeTo(0.35, 9), expect.closeTo(0.35, 9)]);
    historyStore.undo();
    flushDefinedLoadsSync();
    expect(height(id)[0]).toBeCloseTo(0.25, 9);
    const deep = modelStore.addSection(bars(0.2, 0.7));
    for (const b of beams.slice(2)) modelStore.updateElement(b, { sectionId: deep });
    flushDefinedLoadsSync();
    expect(height(id)).toEqual([expect.closeTo(0.25, 9), expect.closeTo(0.45, 9)]);
  });

  it('is up to date in what an analysis reads, without waiting for the pause', () => {
    const { id, beam } = floor();
    seatMembers([id], UP);
    modelStore.updateSection(beam, bars(0.2, 0.5));
    modelStore.buildSolverInput3D(false);
    expect(height(id)[0]).toBeCloseTo(0.35, 9);
  });

  it('says so when nothing carries it, and leaves it on its nodes', () => {
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0), id = modelStore.addElement(a, b, 'frame');
    seatMembers([id], UP);
    expect(modelStore.elements.get(id)!.seat).toEqual({ toward: [0, 0, 1] });
    expect(offset(id)).toBeUndefined();
  });

  it('gives way to an offset typed by hand', () => {
    const { id } = floor();
    seatMembers([id], UP);
    modelStore.setElementOffset(id, { frame: 'global', i: { x: 0, y: 0, z: 0.1 }, j: { x: 0, y: 0, z: 0.1 } });
    flushDefinedLoadsSync();
    expect(modelStore.elements.get(id)!.seat).toBeUndefined();
    expect(height(id)).toEqual([0.1, 0.1]);
  });

  it('goes with its model: copied, turned and saved', () => {
    const { id, beams } = floor(), all = { nodes: [], elements: [...beams, id] };
    seatMembers([id], UP);
    const copy = copyTransformed(all, [translation([0, 20, 0])]).maps[0]!.elements.get(id)!;
    expect(modelStore.elements.get(copy)!.seat).toEqual({ toward: [0, 0, 1] });
    expect(height(copy)[0]).toBeCloseTo(0.25, 9);
    transformInPlace(all, rotation([0, 0, 5], [0, 1, 0], 90));
    syncMemberSeats();
    const o = offset(id)!.i!;
    expect([o.x, o.y, o.z]).toEqual([expect.closeTo(0.25, 9), expect.closeTo(0, 9), expect.closeTo(0, 9)]);
    const text = serializeProject();
    modelStore.clear();
    deserializeProject(text);
    expect(modelStore.elements.get(id)!.seat!.toward[0]).toBeCloseTo(1, 9);
    expect(offset(id)!.i!.x).toBeCloseTo(0.25, 9);
  });
});

const PROFILES = Object.fromEntries(Object.entries(DEFAULT_ROLE_PROFILES).map(([role, name]) => [role, defaultProfileSpec(name)]));

describe('a shed whose purlins rest on its frames', () => {
  const shed = (purlinsSeated: boolean, bayM = 5) => {
    const p = { ...DEFAULT_SHED_PARAMS, frames: 3, bayM, purlinsSeated } as ShedParams, t = generateShed(p)!;
    return { g: emitModel(t, { name: 'Shed', profiles: PROFILES }), roles: t.members.map((m) => m.role), meta: { generator: 'shed', params: { ...p } as never, profiles: {}, gradeId: null, name: 'Shed' }, t };
  };
  const purlins = (group: number) => generatedData(group)!.elements.flatMap((e) => (e?.role === 'purlin' ? [modelStore.elements.get(e.id)!] : []));

  it('puts each at the height of both sections, keeps them when it is generated again, and takes them down when asked', () => {
    const on = shed(true), { groupId } = insertGenerated(on.g, translation([0, 0, 0]), on.meta, on.roles);
    syncMemberSeats();
    const laid = purlins(groupId);
    expect(laid.length).toBeGreaterThan(10);
    for (const e of laid) {
      const half = [e, [...modelStore.elements.values()].find((x) => x.sectionId !== e.sectionId && (x.nodeI === e.nodeI || x.nodeJ === e.nodeI) && !x.seat && x.type === 'frame')!].map((x) => modelStore.sections.get(x.sectionId)!.h! / 2);
      const o = e.offset!.i!;
      expect(Math.hypot(o.x, o.y, o.z)).toBeGreaterThan(0.9 * (half[0]! + half[1]!));
      expect(o.z).toBeGreaterThan(0);
    }
    const wider = shed(true, 6);
    regenerate(groupId, wider.g, wider.meta, wider.roles);
    expect(purlins(groupId).every((e) => e.seat)).toBe(true);
    const off = shed(false, 6);
    regenerate(groupId, off.g, off.meta, off.roles);
    expect(purlins(groupId).some((e) => e.seat || e.offset)).toBe(false);
  });

  it('leaves alone the ones the user seated on a shed generated without', () => {
    const off = shed(false), { groupId } = insertGenerated(off.g, translation([0, 0, 0]), off.meta, off.roles), one = purlins(groupId)[0]!.id;
    seatMembers([one], UP);
    const wider = shed(false, 6);
    regenerate(groupId, wider.g, wider.meta, wider.roles);
    expect(modelStore.elements.get(one)!.seat).toEqual({ toward: [0, 0, 1] });
  });
});
