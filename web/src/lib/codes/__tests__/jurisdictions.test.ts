import { describe, expect, it } from 'vitest';
import { JURISDICTIONS, jurisdictionOfLoadFamily, jurisdictionOfOption, unassignedOptions } from '../jurisdictions';
import { LINEAGE_NODES } from '../lineage';
import { SHEET_CODES, SHEET_CODE_LIST } from '../../rc-sheets/types';
import { STEEL_SHEET_CODES } from '../../steel-sheets/codes';

describe('the jurisdictions of the codes', () => {
  it('give every option and sheet code exactly one country', () => {
    expect(unassignedOptions()).toEqual([]);
  });

  it('agree with the country each sheet code declares', () => {
    for (const code of SHEET_CODE_LIST) expect(jurisdictionOfOption(code)?.id, code).toBe(SHEET_CODES[code].country);
    for (const c of Object.values(STEEL_SHEET_CODES)) expect(jurisdictionOfOption(c.adapterId)?.id, c.adapterId).toBe(c.country);
  });

  it('tell the British annexes from the recommended Eurocodes, and a family from its country', () => {
    expect(jurisdictionOfOption('en1990-uk')?.id).toBe('GB');
    expect(jurisdictionOfOption('en1990')?.id).toBe('EU');
    expect(jurisdictionOfLoadFamily('turkey')?.id).toBe('TR');
    expect(jurisdictionOfLoadFamily(null)).toBeUndefined();
  });

  it('hang the planned countries from nodes of the lineage', () => {
    const ids = new Set(LINEAGE_NODES.map((n) => n.id));
    for (const j of JURISDICTIONS) for (const node of j.lineage ?? []) expect(ids.has(node), `${j.id} ${node}`).toBe(true);
    expect(new Set(JURISDICTIONS.map((j) => j.id)).size).toBe(JURISDICTIONS.length);
  });
});
