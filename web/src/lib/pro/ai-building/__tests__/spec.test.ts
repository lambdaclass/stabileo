import { describe, expect, it } from 'vitest';
import { buildingCounts, buildingSummary, parseBuildingSpec } from '../spec';
import { parsePlanBuildingSpec } from '../plan-spec';
import { toolDefinitions } from '../../../ai/capabilities/registry';
import { buildConversation, buildSystemPrompt, outcomeFromToolCall } from '../../../ai/capabilities/build-model';

const grid = (nx: number, ny: number) => {
  const cells: number[][] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) cells.push([i, j]);
  return cells;
};
const lines = (nx: number, ny: number) => [
  ...Array.from({ length: ny }, (_, j) => ({ from: [0, j], to: [nx - 1, j] })),
  ...Array.from({ length: nx }, (_, i) => ({ from: [i, 0], to: [i, ny - 1] })),
];

const base = () => ({
  axes_x: [0, 4, 8], axes_y: [0, 5],
  levels: [
    { name: 'PB', elevation: 0 },
    { name: 'P1', elevation: 3, columns: grid(3, 2), beams: lines(3, 2), slabs: [[0, 0], [1, 0]] },
  ] as Array<Record<string, unknown>>,
});

describe('create_building spec', () => {
  it('reads a spec with the RC defaults and counts it per storey', () => {
    const s = parseBuildingSpec(base());
    expect(s.column).toEqual({ b: 0.25, h: 0.25 });
    expect(s.beam).toEqual({ b: 0.2, h: 0.4 });
    expect(s.slabThickness).toBe(0.12);
    expect(s.deadLoad).toBe(0);
    expect(buildingCounts(s)).toEqual({ columns: 6, beams: 7, slabs: 2, walls: 0 });
  });

  it.each([
    ['an axis outside the grid', (p: ReturnType<typeof base>) => { (p.levels[1]!.columns as number[][]).push([3, 0]); }, /Column \[3, 0\], level P1: outside the grid \(3 X axes, 2 Y axes\)/],
    ['a beam off the axes', (p: ReturnType<typeof base>) => { (p.levels[1]!.beams as unknown[]).push({ from: [0, 0], to: [1, 1] }); }, /Beam from 1-A .* to 2-B .*, level P1: it must run along one axis/],
    ['a slab bay without a beam on an edge', (p: ReturnType<typeof base>) => { p.levels[1]!.beams = [{ from: [0, 0], to: [2, 0] }, { from: [0, 1], to: [2, 1] }, { from: [0, 0], to: [0, 1] }]; }, /The slab in bay 1-2 \/ A-B on level P1 has no beam on its edge along axis 2\./],
    ['something on the foundation', (p: ReturnType<typeof base>) => { p.levels[0]!.columns = [[0, 0]]; }, /The lowest level \(PB\) is the foundation/],
    ['axes too close', (p: ReturnType<typeof base>) => { p.axes_x = [0, 0.2, 8]; }, /The X axes must be 2 to 30 increasing positions/],
    ['levels out of order', (p: ReturnType<typeof base>) => { p.levels[1]!.elevation = -3; }, /The levels must be 2 to 30/],
    ['a beam level nothing reaches', (p: ReturnType<typeof base>) => { p.levels[1]!.columns = []; }, /Level P1 has beams or slabs but no column or wall reaching it/],
    ['a column too slender', (p: ReturnType<typeof base>) => { (p as Record<string, unknown>).column_section = { b: 0.05, h: 0.3 }; }, /column\.b = 0\.05 m is out of range \(0\.15 to 2 m\)/],
    ['a negative live load', (p: ReturnType<typeof base>) => { (p as Record<string, unknown>).live_load = -2; }, /live_load must be between 0 and 50 kN\/m²/],
    ['an unknown parameter', (p: ReturnType<typeof base>) => { (p as Record<string, unknown>).roof = true; }, /could not be read: unknown parameter "roof"/],
  ])('refuses %s', (_name, change, message) => {
    const p = base();
    change(p);
    expect(() => parseBuildingSpec(p)).toThrow(message);
  });

  it('refuses a column standing on nothing two levels up', () => {
    const p = base();
    p.levels.push({ name: 'P2', elevation: 6, columns: [[0, 0], [1, 0]], beams: [{ from: [0, 0], to: [1, 0] }] });
    p.levels[1]!.columns = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]];
    p.levels[1]!.beams = [{ from: [0, 0], to: [2, 0] }];
    p.levels[1]!.slabs = [];
    expect(() => parseBuildingSpec(p)).not.toThrow();
    p.levels[1]!.columns = [[0, 0], [1, 0]];
    p.levels[2]!.columns = [[0, 0], [2, 1]];
    expect(() => parseBuildingSpec(p)).toThrow(/The column at 3-B \(x = 8 m, y = 5 m\) on level P2 stands on nothing: there is no column, beam or wall there on level P1\./);
  });
});

describe('the seismic zone of a building', () => {
  it('is read from seismic_zone, a whole number from 0 to 4, on the grid and on the plan', () => {
    expect(parseBuildingSpec(base()).seismicZone).toBeUndefined();
    expect(parseBuildingSpec({ ...base(), seismic_zone: 3 }).seismicZone).toBe(3);
    for (const bad of [5, 2.5, -1, '3']) expect(() => parseBuildingSpec({ ...base(), seismic_zone: bad }), String(bad)).toThrow(/seismic_zone/);
    const plan = { levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }], columns: [{ at: [0, 0], b: 0.3, h: 0.3, from: 'F', to: 'L1' }] };
    expect(parsePlanBuildingSpec({ ...plan, seismic_zone: 4 }).seismicZone).toBe(4);
    expect(parsePlanBuildingSpec(plan).seismicZone).toBeUndefined();
    expect(() => parsePlanBuildingSpec({ ...plan, seismic_zone: 7 })).toThrow(/seismic_zone/);
  });
});

