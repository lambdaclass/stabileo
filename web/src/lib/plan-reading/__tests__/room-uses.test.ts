import { describe, expect, it } from 'vitest';
import { cleanLabel, cluesOf, labelUse, resolveRoomUses } from '../room-uses';
import { loadRoomRules, ROOM_RULES } from '../room-rules';
import type { PlanItem, PlanSheet, Pt, RegionItem } from '../types';

const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const room = (id: string, outline: Pt[], extra: Partial<RegionItem> = {}): RegionItem => ({ id, kind: 'room', outline, use: 'unknown', certainty: 'uncertain', source: 'code', ...extra });
const door = (id: string, a: Pt, b: Pt): PlanItem => ({ id, kind: 'door', a, b, certainty: 'read', source: 'code' });
const sheet = (items: PlanItem[]): PlanSheet => ({ id: 's', name: 'P', role: 'plan', source: { kind: 'dxf', fileName: 'p.dxf', lines: [], lineLayers: [], layerNames: [] }, scale: { metresPerUnit: 1, by: 'dxf' }, items, flags: [] });
const useOf = (s: PlanSheet, id: string) => s.items.find((i): i is RegionItem => i.id === id)!;

describe('a room label in any of the app\'s languages', () => {
  it('names its use, whatever the case, accents or MTEXT codes around it', () => {
    expect(labelUse('DORMITORIO 2')).toBe('bedroom');
    expect(labelUse('Baño')).toBe('bathroom');
    expect(labelUse('BANO')).toBe('bathroom');
    expect(labelUse('WC')).toBe('bathroom');
    expect(labelUse('S.S.H.')).toBe('bathroom');
    expect(labelUse('{\\Fbold|c0;\\C2;Kitchen}')).toBe('kitchen');
    expect(cleanLabel('{\\fArial|b0|i0|c0|p34;offices}')).toBe('offices');
    expect(labelUse('卧室')).toBe('bedroom');
    expect(labelUse('卫生间')).toBe('bathroom');
    expect(labelUse('Salle de bain')).toBe('bathroom');
    expect(labelUse('Schlafzimmer')).toBe('bedroom');
    expect(labelUse('Master bedroom')).toBe('bedroom');
  });

  it('takes whole words only, and leaves notes and long texts alone', () => {
    expect(labelUse('Hallway')).toBe('circulation');
    expect(labelUse('Marshall')).toBeNull();
    expect(labelUse('H = 2.40 m')).toBeNull();
    expect(labelUse('Esta planta se refiere al nivel de acceso del edificio de viviendas')).toBeNull();
  });
});

describe('the rules file', () => {
  it('reads every rule with a status on every kind of sheet, and refuses one that does not keep to it', () => {
    expect(Object.keys(ROOM_RULES.rules).length).toBeGreaterThanOrEqual(7);
    for (const r of Object.values(ROOM_RULES.rules)) for (const k of ['dxf', 'pdf', 'image'] as const) expect(r.byKind[k].status).toBeTruthy();
    const base = { schema: 'stabileo.plan.rooms/1', resolution: {}, rules: [{ id: 'x', kind: 'area', gives: 'g', sources: ['s'], params: {}, byKind: { dxf: { status: 'checked' }, pdf: { status: 'checked' }, image: { status: 'notApplicable' } } }] };
    expect(() => loadRoomRules(base)).toThrow(/not applicable says why/);
    expect(() => loadRoomRules({ ...base, schema: 'x' })).toThrow(/schema/);
    expect(() => loadRoomRules({ ...base, rules: [{ ...base.rules[0], byKind: { ...base.rules[0]!.byKind, image: { status: 'checked' } }, ranges: { bathroom: { likely: [2, 30], possible: [1, 20] } } }] })).toThrow(/within possible/);
  });
});

