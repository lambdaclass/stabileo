import { beforeAll, expect, it } from 'vitest';
import { uiStore } from '../../store';
import { regulationsForCountry } from '../../codes/country-defaults';
import { bindRole } from '../../codes/roles';
import { parseSite, siteCodesOf } from '../site';
import { loadCodesAt } from '../site/project-codes';
import { COUNTRY_SITES } from './country-cases';
import { seismicSystemText, shedSeismic } from '../shed/seismic';

beforeAll(() => { uiStore.analysisMode = 'pro'; });

const box = { minX: 0, maxX: 20, minY: 0, maxY: 40 };
const at = (nchZone: number) => {
  const regulations = { ...regulationsForCountry('CL'), seismic: bindRole('seismic', 'nch2369-seismic') };
  const codes = loadCodesAt(regulations, parseSite(COUNTRY_SITES.CL, siteCodesOf(regulations)));
  const s = shedSeismic({ ...codes, codeInputs: { 'nch2369-seismic': { nchZone, site: 'D' } } }, box, 7, 240, null);
  if (!('cases' in s)) throw new Error(JSON.stringify(s));
  return s;
};

it('a shed by NCh 2369 takes R = 3 without ductile anchors, its peak capped by 5.13, and the vertical led by its own cases', () => {
  const s = at(3), c = (2.75 * 0.56 * 2.5 ** 0.4) / 4;
  expect(s.codeInput).toMatchObject({ system: 'steelMoment', systemY: 'steelBraced' });
  expect(s.weight).toBeCloseTo(240, 6);
  expect(s.shear).toBeCloseTo(c * 240, 6);
  const v = c * 240, close = (group: string, x: number, y: number) => s.cases.some((k) => k.group === group && Math.abs(k.x - x) < 1e-6 && Math.abs(k.y - y) < 1e-6);
  expect(s.cases).toHaveLength(6);
  expect(close('EH', v, 0.3 * v) && close('EH', v, -0.3 * v) && close('EH', 0.3 * v, v) && close('0.3EH', 0.3 * v, 0.3 * v)).toBe(true);
});

it('the zone scales it, and its systems have a name', () => {
  expect(at(3).shear / at(1).shear).toBeCloseTo(2, 9);
  expect(JSON.stringify(seismicSystemText('nch2369-seismic', at(2).codeInput))).toContain('loads.cl.seismic.ind.system.steelBraced');
});
