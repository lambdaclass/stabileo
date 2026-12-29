import { describe, expect, it } from 'vitest';
import { validateProfile } from '../validate';
import { corroboration, reachesChecked } from '../redundancy';
import type { Source } from '../types';
import en1992 from '../profiles/rc/en-1992-1-1.json';
import { SHIPPED_PROFILES } from '../registry';

type Doc = Record<string, any>;
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

const SOURCES: Source[] = [
  { id: 'EN 1992-1-1', title: 'EN 1992-1-1', edition: '2004', kind: 'official' },
  { id: 'pro', title: 'Public.Resource.Org copy', edition: '2004', kind: 'legal' },
  { id: 'guide', title: 'Designers\' Guide', edition: '2005', kind: 'handbook' },
  { id: 'course', title: 'Course notes', edition: '2020', kind: 'university' },
  { id: 'scan', title: 'A copy of unclear origin', edition: '2004', kind: 'thirdParty' },
  { id: 'scan2', title: 'Another copy of unclear origin', edition: '2004', kind: 'thirdParty' },
];

/** The test's sources beside the profile's own, so the profile's corroboration still resolves. */
function withSources(doc: Doc): Doc {
  const ids = new Set(SOURCES.map((x) => x.id));
  doc.meta.sources = [...copy(SOURCES), ...doc.meta.sources.filter((x: Source) => !ids.has(x.id))];
  return doc;
}

describe('corroboration', () => {
  it('adds the weight of the distinct sources a value was read in, its own source first by default', () => {
    expect(corroboration(SOURCES, { clause: '3.1.6', alsoIn: ['guide', 'course'] })).toEqual({ weight: 7, sources: ['EN 1992-1-1', 'guide', 'course'], hasOfficial: true });
    expect(corroboration(SOURCES, [{ clause: '3.1.6', alsoIn: ['guide'] }, { clause: 'Table 3.1', alsoIn: ['guide'] }]).weight).toBe(5);
  });

  it('three faithful sources reach checked; three of unclear origin, or no official text, do not', () => {
    expect(reachesChecked(corroboration(SOURCES, { clause: 'x', alsoIn: ['guide', 'course'] }))).toBe(true);
    expect(reachesChecked(corroboration(SOURCES, { clause: 'x', source: 'pro', alsoIn: ['guide', 'course'] }))).toBe(true);
    expect(reachesChecked(corroboration(SOURCES, { clause: 'x', alsoIn: ['scan', 'scan2'] }))).toBe(false);
    const noOfficial: Source[] = SOURCES.map((s) => (s.kind === 'official' || s.kind === 'legal' ? { ...s, kind: 'faithfulCopy' } : s));
    expect(corroboration(noOfficial, { clause: 'x', alsoIn: ['guide', 'course'] })).toMatchObject({ weight: 6, hasOfficial: false });
    expect(reachesChecked(corroboration(noOfficial, { clause: 'x', alsoIn: ['guide', 'course'] }))).toBe(false);
  });
});

describe('independent works', () => {
  const ONE_CODE: Source[] = [
    { id: 'code-2025', title: 'The code, 2025', edition: '2025', kind: 'official', work: 'The code' },
    { id: 'gazette', title: 'Its reproduction in the gazette', edition: '2025', kind: 'legal', work: 'The code' },
    { id: 'code-2005', title: 'The code, 2005', edition: '2005', kind: 'official', work: 'The code' },
    { id: 'mirror', title: 'A faithful copy', edition: '2025', kind: 'faithfulCopy', work: 'The code' },
    { id: 'notes', title: 'Course notes', edition: '2024', kind: 'university' },
    { id: 'manual', title: 'A design manual', edition: '2023', kind: 'handbook' },
  ];

  it('counts one code once, at its strongest source, however many editions and copies cite it', () => {
    const all = { clause: 'x', alsoIn: ['gazette', 'code-2005', 'mirror'] };
    expect(corroboration(ONE_CODE, all)).toMatchObject({ weight: 3, hasOfficial: true });
    expect(reachesChecked(corroboration(ONE_CODE, all))).toBe(false);
  });

  it('reaches checked once independent works join the code', () => {
    expect(corroboration(ONE_CODE, { clause: 'x', alsoIn: ['gazette', 'notes'] }).weight).toBe(5);
    expect(reachesChecked(corroboration(ONE_CODE, { clause: 'x', alsoIn: ['gazette', 'notes', 'manual'] }))).toBe(true);
  });

  it('a source without a work is its own', () => {
    expect(corroboration(SOURCES, { clause: 'x', alsoIn: ['scan', 'scan2'] }).weight).toBe(5);
  });

  it('every source of a shipped profile names the work it belongs to', () => {
    const missing = SHIPPED_PROFILES.flatMap((p) => (p as { meta: { id: string; sources: Source[] } }).meta.sources.filter((s) => !s.work).map((s) => `${(p as { meta: { id: string } }).meta.id}: ${s.id}`));
    expect(missing).toEqual([]);
  });
});

