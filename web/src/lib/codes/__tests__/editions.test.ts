import { describe, expect, it } from 'vitest';
import { CODE_EDITIONS, OPTION_EDITION, codeEdition, editionOfOption, editionsOfCode } from '../editions';
import { REGULATIONS } from '../regulation';
import { FOREIGN_LOAD_OPTIONS, ROLE_CATALOG } from '../roles';
import { SHEET_CODE_LIST } from '../../rc-sheets/types';
import { STEEL_SHEET_CODES } from '../../steel-sheets/codes';

describe('the editions of every code Stabileo offers', () => {
  it('takes the Argentine editions from REGULATIONS, once each', () => {
    for (const r of REGULATIONS) expect(codeEdition(r.id, r.edition)?.inForce, `${r.id} ${r.edition}`).toEqual(r.inForce);
    const keys = CODE_EDITIONS.map((e) => `${e.code} ${e.edition}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('knows the code and edition of every role option and every sheet code', () => {
    const ids = [...ROLE_CATALOG, ...FOREIGN_LOAD_OPTIONS].map((o) => o.adapterId);
    const sheets = [...SHEET_CODE_LIST, ...Object.values(STEEL_SHEET_CODES).flatMap((c) => [c.adapterId])];
    expect([...ids, ...sheets].filter((id) => !editionOfOption(id))).toEqual([]);
    expect(Object.keys(OPTION_EDITION).filter((id) => !ids.includes(id) && !sheets.includes(id))).toEqual([]);
  });

  it('agrees with the option where the option names its regulation', () => {
    for (const o of ROLE_CATALOG.filter((x) => x.regulation)) {
      expect(editionOfOption(o.adapterId), o.adapterId).toMatchObject({ code: o.regulation, edition: o.edition });
    }
  });

  it('offers the editions of a code latest first, the superseded ones after', () => {
    expect(editionsOfCode('cirsoc-201').map((e) => [e.edition, e.status])).toEqual([['2025', 'current'], ['2005', 'superseded']]);
    expect(editionsOfCode('cirsoc-101').map((e) => e.edition)).toEqual(['2025', '2005']);
    expect(editionsOfCode('nowhere')).toEqual([]);
  });

  it('points a superseded edition at a later one, current where Stabileo has it', () => {
    for (const e of CODE_EDITIONS.filter((x) => x.status === 'superseded')) {
      expect(e.supersededBy, `${e.code} ${e.edition}`).toBeTruthy();
      const next = codeEdition(e.code, e.supersededBy!);
      if (next) expect(next.status, `${e.code} ${e.supersededBy}`).toBe('current');
    }
  });
});
