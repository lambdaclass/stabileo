/** The name of a generated load says the same vector and the same place in any axes, in every language. */
import { describe, expect, it } from 'vitest';
import { allChoices, loadNameIn, makeFrame, namesDirection, toUser, type AxesFrame } from '../frame';
import { caseNameIn } from '../case-names';
import { NAME_KEY } from './helpers/name-keys';

const files = import.meta.glob<{ default: Record<string, string> }>(['../../i18n/locales/*.ts', '../../i18n/locales/*/*.ts'], { eager: true });
const FRAMES = allChoices().map(makeFrame);
const LETTERS = 'XYZ';

/** Reads a name with no knowledge of how it is written back: each axis with the sign and the share beside it. */
function read(name: string): { vector: number[]; places: (number | null)[]; terms: number } {
  const vector = [0, 0, 0], places: (number | null)[] = [null, null, null];
  let terms = 0;
  for (let i = 0; i < name.length; i++) {
    const k = LETTERS.indexOf(name[i]!);
    if (k < 0 || /\p{Script=Latin}/u.test(`${name[i - 1] ?? ''}${name[i + 1] ?? ''}`.replace(/[XYZ]/g, ''))) continue;
    const place = /^ = ([−-]?)([\d.,]+)/.exec(name.slice(i + 1));
    if (place) { places[k] = (place[1] ? -1 : 1) * Number(place[2]!.replace(',', '.')); continue; }
    let j = i - 1, share = 1, digits = '';
    if (name[j] === ' ' && /[+−-]/.test(name[j - 1] ?? '')) j--;
    if (name[j] === ' ' && /\d/.test(name[j - 1] ?? '')) { j--; while (/[\d.,]/.test(name[j] ?? '')) digits = name[j--]! + digits; }
    if (/^\d+[.,]\d+$/.test(digits)) { share = Number(digits.replace(',', '.')); if (name[j] === ' ' && /[+−-]/.test(name[j - 1] ?? '')) j--; } else if (digits) j = i - 1;
    const after = /^ (?:(\d+) ?%|%(\d+))/.exec(name.slice(i + 1));
    if (after) share *= Number(after[1] ?? after[2]) / 100;
    vector[k]! += (/[−-]/.test(name[j] ?? '') ? -1 : 1) * share;
    terms++;
  }
  return { vector, places, terms };
}

const PARAMS: Record<string, string[]> = {
  dir: ['X', 'Y', '+X', '−X', '+Y', '−Y', '-X', '+x'.toUpperCase()], other: ['X', 'Y'], dirX: ['+X', '−X'], dirY: ['+Y', '−Y'], axis: ['X', 'Y'], at: ['6', '-3.5', '0'],
  sign: ['+', '−'], ortho: ['', ' + 0.3 Y', ' − 0.3 Y', ' + 0.3 X'], ecc: ['', ' (+e)', ' (−e)'], e: ['+', '−'],
};
const FILLED: Record<string, string> = { v: '45', mri: '10', gcpi: '+0.18', c: '2', group: 'H', k: 'A', name: 'D', ps: '1.2' };

function* rendered(template: string): Generator<string> {
  const names = [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))];
  const open = names.filter((n) => PARAMS[n]);
  const base = names.filter((n) => !PARAMS[n]).reduce((s, n) => s.replaceAll(`{${n}}`, FILLED[n] ?? '1'), template);
  const walk = function* (s: string, k: number): Generator<string> {
    if (k === open.length) { yield s; return; }
    for (const v of PARAMS[open[k]!]!) yield* walk(s.replaceAll(`{${open[k]}}`, v), k + 1);
  };
  yield* walk(base, 0);
}

const templates = new Map<string, Set<string>>();
for (const m of Object.values(files)) for (const [k, v] of Object.entries(m.default ?? {})) {
  if (typeof v === 'string' && NAME_KEY.test(k)) (templates.get(k) ?? templates.set(k, new Set()).get(k)!).add(v);
}

const moved = (f: AxesFrame, v: readonly number[]) => toUser(f, v as [number, number, number]);

