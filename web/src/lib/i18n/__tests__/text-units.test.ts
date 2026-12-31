import { afterEach, describe, expect, it } from 'vitest';
import { inProjectUnits, readsInProjectUnits } from '../text-units';
import { uiStore } from '../../store';
import { projectSetup } from '../../store/project-setup.svelte';
import { statedIn } from '../../store/display-units.svelte';
import { resolution, worth } from '../../utils/__tests__/reference-units';
import type { UnitChoice } from '../../utils/unit-choice';

const files = import.meta.glob<{ default: Record<string, string> }>('../locales/*.ts', { eager: true });
const LOCALES = ['en', 'es', 'pt', 'de', 'fr', 'it', 'nl', 'pl', 'ru', 'tr', 'hu', 'id', 'vi', 'ja', 'ko', 'zh'];
const CHOICES: UnitChoice[] = [
  { system: 'SI' }, { system: 'SImm' }, { system: 'MKS' }, { system: 'Imperial' },
  { system: 'SI', length: 'in', force: 'lbf' }, { system: 'SI', length: 'cm', force: 'kgf' }, { system: 'SI', force: 'MN', per: { areaLoad: 'psf' } },
];
const CYRILLIC: Record<string, string> = { к: 'k', Н: 'N', м: 'm', М: 'M', П: 'P', а: 'a', с: 's' };
const latin = (u: string) => (u === 'см' ? 'cm' : u.replace(/[кНмМПас]/g, (c) => CYRILLIC[c]!));
const SI_UNIT = 'kN·m\\/m|kN·m|kN\\/m²|kN\\/m³|kN\\/m|kN|MPa|kPa|m²|m³|m\\/s|mm|cm|m|кН·м\\/м|кН·м|кН\\/м²|кН\\/м³|кН\\/м|кН|МПа|кПа|м²|м³|м\\/с|мм|см|м';
const STATED = new RegExp(`(\\{\\w+\\}(?: ?[×–/·] ?\\{\\w+\\})*)[ \\u00a0\\u202f]?(${SI_UNIT})(?![\\p{Script=Latin}\\p{Script=Cyrillic}\\p{N}²³⁴/·^])`, 'gu');
/** Factors of a combination or of a chart, with no unit in them. */
const KNOWN_CONSTANTS = new Set(['ai.crane.selfWeightInL']);
const fill = (raw: string, params: Record<string, unknown>) => raw.replace(/\{(\w+)\}/g, (_, n: string) => String(params[n]));

afterEach(() => projectSetup.setUnits({ system: 'SI' }));

