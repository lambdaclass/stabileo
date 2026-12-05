/**
 * A code's sheet shows a pass as verified only with published examples for every chapter it checks
 * with on file: AISC 360-22's, not yet CIRSOC 301-2018's nor EN 1993-1-1's.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { codeValidated } from '../maturity';

describe('steel sheet maturity', () => {
  it('validates AISC 360-22 alone', () => {
    expect(codeValidated('aisc360-22')).toBe(true);
    expect(codeValidated('cirsoc301-2018')).toBe(false);
    expect(codeValidated('en1993-1-1')).toBe(false);
  });

  it('holds AISC 360-22 to its Design Examples for chapters D to H and every shape the sheet reads', () => {
    const file = readFileSync(resolve(__dirname, '../../../../../engine/tests/aisc360_examples.rs'), 'utf8');
    const tests = [...file.matchAll(/#\[test\]\s*fn (\w+)/g)].map((m) => m[1]!);
    for (const example of ['d1_', 'e1d_', 'e1e_', 'e14b_', 'f1_', 'f7b_', 'f8b_', 'f9b_', 'f10_', 'f11a_', 'f12_', 'g1b_', 'g4_', 'g5_', 'h1b_']) {
      expect(tests.some((t) => t.startsWith(example)), example).toBe(true);
    }
  });
});
