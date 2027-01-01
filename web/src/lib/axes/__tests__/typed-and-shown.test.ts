/** What is typed in the project's axes and shown back, in each of the 48: the value typed, on the axis named, at the place meant. */
import { afterEach, describe, expect, it } from 'vitest';
import { axesStore } from '../axes.svelte';
import { allChoices, loadNameIn, makeFrame, namesDirection, toUser, type AxesChoice, type AxisName } from '../frame';
import { boxBound, withBoxBound, type BoxBounds } from '../box-bounds';
import { axisName, modelAxisOf, modelCoords, shownCoords, signedModelName, twoD, userVec } from '../display';
import { heightText, heightValue, planAxis, planMoment, planOrder, planPattern, planPlace, planPoint, planRange, planShown, planSide, planTyped, planValue } from '../plan-names';
import { storeyLabel } from '../../model/storeys';
import { modelStore } from '../../store/model.svelte';
import { caseNameShown, combinationNameShown } from '../case-names';
import { t, tp } from '../../i18n';
import { teAt } from '../../i18n/engine-text';
import { snapshotAssumptions } from '../../ai/assumptions';

const EACH = allChoices();
const NAMES: AxisName[] = ['X', 'Y', 'Z'];
const inEach = (check: (c: AxesChoice, f: ReturnType<typeof makeFrame>) => void) => { for (const c of EACH) { axesStore.choice = c; check(c, makeFrame(c)); } };
/** Along each named axis, the direction of the model it stands for, from what the choice says. */
function direction(c: AxesChoice, name: AxisName): [number, number, number] | null {
  if (c.up[1] === name) return [0, 0, c.up[0] === '-' ? -1 : 1];
  if (c.right[1] === name) return [c.right[0] === '-' ? -1 : 1, 0, 0];
  return null;
}
afterEach(() => { axesStore.reset(); modelStore.clear(); });

describe('a point', () => {
  it('shows each coordinate along the axis it is named after', () => inEach((c) => {
    const p: [number, number, number] = [2, 3, 5], shown = userVec(...p);
    NAMES.forEach((n, i) => { const d = direction(c, n); if (d) expect(shown[i], `${n} ${JSON.stringify(c)}`).toBe(d[0] * p[0] + d[1] * p[1] + d[2] * p[2]); });
    expect(shown.map(Math.abs).sort()).toEqual([2, 3, 5]);
  }));

  it('typed back is the same point, in space and in the plane', () => inEach(() => {
    for (const [x, y, z] of [[1.25, -2.5, 3.75], [0, 0, 0], [-7, 4, -1]] as const) {
      const back = modelCoords(shownCoords({ x, y, z }, true), true);
      expect([back.x, back.y, back.z].map((v) => v + 0)).toEqual([x, y, z]);
      const flat = modelCoords(shownCoords({ x, y: z }, false), false);
      expect([flat.x + 0, flat.y + 0]).toEqual([x, z]);
    }
  }));

  it('one coordinate typed moves the model along that axis and no other', () => inEach(() => {
    const at = [2, 3, 5];
    NAMES.forEach((n, i) => {
      const { index, sign } = modelAxisOf(n), moved = [...at];
      moved[index] = sign * 11;
      const shown = userVec(moved[0]!, moved[1]!, moved[2]!), was = userVec(2, 3, 5);
      expect(shown[i]).toBe(11);
      NAMES.forEach((_, j) => { if (j !== i) expect(shown[j]).toBe(was[j]); });
      expect(axisName(index)).toBe(n);
    });
  }));
});

describe('a region', () => {
  const BOX: BoxBounds = { x0: 1, x1: 4, y0: -2, y1: null, z0: null, z1: 6 };
  it('from the smaller coordinate to the larger along every named axis, and typed back the same', () => inEach((c, f) => {
    const points = [[1, -2, 6], [4, -2, 6]].map(([x, y, z]) => toUser(f, [x!, y!, z!]));
    const { index } = modelAxisOf('X');
    if (index === 0) {
      const xs = points.map((p) => p[0]).sort((a, b) => a - b);
      expect([boxBound(BOX, 'X', 0), boxBound(BOX, 'X', 1)], JSON.stringify(c)).toEqual(xs);
    }
    let copy: BoxBounds = { x0: null, x1: null, y0: null, y1: null, z0: null, z1: null };
    for (const a of NAMES) for (const side of [0, 1] as const) copy = withBoxBound(copy, a, side, boxBound(BOX, a, side));
    expect(copy).toEqual(BOX);
    for (const a of NAMES) { const lo = boxBound(BOX, a, 0), hi = boxBound(BOX, a, 1); if (lo !== null && hi !== null) expect(lo).toBeLessThan(hi); }
  }));
  it('open on a side, that side stays open', () => inEach(() => {
    expect(NAMES.flatMap((a) => [boxBound(BOX, a, 0), boxBound(BOX, a, 1)]).filter((v) => v === null)).toHaveLength(2);
  }));
});

