import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import FloorCard from '../FloorCard.svelte';
import { i18n } from '../../../lib/i18n';
import { inProjectUnits } from '../../../lib/i18n/text-units';
import { parseFloorBrief } from '../../../lib/ai/knowledge/floors/brief';
import { floorOptions, rankFloors } from '../../../lib/ai/knowledge/floors/options';
import { projectSetup } from '../../../lib/store/project-setup.svelte';
import { statedIn } from '../../../lib/store/display-units.svelte';
import { DEFAULT_AXES } from '../../../lib/axes/frame';

const CODE = 'cirsoc-201-2025' as const;
const brief = parseFloorBrief({ spans_x: [8, 8], spans_y: [6, 6, 6], storeys: 4, storey_height_m: 3, dead_load: 1.5, live_load: 2 });
const DICTS = import.meta.glob<{ default: Record<string, string> }>('../../../lib/i18n/locales/*.ts', { eager: true });

const shown = () => render(FloorCard, { props: { brief, code: CODE, objective: 'weight', onRank: () => {}, onTake: () => {} } }).body
  .replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

beforeEach(async () => { await i18n.setLocale('en'); });
afterEach(() => { projectSetup.setUnits({ system: 'SI' }); projectSetup.setAxes(DEFAULT_AXES); });

describe('the floors card', () => {
  const first = rankFloors(floorOptions(brief, CODE).options, 'weight')[0]!;

  it('writes its measures in metres, centimetres and kN by default', () => {
    const text = shown();
    expect(text).toContain('8 + 8 × 6 + 6 + 6 m, 4 stories of 3.00 m, D 1.50 + L 2.00 kN/m²');
    expect(text).toContain(`${Math.round(first.floorM * 1000) / 10} cm ${first.concreteM.toFixed(3)} ${first.ownKnM2.toFixed(1)}`);
  });

  it('writes every one of them in the units of the project', () => {
    projectSetup.setUnits({ system: 'Imperial' });
    const text = shown();
    expect(text).toContain('26.25 + 26.25 × 19.69 + 19.69 + 19.69 ft, 4 stories of 9.84 ft, D 31.33 + L 41.77 psf');
    expect(text).toContain(`${Number((first.floorM / 0.0254).toFixed(2))} in ${(first.concreteM / 0.3048).toFixed(3)} ${Number((first.ownKnM2 / 0.04788026).toPrecision(3))}`);
    expect(text).toContain('ft³/ft²');
    expect(text).not.toMatch(/\d (?:m|cm|kN)\b|m²|m³|kN/);
  });

  it('calls the plan directions by the names of the project', () => {
    const names = (text: string) => new Set([...text.matchAll(/along ([XYZ])/gi)].map((m) => m[1]));
    expect(names(shown())).toEqual(new Set(['X', 'Y']));
    projectSetup.setAxes({ ...DEFAULT_AXES, up: '+Y' });
    expect(names(shown())).toEqual(new Set(['X', 'Z']));
  });

  it('converts both ends of a range and every other measure of a refusal, in every language', () => {
    projectSetup.setUnits({ system: 'Imperial' });
    const values = { v: 14, min: 4, max: 12, depth: 0.3, side: 0.6 };
    let languages = 0;
    for (const [file, { default: dict }] of Object.entries(DICTS)) for (const key of ['floors.out.span', 'floors.out.punching', 'floors.out.depth']) {
      if (!dict?.[key]) continue;
      languages++;
      const { raw, params } = inProjectUnits(key, dict[key], values, statedIn);
      const said = [...raw.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
      expect(said.length, `${file} ${key}`).toBeGreaterThan(1);
      for (const name of said) expect(name in values, `${file} ${key}: ${raw}`).toBe(false);
      expect(said.every((n) => Number.isFinite(Number(params[n])))).toBe(true);
    }
    expect(languages).toBe(3 * 16);
  });
});