describe('the validator', () => {
  it('a value marked checked with too little corroboration is refused, with its weight', () => {
    const doc = withSources(copy(en1992) as Doc);
    doc.resistance.gammaC.status = 'checked';
    doc.resistance.gammaC.cite.alsoIn = ['scan'];
    expect(validateProfile(doc)).toEqual([{ path: 'resistance.gammaC.status', message: 'checked needs sources weighing 6, one of them official or legal; these weigh 4' }]);
    doc.resistance.gammaC.cite.alsoIn = ['guide', 'course'];
    expect(validateProfile(doc)).toEqual([]);
  });

  it('a cite whose own source is a handbook is refused: the clause belongs to the code text', () => {
    const doc = withSources(copy(en1992) as Doc);
    doc.resistance.gammaS.cite.source = 'guide';
    expect(validateProfile(doc)).toEqual([{ path: 'resistance.gammaS.cite.source', message: '"guide" is a handbook source; a cite\'s own source is the code text' }]);
  });

  it('alsoIn names known sources, once each, other than the cite\'s own', () => {
    const doc = withSources(copy(en1992) as Doc);
    delete doc.resistance.gammaS.status;
    doc.resistance.gammaS.cite.alsoIn = ['nowhere', 'EN 1992-1-1', 'guide', 'guide'];
    expect(validateProfile(doc)).toEqual([
      { path: 'resistance.gammaS.cite.alsoIn.0', message: 'unknown source "nowhere"' },
      { path: 'resistance.gammaS.cite.alsoIn.1', message: '"EN 1992-1-1" is already the cite\'s own source' },
      { path: 'resistance.gammaS.cite.alsoIn.3', message: '"guide" is listed twice' },
    ]);
  });

  it('every source declares its kind, and an address is http(s)', () => {
    const doc = withSources(copy(en1992) as Doc);
    delete doc.meta.sources[2].kind;
    doc.meta.sources[3].url = 'ftp://example.org';
    expect(validateProfile(doc)).toEqual([
      { path: 'meta.sources.2.kind', message: 'must be one of official, legal, faithfulCopy, university, handbook, thirdParty' },
      { path: 'meta.sources.3.url', message: 'an http(s) address' },
    ]);
  });
});

describe('a row cite that only corroborates', () => {
  it('adds no reference when it names the table\'s clause, and one when it names another', async () => {
    const { occupancyEntries } = await import('../adapters/occupancies');
    const { loadsProfile } = await import('../registry');
    const cirsoc = occupancyEntries(loadsProfile('cirsoc-101-2025'));
    const office = cirsoc.find((e) => e.key === 'oficina')!;
    expect(office.refs.map((r) => r.clause)).toEqual(['Tabla 4.1']);
    const p = copy(loadsProfile('cirsoc-101-2025')) as Doc;
    p.imposed.occupancies.rows[0].cite = { clause: '4.13' };
    expect(occupancyEntries(p as never)[0]!.refs.map((r) => r.clause)).toEqual(['Tabla 4.1', '4.13']);
  });

  it('keeps the CIRSOC rows transcribed: the official text, its Boletín Oficial annex and the 2005 table are one work', async () => {
    const { loadsProfile } = await import('../registry');
    const rows = loadsProfile('cirsoc-101-2025').imposed.occupancies.rows;
    expect(rows.find((r) => r.key === 'oficina')!.status).toBe('transcribed');
    expect(rows.find((r) => r.key === 'garaje_autos')!.status).toBeUndefined();
    expect(validateProfile(loadsProfile('cirsoc-101-2025') as never)).toEqual([]);
  });
});