describe('on a plan', () => {
  it('the two axes come in the order of their names, and a point typed is the point shown', () => inEach((c) => {
    const [a, b] = planOrder();
    expect(planAxis(a) < planAxis(b)).toBe(true);
    expect(new Set([planAxis('x'), planAxis('y'), axisName(2)]).size, JSON.stringify(c)).toBe(3);
    const p = { x: 2.5, y: -4 };
    expect(planTyped(...planShown(p))).toEqual(p);
    expect(planPattern()).toBe(`${planAxis(a).toLowerCase()},${planAxis(b).toLowerCase()}`);
    expect(planPoint('(2.50; -4.00)').match(/-?\d+\.\d+/g)!.map(Number)).toEqual(planShown(p));
  }));
  it('a stretch keeps its length and starts at its smaller end', () => inEach(() => {
    for (const d of ['x', 'y'] as const) {
      const [lo, hi] = planRange(d, 1, 4).split('–').map(Number);
      expect(hi! - lo!).toBeCloseTo(3, 9);
      expect([Math.abs(lo!), Math.abs(hi!)].sort()).toEqual([1, 4]);
    }
  }));
  it('the side a face looks to is the way its coordinate grows', () => inEach(() => {
    for (const [side, d, s] of [['minX', 'x', -1], ['maxX', 'x', 1], ['minY', 'y', -1], ['maxY', 'y', 1]] as const) {
      const said = planSide(side);
      expect(said.at(-1)).toBe(planAxis(d));
      expect(said.startsWith('+') ? 1 : -1).toBe(Math.sign(planValue(d, s)));
    }
  }));
  it('a moment about an axis turns the way the hand chosen says', () => inEach((_, f) => {
    for (const d of ['x', 'y'] as const) expect(planMoment(d, 7)).toBe(planValue(d, 7) * (f.det < 0 ? -1 : 1) + 0);
  }));
  it('a place in words changes its coordinates and nothing else', () => inEach(() => {
    const said = planPlace('A1');
    expect(said).toBe('A1');
  }));
});

describe('a height', () => {
  it('is the coordinate along the vertical, which falls where it points down', () => inEach((c) => {
    const s = c.up[0] === '-' ? -1 : 1;
    expect(heightValue(3)).toBe(3 * s);
    expect(heightText(3)).toBe(`${c.up[1]!.toLowerCase()} = ${(3 * s).toFixed(2)}`);
    const levels = [{ id: 'a', name: 'PB', z: 0 }, { id: 'b', name: 'N1', z: 3 }] as never;
    expect(storeyLabel(levels, (levels as never[])[0]!)).toBe(`PB (+0.00 → ${s < 0 ? '−' : '+'}3.00 m)`);
  }));
});

describe('the plane', () => {
  it('reads right and up along the axes that point there', () => inEach((c) => {
    expect([twoD.horizontal, twoD.vertical]).toEqual([c.right[1], c.up[1]]);
    expect(twoD.x(5)).toBe(c.right[0] === '-' ? -5 : 5);
    expect(twoD.z(5)).toBe(c.up[0] === '-' ? -5 : 5);
    expect(twoD.fromX(twoD.x(5))).toBe(5);
    expect(twoD.fromZ(twoD.z(-2))).toBe(-2);
  }));
});

