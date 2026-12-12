import { describe, it, expect, beforeEach, vi } from 'vitest';
vi.hoisted(() => {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
});
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { colourSignature, COLOUR_KEYS, SCHEMES, memberColourKey, modelColours, shellColourKey, shellFaceColour, usedColourKeys } from '../model-colours.svelte';

beforeEach(() => { modelStore.clear(); modelColours.scheme = 'distinct'; modelColours.reset(); modelColours.scheme = 'realistic'; modelColours.reset(); modelColours.scheme = 'distinct'; uiStore.analysisMode = 'pro'; uiStore.elementColorMode = 'uniform'; });

describe('the colours of a model by element', () => {
  it('tells every element apart in the distinct scheme, and keeps concrete one grey in the realistic one', () => {
    expect(new Set(Object.values(SCHEMES.distinct)).size).toBe(COLOUR_KEYS.length);
    const concrete = COLOUR_KEYS.filter((k) => !['steel', 'timber', 'wall.masonry', 'slab.hollowCore', 'slab.onGrade', 'wall.basement', 'footing'].includes(k));
    expect(new Set(concrete.map((k) => SCHEMES.realistic[k])).size).toBe(1);
  });

  it('keys a member by its material first, then by what it is or how it stands', () => {
    expect(memberColourKey('column', 'steel', null, true)).toBe('steel');
    expect(memberColourKey('beam', 'dropped', 'timber', false)).toBe('timber');
    expect(memberColourKey('column', 'concrete', 'concrete', true)).toBe('column');
    expect(memberColourKey(undefined, undefined, 'concrete', true)).toBe('column');
    expect(memberColourKey(undefined, undefined, 'concrete', false)).toBe('beam');
  });

  it('keys a shell by its slab, wall or stair, and a loose one by how it lies', () => {
    expect(shellColourKey('slab', 'joist', true)).toBe('slab.joist');
    expect(shellColourKey('slab', 'pending', true)).toBe('slab.solid');
    expect(shellColourKey('wall', 'masonry', false)).toBe('wall.masonry');
    expect(shellColourKey('stair', undefined, true)).toBe('stair');
    expect(shellColourKey(undefined, undefined, false)).toBe('wall.concrete');
  });

  it('two concrete slabs of different types differ, whatever their material ids', () => {
    const n = [[0, 0], [4, 0], [4, 4], [0, 4]].map(([x, y]) => modelStore.addNode(x!, y!, 3));
    const w = [[0, 0, 0], [4, 0, 0], [4, 0, 3], [0, 0, 3]].map(([x, y, z]) => modelStore.addNode(x!, y!, z!));
    const q1 = modelStore.addQuad(n as never, 1, 0.15), q2 = modelStore.addQuad(n as never, 2, 0.15), wall = modelStore.addQuad(w as never, 2, 0.2);
    modelStore.addGroup('L1', 'physicalMember', { quads: [q1] }, { data: { kind: 'slab', typology: 'solid', provenance: 'declared' } });
    modelStore.addGroup('L2', 'physicalMember', { quads: [q2] }, { data: { kind: 'slab', typology: 'joist', provenance: 'declared' } });
    const c = (id: number, nodes: number[]) => shellFaceColour(`q${id}`, 2, nodes, 0);
    expect(c(q1, n)).toBe(modelColours.hex('slab.solid'));
    expect(c(q2, n)).toBe(modelColours.hex('slab.joist'));
    expect(c(wall, w), 'a loose vertical quad reads as a wall').toBe(modelColours.hex('wall.concrete'));
    expect(usedColourKeys()).toEqual(['slab.solid', 'slab.joist', 'wall.concrete']);
    uiStore.elementColorMode = 'byMaterial';
    expect(c(q1, n), 'by material, the material decides').toBe(c(q2, n));
    uiStore.analysisMode = '3d';
    expect(c(q1, n), 'Basic keeps its own').toBe(0);
  });

  it('a colour changed is kept per scheme, in this browser, until reset', () => {
    modelColours.set('slab.joist', '#ff0000');
    expect(modelColours.hex('slab.joist')).toBe(0xff0000);
    expect(modelColours.changed('slab.joist')).toBe(true);
    expect(JSON.parse(localStorage.getItem('stabileo-model-colours')!).custom.distinct['slab.joist']).toBe('#ff0000');
    modelColours.scheme = 'realistic';
    expect(modelColours.css('slab.joist')).toBe(SCHEMES.realistic['slab.joist']);
    modelColours.scheme = 'distinct';
    modelColours.reset();
    expect(modelColours.css('slab.joist')).toBe(SCHEMES.distinct['slab.joist']);
  });
});

describe('what the colours by element read from the groups', () => {
  const g = (id: number, data: unknown, elements: number[] = [1]) => ({ id, kind: 'physicalMember', data, members: { elements } });
  it('changes when an element\'s typology or members change, not when a group that is no element does', () => {
    const base = new Map([[1, g(1, { kind: 'beam', typology: 'dropped', provenance: 'declared' })]]);
    const sig = colourSignature(base);
    expect(colourSignature(new Map([[1, g(1, { kind: 'beam', typology: 'flat', provenance: 'declared' })]]))).not.toBe(sig);
    expect(colourSignature(new Map([[1, g(1, { kind: 'beam', typology: 'dropped', provenance: 'declared' }, [1, 2])]]))).not.toBe(sig);
    const withLoad = new Map<number, { id: number; kind: string; data: unknown; members: { elements?: number[] } }>(base);
    withLoad.set(2, { id: 2, kind: 'floorLoad', data: { q: 2 }, members: {} });
    expect(colourSignature(withLoad)).toBe(sig);
  });
});