describe('a sentence with a number and its unit', () => {
  it('changes both together, in every language and any units', () => {
    let sentences = 0;
    for (const code of LOCALES) {
      const dict = files[`../locales/${code}.ts`]!.default;
      for (const [key, raw] of Object.entries(dict)) {
        if (!raw.includes('{') || !readsInProjectUnits(key)) continue;
        const names = [...new Set([...raw.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))];
        const params = Object.fromEntries(names.map((n, i) => [n, 12.5 + 7 * i]));
        const stated = [...raw.matchAll(STATED)].flatMap((m) => [...m[1]!.matchAll(/\{(\w+)\}/g)].map((p) => p[1]!).filter((n, k, all) => !(k === 0 && n === 'n' && all.length > 1)).map((n) => ({ v: params[n]!, unit: latin(m[2]!) })));
        if (!stated.length) continue;
        sentences++;
        for (const c of CHOICES) {
          projectSetup.setUnits(c);
          const out = inProjectUnits(key, raw, params, statedIn);
          if (c.system === 'SI' && !c.length && !c.force) { expect(out.raw).toBe(raw); expect(out.params).toBe(params); continue; }
          const said = [...out.raw.matchAll(/((?:\{\w+\})(?: ?[×–/·] ?\{\w+\})*)[ \u00a0\u202f]?((?:[\p{Script=Latin}\p{Script=Cyrillic}²³⁴⁶/·°%\d])+)/gu)].flatMap((m) => [...m[1]!.matchAll(/\{(\w+)\}/g)].map((p) => ({ text: out.params[p[1]!], unit: latin(m[2]!) })));
          for (const { v, unit } of stated) {
            const kept = v * (unit === 'MPa' ? 1e3 : worth(unit));
            const own = said.find((s) => { try { const w = worth(s.unit); return Math.abs(Number(s.text) * w - kept) <= resolution(s.text) * w * 1.01 + 0.0006 * kept; } catch { return false; } });
            expect(own, `${code} ${key} in ${uiStore.unitSystem}: «${fill(out.raw, out.params)}» for «${fill(raw, params)}»`).toBeTruthy();
          }
        }
      }
    }
    expect(sentences).toBeGreaterThan(600);
  });

  it('counts storeys and risers instead of measuring them', () => {
    projectSetup.setUnits({ system: 'Imperial' });
    const storeys = inProjectUnits('ai.as.storeysValue', '{n} × {h} m', { n: 2, h: '3.048' }, statedIn);
    expect(fill(storeys.raw, storeys.params)).toBe('2 × 10.00 ft');
    const flight = inProjectUnits('stair.ui.flight', '{n} × {r}/{t} cm', { n: 16, r: 17.78, t: 27.94 }, statedIn);
    expect(fill(flight.raw, flight.params)).toMatch(/^16 × 7(\.0+)?\/11(\.0+)? in$/);
    expect(inProjectUnits('loads.note', '{n} kN', { n: 4.4482216152605 }, statedIn).params).not.toEqual({ n: 4.4482216152605 });
  });

  it('leaves what a code writes, and the names kept in the model, as they are', () => {
    projectSetup.setUnits({ system: 'MKS' });
    const raw = 'q = {q} kN/m²', params = { q: 2 };
    for (const key of ['wind.derivation.q', 'loads.cirsocNote', 'rcSheet.demand', 'steelSheet.note', 'snow.case.balanced', 'autoLoad.windCase', 'loads.ec.snow.ukSk', 'loads.bd.combo.exception1', 'loads.asce7.roofLive', 'loads.nec.hail.case', 'loads.tr.snow.case', 'moving.laneCase', 'ai.gen.footbridgeName', 'diag.sanity.period_out_of_range']) {
      expect(inProjectUnits(key, raw, params, statedIn), key).toEqual({ raw, params });
    }
    expect(fill(...Object.values(inProjectUnits('loads.note', raw, params, statedIn)) as [string, Record<string, unknown>])).toBe('q = 203.9 kgf/m²');
  });

  it('never converts beside a coefficient or a tabulated value that only holds in SI', () => {
    projectSetup.setUnits({ system: 'Imperial' });
    const dict = files['../locales/en.ts']!.default, odd: string[] = [];
    for (const [key, raw] of Object.entries(dict)) {
      if (!raw.includes('{') || !readsInProjectUnits(key)) continue;
      const params = Object.fromEntries([...raw.matchAll(/\{(\w+)\}/g)].map((m) => [m[1]!, 12.5]));
      if (inProjectUnits(key, raw, params, statedIn).raw === raw) continue;
      const own = raw.replace(/\{\w+\}/g, '#');
      if (/[·×*/+−] ?\(?\d*\.?\d+(?! ?m high)|\d[\d.]* ?[·×*+−]|\d ?(?:kN|kPa|MPa)/.test(own.replace(/§ ?[\d.]+|EN [\d-]+|\d{3}-\d{4}|\d\.\d+-\d+/g, ''))) odd.push(`${key}: ${raw}`);
    }
    expect(odd.filter((x) => !KNOWN_CONSTANTS.has(x.slice(0, x.indexOf(':'))))).toEqual([]);
  });

  it('leaves a value that is not a number, or whose unit is only part of a longer word', () => {
    projectSetup.setUnits({ system: 'MKS' });
    expect(inProjectUnits('loads.note', 'q = {q} kN/m²', { q: '—' }, statedIn).raw).toBe('q = {q} kN/m²');
    expect(inProjectUnits('loads.note', '{n} members, {n} m/s²', { n: 3 }, statedIn).raw).toBe('{n} members, {n} m/s²');
    expect(inProjectUnits('loads.note', '{q} kN/m²', { q: NaN }, statedIn).raw).toBe('{q} kN/m²');
  });

  it('reads the decimal comma of the assistant\'s cards, and writes it back', () => {
    projectSetup.setUnits({ system: 'MKS' });
    const mark = () => ',';
    const out = inProjectUnits('ai.sum.pMid', 'P = {p} kN a mitad del tramo', { p: '12,5' }, (v, u) => { const s = statedIn(v, u); return s && { ...s, text: s.text.replace('.', mark()) }; });
    expect(fill(out.raw, out.params)).toMatch(/^P = 1[.,]27 tf a mitad del tramo$/);
    projectSetup.setUnits({ system: 'Imperial' });
    const spans = inProjectUnits('ai.sum.continuousBeam', 'Viga continua {spans} m', { spans: '3,048 + 6,096' }, statedIn);
    expect(fill(spans.raw, spans.params).replace(/,/g, '.')).toBe('Viga continua 10.00 + 20.00 ft');
  });
});

describe('the senior review', () => {
  it('a figure above a thousand is read whole in every language', () => {
    projectSetup.setUnits({ system: 'MKS' });
    for (const code of LOCALES) {
      const v0 = (1500).toLocaleString(code, { maximumFractionDigits: 1, useGrouping: false }), half = (1500.5).toLocaleString(code, { maximumFractionDigits: 1, useGrouping: false });
      for (const [said, kn] of [[v0, 1500], [half, 1500.5]] as const) {
        const out = inProjectUnits('senior.lateralSeismicShear', 'V0 = {v0} kN', { v0: said }, statedIn), text = fill(out.raw, out.params);
        const shown = /V0 = ([\d.,]+) tf/.exec(text)?.[1];
        expect(shown, `${code} ${said}: ${text}`).toBeTruthy();
        expect(Number(shown!.replace(',', '.')), `${code} ${said}`).toBeCloseTo(kn / 9.80665, 0);
      }
    }
  });
});
