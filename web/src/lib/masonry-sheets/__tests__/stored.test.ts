import { describe, expect, it } from 'vitest';
import { defaultMasonrySheet, kindUnder, MASONRY_SHEET_CODES, readMasonrySheet } from '../types';

const read = (raw: unknown) => readMasonrySheet(raw, ['kingKongIndustrial']);

describe('the stored masonry sheet', () => {
  it('a sheet of before the US and European codes takes their defaults and keeps its own values', () => {
    const { usUnit: _u, grout: _g, wallClass: _w, euUnit: _e, group: _n, fb: _b, fj: _j, gammaM: _m, ...before } = { ...defaultMasonrySheet(), code: 'e070', zone: 4 as const };
    expect(read(before)).toEqual({ ...defaultMasonrySheet(), code: 'e070', zone: 4 });
  });

  it('keeps what each code states and drops what is out of its range', () => {
    const own = { code: 'ec6', euUnit: 'concrete', group: 3, fb: 7.5, fj: 5, gammaM: 2.7 }, us = { code: 'tms402', usUnit: 'clay', grout: 'partial', wallClass: 'intermediate' };
    expect(read(own)).toMatchObject(own);
    expect(read(us)).toMatchObject(us);
    const d = defaultMasonrySheet();
    expect(read({ code: 'x', group: 7, fb: -1, fj: 'a', gammaM: 0, grout: 'some', wallClass: null, usUnit: 1, euUnit: {} })).toEqual(d);
  });

  it('a code that does not cover the kind of wall takes the one it does', () => {
    expect(kindUnder('tms402', 'confined')).toBe('reinforced');
    expect(kindUnder('ec6', 'joints')).toBe('confined');
    expect(kindUnder('inpres-cirsoc-103-iii', 'joints')).toBe('joints');
    for (const c of Object.values(MASONRY_SHEET_CODES)) expect(c.kinds.length).toBeGreaterThan(0);
  });
});
