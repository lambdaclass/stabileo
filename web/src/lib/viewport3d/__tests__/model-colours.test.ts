import { describe, it, expect, beforeEach, vi } from 'vitest';
vi.hoisted(() => {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
});
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { colourLabel, colourSignature, COLOUR_KEYS, ROLE_ON_DARK, SCHEMES, memberColourKey, memberElementColour, modelColours, roleColourKey, schemeKeys, shellColourKey, shellFaceColour, stanceOf, usedColourKeys } from '../model-colours.svelte';
import { theme } from '../../store/theme.svelte';

beforeEach(() => { modelStore.clear(); theme.pref = 'light'; modelColours.scheme = 'role'; modelColours.reset(); modelColours.scheme = 'distinct'; modelColours.reset(); modelColours.scheme = 'realistic'; modelColours.reset(); modelColours.scheme = 'distinct'; uiStore.analysisMode = 'pro'; uiStore.elementColorMode = 'uniform'; });

describe('the colours of a model by element', () => {
  it('tells every element apart in the distinct scheme, and keeps concrete one grey in the realistic one', () => {
    const told = schemeKeys('distinct');
    expect(new Set(told.map((k) => SCHEMES.distinct[k])).size).toBe(told.length);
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

describe('the colours by role', () => {
  const steel = () => modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235 } as never);
  const member = (a: [number, number, number], b: [number, number, number], extra: Record<string, unknown> = {}) => {
    const i = modelStore.addNode(...a), j = modelStore.addNode(...b);
    const id = modelStore.addElement(i, j, 'frame');
    const e = modelStore.elements.get(id)!;
    return { ...e, ...extra };
  };

  it('reads how a member stands: columns from 70°, beams up to 20°, braces between', () => {
    expect(stanceOf(3, 0)).toBe('vertical');
    expect(stanceOf(3, 1)).toBe('vertical');
    expect(stanceOf(1, 6)).toBe('horizontal');
    expect(stanceOf(3, 3)).toBe('inclined');
    expect(stanceOf(-3, 3), 'a brace drawn downwards is still a brace').toBe('inclined');
  });

  it('keys by what the element says first, then by how the member stands, and a cable apart', () => {
    expect(roleColourKey('brace', 'vertical')).toBe('brace');
    expect(roleColourKey('column', 'inclined')).toBe('column');
    expect(roleColourKey(undefined, 'vertical')).toBe('column');
    expect(roleColourKey(undefined, 'horizontal')).toBe('beam');
    expect(roleColourKey(undefined, 'inclined')).toBe('brace');
    expect(roleColourKey('beam', 'horizontal', true)).toBe('cable');
  });

  it('colours a steel frame by role, not all one steel colour as the other schemes do', () => {
    modelColours.scheme = 'role';
    steel();
    const col = member([0, 0, 0], [0, 0, 6]), beam = member([0, 0, 6], [6, 0, 6.5]), brace = member([0, 0, 0], [6, 0, 6]);
    const cable = member([0, 0, 6], [6, 0, 0], { behaviour: 'cable' }), tie = member([0, 0, 6], [6, 0, 0], { behaviour: 'tensionOnly' });
    expect(memberElementColour(col)).toBe(modelColours.hex('column'));
    expect(memberElementColour(beam), 'a rafter at 5° is a beam').toBe(modelColours.hex('beam'));
    expect(memberElementColour(brace)).toBe(modelColours.hex('brace'));
    expect(memberElementColour(cable)).toBe(modelColours.hex('cable'));
    expect(memberElementColour(tie), 'a tension-only cross is still a brace').toBe(modelColours.hex('brace'));
    expect(new Set([col, beam, brace, cable].map(memberElementColour)).size).toBe(4);
  });

  it('draws the role colours lighter on the dark editor, unless the person changed them', () => {
    modelColours.scheme = 'role';
    expect(modelColours.hex('beam')).toBe(parseInt(SCHEMES.role.beam.slice(1), 16));
    expect(modelColours.css('beam')).toBe(SCHEMES.role.beam);
    theme.pref = 'dark';
    expect(modelColours.hex('beam')).toBe(parseInt(ROLE_ON_DARK.beam!.slice(1), 16));
    expect(modelColours.css('beam'), 'the picker shows the colour drawn').toBe(ROLE_ON_DARK.beam);
    modelColours.set('beam', SCHEMES.role.beam);
    expect(modelColours.css('beam'), 'the light colour can be chosen on the dark editor').toBe(SCHEMES.role.beam);
    modelColours.set('beam', '#123456');
    expect(modelColours.hex('beam')).toBe(0x123456);
  });

  it('lists the keys each scheme colours by, and names the role keys without a material', () => {
    expect(schemeKeys('role')).toEqual(expect.arrayContaining(['column', 'beam', 'brace', 'cable']));
    expect(schemeKeys('role')).not.toContain('steel');
    expect(schemeKeys('distinct')).not.toContain('brace');
    expect(COLOUR_KEYS.every((k) => /^#[0-9a-f]{6}$/.test(SCHEMES.role[k]))).toBe(true);
    modelColours.scheme = 'role';
    expect(colourLabel('column')).not.toBe(colourLabel('beam'));
  });
});
