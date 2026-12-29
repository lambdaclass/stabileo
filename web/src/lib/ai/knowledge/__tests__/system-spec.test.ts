import { describe, expect, it, beforeAll, beforeEach } from 'vitest';
import { ensureLocale, setLocale } from '../../../i18n';
import '../../../store/index';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store';
import { parseSystemSpec, resolvePoint } from '../system-spec';
import { applySystemSpec, placedSpec } from '../system-apply';
import { systemSpecSummary } from '../system-summary';
import { generatedData, generatedGroups } from '../../../store/generated-structures';

const GRID = { x: [{ name: 'A', at: 0 }, { name: 'B', at: 12 }, { name: 'C', at: 24 }], y: [{ name: '1', at: 0 }, { name: '2', at: 6 }, { name: '3', at: 12 }, { name: '4', at: 18 }] };
const LEVELS = [{ name: 'base', z: 0 }, { name: 'mezz', z: 3 }, { name: 'roof', z: 6 }];

const spec = (over: Record<string, unknown> = {}) => parseSystemSpec({
  id: 'plant', grid: GRID, levels: LEVELS,
  systems: [
    { id: 'S1', kind: 'shed', x: ['A', 'B'], y: ['1', '4'], params: { clear_height_m: 6, bay_m: 6 } },
    { id: 'T1', kind: 'truss', from: 'B/1@roof', to: 'C/1@roof', params: { kind: 'pratt', web: 'warren', depth_m: 1 } },
  ],
  modifications: [{ id: 'free-corner', op: 'support', at: 'C/1@roof', type: 'free' }],
  ...over,
});

beforeAll(async () => { await ensureLocale('en'); setLocale('en'); });

describe('a system spec', () => {
  it('names points by grid line and level, and refuses names it does not define', () => {
    const s = spec();
    expect(resolvePoint('B/3@mezz', s)).toEqual({ x: 12, y: 12, z: 3 });
    expect(resolvePoint('C/2', s)).toEqual({ x: 24, y: 6, z: 0 });
    expect(() => parseSystemSpec({ grid: GRID, levels: LEVELS, systems: [{ id: 'X', kind: 'truss', from: 'D/1', to: 'A/1' }] })).toThrow(/no x grid line D/);
    expect(() => parseSystemSpec({ grid: GRID, levels: LEVELS, systems: [{ id: 'X', kind: 'truss', from: 'A/1@attic', to: 'B/1' }] })).toThrow(/no level attic/);
    expect(() => parseSystemSpec({ grid: GRID, levels: LEVELS, systems: [{ id: 'X', kind: 'dome' }] })).toThrow(/kind must be/);
    expect(() => parseSystemSpec({ grid: GRID, levels: LEVELS, systems: [{ id: 'S', kind: 'shed', x: ['A', 'B'], y: ['1', '2'] }], modifications: [{ id: 'm', op: 'remove', target: { system: 'Z', all: true } }] })).toThrow(/no system Z/);
    expect(() => parseSystemSpec({ grid: GRID, levels: LEVELS })).toThrow(/at least one system or member/);
    expect(systemSpecSummary(spec())).toBe('Systems: S1 (shed), T1 (truss). Members on the grid: 0. Changes: 1.');
  });
});

