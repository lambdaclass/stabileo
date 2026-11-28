import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import Roof from '../ProRoofLoadSection.svelte';
import { defaultRoofConfig } from '../auto-loads-sections';
import { TS498_LOADS } from '../../../lib/codes/turkey/family';
import type { ImposedLoadCode } from '../../../lib/codes/families/load-codes';

function offered(code?: ImposedLoadCode) {
  const config = { ...defaultRoofConfig(), use: 'occupancy' as const, occupancyKey: 'missing' };
  const html = render(Roof, { props: { config, floorDead: 0, modelSlopeDeg: 0, code } }).body;
  const select = html.match(/<select[^>]*id="al-roof-occupancy"[^>]*>([\s\S]*?)<\/select>/)?.[1];
  expect(select).toBeDefined();
  return [...select!.matchAll(/<option value="([^"]+)"([^>]*)>/g)].filter(row => !row[2]!.includes('disabled')).map(row => row[1]);
}

it.skip('known wrong result: #2670 a foreign roof selector offers only the bound code’s supported roof rows', () => {
  const { roofOccupancies, ...general } = TS498_LOADS;
  const keys = roofOccupancies!().filter(o => o.uniformKNm2 !== null).map(o => o.key);
  expect(keys.length).toBeGreaterThan(0);
  expect(offered(TS498_LOADS)).toEqual(keys);
  expect(offered(general)).toEqual(keys);
  expect(offered({ ...general, occupancies: undefined })).toEqual([]);
  expect(offered()).toContain('azotea_privada');
});