describe('a typical floor written once', () => {
  it('same_as repeats a level below; a list given there replaces that one', () => {
    const p = base();
    p.levels.push({ name: 'P2', elevation: 6, same_as: 'P1' }, { name: 'P3', elevation: 9, same_as: 'P1', slabs: [[0, 0]] });
    const s = parseBuildingSpec(p);
    expect(s.levels[2]).toMatchObject({ name: 'P2', z: 6, columns: s.levels[1]!.columns, beams: s.levels[1]!.beams, slabs: s.levels[1]!.slabs });
    expect(s.levels[3]!.slabs).toEqual([[0, 0]]);
    expect(s.levels[3]!.columns).toEqual(s.levels[1]!.columns);
  });

  it('same_as must name a level below', () => {
    const p = base();
    p.levels.push({ name: 'P2', elevation: 6, same_as: 'P5' });
    expect(() => parseBuildingSpec(p)).toThrow('levels[2].same_as must name a level below it');
  });
});

describe('create_building in the AI tools', () => {
  it('is offered in PRO only', () => {
    const names = (pro: boolean, mode = '3d') => toolDefinitions(mode, false, pro).map((d) => d.name);
    expect(names(true)).toContain('create_building');
    expect(names(false)).not.toContain('create_building');
    expect(names(true, '2d')).not.toContain('create_building');
    const def = toolDefinitions('3d', true, true).find((d) => d.name === 'create_building')!;
    expect((def.input_schema as { required: string[] }).required).toEqual(['axes_x', 'axes_y', 'levels', 'interpretation']);
  });

  it('the summary leaves out what is not built and counts storeys', () => {
    const p = base();
    p.levels.push({ name: 'P2', elevation: 6, columns: grid(3, 2), walls: [{ from: [0, 0], to: [2, 0] }] });
    p.levels[1]!.slabs = [];
    expect(buildingSummary(parseBuildingSpec({ ...p, dead_load: 2 }))).toBe('Concrete building on a grid of 3 × 2 axes, 2 storeys: 6 columns, 7 beams, 2 walls. Columns 25×25 cm, beams 20×40 cm, walls 15 cm.');
    p.levels = [p.levels[0]!, { name: 'P1', elevation: 3, columns: [[0, 0], [2, 1]], walls: [{ from: [0, 0], to: [1, 0] }] }];
    expect(buildingSummary(parseBuildingSpec(p))).toBe('Concrete building on a grid of 3 × 2 axes, 1 storey: 2 columns, 1 wall. Columns 25×25 cm, walls 15 cm.');
  });

  it('a call becomes a building outcome in PRO and is refused elsewhere', () => {
    const out = outcomeFromToolCall('create_building', { ...base(), dead_load: 2, live_load: 2, interpretation: 'Two bays.' }, undefined, true);
    expect(out?.kind).toBe('building');
    if (out?.kind !== 'building') return;
    expect(out.message).toBe('Two bays.');
    expect(out.changeSummary).toBe('Concrete building on a grid of 3 × 2 axes, 1 storey: 6 columns, 7 beams, 2 slabs. Columns 25×25 cm, beams 20×40 cm, slabs 12 cm; D = 2 and L = 2 kN/m² on the slabs.');
    expect(() => outcomeFromToolCall('create_building', { ...base(), interpretation: '' }, undefined, false)).toThrow(/built in PRO/);
  });

  it('the PRO prompt teaches reading plans, and Basic does not carry it', () => {
    const pro = buildSystemPrompt('es', '3d', undefined, undefined, undefined, true);
    expect(pro).toContain('## Buildings from floor plans (PRO)');
    expect(pro).toMatch(/Columns go on the grid crossings that fall inside walls/);
    expect(pro).toMatch(/about 6 m between columns is a good reference, not a hard limit/);
    expect(pro).toMatch(/ask in plain text for one dimension/);
    expect(pro).toMatch(/overall dimensions from the user's message/);
    expect(buildSystemPrompt('es', '3d')).not.toContain('floor plans');
  });
});

describe('images in the conversation', () => {
  const img = (n: number) => ({ mediaType: 'image/png' as const, data: `AAA${n}`, name: `p${n}.png`, width: 10, height: 10 });

  it('go with the turn they were attached to, stripped to what the provider needs', () => {
    const turns = buildConversation('and now the roof', [
      { role: 'user', content: 'build this house', images: [img(1)] },
      { role: 'assistant', content: 'Built.' },
    ], undefined, [img(2)]);
    expect(turns).toEqual([
      { role: 'user', content: 'build this house', images: [{ mediaType: 'image/png', data: 'AAA1' }] },
      { role: 'assistant', content: 'Built.' },
      { role: 'user', content: 'and now the roof', images: [{ mediaType: 'image/png', data: 'AAA2' }] },
    ]);
  });

  it('only the newest eight are sent again, and an older turn says it lost its images', () => {
    const history = [1, 2, 3].map((k) => ({ role: 'user' as const, content: `turn ${k}`, images: [img(k * 10), img(k * 10 + 1), img(k * 10 + 2)] }));
    const turns = buildConversation('last', history, undefined, [img(99)]);
    expect(turns.flatMap((t) => t.images ?? []).map((i) => i.data)).toEqual(['AAA10', 'AAA20', 'AAA21', 'AAA22', 'AAA30', 'AAA31', 'AAA32', 'AAA99']);
    expect(turns[0]!.content).toBe('turn 1\n[2 image(s) attached to this message earlier are not sent again]');
  });
});