describe('applying a system spec', () => {
  beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });

  it('places its systems beside what was drawn by hand, as one undo step, with their loads', () => {
    const a = modelStore.addNode(40, 0, 0), b = modelStore.addNode(40, 0, 3);
    const hand = modelStore.addElement(a, b, 'frame');
    const before = historyStore.lastStep;
    const r = applySystemSpec(spec());
    expect(r.placed).toEqual(['S1', 'T1']);
    expect(r.modifications).toEqual(['free-corner']);
    expect(modelStore.elements.has(hand)).toBe(true);
    expect(generatedGroups()).toHaveLength(2);
    const shed = [...modelStore.nodes.values()];
    expect(Math.min(...shed.map((n) => n.y))).toBeCloseTo(0, 6);
    expect(Math.max(...shed.filter((n) => n.x <= 12.001).map((n) => n.y))).toBeCloseTo(18, 6);
    expect(modelStore.loads.length).toBeGreaterThan(0);
    expect([...modelStore.supports.values()].some((s) => { const n = modelStore.nodes.get(s.nodeId)!; return Math.abs(n.x - 24) < 1e-6 && Math.abs((n.z ?? 0) - 6) < 1e-6; })).toBe(false);
    expect(historyStore.lastStep).not.toBe(before);
    historyStore.undo();
    expect([...modelStore.elements.keys()]).toEqual([hand]);
  });

  it('applied again with other parameters, rebuilds its systems in place and keeps the hand-drawn member and the changes', () => {
    const a = modelStore.addNode(40, 0, 0), b = modelStore.addNode(40, 0, 3);
    const hand = modelStore.addElement(a, b, 'frame');
    applySystemSpec(spec());
    const s1Group = generatedGroups().find((g) => g.name === 'S1')!.id;
    const loadsBefore = modelStore.loads.length;
    const next = spec({ systems: [
      { id: 'S1', kind: 'shed', x: ['A', 'B'], y: ['1', '4'], params: { clear_height_m: 7, bay_m: 6 } },
      { id: 'T1', kind: 'truss', from: 'B/1@roof', to: 'C/1@roof', params: { kind: 'pratt', web: 'warren', depth_m: 1.2 } },
    ] });
    const r = applySystemSpec(next);
    expect(r.regenerated).toEqual(['S1', 'T1']);
    expect(generatedGroups().find((g) => g.name === 'S1')!.id).toBe(s1Group);
    expect(Math.max(...[...modelStore.nodes.values()].filter((n) => n.x <= 12.001).map((n) => n.z ?? 0))).toBeGreaterThan(7);
    expect(modelStore.elements.has(hand)).toBe(true);
    expect(modelStore.loads.length).toBe(loadsBefore);
    expect(placedSpec('plant')!.systems[0]!.kind).toBe('shed');
    expect(r.modifications).toEqual(['free-corner']);
  });

  it('takes out a system it no longer has, only that one, and removes members by role near a point', () => {
    applySystemSpec(spec());
    const t1 = generatedGroups().find((g) => g.name === 'T1')!;
    const t1Members = generatedData(t1.id)!.elements.flatMap((e) => (e ? [e.id] : []));
    const r = applySystemSpec(spec({ systems: [{ id: 'S1', kind: 'shed', x: ['A', 'B'], y: ['1', '4'], params: { clear_height_m: 6, bay_m: 6 } }], modifications: [{ id: 'cut', op: 'remove', target: { system: 'S1', role: 'purlin', near: 'A/2@roof' } }] }));
    expect(r.removed).toEqual(['T1']);
    expect(t1Members.some((id) => modelStore.elements.has(id))).toBe(false);
    expect(generatedGroups().map((g) => g.name)).toEqual(['S1']);
    expect(r.modifications).toEqual(['cut']);
    const moved = applySystemSpec(spec({ systems: [{ id: 'S1', kind: 'shed', x: ['A', 'B'], y: ['1', '4'], params: { clear_height_m: 6, bay_m: 6, columns: { kind: 'solid' } } }], modifications: [{ id: 'slide', op: 'support', at: 'B/4', type: 'rollerX' }] }));
    expect(moved.modifications).toEqual(['slide']);
    const node = [...modelStore.nodes.values()].find((n) => Math.abs(n.x - 12) < 1e-6 && Math.abs(n.y - 18) < 1e-6 && Math.abs(n.z ?? 0) < 1e-6)!;
    const sup = [...modelStore.supports.values()].find((x) => x.nodeId === node.id)!;
    expect(sup.type).toBe('custom3d');
    expect(sup.dofRestraints).toMatchObject({ tx: false, ty: true, tz: true });
  });

  it('adds loose members on the grid where no generator fits', () => {
    const r = applySystemSpec(parseSystemSpec({ id: 'mezz', grid: GRID, levels: LEVELS, members: [{ id: 'm1', from: 'A/1@mezz', to: 'B/1@mezz', profile: 'IPE 300' }, { id: 'c1', from: 'A/1', to: 'A/1@mezz', profile: 'HEB 200' }] }));
    expect(r.members).toBe(2);
    expect(modelStore.elements.size).toBe(2);
    const used = new Set([...modelStore.elements.values()].map((e) => modelStore.sections.get(e.sectionId)!.name));
    expect([...used].sort()).toEqual(['HEB 200', 'IPE 300']);
    expect(() => applySystemSpec(parseSystemSpec({ id: 'x', grid: GRID, levels: LEVELS, members: [{ id: 'm', from: 'A/1', to: 'B/1', profile: 'IPE 9999' }] }))).toThrow(/no profile IPE 9999/);
  });
});
