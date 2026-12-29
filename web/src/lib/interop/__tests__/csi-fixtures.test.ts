import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { writeS2k } from '../csi/write';
import { writeE2k } from '../etabs/write';
import { readSap2000 } from '../csi/read';
import { readEtabs } from '../etabs/read';
import { buildPortal, portalSpec } from './soundness/arbitraries';

const DIR = join(import.meta.dirname, '../../../../../connect/fixtures');
const portal = () => {
  const spec = fc.sample(portalSpec, { numRuns: 1, seed: 7 })[0]!;
  return buildPortal({ ...spec, bays: 2, stories: 2, frames: 1 }).oracle;
};

/**
 * The files the Connect self-test asks SAP2000 and ETABS to open, written by Stabileo's own
 * writers: a writer change that alters them fails here until they are written again
 * (UPDATE_FIXTURES=1), so the self-test always opens what Stabileo writes.
 */
describe('the files the CSI self-test opens are what Stabileo writes', () => {
  for (const [file, write, read] of [
    ['stabileo-portal.s2k', (x: ReturnType<typeof portal>) => writeS2k(x).text, readSap2000],
    ['stabileo-portal.e2k', (x: ReturnType<typeof portal>) => writeE2k(x).text, readEtabs],
  ] as const) {
    it(file, () => {
      const text = write(portal());
      const path = join(DIR, file);
      if (process.env.UPDATE_FIXTURES || !existsSync(path)) writeFileSync(path, text);
      expect(readFileSync(path, 'utf8')).toBe(text);
      expect(read(text, file).model.members).toHaveLength(10);
    });
  }
});