describe('a room\'s use from every clue', () => {
  const living = room('living', box(0, 0, 4.2, 9));
  const bath = room('bath', box(4.2, 0, 6, 1.8));
  const doors = [door('d1', [0, 2], [0, 2.9]), door('d2', [4.2, 3], [4.2, 3.9]), door('d3', [1, 9], [1.9, 9]), door('d4', [2, 0], [2.9, 0])];

  it('drops an AI use the room\'s area rules out, and flags it: a 38 m² room is no bathroom', () => {
    const s = resolveRoomUses(sheet([living, bath, ...doors]), [], [{ use: 'bathroom', name: 'Baño', at: [2, 4] }, { use: 'bathroom', name: 'Baño', at: [5, 1] }]);
    expect(useOf(s, 'living').use).toBe('living');
    expect(useOf(s, 'living').name).toBeUndefined();
    expect(useOf(s, 'bath')).toMatchObject({ use: 'bathroom', name: 'Baño', useBy: ['room.ai.vision', 'room.area.range'] });
    expect(s.flags.map((f) => f.text)).toContain('planRead.flag.useVetoed|use:bathroom|37.8');
  });

  it('lets the drawing\'s label prevail over the AI, as a read use', () => {
    const s = resolveRoomUses(sheet([room('k', box(0, 0, 3, 2.5))]), [{ at: [1, 1], value: 'COCINA' }], [{ use: 'bedroom', at: [1.5, 1.5] }]);
    expect(useOf(s, 'k')).toMatchObject({ use: 'kitchen', name: 'COCINA', certainty: 'read' });
  });

  it('never touches a room the engineer set', () => {
    const mine = room('m', box(0, 0, 4, 4), { use: 'office', name: 'Estudio', source: 'user' });
    const s = resolveRoomUses(sheet([mine]), [{ at: [1, 1], value: 'Dormitorio' }], [{ use: 'kitchen', at: [2, 2] }]);
    expect(useOf(s, 'm')).toEqual(mine);
  });

  it('flags a room holding the labels of two rooms of their own, and not an open living and dining room', () => {
    const s = resolveRoomUses(sheet([room('two', box(0, 0, 6, 4)), room('open', box(6, 0, 14, 6))]), [{ at: [1, 1], value: 'Dormitorio' }, { at: [4, 2], value: 'Baño' }, { at: [7, 1], value: 'Estar' }, { at: [10, 2], value: 'Comedor' }]);
    expect(s.flags.find((f) => f.text.startsWith('planRead.flag.roomsMerged'))).toMatchObject({ text: 'planRead.flag.roomsMerged|1', itemIds: ['two'] });
  });

  it('gives an AI room with no point to the room its outline overlaps most', () => {
    const s = resolveRoomUses(sheet([room('a', box(0, 0, 3, 3)), room('b', box(3, 0, 6, 3))]), [], [{ use: 'kitchen', outline: box(3.2, 0.2, 5.9, 2.9) }]);
    expect(useOf(s, 'b').use).toBe('kitchen');
    expect(useOf(s, 'a').use).toBe('unknown');
  });

  it('weighs again what the rooms were told by when they are found anew', () => {
    const s = resolveRoomUses(sheet([room('k', box(0, 0, 3, 2.5))]), [{ at: [1, 1], value: 'COCINA' }]);
    const clues = cluesOf(s);
    expect(clues.texts).toEqual([{ at: [1.5, 1.25], value: 'COCINA' }]);
    const again = resolveRoomUses({ ...s, items: [room('k2', box(0, 0, 3, 2.5))] }, clues.texts, clues.ai);
    expect(useOf(again, 'k2')).toMatchObject({ use: 'kitchen', certainty: 'read' });
  });
});

describe('the drawing\'s labels against the AI and the area', () => {
  const at = (o: Pt[]): Pt => [(o[0]![0] + o[2]![0]) / 2, (o[0]![1] + o[2]![1]) / 2];
  const big = box(0, 0, 6, 5), small = box(6, 0, 8, 2);

  it('the AI saying the same use of a room many times counts once: it never outweighs a label', () => {
    // A 12 m² room labelled a bedroom; the AI says kitchen six times, an area a kitchen can have.
    const o = box(0, 0, 4, 3);
    const s = sheet([room('a', o), door('d1', [0, 1], [0, 2])]);
    const ai = Array.from({ length: 6 }, () => ({ use: 'kitchen' as const, at: at(o) }));
    const r = resolveRoomUses(s, [{ at: at(o), value: 'Dormitorio' }], ai);
    expect(useOf(r, 'a').use).toBe('bedroom');
    expect(useOf(r, 'a').name).toBe('Dormitorio');
  });

  it('a label the area rules out is kept, uncertain, and the conflict is shown for review', () => {
    const s = sheet([room('a', big)]);
    const r = resolveRoomUses(s, [{ at: at(big), value: 'Baño' }]);
    expect(useOf(r, 'a').use).toBe('bathroom');
    expect(useOf(r, 'a').certainty).toBe('uncertain');
    expect(r.flags.some((f) => f.text.startsWith('planRead.flag.labelConflict|use:bathroom|30') && f.itemIds.includes('a'))).toBe(true);
  });

  it('with no label, a large living the AI calls a bathroom is not made one: the area rules it out and says so', () => {
    const s = sheet([room('a', big), door('d1', [0, 2], [0, 3]), door('d2', [6, 1], [6, 2])]);
    const r = resolveRoomUses(s, [], [{ use: 'bathroom', at: at(big) }]);
    expect(useOf(r, 'a').use).not.toBe('bathroom');
    expect(r.flags.some((f) => f.text.startsWith('planRead.flag.useVetoed|use:bathroom'))).toBe(true);
  });

  it('read again from its own clues, as when the rooms are found anew, a sheet gives the same uses and certainties: no evidence piles up', () => {
    // The AI is split on a room: bedroom and office, once each. Read again, the use it kept must not count twice.
    const o = box(0, 0, 4, 3);
    const s = sheet([room('a', o)]);
    const split = [{ use: 'bedroom' as const, at: at(o) }, { use: 'offices' as const, at: at(o) }];
    let r = resolveRoomUses(s, [], split);
    const first = [useOf(r, 'a').use, useOf(r, 'a').certainty];
    expect(first[1]).toBe('uncertain');
    for (let k = 0; k < 3; k++) {
      const clues = cluesOf(r);
      r = resolveRoomUses({ ...r, items: r.items.map((i) => (i.kind === 'room' ? { ...i, use: 'unknown', certainty: 'uncertain' } : i)) as PlanItem[] }, clues.texts, [...clues.ai, ...split]);
      expect([useOf(r, 'a').use, useOf(r, 'a').certainty]).toEqual(first);
    }
  });

});