describe('the name of a load in any axes', () => {
  it('covers the names the generators write', () => {
    expect(templates.size).toBeGreaterThan(40);
    expect(templates.get('loads.ec.seismicCase30')!.size).toBeGreaterThan(8);
    expect(read('Seismic −0.3 X + 0,3 Y, e +').vector).toEqual([-0.3, 0.3, 0]);
    expect(read('Deprem X %100 + Y %30').vector).toEqual([1, 0.3, 0]);
    expect(read('Live, spans beside Y = -3.5 m').places).toEqual([null, -3.5, null]);
  });

  it.each([...templates.keys()])('%s says the same vector and place in the 48 frames', (key) => {
    for (const template of templates.get(key)!) for (const name of new Set(rendered(template))) {
      const was = read(name);
      for (const f of FRAMES) {
        const shown = loadNameIn(f, name), now = read(shown);
        const say = `${name} → ${shown} (${JSON.stringify(f.choice)})`;
        expect(now.terms, say).toBe(was.terms);
        moved(f, was.vector).forEach((c, i) => expect(now.vector[i], say).toBeCloseTo(c, 9));
        const places = [null, null, null] as (number | null)[];
        was.places.forEach((p, k) => { if (p !== null) { const v = [0, 0, 0]; v[k] = 1; const u = moved(f, v), i = u.findIndex((c) => c !== 0); places[i] = p * u[i]! + 0; } });
        now.places.forEach((p, i) => (places[i] === null ? expect(p, say).toBeNull() : expect(p, say).toBeCloseTo(places[i]!, 9)));
      }
    }
  });

  const yUp = makeFrame({ up: '+Y', right: '+X', hand: 'right' });
  it.each([
    ['Seismic Y', 'Seismic −Z'],
    ['Seismic X + 0.3 Y, e +', 'Seismic X − 0.3 Z, e +'],
    ['Seismic Y − 0.3 X, e −', 'Seismic −Z − 0.3 X, e −'],
    ['Seismic 0.3 X + 0.3 Y, e + (vertical leading)', 'Seismic 0.3 X − 0.3 Z, e + (vertical leading)'],
    ['Sismo Y 100 % + X 30 %', 'Sismo −Z 100 % + X 30 %'],
    ['Wind +X and −Y, case 4, e = −0.15 B (V = 45 m/s)', 'Wind +X and +Z, case 4, e = −0.15 B (V = 45 m/s)'],
    ['Live, spans beside Y = 6 m', 'Live, spans beside Z = −6 m'],
    ['Live, spans beside Y = -3.5 m', 'Live, spans beside Z = 3.5 m'],
    ['Live, spans beside Y = 0 m', 'Live, spans beside Z = 0 m'],
    ['Wind (0.7071, 0.7071)', 'Wind (0.7071, -0.7071)'],
    ['Wind (0, -1)', 'Wind (0, 1)'],
    ['Load case 2 X', 'Load case 2 X'],
    ['Load case 2 Y', 'Load case 2 −Z'],
  ])('with Y up, «%s» reads «%s»', (name, shown) => expect(loadNameIn(yUp, name)).toBe(shown));

  it('an oblique direction keeps its vector in the 48 frames', () => {
    for (const f of FRAMES) for (const [x, y] of [[0.6, 0.8], [-0.6, 0.8], [0.7071, -0.7071]] as const) {
      const shown = loadNameIn(f, `Snow, wind (${x}, ${y})`), at = /\((.+), (.+)\)/.exec(shown)!.slice(1).map(Number);
      const u = moved(f, [x, y, 0]), up = moved(f, [0, 0, 1]).findIndex((c) => c !== 0);
      expect(at).toEqual(u.filter((_, i) => i !== up));
    }
    expect(namesDirection('Snow, wind (0.6, 0.8)')).toBe(true);
    expect(namesDirection('Dead (self-weight)')).toBe(false);
  });

  it('a pattern and a response spectrum name a line, which has no sense', () => {
    expect(caseNameIn(yUp, { name: 'Partial snow, case 1 along Y', axisNamed: true, pattern: true })).toBe('Partial snow, case 1 along Z');
    expect(caseNameIn(yUp, { name: 'Live, spans beside Y = 6 m', axisNamed: true, pattern: true })).toBe('Live, spans beside Z = −6 m');
    expect(caseNameIn(yUp, { name: 'Spectrum Y', axisNamed: true, spectral: {} })).toBe('Spectrum Z');
    expect(caseNameIn(yUp, { name: 'Seismic Y', axisNamed: true })).toBe('Seismic −Z');
    expect(caseNameIn(yUp, { name: 'Seismic Y' })).toBe('Seismic Y');
  });
});
