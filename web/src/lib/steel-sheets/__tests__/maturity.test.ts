/** The steel sheets are in testing as a whole: no code reads a pass as verified. */
import { describe, it, expect } from 'vitest';
import { codeValidated } from '../maturity';
import { STEEL_SHEET_CODE_LIST } from '../codes';

describe('steel sheet maturity', () => {
  it('validates no code while the module is in testing', () => {
    for (const code of STEEL_SHEET_CODE_LIST) expect(codeValidated(code), code).toBe(false);
  });
});
