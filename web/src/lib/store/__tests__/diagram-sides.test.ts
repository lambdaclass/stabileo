import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'stabileo-diagram-sides';
const kept = new Map<string, string>();
const load = async () => { vi.resetModules(); return import('../diagram-sides.svelte'); };

beforeEach(() => {
  kept.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('which side each diagram is drawn on', () => {
  it('inverts none until asked', async () => {
    const { diagramSides, sidedDiagrams } = await load();
    expect(diagramSides.towardLocal).toBe(false);
    for (const is3D of [false, true]) for (const d of sidedDiagrams(is3D)) expect(diagramSides.isInverted(d), d).toBe(false);
  });

  it('inverts one and leaves the others', async () => {
    const { diagramSides, sidedDiagrams } = await load();
    for (const d of sidedDiagrams(true)) {
      diagramSides.setInverted(d, true);
      expect(sidedDiagrams(true).filter((k) => diagramSides.isInverted(k))).toEqual([d]);
      expect(diagramSides.towardLocal).toBe(false);
      diagramSides.setInverted(d, false);
      expect(diagramSides.inverted).toEqual([]);
    }
  });

  it('reads the moment and the shear of a plane as My and Vz of the space', async () => {
    const { diagramSides } = await load();
    diagramSides.setInverted('moment', true);
    expect(diagramSides.isInverted('momentY')).toBe(true);
    expect(diagramSides.isInverted('momentZ')).toBe(false);
    diagramSides.setInverted('momentY', false);
    expect(diagramSides.isInverted('moment')).toBe(false);
    diagramSides.setInverted('shearZ', true);
    expect(diagramSides.isInverted('shear')).toBe(true);
    expect(diagramSides.isInverted('shearY')).toBe(false);
  });

  it('is there the next time the app opens, the general side with it', async () => {
    const first = await load();
    first.diagramSides.setInverted('moment', true);
    first.diagramSides.setInverted('axial', true);
    first.diagramSides.towardLocal = true;
    const next = await load();
    expect(next.diagramSides.inverted).toEqual(['axial', 'momentY']);
    expect(next.diagramSides.towardLocal).toBe(true);
    next.diagramSides.setInverted('axial', false);
    next.diagramSides.towardLocal = false;
    const last = await load();
    expect(last.diagramSides.inverted).toEqual(['momentY']);
    expect(last.diagramSides.towardLocal).toBe(false);
  });

  it.each(['', 'null', '[]', '{"inverted":7}', '{"inverted":["moment","deformed",null],"towardLocal":"yes"}', '{not json'])('starts from the usual sides when what was kept is %j', async (text) => {
    kept.set(KEY, text);
    const { diagramSides } = await load();
    expect(diagramSides.inverted).toEqual([]);
    expect(diagramSides.towardLocal).toBe(false);
  });

  it('works where the browser keeps nothing', async () => {
    const refuse = () => { throw new Error('denied'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    const { diagramSides } = await load();
    diagramSides.setInverted('shear', true);
    expect(diagramSides.isInverted('shear')).toBe(true);
    vi.stubGlobal('localStorage', undefined);
    expect((await load()).diagramSides.inverted).toEqual([]);
  });

  it('offers a side only for the diagrams drawn off their members', async () => {
    const { hasSide } = await load();
    for (const d of ['moment', 'shear', 'axial', 'momentY', 'momentZ', 'shearY', 'shearZ', 'torsion']) expect(hasSide(d), d).toBe(true);
    for (const d of ['none', 'deformed', 'colorMap', 'axialColor', 'influenceLine', 'despiece', 'toString', 'constructor']) expect(hasSide(d), d).toBe(false);
  });
});