describe('a place said by its coordinate', () => {
  const LANGUAGES = import.meta.glob('/src/lib/i18n/locales/*.ts', { eager: true, import: 'default' }) as Record<string, Record<string, string>>;
  const dicts = Object.entries(LANGUAGES).filter(([p, d]) => !p.endsWith('all.ts') && d?.['autoLoad.craneAtFrame']);
  const fill = (text: string, v: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
  const said = (text: string) => [...text.matchAll(/(?<![\p{L}])([xyz]) = ([^=]*?) [mм]/gu)].map((m) => [m[1], ...[...m[2]!.matchAll(/([−-]?)(\d+(?:\.\d+)?)/g)].map((n) => (n[1] ? -1 : 1) * Number(n[2]))]);

  it('the crane of a shed is over the same frames, in every language and every axes', () => {
    expect(dicts.length).toBeGreaterThanOrEqual(16);
    for (const [file, d] of dicts) {
      const at = fill(d['autoLoad.craneAtFrame']!, { y: 6, wheels: '4, 8.5', config: '1: x+ +X −Y · 2: x− 0 0' });
      const runway = fill(d['autoLoad.craneForRunway']!, { y0: 0, y1: 6, wheels: '1.5, 4.5', config: '1: x− −X 0' });
      expect(said(at), file).toEqual([['y', 6], ['y', 4, 8.5]]);
      inEach((c, f) => {
        const y = axisName(1).toLowerCase(), v = (n: number) => planValue('y', n) + 0;
        expect(said(loadNameIn(f, at)), `${file} ${JSON.stringify(c)}`).toEqual([[y, v(6)], [y, v(4), v(8.5)]]);
        expect(said(loadNameIn(f, runway)), `${file} ${JSON.stringify(c)}`).toEqual([[y, v(0), v(6)], [y, v(1.5), v(4.5)]]);
        const x = signedModelName(0, 1), back = signedModelName(0, -1), low = (n: string) => `${n.at(-1)!.toLowerCase()}${n.startsWith('+') ? '+' : '−'}`;
        expect(loadNameIn(f, at)).toContain(`1: ${low(x)} ${x} ${signedModelName(1, -1)} · 2: ${low(back)} 0 0`);
      });
    }
  });
  it('a crane with no horizontal force is named by its place too', () => {
    expect(namesDirection('Crane with a wheel over the frame at y = 6 m')).toBe(true);
    expect(namesDirection('Storage at 6 m')).toBe(false);
  });
  it('what the assistant assumes says the same place, once its values are in', () => inEach(() => {
    const station = tp('ai.crane.seismicMass', { weight: 120, station: 12 }), all = tp('ai.crane.coverage', { cranes: '1', states: 4, stations: '0, 12, 24', column: 3, runway: 1, total: 4 });
    const y = axisName(1).toLowerCase(), v = (n: number) => planValue('y', n) + 0;
    expect(said(station)).toEqual([[y, v(12)]]);
    expect(said(all)[0]).toEqual([y, v(0), v(12), v(24)]);
    const es = teAt({ key: 'ai.crane.seismicMass', params: { weight: 120, station: 12.5 } }, 'es');
    expect(es).toContain(`${y} = ${v(12.5) < 0 ? '−' : ''}12,5 m`);
    expect(teAt({ key: 'drawing.cap.horizontalSection', params: { z: '2.50' } }, 'en')).toBe(`Horizontal section ${axisName(2).toLowerCase()} = ${heightValue(1) < 0 ? '−' : ''}2.50`);
    expect(t('course.statics.vw.err.coincident')).toContain(`(${twoD.horizontal}, ${twoD.vertical} or`);
    expect(t('cad.assume.baseFixed')).toContain(`(${axisName(2).toLowerCase()} = 0)`);
  }));
});

describe('a name Stabileo gave', () => {
  const wind = { name: 'Viento +X', axisNamed: true }, typed = { name: 'Grúa eje X' };
  it('points along the axis of the load it carries, and the user\'s own stays', () => inEach(() => {
    expect(caseNameShown(wind)).toBe(`Viento ${signedModelName(0, 1)}`);
    expect(caseNameShown({ name: 'Viento −Y', axisNamed: true })).toBe(`Viento ${signedModelName(1, -1)}`);
    expect(caseNameShown(typed)).toBe('Grúa eje X');
  }));
  it('reaches the combinations made of it', () => inEach((_, f) => {
    modelStore.clear();
    const id = modelStore.addLoadCase('Viento +X', 'W');
    modelStore.markLoadCaseAxisNamed(id);
    const combo = { name: '1.2 Viento +X', origin: { family: 'x' }, factors: [{ caseId: id, factor: 1.2 }] };
    const said = combinationNameShown(combo as never);
    if (f.identity) expect(said).toBe(combo.name);
    else expect(said).toContain(signedModelName(0, 1));
  }));
  it('and the supports the assistant lists', () => inEach((_, f) => {
    const said = JSON.stringify(snapshotAssumptions({ supports: [[1, { type: 'rollerXY' }]] }, ''));
    const plane = [axisName(0), axisName(1)].sort().join('');
    expect(said).toMatch(new RegExp(`${plane}|${[...plane].reverse().join('')}`));
    if (!f.identity && plane !== 'XY') expect(said).not.toContain('XY');
  }));
});
